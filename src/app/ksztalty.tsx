import { Canvas, Circle, Group, Path, RoundedRect, Skia } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import {
  interpolateColor,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { accents, ink } from '@/theme/tokens';

const N = 180;

/** Ray from the origin at angle `a` against a closed polygon: the farthest hit (shapes are star-shaped). */
function rayHit(poly: [number, number][], a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const ex = x2 - x1;
    const ey = y2 - y1;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = (x1 * ey - y1 * ex) / den;
    const s = (x1 * dy - y1 * dx) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
  }
  return best;
}

function sample(poly: [number, number][]): number[] {
  return Array.from({ length: N }, (_, i) => rayHit(poly, (i / N) * Math.PI * 2));
}

/** Every shape as N radii (unit size) around the same centre — so any two can be morphed point by point. */
const SHAPES: { r: number[]; color: string }[] = [
  { r: Array.from({ length: N }, () => 1), color: accents.sky.DEFAULT },
  {
    r: sample(
      Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 1.12 : 0.52;
        return [Math.cos(a) * r, Math.sin(a) * r + 0.06] as [number, number];
      }),
    ),
    color: accents.sun.DEFAULT,
  },
  {
    r: sample(
      Array.from({ length: 200 }, (_, i) => {
        const t = (i / 200) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3;
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        return [x / 15.5, -(y + 2.5) / 15.5] as [number, number];
      }),
    ),
    color: accents.berry.DEFAULT,
  },
  {
    // sheep cloud: a fluffy body of ten bumps
    r: Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      return 0.86 + 0.14 * Math.sqrt(Math.abs(Math.sin(a * 5)));
    }),
    color: '#FAF7F0',
  },
];
const SHEEP = 3;

/**
 * 9. Shape morphing: circle → star → heart → sheep cloud. Tap to morph to the next one.
 * All shapes are pre-sampled to the same number of radii, so the morph is a per-point lerp on the UI
 * thread (any two shapes interpolate, no "incompatible path" problem). A gentle jelly wobble follows.
 */
export default function Ksztalty() {
  const { width: W, height: H } = useWindowDimensions();
  const R = Math.min(W, H) * 0.3;
  const cx = W / 2;
  const cy = H / 2;
  const from = useSharedValue(0);
  const to = useSharedValue(0);
  const p = useSharedValue(1);
  const wob = useSharedValue(0);
  const t = useSharedValue(0);
  const blink = useSharedValue(1);

  useEffect(() => {
    // a slow, rare blink (BRAND.md: nothing flashes; this is a 160 ms eyelid every ~4 s)
    blink.set(withRepeat(withSequence(withDelay(3800, withTiming(0.1, { duration: 80 })), withTiming(1, { duration: 80 })), -1));
  }, [blink]);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    t.set(t.get() + (dt));
    wob.set(wob.get() * (Math.pow(0.25, dt)));
  });

  const radii = SHAPES.map((s) => s.r);
  const colors = SHAPES.map((s) => s.color);

  const next = () => {
    'worklet';
    const next = (to.get() + 1) % SHAPES.length;
    from.set(to.get());
    to.set(next);
    p.set(0);
    p.set(withTiming(1, { duration: 700 }));
    wob.set(1);
    scheduleOnRN(softTap);
  };
  const tap = useTapGesture({
    onActivate: () => {
      next();
    },
  });

  const path = useDerivedValue(() => {
    const a = radii[from.get()];
    const b = radii[to.get()];
    // ease-in-out with a tiny overshoot at the end
    const x = p.get();
    const e = x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const pathOut = Skia.PathBuilder.Make();
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const ang = (k / N) * Math.PI * 2;
      const jelly = 1 + wob.get() * 0.06 * Math.sin(ang * 3 + t.get() * 9) + 0.012 * Math.sin(ang * 2 + t.get() * 1.4);
      const r = (a[k] + (b[k] - a[k]) * e) * R * jelly;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) pathOut.moveTo(px, py);
      else pathOut.lineTo(px, py);
    }
    pathOut.close();
    return pathOut.build();
  });
  const fill = useDerivedValue(() => interpolateColor(p.get(), [0, 1], [colors[from.get()], colors[to.get()]]));
  const sheepness = useDerivedValue(() => {
    const f = from.get() === SHEEP ? 1 - p.get() : 0;
    const g = to.get() === SHEEP ? p.get() : 0;
    return Math.min(1, f + g);
  });
  const eyes = useDerivedValue(() => [{ translateX: cx }, { translateY: cy - R * 0.05 }, { scaleY: blink.get() }]);
  const sheepParts = useDerivedValue(() => [{ translateY: (1 - sheepness.get()) * R * 0.2 }]);

  useDemoBeats([0.6, 2.0, 3.4], () => {
    'worklet';
    next();
  });

  return (
    <ScreenFrame background={accents.peach.tint}>
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }}>
          {/* sheep legs and head, only while the shape is (becoming) a sheep */}
          <Group opacity={sheepness} transform={sheepParts}>
            {[-0.5, -0.2, 0.2, 0.5].map((dx) => (
              <RoundedRect key={dx} x={cx + dx * R - R * 0.07} y={cy + R * 0.7} width={R * 0.14} height={R * 0.42} r={R * 0.07} color={ink.DEFAULT} />
            ))}
          </Group>
          <Path path={path} color={fill} />
          <Path path={path} color={ink.DEFAULT} style="stroke" strokeWidth={5} strokeJoin="round" />
          <Group opacity={sheepness}>
            <Circle cx={cx} cy={cy + R * 0.02} r={R * 0.42} color="#F3E6D8" />
            <Circle cx={cx} cy={cy + R * 0.02} r={R * 0.42} color={ink.DEFAULT} style="stroke" strokeWidth={4} />
          </Group>
          <Group transform={eyes}>
            <Circle cx={-R * 0.18} cy={0} r={R * 0.055} color={ink.DEFAULT} />
            <Circle cx={R * 0.18} cy={0} r={R * 0.055} color={ink.DEFAULT} />
            <Circle cx={-R * 0.16} cy={-R * 0.02} r={R * 0.018} color="white" />
            <Circle cx={R * 0.2} cy={-R * 0.02} r={R * 0.018} color="white" />
          </Group>
          <Circle cx={cx - R * 0.3} cy={cy + R * 0.12} r={R * 0.06} color="#F4A3B4" opacity={0.7} />
          <Circle cx={cx + R * 0.3} cy={cy + R * 0.12} r={R * 0.06} color="#F4A3B4" opacity={0.7} />
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M${cx - R * 0.1} ${cy + R * 0.14} Q${cx} ${cy + R * 0.24} ${cx + R * 0.1} ${cy + R * 0.14}`,
            )!}
            style="stroke"
            strokeWidth={4}
            strokeCap="round"
            color={ink.DEFAULT}
          />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
