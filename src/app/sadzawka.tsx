import {
  Canvas,
  createPicture,
  Fill,
  Group,
  ImageSVG,
  LinearGradient,
  Picture,
  PaintStyle,
  Shader,
  Skia,
  vec,
  type SkCanvas,
} from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART } from '@/art/pastelki';
import { art } from '@/art/svg';
import { bubble, play } from '@/audio/kit';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { hash01 } from '@/lib/shapes';
import { accents } from '@/theme/tokens';
import { CAUSTICS } from '@/wow/sksl';
import { useSeconds } from '@/wow/use-seconds';

type Fish = { x: number; y: number; vx: number; vy: number; s: number };
type Ripple = { x: number; y: number; age: number };
const FISH_N = 10;
// three colourways of the same Pastelki fish (string-swap its orange before parsing: cheaper than colour-matrix layers)
const recolour = (a: string, b: string, c: string) =>
  Skia.SVG.MakeFromString(ART.fish.replaceAll('#F28C38', a).replaceAll('#D57B31', b).replaceAll('#F7BA88', c))!;
const FISH_SVGS = [art('fish'), recolour('#9B6BC9', '#7E52B3', '#D2BDE8'), recolour('#4A90D9', '#2F6DB3', '#A9CDF1'), recolour('#F6C945', '#C79A1E', '#FBE59E')];

function plip() {
  play(bubble, 360 + Math.random() * 160);
}

/**
 * Pond: soft caustic light net (half resolution), ripples that spread from the finger and a school of ten fish
 * with boids steering (separation, alignment, cohesion) that swims to wherever you touch.
 */
