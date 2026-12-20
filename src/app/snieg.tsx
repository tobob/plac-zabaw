import { Atlas, Canvas, Circle, Fill, Group, ImageSVG, LinearGradient, Path, rect, useRSXformBuffer, usePathValue, useTexture, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { makeMutable, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';

import { art } from '@/art/svg';
import { ScreenFrame } from '@/components/screen-frame';
import { night } from '@/theme/tokens';

const N = 160;
const COLS = 48;
/** Gentle rolling hill under the snow, in px below `ground`. */
const hill = (u: number) => 10 * Math.sin(u * 5.1 + 0.6) + 6 * Math.sin(u * 11.3 + 2);
const rnd = (n: number) => {
  'worklet';
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
};

/** Snow that settles: soft flakes drift down, the hill grows a smooth white blanket where they land. Drag to blow the wind. */
export default function Snieg() {
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const ground = H * 0.82;
  const tex = useTexture(
    <Group>
      <Circle cx={8} cy={8} r={7} color="rgba(255,255,255,0.95)" />
    </Group>,
    { width: 16, height: 16 },
  );
  const sprites = useMemo(() => Array.from({ length: N }, () => rect(0, 0, 16, 16)), []);
  const wind = useSharedValue(0);
  const st = useMemo(
    () =>
      makeMutable({
        x: Float32Array.from({ length: N }, (_, i) => rnd(i) * W),
        y: Float32Array.from({ length: N }, (_, i) => rnd(i + 99) * H * 0.8),
        heights: Float32Array.from({ length: COLS }, () => 4),
        gy: Float32Array.from({ length: COLS }, (_, c) => ground + hill(c / (COLS - 1))),
        t: 0,
      }),
    [W, H, ground],
  );
  useFrameCallback((fr) => {
    'worklet';
    if (reduce) return;
    const dt = Math.min(0.05, (fr.timeSincePreviousFrame ?? 16) / 1000);
    const s = st.get();
    s.t += dt;
    const wv = wind.get();
    wind.set(wv * Math.pow(0.35, dt));
    for (let i = 0; i < N; i++) {
      const sz = 0.5 + rnd(i * 5) * 0.8;
      s.y[i] += (16 + 24 * sz) * dt;
      s.x[i] += (Math.sin(s.t * 0.6 + i) * 10 + wv * 0.9) * dt;
      if (s.x[i] > W + 20) s.x[i] = -10;
      if (s.x[i] < -20) s.x[i] = W + 10;
      const c = Math.max(0, Math.min(COLS - 1, Math.floor((s.x[i] / W) * COLS)));
      if (s.y[i] >= s.gy[c] - s.heights[c]) {
        s.heights[c] = Math.min(60, s.heights[c] + 0.35 * sz);
        s.y[i] = -10 - rnd(i + s.t) * 60;
        s.x[i] = rnd(i * 3 + s.t) * W;
      }
    }
    const hs = s.heights;
    for (let c = 0; c < COLS; c++) {
      const a = hs[Math.max(0, c - 1)];
      const b = hs[Math.min(COLS - 1, c + 1)];
      hs[c] += 0.9 * ((a + b) / 2 - hs[c]) * dt;
    }
    st.set(s);
  }, true);
  const xf = useRSXformBuffer(N, (v, i) => {
    'worklet';
    const s = st.get();
    const sc = 0.28 + 0.55 * rnd(i * 5);
    v.set(sc, 0, s.x[i] - 8 * sc, s.y[i] - 8 * sc);
  });
  const pile = usePathValue((b) => {
    'worklet';
    const hs = st.get().heights;
    b.moveTo(0, H);
    for (let c = 0; c < COLS; c++) b.lineTo((c / (COLS - 1)) * W, st.get().gy[c] - hs[c]);
    b.lineTo(W, H);
    b.close();
  });
  const pan = usePanGesture({
    minDistance: 0,
    onUpdate: (e) => {
      wind.set(Math.max(-260, Math.min(260, e.velocityX * 0.25)));
    },
  });
  return (
    <ScreenFrame background={night.top}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }} opaque>
          <Fill>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={['#2e3a5f', '#5b6e9c', '#c6d4ee']} />
          </Fill>
          <Circle cx={W * 0.78} cy={H * 0.2} r={Math.min(W, H) * 0.07} color="#fff8e0" />
          <ImageSVG svg={art('tree')} x={W * 0.52} y={ground - W * 0.5 + 6} width={W * 0.5} height={W * 0.5} />
          <ImageSVG svg={art('hedgehog')} x={W * 0.14} y={ground - W * 0.2 + 16} width={W * 0.24} height={W * 0.24} />
          <Path path={pile} color="#7f8fb4" />
          <Group transform={[{ translateY: -3 }]}>
            <Path path={pile} color="#f6f9ff" />
          </Group>
          <Atlas image={tex} sprites={sprites} transforms={xf} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
