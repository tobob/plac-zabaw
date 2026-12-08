import {
  Canvas,
  Group,
  ImageSVG,
  LinearGradient,
  Oval,
  Path,
  Picture,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { art } from '@/art/svg';
import type { ArtId } from '@/art/pastelki';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { lightThump, softTap, tick } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01 } from '@/lib/shapes';
import { accents, ink, RAINBOW } from '@/theme/tokens';

const FRUITS: ArtId[] = ['apple', 'pear', 'banana', 'strawberry', 'orange'];

type Item = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hx: number;
  hy: number;
  inB: boolean;
  /** squash impulse (spring around 0) */
  sq: number;
  sqv: number;
  rot: number;
};

type Layout = { size: number; bx: number; by: number; bw: number; bh: number; magnet: number };

function layoutFor(w: number, h: number): Layout {
  const unit = Math.min(w, h);
  const size = Math.min(unit * 0.22, 140);
  const bw = Math.min(unit * 0.7, 420);
  const bh = bw * 0.42;
  return { size, bx: w / 2, by: h * 0.76, bw, bh, magnet: bw * 0.55 };
}

function homes(w: number, h: number, l: Layout) {
  return FRUITS.map((_, i) => {
    const t = (i + 0.5) / FRUITS.length;
    const x = l.size * 0.7 + t * (w - l.size * 1.4);
    const y = h * 0.3 + Math.sin(t * Math.PI) * -h * 0.06 + (i % 2) * l.size * 0.45;
    return { x, y };
  });
}

/** Where the i-th fruit rests inside the basket. */
function slot(i: number, l: Layout) {
  'worklet';
  const cols = [-0.3, 0.3, -0.12, 0.14, 0];
  const rows = [0.0, 0.02, -0.22, -0.2, -0.42];
  return { x: l.bx + cols[i] * l.bw, y: l.by - l.bh * 0.2 + rows[i] * l.bh };
}

/**
 * 4. Springy drag-and-drop: fruit into a basket.
 * All motion is one UI-thread spring integrator (no JS per frame). Near the basket the fruit is pulled
 * magnetically toward its slot; landing squashes fruit and basket; a soft haptic tick confirms.
 */
