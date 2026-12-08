import { Blur, Canvas, Fill, Group, Path, Shader, Skia, type SkPath } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { starPath } from '@/lib/shapes';
import { accents, MOTION } from '@/theme/tokens';

/**
 * SkSL fragment shader, written for this app. Runs per pixel on the GPU.
 * - night gradient in ink tones (never pure black, BRAND.md);
 * - a star field from a hashed grid: each cell has one star with its own slow twinkle (period ≥ 6 s,
 *   brightness only ±25 %: twinkling, not flashing);
 * - an aurora: two soft bands whose height follows layered sines, tinted leaf-soft → plum-soft.
 */
const SKY = Skia.RuntimeEffect.Make(`
uniform float2 res;
uniform float time;

float hash(float2 p) {
  p = fract(p * float2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

half3 starLayer(float2 px, float cell, float seed) {
  float2 id = floor(px / cell);
  float2 f = fract(px / cell) - 0.5;
  float h = hash(id + seed);
  if (h > 0.55) return half3(0.0);
  float2 off = float2(hash(id + seed + 1.7), hash(id + seed + 9.1)) - 0.5;
  float d = length(f - off * 0.7);
  float size = mix(0.035, 0.09, hash(id + seed + 4.4));
  float tw = 0.75 + 0.25 * sin(time * mix(0.6, 1.0, h) + h * 40.0);
  float core = smoothstep(size, 0.0, d);
  float halo = smoothstep(size * 4.0, 0.0, d) * 0.25;
  return half3(1.0, 0.96, 0.84) * (core + halo) * tw;
}

half4 main(float2 p) {
  float2 uv = p / res;
  half3 top = half3(0.18, 0.165, 0.227);
  half3 bottom = half3(0.294, 0.267, 0.325);
  half3 col = mix(top, bottom, uv.y);

  // aurora
  float x = uv.x * 3.0;
  float c1 = 0.28 + 0.06 * sin(x * 1.3 + time * 0.12) + 0.03 * sin(x * 3.1 - time * 0.2);
  float c2 = 0.38 + 0.05 * sin(x * 1.7 - time * 0.1 + 2.0) + 0.02 * sin(x * 4.3 + time * 0.17);
  float b1 = exp(-pow((uv.y - c1) / 0.07, 2.0)) * (0.55 + 0.45 * sin(x * 2.0 + time * 0.15));
  float b2 = exp(-pow((uv.y - c2) / 0.05, 2.0)) * (0.5 + 0.5 * sin(x * 2.6 - time * 0.13 + 1.0));
  half3 leaf = half3(0.682, 0.867, 0.71);
  half3 plum = half3(0.824, 0.741, 0.91);
  col += leaf * b1 * 0.38 + plum * b2 * 0.32;

  // stars, two sizes; fewer near the hills
  float fade = smoothstep(0.85, 0.55, uv.y);
  col += starLayer(p, 46.0, 0.0) * fade;
  col += starLayer(p + 13.0, 23.0, 7.0) * 0.55 * fade;
  return half4(col, 1.0);
}
`)!;

type Lit = { id: number; x: number; y: number };

/**
 * 7. Night sky shader with twinkling stars and a gentle aurora. Tap to light your own star;
 * each new star is joined to the previous one with a line that draws itself — a constellation.
 */
export default function Niebo() {
  const { width: W, height: H } = useWindowDimensions();
  const time = useSharedValue(0);
  const [lit, setLit] = useState<Lit[]>([]);

  useEffect(() => {
    time.set(withRepeat(withTiming(600, { duration: 600_000, easing: Easing.linear }), -1, false));
  }, [time]);

  const uniforms = useDerivedValue(() => ({ res: [W, H], time: time.get() }));
  const hills = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(0, H * 0.86);
    p.cubicTo(W * 0.3, H * 0.78, W * 0.6, H * 0.84, W, H * 0.8);
    p.lineTo(W, H);
    p.lineTo(0, H);
    p.close();
    return p.build();
  }, [W, H]);

  const add = (x: number, y: number) => {
    setLit((l) => [...l.slice(-15), { id: Date.now(), x, y }]);
    softTap();
  };
  const tap = useTapGesture({
    onActivate: (e) => {
      scheduleOnRN(add, e.x, e.y);
    },
  });

  // demo autopilot: light a small constellation
  useDemoBeats([0.4, 0.9, 1.4, 1.9, 2.4], (i) => {
    'worklet';
    const pts = [
      [0.25, 0.32],
      [0.42, 0.22],
      [0.6, 0.36],
      [0.78, 0.26],
      [0.7, 0.52],
    ];
    scheduleOnRN(add, pts[i][0] * W, pts[i][1] * H);
  });

  return (
    <ScreenFrame background="#2E2A3A">
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }}>
          <Fill>
            <Shader source={SKY} uniforms={uniforms} />
          </Fill>
          {lit.map((s, i) => (i > 0 ? <Line key={`l${s.id}`} a={lit[i - 1]} b={s} /> : null))}
          {lit.map((s) => (
            <LitStar key={s.id} x={s.x} y={s.y} size={Math.min(W, H) * 0.06} />
          ))}
          <Path path={hills} color="#3A3545" />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}

function Line({ a, b }: { a: Lit; b: Lit }) {
  const path = useMemo<SkPath>(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(a.x, a.y);
    p.lineTo(b.x, b.y);
    return p.build();
  }, [a.x, a.y, b.x, b.y]);
  const end = useSharedValue(0);
  useEffect(() => {
    end.set(withDelay(150, withTiming(1, { duration: MOTION.slow, easing: MOTION.easing })));
  }, [end]);
  return (
    <Path path={path} style="stroke" strokeWidth={2.5} strokeCap="round" color={accents.sun.soft} opacity={0.55} start={0} end={end} />
  );
}

function LitStar({ x, y, size }: { x: number; y: number; size: number }) {
  const star = useMemo(() => starPath(0, 0, size, size * 0.48), [size]);
  const grow = useSharedValue(0);
  const breathe = useSharedValue(1);
  useEffect(() => {
    grow.set(withSpring(1, MOTION.spring));
    breathe.set(withDelay(
      600,
      withRepeat(withSequence(withTiming(0.82, { duration: 2600 }), withTiming(1, { duration: 2600 })), -1),
    ));
  }, [grow, breathe]);
  const transform = useDerivedValue(() => [{ translateX: x }, { translateY: y }, { scale: grow.get() }]);
  const glowOpacity = useDerivedValue(() => 0.65 * breathe.get());
  return (
    <Group transform={transform}>
      <Group opacity={glowOpacity}>
        <Path path={star} color={accents.sun.DEFAULT} transform={[{ scale: 1.5 }]}>
          <Blur blur={size * 0.4} />
        </Path>
      </Group>
      <Path path={star} color={accents.sun.DEFAULT} />
      <Path path={star} color={accents.sun.soft} transform={[{ scale: 0.5 }]} />
    </Group>
  );
}
