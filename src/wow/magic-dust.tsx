import { Atlas, Canvas, Circle, Group, RadialGradient, rect, useColorBuffer, useRSXformBuffer, useTexture, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { makeMutable, useFrameCallback, useReducedMotion, type SharedValue } from 'react-native-reanimated';

const N = 96;
const rnd = (n: number) => {
  'worklet';
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
};

/** Warm star dust that spawns along `finger` and drifts down while fading (96-sprite ring buffer, one Atlas draw call). */
export function MagicDust({ w, h, finger }: { w: number; h: number; finger: SharedValue<{ x: number; y: number; on: number }> }) {
  const reduce = useReducedMotion();
  const tex = useTexture(
    <Group>
      <Circle cx={16} cy={16} r={15}>
        <RadialGradient c={vec(16, 16)} r={15} colors={['rgba(255,255,255,0.9)', 'rgba(255,255,255,0)']} />
      </Circle>
      <Circle cx={16} cy={16} r={3} color="#fff" />
    </Group>,
    { width: 32, height: 32 },
  );
  const sprites = useMemo(() => Array.from({ length: N }, () => rect(0, 0, 32, 32)), []);
  const st = useMemo(
    () => makeMutable({ x: new Float32Array(N), y: new Float32Array(N), vy: new Float32Array(N), life: new Float32Array(N), seed: new Float32Array(N), head: 0, lx: 0, ly: 0 }),
    [],
  );
  useFrameCallback((fr) => {
    'worklet';
    const dt = Math.min(0.05, (fr.timeSincePreviousFrame ?? 16) / 1000);
    const s = st.get();
    const f = finger.get();
    if (f.on && !reduce) {
      const moved = Math.hypot(f.x - s.lx, f.y - s.ly);
      if (moved > 6) {
        for (let k = 0; k < 2; k++) {
          const i = s.head;
          s.head = (s.head + 1) % N;
          s.x[i] = f.x + (rnd(i + s.seed[i] + k) - 0.5) * 16;
          s.y[i] = f.y + (rnd(i * 3 + k) - 0.5) * 16;
          s.vy[i] = 8 + rnd(i * 7) * 18;
          s.life[i] = 1;
          s.seed[i] = rnd(i * 11 + f.x);
        }
        s.lx = f.x;
        s.ly = f.y;
      }
    }
    for (let i = 0; i < N; i++) {
      if (s.life[i] <= 0) continue;
      s.life[i] -= dt / 1.8;
      s.y[i] += s.vy[i] * dt;
      s.x[i] += Math.sin(s.life[i] * 6 + s.seed[i] * 6.28) * 10 * dt;
    }
    st.set(s);
  }, true);
  const xf = useRSXformBuffer(N, (v, i) => {
    'worklet';
    const s = st.get();
    const k = Math.max(0, s.life[i]);
    const sc = (0.15 + 0.55 * k) * (0.8 + 0.4 * s.seed[i]) * 1.6;
    v.set(sc, 0, s.x[i] - 16 * sc, s.y[i] - 16 * sc);
  });
  const cols = useColorBuffer(N, (c, i) => {
    'worklet';
    const s = st.get();
    const k = Math.max(0, s.life[i]);
    c[0] = 1;
    c[1] = 0.82 + 0.15 * s.seed[i];
    c[2] = 0.55 + 0.4 * s.seed[i];
    c[3] = Math.min(1, k * 3) * Math.min(1, k * 1.4);
  });
  return (
    <Canvas style={{ position: 'absolute', width: w, height: h }} pointerEvents="none">
      <Atlas image={tex} sprites={sprites} transforms={xf} colors={cols} colorBlendMode="modulate" blendMode="plus" />
    </Canvas>
  );
}