export default function Koszyk() {
  const { width, height } = useWindowDimensions();
  const l = useMemo(() => layoutFor(width, height), [width, height]);
  const home = useMemo(() => homes(width, height, l), [width, height, l]);
  const items = useSharedValue<Item[]>(
    home.map((p) => ({ x: p.x, y: p.y, vx: 0, vy: 0, hx: p.x, hy: p.y, inB: false, sq: 0, sqv: 0, rot: 0 })),
  );
  const held = useSharedValue(-1);
  const finger = useSharedValue({ x: 0, y: 0 });
  const basketSq = useSharedValue({ v: 0, vel: 0 });
  const glow = useSharedValue(0);
  const { spawn, picture: stars } = useParticles(RAINBOW, width, height);

  const celebrate = () => {
    'worklet';
    const list: Particle[] = [];
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (hash01(i * 3.1) - 0.5) * 2.2;
      const sp = 300 + hash01(i * 7.7) * 380;
      list.push({
        x: l.bx,
        y: l.by - l.bh * 0.5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        rot: 0,
        vr: (hash01(i) - 0.5) * 6,
        size: 10 + hash01(i * 2.3) * 8,
        age: 0,
        ttl: 1.6,
        color: i,
        shape: Shape.Star,
        g: 500,
        drag: 0.8,
      });
    }
    spawn(list);
  };

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.033, (info.timeSincePreviousFrame ?? 16) / 1000);
    const list = items.get();
    let near = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      let tx: number;
      let ty: number;
      if (i === held.get()) {
        // magnetic pull: the closer to the basket, the more the fruit leans to its slot
        const s = slot(i, l);
        const d = Math.hypot(finger.get().x - s.x, finger.get().y - s.y);
        const m = Math.max(0, 1 - d / l.magnet);
        near = Math.max(near, m);
        const pull = m * m * 0.6;
        tx = finger.get().x + (s.x - finger.get().x) * pull;
        ty = finger.get().y - l.size * 0.15 + (s.y - finger.get().y) * pull;
        // stiff spring while held: tracks the finger, but with a little weight
        it.vx += ((tx - it.x) * 900 - it.vx * 48) * dt;
        it.vy += ((ty - it.y) * 900 - it.vy * 48) * dt;
      } else {
        const s = it.inB ? slot(i, l) : { x: it.hx, y: it.hy };
        tx = s.x;
        ty = s.y;
        // k = 170, ζ ≈ 0.75: one small overshoot (≈ 3 %), BRAND.md-calm
        it.vx += ((tx - it.x) * 170 - it.vx * 19.5) * dt;
        it.vy += ((ty - it.y) * 170 - it.vy * 19.5) * dt;
      }
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.sqv += (-it.sq * 260 - it.sqv * 14) * dt;
      it.sq += it.sqv * dt;
      it.rot += ((Math.max(-0.35, Math.min(0.35, it.vx / 2600)) - it.rot) * 10) * dt;
    }
    items.set(list.slice());
    glow.set(glow.get() + ((near - glow.get()) * Math.min(1, dt * 10)));
    const b = basketSq.get();
    const bv = b.vel + (-b.v * 300 - b.vel * 16) * dt;
    basketSq.set({ v: b.v + bv * dt, vel: bv });
  });

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      finger.set({ x: e.x, y: e.y });
      const list = items.get();
      let best = -1;
      let bestD = l.size * 0.75;
      for (let i = list.length - 1; i >= 0; i--) {
        const d = Math.hypot(list[i].x - e.x, list[i].y - e.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best >= 0) {
        held.set(best);
        list[best].inB = false;
        list[best].sqv = -6; // pick-up stretch
        items.set(list.slice());
        scheduleOnRN(softTap);
        return;
      }
      // tap on the basket when it is full: everything hops back out
      const inBasket = Math.abs(e.x - l.bx) < l.bw / 2 && Math.abs(e.y - l.by) < l.bh;
      if (inBasket && list.every((it) => it.inB)) {
        for (let i = 0; i < list.length; i++) {
          list[i].inB = false;
          list[i].vy = -900 - i * 80;
          list[i].sqv = -8;
        }
        items.set(list.slice());
        basketSq.set({ v: 0, vel: 4 });
        scheduleOnRN(lightThump);
      }
    },
    onUpdate: (e) => {
      finger.set({ x: e.x, y: e.y });
    },
    onFinalize: () => {
      const i = held.get();
      held.set(-1);
      if (i < 0) return;
      const list = items.get();
      const s = slot(i, l);
      const d = Math.hypot(finger.get().x - s.x, finger.get().y - s.y);
      if (d < l.magnet) {
        list[i].inB = true;
        list[i].sqv = 9; // landing squash
        basketSq.set({ v: 0, vel: 3 });
        scheduleOnRN(tick);
        if (list.every((it) => it.inB)) celebrate();
      } else {
        list[i].sqv = 5;
      }
      items.set(list.slice());
    },
  });

  // demo autopilot: three fruits glide into the basket
  useDemoFrame((t) => {
    'worklet';
    if (t < 0.5) return;
    const k = Math.floor((t - 0.5) / 1.4);
    if (k > 2) return;
    const local = t - 0.5 - k * 1.4;
    const it = items.get()[k];
    const s = slot(k, l);
    if (local < 0.9) {
      held.set(k);
      const p = local / 0.9;
      const e = p * p * (3 - 2 * p);
      finger.set({ x: it.hx + (s.x - it.hx) * e, y: it.hy + (s.y - it.hy) * e });
    } else if (held.get() === k) {
      held.set(-1);
      const list = items.get();
      list[k].inB = true;
      list[k].sqv = 9;
      items.set(list.slice());
      basketSq.set({ v: 0, vel: 3 });
    }
  });

  return (
    <ScreenFrame background={accents.leaf.tint}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Basket l={l} sq={basketSq} glow={glow} part="back" />
          {FRUITS.map((f, i) => (
            <Fruit key={f} id={f} i={i} items={items} size={l.size} pass="in" />
          ))}
          <Basket l={l} sq={basketSq} glow={glow} part="front" />
          {FRUITS.map((f, i) => (
            <Fruit key={f} id={f} i={i} items={items} size={l.size} pass="out" />
          ))}
          <Picture picture={stars} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}

