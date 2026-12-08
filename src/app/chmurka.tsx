import {
  BackdropBlur,
  BlendMode,
  Blur,
  BlurStyle,
  Canvas,
  Circle,
  createPicture,
  Fill,
  Group,
  PaintStyle,
  Path,
  PathOp,
  Picture,
  Shader,
  Skia,
  TileMode,
  type SkCanvas,
  type SkPath,
  type Transforms3d,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, type DerivedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CloudBackdrop } from '@/components/cloud-backdrop';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { tick } from '@/feedback/haptics';
import { LIGHT_SHAFTS } from '@/fx/cloud-shaders';
import { rgb01 } from '@/lib/color';
import { hash01 } from '@/lib/shapes';
import { accents, cream, type Accent } from '@/theme/tokens';

const TAU = Math.PI * 2;
const MOTES = 38;

/** A touch leaves a glow ripple and a little cloud puff; both live ~2.4 s and only ever ease out. */
type Touch = { x: number; y: number; age: number; hue: number };

const PALETTE = {
  base: cream[50],
  a: accents.sky.soft,
  b: accents.rose.soft,
  c: accents.plum.soft,
  d: accents.sun.soft,
};
const HUES: Accent[] = ['sky', 'rose', 'plum', 'sun', 'leaf', 'peach'];

/** Union of circles → one clean outline (so strokes and blurs have no inner seams). */
function cloudShape(cx: number, cy: number, w: number): SkPath {
  const bumps: [number, number, number][] = [
    [-0.32, 0.08, 0.2],
    [-0.12, -0.08, 0.26],
    [0.14, -0.12, 0.3],
    [0.36, 0.04, 0.2],
    [0.0, 0.12, 0.24],
    [-0.42, 0.16, 0.13],
    [0.46, 0.16, 0.13],
  ];
  let out: SkPath | null = null;
  for (const [dx, dy, r] of bumps) {
    const c = Skia.PathBuilder.Make().addCircle(cx + dx * w, cy + dy * w, r * w).build();
    out = out ? (Skia.Path.MakeFromOp(out, c, PathOp.Union) ?? out) : c;
  }
  const base = Skia.PathBuilder.Make()
    .addRRect(Skia.RRectXY(Skia.XYWHRect(cx - 0.44 * w, cy + 0.02 * w, 0.88 * w, 0.27 * w), 0.135 * w, 0.135 * w))
    .build();
  return Skia.Path.MakeFromOp(out!, base, PathOp.Union) ?? out!;
}

/**
 * 0. "W chmurce" — design lab for the target feel of the new apps: like touching a cloud, being inside one.
 * Layers (back → front): pastel fBm sky shader with breathing glows · additive light shafts (shader) ·
 * two soft drifting cloud banks (one blur each) · a frosted cloud pane (BackdropBlur) · floating light
 * motes · touch glow ripples + cloud puffs. All periods 4–9 s, only heavily damped motion, very light haptic.
 */
