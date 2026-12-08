import { Canvas, Circle, Group, ImageSVG, LinearGradient, Oval, Path, Rect, Skia, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { art } from '@/art/svg';
import type { ArtId } from '@/art/pastelki';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats, useDemoFrame } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { useTilt } from '@/fx/use-tilt';
import { accents, cream, meadow, MOTION } from '@/theme/tokens';

/** How far (px at full tilt) each depth moves. Far things barely move, near things move a lot. */
const SHIFT = 46;

/**
 * 6. Parallax meadow: layered scene that moves with phone tilt (Reanimated useAnimatedSensor → GRAVITY).
 * Every layer is a Skia Group whose transform is a derived value of the tilt — no React renders.
 * Drag with a finger to tilt by hand (the Simulator has no sensors). Tap the sheep: it hops.
 */
export default function Laka() {
  const { width: W, height: H } = useWindowDimensions();
  const tilt = useTilt();
  const u = Math.min(W, H);
  const hop = useSharedValue(0);
  const clock = useSharedValue(0);
  const sheep = { x: W * 0.52, y: H * 0.66, s: u * 0.34 };

  useEffect(() => {
    clock.set(withRepeat(withTiming(1, { duration: 60_000, easing: Easing.linear }), -1, false));
  }, [clock]);

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      const d = Math.hypot(e.x - sheep.x, e.y - sheep.y);
      if (d < sheep.s * 0.6) {
        hop.set(withSequence(withTiming(1, { duration: 260, easing: MOTION.easeOut }), withSpring(0, MOTION.spring)));
        scheduleOnRN(softTap);
      }
    },
    onUpdate: (e) => {
      tilt.manual.set({
        x: Math.max(-1, Math.min(1, e.translationX / (W * 0.35))),
        y: Math.max(-1, Math.min(1, e.translationY / (H * 0.35))),
        active: true,
      });
    },
    onFinalize: () => {
      tilt.manual.set({ x: 0, y: 0, active: false });
    },
  });

  const hills = useMemo(() => {
    const far = Skia.PathBuilder.Make();
    far.moveTo(-SHIFT * 2, H * 0.62);
    far.cubicTo(W * 0.2, H * 0.48, W * 0.45, H * 0.5, W * 0.62, H * 0.58);
    far.cubicTo(W * 0.8, H * 0.5, W + SHIFT, H * 0.52, W + SHIFT * 2, H * 0.56);
    far.lineTo(W + SHIFT * 2, H + SHIFT);
    far.lineTo(-SHIFT * 2, H + SHIFT);
    far.close();
    const near = Skia.PathBuilder.Make();
    near.moveTo(-SHIFT * 3, H * 0.74);
    near.cubicTo(W * 0.25, H * 0.64, W * 0.6, H * 0.7, W + SHIFT * 3, H * 0.66);
    near.lineTo(W + SHIFT * 3, H + SHIFT * 2);
    near.lineTo(-SHIFT * 3, H + SHIFT * 2);
    near.close();
    return { far: far.build(), near: near.build() };
  }, [W, H]);

  const flowers = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        x: (i + 0.5) * (W / 9) + ((i * 37) % 23) - 11,
        y: H * 0.86 + ((i * 53) % 40),
        c: [accents.rose.DEFAULT, accents.sun.DEFAULT, accents.plum.soft, accents.berry.soft][i % 4],
      })),
    [W, H],
  );

  const butterfly = useDerivedValue(() => {
    const a = clock.get() * Math.PI * 2 * 6;
    return [
      { translateX: W * 0.3 + Math.sin(a) * W * 0.18 },
      { translateY: H * 0.42 + Math.sin(a * 2) * H * 0.05 },
      { scaleX: 0.85 + 0.15 * Math.cos(a * 14) },
      { translateX: -u * 0.07 },
      { translateY: -u * 0.07 },
    ];
  });
  const cloudDrift = useDerivedValue(() => clock.get() * (W + u * 0.6));
  const sheepT = useDerivedValue(() => [
    { translateX: sheep.x + tilt.x.get() * SHIFT * 1.1 },
    { translateY: sheep.y - hop.get() * u * 0.12 + tilt.y.get() * SHIFT * 0.4 },
    { scaleX: 1 - hop.get() * 0.06 },
    { scaleY: 1 + hop.get() * 0.08 },
    { translateX: -sheep.s / 2 },
    { translateY: -sheep.s * 0.9 },
  ]);
  const shadowR = useDerivedValue(() => Skia.XYWHRect(-sheep.s * 0.32 * (1 - hop.get() * 0.3), -8, sheep.s * 0.64 * (1 - hop.get() * 0.3), 16));
  const shadowT = useDerivedValue(() => [{ translateX: sheep.x + tilt.x.get() * SHIFT * 1.1 }, { translateY: sheep.y + tilt.y.get() * SHIFT * 0.4 }]);

  // demo autopilot: tilt by hand and let the sheep hop
  useDemoFrame((t) => {
    'worklet';
    tilt.manual.set({ x: Math.sin(t * 0.9) * 0.9, y: Math.sin(t * 0.6) * 0.4, active: true });
  });
  useDemoBeats([1.2, 3.4], () => {
    'worklet';
    hop.set(withSequence(withTiming(1, { duration: 260, easing: MOTION.easeOut }), withSpring(0, MOTION.spring)));
  });

  return (
    <ScreenFrame background={meadow.sky}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Rect x={0} y={0} width={W} height={H}>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[meadow.sky, cream.DEFAULT, meadow.blush]} />
          </Rect>
          <Layer tilt={tilt} depth={0.15}>
            <Circle cx={W * 0.78} cy={H * 0.16} r={u * 0.2} color={accents.sun.soft} opacity={0.5} />
            <ImageSVG svg={art('sun')} x={W * 0.78 - u * 0.13} y={H * 0.16 - u * 0.13} width={u * 0.26} height={u * 0.26} />
          </Layer>
          <Layer tilt={tilt} depth={0.3}>
            <Cloud drift={cloudDrift} W={W} y={H * 0.12} s={u * 0.3} offset={0} />
            <Cloud drift={cloudDrift} W={W} y={H * 0.26} s={u * 0.22} offset={0.55} />
          </Layer>
          <Layer tilt={tilt} depth={0.45}>
            <Path path={hills.far} color={meadow.hillFar} />
            <ImageSVG svg={art('tree')} x={W * 0.12} y={H * 0.36} width={u * 0.3} height={u * 0.3} />
          </Layer>
          <Layer tilt={tilt} depth={0.75}>
            <Path path={hills.near} color={meadow.hillNear} />
          </Layer>
          <Group transform={shadowT}>
            <Oval rect={shadowR} color="#4B4453" opacity={0.12} />
          </Group>
          <Group transform={sheepT}>
            <ImageSVG svg={art('sheep')} x={0} y={0} width={sheep.s} height={sheep.s} />
          </Group>
          <Group transform={butterfly}>
            <ImageSVG svg={art('butterfly')} x={0} y={0} width={u * 0.14} height={u * 0.14} />
          </Group>
          <Layer tilt={tilt} depth={1.5}>
            {flowers.map((f, i) => (
              <Group key={i}>
                <Path path={stem(f.x, f.y)} style="stroke" strokeWidth={4} color={accents.leaf.DEFAULT} strokeCap="round" />
                {[0, 1, 2, 3, 4].map((k) => (
                  <Circle
                    key={k}
                    cx={f.x + Math.cos((k / 5) * Math.PI * 2) * u * 0.022}
                    cy={f.y - u * 0.06 + Math.sin((k / 5) * Math.PI * 2) * u * 0.022}
                    r={u * 0.02}
                    color={f.c}
                  />
                ))}
                <Circle cx={f.x} cy={f.y - u * 0.06} r={u * 0.014} color={accents.sun.DEFAULT} />
              </Group>
            ))}
            <ImageSVG svg={art('ladybug')} x={W * 0.7} y={H * 0.84} width={u * 0.12} height={u * 0.12} />
          </Layer>
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}

function stem(x: number, y: number) {
  const p = Skia.PathBuilder.Make();
  p.moveTo(x, y + 40);
  p.quadTo(x - 6, y + 10, x, y - 20);
  return p.build();
}

function Layer({
  tilt,
  depth,
  children,
}: {
  tilt: { x: SharedValue<number>; y: SharedValue<number> };
  depth: number;
  children: React.ReactNode;
}) {
  const transform = useDerivedValue(() => [
    { translateX: tilt.x.get() * SHIFT * depth },
    { translateY: tilt.y.get() * SHIFT * depth * 0.5 },
  ]);
  return <Group transform={transform}>{children}</Group>;
}

function Cloud({ drift, W, y, s, offset }: { drift: SharedValue<number>; W: number; y: number; s: number; offset: number }) {
  const id: ArtId = 'cloud';
  const transform = useDerivedValue(() => {
    const span = W + s * 2;
    const x = ((drift.get() + offset * span) % span) - s;
    return [{ translateX: x }, { translateY: y }];
  });
  return (
    <Group transform={transform}>
      <ImageSVG svg={art(id)} x={0} y={0} width={s} height={s} />
    </Group>
  );
}