function Fruit({
  id,
  i,
  items,
  size,
  pass,
}: {
  id: ArtId;
  i: number;
  items: SharedValue<Item[]>;
  size: number;
  pass: 'in' | 'out';
}) {
  const svg = art(id);
  const transform = useDerivedValue(() => {
    const it = items.get()[i];
    const speed = Math.hypot(it.vx, it.vy);
    const stretch = Math.min(0.18, speed / 9000);
    const s = it.inB ? 0.78 : 1;
    return [
      { translateX: it.x },
      { translateY: it.y },
      { rotate: it.rot },
      { scaleX: s * (1 + it.sq * 0.08 - stretch * 0.5) },
      { scaleY: s * (1 - it.sq * 0.08 + stretch) },
      { translateX: -size / 2 },
      { translateY: -size / 2 },
    ];
  });
  const opacity = useDerivedValue(() => (items.get()[i].inB === (pass === 'in') ? 1 : 0));
  return (
    <Group transform={transform} opacity={opacity}>
      <ImageSVG svg={svg} x={0} y={0} width={size} height={size} />
    </Group>
  );
}

function Basket({
  l,
  sq,
  glow,
  part,
}: {
  l: Layout;
  sq: SharedValue<{ v: number; vel: number }>;
  glow: SharedValue<number>;
  part: 'back' | 'front';
}) {
  const { bx, by, bw, bh } = l;
  const body = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(bx - bw / 2, by - bh * 0.35);
    p.lineTo(bx + bw / 2, by - bh * 0.35);
    p.cubicTo(bx + bw * 0.46, by + bh * 0.3, bx + bw * 0.4, by + bh * 0.62, bx + bw * 0.3, by + bh * 0.62);
    p.lineTo(bx - bw * 0.3, by + bh * 0.62);
    p.cubicTo(bx - bw * 0.4, by + bh * 0.62, bx - bw * 0.46, by + bh * 0.3, bx - bw / 2, by - bh * 0.35);
    p.close();
    return p.build();
  }, [bx, by, bw, bh]);
  const weave = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    for (let k = 1; k < 4; k++) {
      const y = by - bh * 0.35 + (k * bh * 0.97) / 4;
      p.moveTo(bx - bw * 0.46, y);
      p.lineTo(bx + bw * 0.46, y);
    }
    return p.build();
  }, [bx, by, bw, bh]);
  const transform = useDerivedValue(() => [
    { translateX: bx },
    { translateY: by + bh * 0.62 },
    { scaleX: 1 + sq.get().v * 0.05 },
    { scaleY: 1 - sq.get().v * 0.06 },
    { translateX: -bx },
    { translateY: -(by + bh * 0.62) },
  ]);
  const glowOpacity = useDerivedValue(() => glow.get() * 0.55);
  const rim = Skia.XYWHRect(bx - bw / 2, by - bh * 0.35 - bh * 0.22, bw, bh * 0.44);
  if (part === 'back') {
    return (
      <Group transform={transform}>
        <Oval
          rect={Skia.XYWHRect(bx - bw * 0.62, by - bh * 0.85, bw * 1.24, bh * 1.6)}
          color={accents.sun.soft}
          opacity={glowOpacity}
        />
        <Oval rect={rim} color="#C98A55" />
        <Oval rect={rim} color={ink.DEFAULT} style="stroke" strokeWidth={4} />
      </Group>
    );
  }
  return (
    <Group transform={transform}>
      <Path path={body}>
        <LinearGradient start={vec(bx, by - bh * 0.35)} end={vec(bx, by + bh * 0.62)} colors={['#E3A86F', '#C98A55']} />
      </Path>
      <Path path={weave} style="stroke" strokeWidth={3} color="#A86F3F" strokeCap="round" />
      <Path path={body} style="stroke" strokeWidth={4} color={ink.DEFAULT} strokeJoin="round" />
    </Group>
  );
}