export default function Chmurka() {
  const { width: W, height: H } = useWindowDimensions();
  const u = Math.min(W, H);
  const time = useSharedValue(0);
  const touches = useSharedValue<Touch[]>([]);
  const finger = useSharedValue({ x: W / 2, y: H / 2, tx: W / 2, ty: H / 2, on: 0, level: 0 });
  const lastHaptic = useSharedValue(0);
  const hueN = useSharedValue(0);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    time.set(time.get() + dt);
    const list = touches.get();
    if (list.length > 0) {
      const next: Touch[] = [];
      for (const t of list) {
        t.age += dt;
        if (t.age < 2.6) next.push(t);
      }
      touches.set(next);
    }
    // the finger glow follows with heavy damping (time constant ≈ 0.35 s) and fades in/out over ~0.8 s
    const f = finger.get();
    const k = 1 - Math.exp(-dt * 3);
    const lk = 1 - Math.exp(-dt * (f.on ? 2.5 : 1.4));
    finger.set({ ...f, x: f.x + (f.tx - f.x) * k, y: f.y + (f.ty - f.y) * k, level: f.level + (f.on - f.level) * lk });
  });

  const touchAt = (x: number, y: number, begin: boolean) => {
    'worklet';
    const f = finger.get();
    finger.set(begin ? { ...f, x, y, tx: x, ty: y, on: 1 } : { ...f, tx: x, ty: y, on: 1 });
    const list = touches.get();
    const last = list.length > 0 ? list[list.length - 1] : null;
    // while dragging, leave a new puff only every ~70 px so the screen never gets busy
    if (begin || !last || Math.hypot(last.x - x, last.y - y) > 70) {
      hueN.set(hueN.get() + 1);
      touches.set([...list.slice(-11), { x, y, age: 0, hue: hueN.get() % HUES.length }]);
      const now = time.get();
      if (now - lastHaptic.get() > 0.45) {
        lastHaptic.set(now);
        scheduleOnRN(tick);
      }
    }
  };
  const release = () => {
    'worklet';
    finger.set({ ...finger.get(), on: 0 });
  };

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      touchAt(e.x, e.y, true);
    },
    onUpdate: (e) => {
      touchAt(e.x, e.y, false);
    },
    onFinalize: () => {
      release();
    },
  });

  // Demo autopilot (Simulator screenshots/recordings): a few calm touches and one slow stroke.
  useDemoFrame((t) => {
    'worklet';
    const beats: [number, number, number][] = [
      [0.8, 0.3, 0.42],
      [2.6, 0.7, 0.6],
      [4.4, 0.45, 0.75],
    ];
    for (const [at, fx, fy] of beats) {
      if (t >= at && t < at + 0.017) touchAt(fx * W, fy * H, true);
      if (t >= at + 0.15 && t < at + 0.167) release();
    }
    if (t > 6 && t < 9) {
      const p = (t - 6) / 3;
      touchAt(W * (0.2 + 0.6 * p), H * (0.5 + 0.12 * Math.sin(p * Math.PI * 2)), t < 6.017);
    }
    if (t >= 9 && t < 9.017) release();
  });

  const shaftUniforms = useDerivedValue(() => ({ res: [W, H], time: time.get(), warm: rgb01(accents.sun.soft) }));

  // drifting cloud banks: slow horizontal drift + 6 s / 8 s breathing
  const bankA = useDerivedValue<Transforms3d>(() => {
    const t = time.get();
    const s = 1 + 0.035 * Math.sin((t * TAU) / 6);
    return [{ translateX: Math.sin(t * 0.05) * u * 0.08 + W * 0.3 }, { translateY: H * 0.2 }, { scale: s }];
  });
  const bankB = useDerivedValue<Transforms3d>(() => {
    const t = time.get();
    const s = 1 + 0.04 * Math.sin((t * TAU) / 8 + 1);
    return [{ translateX: W * 0.72 + Math.cos(t * 0.04) * u * 0.1 }, { translateY: H * 0.86 }, { scale: s }];
  });

  const pane = useMemo(() => cloudShape(0, 0, Math.min(u * 0.8, 460)), [u]);
  const paneClip = useDerivedValue(() => {
    const t = time.get();
    const sc = 1 + 0.025 * Math.sin((t * TAU) / 7);
    const m = Skia.Matrix()
      .translate(W / 2, H * 0.55 + Math.sin((t * TAU) / 9) * 8)
      .scale(sc, sc);
    return Skia.PathBuilder.MakeFromPath(pane).transform(m).build();
  });

  const motes = useDerivedValue(() => {
    const t = time.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        paint.setBlendMode(BlendMode.Plus);
        paint.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 3, true));
        const warm = Skia.Color(accents.sun.soft);
        const white = Skia.Color('#FFFFFF');
        for (let i = 0; i < MOTES; i++) {
          const speed = 6 + hash01(i * 1.7) * 10; // px per second, very slow
          const span = H + 60;
          const y = ((hash01(i * 3.1) * span - t * speed) % span + span) % span - 30;
          const x = hash01(i * 5.3) * W + Math.sin(t * (0.15 + hash01(i) * 0.15) + i) * 18;
          const r = 1.6 + hash01(i * 7.7) * 3.2;
          const glowA = 0.18 + 0.14 * Math.sin((t * TAU) / (4 + hash01(i * 2.2) * 4) + i);
          paint.setColor(i % 3 === 0 ? warm : white);
          paint.setAlphaf(glowA);
          canvas.drawCircle(x, y, r * 2.2, paint);
          paint.setAlphaf(glowA + 0.25);
          canvas.drawCircle(x, y, r * 0.8, paint);
        }
      },
      { width: W, height: H },
    );
  });

  const touchPic = useDerivedValue(() => {
    const list = touches.get();
    const f = finger.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const ring = Skia.Paint();
        ring.setAntiAlias(true);
        ring.setStyle(PaintStyle.Stroke);
        ring.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 10, true));
        const puff = Skia.Paint();
        puff.setAntiAlias(true);
        puff.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 14, true));
        puff.setColor(Skia.Color('#FFFFFF'));
        const light = Skia.Paint();
        light.setAntiAlias(true);
        light.setBlendMode(BlendMode.Plus);
        // finger glow: a warm, soft light under the finger
        if (f.level > 0.01) {
          light.setShader(
            Skia.Shader.MakeRadialGradient(
              { x: f.x, y: f.y },
              u * 0.28,
              [Skia.Color('rgba(254,246,216,0.55)'), Skia.Color('rgba(254,246,216,0)')],
              null,
              TileMode.Clamp,
            ),
          );
          light.setAlphaf(f.level);
          canvas.drawCircle(f.x, f.y, u * 0.28, light);
        }
        for (const t of list) {
          const p = t.age / 2.6;
          const e = 1 - Math.pow(1 - p, 3); // ease-out cubic: fast start, very slow settle
          const fade = Math.pow(1 - p, 1.6);
          const c = rgb01(HUE_HEX[t.hue]);
          ring.setColor(new Float32Array([c[0], c[1], c[2], 0.55 * fade]));
          ring.setStrokeWidth(18 * (1 - p * 0.6));
          canvas.drawCircle(t.x, t.y, u * (0.05 + e * 0.32), ring);
          // cloud puff: five soft white blobs that swell and drift upward
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * TAU + t.hue;
            const d = u * (0.02 + e * 0.07);
            puff.setAlphaf(0.6 * fade);
            canvas.drawCircle(
              t.x + Math.cos(a) * d,
              t.y + Math.sin(a) * d * 0.6 - e * u * 0.08,
              u * (0.03 + e * 0.05) * (0.8 + 0.4 * hash01(k + t.hue)),
              puff,
            );
          }
        }
      },
      { width: W, height: H },
    );
  });

  return (
    <ScreenFrame background={cream[50]}>
      <CloudBackdrop palette={PALETTE} strength={0.62} />
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Fill blendMode="screen">
            <Shader source={LIGHT_SHAFTS} uniforms={shaftUniforms} />
          </Fill>
          <CloudBank transform={bankA} u={u} opacity={0.75} />
          <CloudBank transform={bankB} u={u * 1.3} opacity={0.65} />
          <BackdropBlur blur={18} clip={paneClip}>
            <Path path={paneClip} color="rgba(255,255,255,0.28)" />
          </BackdropBlur>
          <Path path={paneClip} style="stroke" strokeWidth={1.5} color="rgba(255,255,255,0.85)" />
          <Group blendMode="plus">
            <PaneGlow time={time} clip={paneClip} />
          </Group>
          <Picture picture={motes} />
          <Picture picture={touchPic} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}

const HUE_HEX = HUES.map((h) => accents[h].soft);

function CloudBank({ transform, u, opacity }: { transform: DerivedValue<Transforms3d>; u: number; opacity: number }) {
  return (
    <Group transform={transform} opacity={opacity}>
      <Blur blur={u * 0.05} />
      <Circle cx={-u * 0.3} cy={0} r={u * 0.2} color="#FFFFFF" />
      <Circle cx={-u * 0.05} cy={-u * 0.08} r={u * 0.26} color="#FFFFFF" />
      <Circle cx={u * 0.25} cy={-u * 0.02} r={u * 0.22} color="#FFFFFF" />
      <Circle cx={u * 0.45} cy={u * 0.05} r={u * 0.15} color="#FFFFFF" />
    </Group>
  );
}

/** A faint inner light that breathes inside the frosted pane (6 s). */
function PaneGlow({ time, clip }: { time: SharedValue<number>; clip: SharedValue<SkPath> }) {
  const opacity = useDerivedValue(() => 0.1 + 0.08 * Math.sin((time.get() * TAU) / 6));
  return (
    <Group clip={clip} opacity={opacity}>
      <Fill color={accents.sun.tint} />
    </Group>
  );
}