export default function Sadzawka() {
  const { width: W, height: H } = useWindowDimensions();
  const t = useSeconds();
  const fish = useSharedValue<Fish[]>(
    Array.from({ length: FISH_N }, (_, i) => ({
      x: W * (0.2 + hash01(i) * 0.6),
      y: H * (0.25 + hash01(i * 3) * 0.5),
      vx: (hash01(i * 7) - 0.5) * 60,
      vy: (hash01(i * 5) - 0.5) * 30,
      s: 0.8 + hash01(i * 11) * 0.7,
    })),
  );
  const ripples = useSharedValue<Ripple[]>([]);
  const target = useSharedValue({ x: -1, y: -1, until: 0 });
  const clock = useSharedValue(0);
  const lastRipple = useSharedValue(0);

  useEffect(() => warmUp(), []);

  const addRipple = (x: number, y: number, withSound: boolean) => {
    'worklet';
    const r = ripples.get().concat([{ x, y, age: 0 }]);
    ripples.set(r.length > 14 ? r.slice(r.length - 14) : r);
    target.set({ x, y, until: clock.get() + 2.5 });
    if (withSound) scheduleOnRN(plip);
  };

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    clock.set(clock.get() + dt);
    const now = clock.get();
    const list = fish.get();
    const tg = target.get();
    const hasT = tg.until > now;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      let ax = 0;
      let ay = 0;
      let cx = 0;
      let cy = 0;
      let avx = 0;
      let avy = 0;
      let n = 0;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const o = list[j];
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d < 240) {
          cx += o.x;
          cy += o.y;
          avx += o.vx;
          avy += o.vy;
          n++;
          if (d < 120 && d > 0.01) {
            ax -= (dx / d) * (120 - d) * 1.6;
            ay -= (dy / d) * (120 - d) * 1.6;
          }
        }
      }
      if (n > 0) {
        ax += (cx / n - f.x) * 0.25 + (avx / n - f.vx) * 0.6;
        ay += (cy / n - f.y) * 0.25 + (avy / n - f.vy) * 0.6;
      }
      // lazy wandering so the school never freezes
      ax += Math.sin(now * 0.4 + i * 1.7) * 24;
      ay += Math.cos(now * 0.33 + i * 2.3) * 16;
      if (hasT) {
        const dx = tg.x - f.x;
        const dy = tg.y - f.y;
        const d = Math.max(30, Math.hypot(dx, dy));
        ax += (dx / d) * 110;
        ay += (dy / d) * 110;
      }
      // soft walls
      const m = 90;
      if (f.x < m) ax += (m - f.x) * 2;
      if (f.x > W - m) ax -= (f.x - (W - m)) * 2;
      if (f.y < m + 70) ay += (m + 70 - f.y) * 2;
      if (f.y > H - m) ay -= (f.y - (H - m)) * 2;
      f.vx += ax * dt;
      f.vy += ay * dt;
      const sp = Math.hypot(f.vx, f.vy);
      const max = hasT ? 150 : 90;
      if (sp > max) {
        f.vx *= max / sp;
        f.vy *= max / sp;
      } else if (sp < 28) {
        f.vx *= 28 / Math.max(sp, 1);
        f.vy *= 28 / Math.max(sp, 1);
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    fish.set(list.slice());
    const rs = ripples.get();
    if (rs.length) {
      const alive: Ripple[] = [];
      for (const r of rs) {
        r.age += dt;
        if (r.age < 2.2) alive.push(r);
      }
      ripples.set(alive);
    }
  });

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => addRipple(e.x, e.y, true),
    onUpdate: (e) => {
      const now = clock.get();
      target.set({ x: e.x, y: e.y, until: now + 2.5 });
      if (now - lastRipple.get() > 0.22) {
        lastRipple.set(now);
        addRipple(e.x, e.y, false);
      }
    },
  });
  useDemoFrame((tt) => {
    'worklet';
    if (tt > 1.2 && tt < 1.25) addRipple(W * 0.3, H * 0.5, false);
    if (tt > 3.0 && tt < 3.05) addRipple(W * 0.7, H * 0.35, false);
  });

  const rippleLayer = useDerivedValue(() => {
    const rs = ripples.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const p = Skia.Paint();
        p.setAntiAlias(true);
        p.setStyle(PaintStyle.Stroke);
        for (const r of rs) {
          const k = r.age / 2.2;
          for (let ring = 0; ring < 3; ring++) {
            const kk = k - ring * 0.07;
            if (kk <= 0) continue;
            p.setStrokeWidth(5 * (1 - kk));
            p.setColor(Skia.Color(`rgba(255,255,255,${(0.55 * (1 - kk) ** 2).toFixed(3)})`));
            canvas.drawCircle(r.x, r.y, 10 + kk * Math.min(W, H) * 0.32, p);
          }
        }
      },
      { width: W, height: H },
    );
  });
  const causticU = useDerivedValue(() => ({ size: [W / 2, H / 2], t: t.get() }));

  return (
    <ScreenFrame background={accents.sky.DEFAULT}>
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill}>
          <Canvas style={StyleSheet.absoluteFill} opaque>
            <Fill>
              <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={['#79C4E8', '#3F8FD0', '#2A5FA8']} />
            </Fill>
          </Canvas>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: W / 2, height: H / 2, transformOrigin: 'top left', transform: [{ scale: 2 }] }}>
            <Canvas style={{ width: W / 2, height: H / 2 }}>
              <Fill>
                <Shader source={CAUSTICS} uniforms={causticU} />
              </Fill>
            </Canvas>
          </View>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            {Array.from({ length: FISH_N }, (_, i) => (
              <SwimmingFish key={i} i={i} fish={fish} />
            ))}
            <Picture picture={rippleLayer} />
          </Canvas>
        </View>
      </GestureDetector>
    </ScreenFrame>
  );
}

function SwimmingFish({ i, fish }: { i: number; fish: ReturnType<typeof useSharedValue<Fish[]>> }) {
  const size = 78;
  const tr = useDerivedValue(() => {
    const f = fish.get()[i];
    // art faces left; mirror when swimming right, tilt a little toward the climb or dive
    const dir = f.vx > 0 ? -1 : 1;
    const tilt = Math.atan2(f.vy, Math.abs(f.vx) + 20) * 0.5 * (f.vx > 0 ? 1 : -1);
    const wag = Math.sin((f.x + f.y) * 0.04) * 0.06;
    return [{ translateX: f.x }, { translateY: f.y }, { rotate: tilt + wag }, { scaleX: dir * f.s }, { scaleY: f.s }, { translateX: -size / 2 }, { translateY: -size / 2 }];
  });
  return (
    <Group transform={tr}>
      <ImageSVG svg={FISH_SVGS[i % FISH_SVGS.length]} x={0} y={0} width={size} height={size} />
    </Group>
  );
}
