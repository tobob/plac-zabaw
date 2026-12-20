import { Canvas, Circle, DashPathEffect, Fill, Group, LinearGradient, Path, Picture, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { ReduceMotion, useDerivedValue, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { warmKit, chime, marimba, noteHz, play, playVerb, sparkle } from '@/audio/kit';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { lightThump, softTap } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01 } from '@/lib/shapes';
import { accents, RAINBOW } from '@/theme/tokens';
import { advance } from '@/wow/trace-core';

type Trace = { path: SkPath; length: number; pts: number[]; n: number; step: number };

const SHAPES = [
  { d: 'M50 12 C71 12 88 29 88 50 C88 71 71 88 50 88 C29 88 12 71 12 50 C12 29 29 12 50 12', color: accents.sky.DEFAULT },
  { d: 'M74 24 C64 8 28 10 28 30 C28 52 72 46 72 68 C72 90 34 92 24 74', color: accents.leaf.DEFAULT },
  { d: 'M50 84 C20 62 12 42 24 30 C34 21 46 26 50 36 C54 26 66 21 76 30 C88 42 80 62 50 84', color: accents.rose.DEFAULT },
  { d: 'M8 56 C20 22 32 22 44 56 C56 90 68 90 80 56 C84 44 88 40 92 38', color: accents.plum.DEFAULT },
  { d: 'M50 10 L61 40 L92 40 L67 58 L77 90 L50 70 L23 90 L33 58 L8 40 L39 40 L50 10', color: accents.sun.DEFAULT },
  { d: 'M34 12 L34 82 L74 82', color: accents.peach.DEFAULT },
];

function buildTrace(d: string, step = 1.5): Trace {
  const path = Skia.Path.MakeFromSVGString(d)!;
  const c = Skia.ContourMeasureIter(path, false, 1).next()!;
  const length = c.length();
  const n = Math.max(2, Math.ceil(length / step) + 1);
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const [p] = c.getPosTan(Math.min(length, i * step));
    pts.push(p.x, p.y);
  }
  return { path, length, pts, n, step };
}

function tickNote(frac: number) {
  play(marimba, noteHz(Math.floor(frac * 8) + 3), 0);
  softTap();
}
function doneSound() {
  playVerb(sparkle, 7);
  playVerb(chime, noteHz(7));
  lightThump();
}

/**
 * Tracing: follow the dotted shape with a finger. There is no failing: progress moves forward only while the finger is
 * near the line, a trail paints behind a glowing comet, notes climb the scale, and the finished shape bursts into stars.
 */
export default function Kreslenie() {
  const { width: W, height: H } = useWindowDimensions();
  const size = Math.min(W * 0.9, H * 0.62, 620);
  const [index, setIndex] = useState(0);
  const shape = SHAPES[index % SHAPES.length];
  const trace = useMemo(() => buildTrace(shape.d), [shape.d]);
  const ox = (W - size) / 2;
  const oy = H * 0.5 - size / 2;
  const { spawn, picture: burst } = useParticles(RAINBOW, W, H);

  const idx = useSharedValue(0);
  const done = useSharedValue(false);
  const lastTick = useSharedValue(0);
  const pulse = useSharedValue(0);
  const k = 100 / size;
  const tol = 36 * k;
  const reach = Math.ceil((36 * 1.6 * k) / trace.step);

  useEffect(() => {
    warmUp();
    warmKit();
    pulse.set(withRepeat(withSequence(withTiming(1, { duration: 1200 }), withTiming(0, { duration: 1200 })), -1));
  }, [pulse]);
  useEffect(() => {
    idx.set(0);
    done.set(false);
    lastTick.set(0);
  }, [index, idx, done, lastTick]);

  const finish = () => {
    doneSound();
    setTimeout(() => setIndex((i) => i + 1), 1700);
  };

  const step = (x: number, y: number) => {
    'worklet';
    if (done.get()) return;
    const next = advance(trace.pts, trace.n, idx.get(), x * k, y * k, tol, reach);
    if (next === idx.get()) return;
    idx.set(next);
    const frac = next / (trace.n - 1);
    if (frac - lastTick.get() > 0.125) {
      lastTick.set(frac);
      scheduleOnRN(tickNote, frac);
    }
    if (next >= trace.n - 2) {
      done.set(true);
      idx.set(withSpring(trace.n - 1, { duration: 250, reduceMotion: ReduceMotion.System }));
      const parts: Particle[] = [];
      for (let i = 0; i < 28; i++) {
        const a = hash01(i * 3.1) * Math.PI * 2;
        const sp = 90 + hash01(i * 7.7) * 240;
        parts.push({ x: ox + size / 2, y: oy + size / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, rot: 0, vr: 2, size: 9 + hash01(i) * 8, age: 0, ttl: 1.3, color: i, shape: Shape.Star, g: 260, drag: 0.6 });
      }
      spawn(parts);
      scheduleOnRN(finish);
    }
  };

  const pan = usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    onUpdate: (e) => step(e.x - ox, e.y - oy),
  });
  // demo autopilot: slide a finger along the shape
  useDemoFrame((t) => {
    'worklet';
    if (t < 0.6 || done.get()) return;
    const i = Math.min(trace.n - 1, Math.floor((t - 0.6) * 55));
    step(trace.pts[2 * i] / k, trace.pts[2 * i + 1] / k);
  });

  const end = useDerivedValue(() => idx.get() / (trace.n - 1));
  const cx = useDerivedValue(() => trace.pts[2 * Math.round(idx.get())]);
  const cy = useDerivedValue(() => trace.pts[2 * Math.round(idx.get()) + 1]);
  const r = useDerivedValue(() => 5 + pulse.get() * 1.8);
  const halo = useDerivedValue(() => 11 + pulse.get() * 3);
  const glow = useDerivedValue(() => (done.get() ? 0.45 : 0));

  return (
    <ScreenFrame background={accents.sun.tint}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }} opaque>
          <Fill>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[accents.sun.tint, '#FFF8EC']} />
          </Fill>
          <Group transform={[{ translateX: ox }, { translateY: oy }, { scale: size / 100 }]}>
            <Path path={trace.path} style="stroke" strokeWidth={13} strokeCap="round" strokeJoin="round" color="#EFE7D8" />
            <Path path={trace.path} style="stroke" strokeWidth={2.4} strokeCap="round" color="#B9AFC4">
              <DashPathEffect intervals={[2, 7]} />
            </Path>
            <Path path={trace.path} style="stroke" strokeWidth={13} strokeCap="round" strokeJoin="round" color={shape.color} start={0} end={end} />
            <Path path={trace.path} style="stroke" strokeWidth={22} strokeCap="round" strokeJoin="round" color={shape.color} opacity={glow} start={0} end={end} />
            <Circle cx={cx} cy={cy} r={halo} color="#FFD666" opacity={0.35} />
            <Circle cx={cx} cy={cy} r={r} color="#FFD666" />
          </Group>
          <Picture picture={burst} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
