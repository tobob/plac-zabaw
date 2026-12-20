import { Canvas, Circle, Fill, LinearGradient, Path, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { warmKit, chime, noteHz, playVerb, sparkle } from '@/audio/kit';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { DEMO } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { hash01 } from '@/lib/shapes';
import { accents } from '@/theme/tokens';

type Seg = { x0: number; y0: number; x1: number; y1: number; d: number };
const DEPTH = 6;

function buildTree(x: number, base: number, trunk: number, seed: number): Seg[] {
  const out: Seg[] = [];
  let k = 0;
  const rec = (x0: number, y0: number, ang: number, len: number, d: number) => {
    if (d > DEPTH) return;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    out.push({ x0, y0, x1, y1, d });
    const spread = 0.42 + hash01(seed + k++) * 0.25;
    rec(x1, y1, ang - spread, len * (0.72 + hash01(seed + k++) * 0.08), d + 1);
    rec(x1, y1, ang + spread, len * (0.72 + hash01(seed + k++) * 0.08), d + 1);
  };
  rec(x, base, -Math.PI / 2 + (hash01(seed) - 0.5) * 0.12, trunk, 0);
  return out;
}

function growPath(segs: Seg[], p: number, d0: number, d1: number): SkPath {
  'worklet';
  const b = Skia.PathBuilder.Make();
  for (const s of segs) {
    if (s.d < d0 || s.d > d1) continue;
    const g = Math.max(0, Math.min(1, p * (DEPTH + 2) - s.d));
    if (g <= 0) continue;
    b.moveTo(s.x0, s.y0).lineTo(s.x0 + (s.x1 - s.x0) * g, s.y0 + (s.y1 - s.y0) * g);
  }
  return b.build();
}

const BLOOM = [accents.rose.DEFAULT, accents.sun.DEFAULT, accents.plum.soft, accents.peach.soft];

function Tree({ x, base, trunk, seed, color, onBloom }: { x: number; base: number; trunk: number; seed: number; color: string; onBloom: () => void }) {
  const segs = useMemo(() => buildTree(x, base, trunk, seed), [x, base, trunk, seed]);
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: DEMO ? 2500 : 5500, easing: Easing.inOut(Easing.sin) }));
    const id = setTimeout(onBloom, DEMO ? 2000 : 4600);
    return () => clearTimeout(id);
  }, [progress, onBloom]);
  const thick = useDerivedValue(() => growPath(segs, progress.get(), 0, 1));
  const mid = useDerivedValue(() => growPath(segs, progress.get(), 2, 4));
  const twigs = useDerivedValue(() => growPath(segs, progress.get(), 5, DEPTH));
  const bloom = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const g = Math.max(0, Math.min(1, progress.get() * (DEPTH + 2) - (DEPTH + 0.6)));
    if (g <= 0) return b.build();
    for (const s of segs) if (s.d >= DEPTH - 1) b.addCircle(s.x1, s.y1, (s.d === DEPTH ? 6 : 4) * g * (trunk / 120 + 0.6));
    return b.build();
  });
  const k = trunk / 140;
  return (
    <>
      <Path path={thick} style="stroke" strokeWidth={13 * k + 2} strokeCap="round" color="#8b5e3c" />
      <Path path={mid} style="stroke" strokeWidth={6 * k + 1.5} strokeCap="round" color="#9c6b45" />
      <Path path={twigs} style="stroke" strokeWidth={2.4 * k + 0.8} strokeCap="round" color="#a97c50" />
      <Path path={bloom} color={color} opacity={0.92} />
    </>
  );
}

/** Growing trees: tap the meadow and a tree sprouts branch by branch, then blossoms (up to four at once). */
export default function Drzewo() {
  const { width: W, height: H } = useWindowDimensions();
  const base = H * 0.86;
  const trunk = Math.min(H * 0.12, W * 0.16);
  const [trees, setTrees] = useState<{ id: number; x: number; seed: number }[]>(() => (DEMO ? [{ id: 0, x: W * 0.5, seed: 4 }] : []));
  const [counter, setCounter] = useState(DEMO ? 1 : 0);

  useEffect(() => {
    warmUp();
    warmKit();
  }, []);

  const plant = (x: number) => {
    const id = counter;
    setCounter(id + 1);
    setTrees((cur) => [...cur.slice(-3), { id, x: Math.max(trunk * 0.9, Math.min(W - trunk * 0.9, x)), seed: 3 + id * 17 }]);
    softTap();
  };
  const tap = useTapGesture({
    onActivate: (e) => {
      scheduleOnRN(plant, e.x);
    },
  });
  const bloom = (i: number) => () => {
    playVerb(sparkle, 5);
    playVerb(chime, noteHz(5 + (i % 5)));
  };

  return (
    <ScreenFrame background={accents.sky.tint}>
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }} opaque>
          <Fill>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={['#bfe3fb', '#fdf1e1']} />
          </Fill>
          <Circle cx={W * 0.82} cy={H * 0.16} r={Math.min(W, H) * 0.08} color="#fff0b8" />
          <Circle cx={W * 0.3} cy={base + H * 0.5} r={H * 0.55} color="#cfe8c4" />
          <Circle cx={W * 0.78} cy={base + H * 0.55} r={H * 0.6} color="#badeae" />
          <Fill color="transparent" />
          {trees.map((tr) => (
            <Tree key={tr.id} x={tr.x} base={base} trunk={trunk} seed={tr.seed} color={BLOOM[tr.id % BLOOM.length]} onBloom={bloom(tr.id)} />
          ))}
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
