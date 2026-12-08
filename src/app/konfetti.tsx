import { Canvas, Group, Path, Picture } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01, starPath } from '@/lib/shapes';
import { accents, ink, MOTION, RAINBOW } from '@/theme/tokens';

/**
 * 1. Confetti / star burst where the finger taps.
 * Tap (UI thread) → ~40 particles with velocity, gravity and air drag → one Skia Picture per frame.
 */
export default function Konfetti() {
  const { width, height } = useWindowDimensions();
  const { spawn, picture } = useParticles(RAINBOW, width, height);
  const seed = useSharedValue(1);
  const invite = useSharedValue(1);
  const breath = useSharedValue(1);
  const star = useMemo(() => starPath(width / 2, height / 2, 56, 26), [width, height]);

  // a slow "breathing" star invites the first tap (BRAND.md: ambient motion is slow and small)
  useEffect(() => {
    breath.set(withRepeat(withSequence(withTiming(1.06, { duration: 1800 }), withTiming(1, { duration: 1800 })), -1));
  }, [breath]);

  const burst = (x: number, y: number) => {
    'worklet';
    const list: Particle[] = [];
    const n = 42;
    seed.set(seed.get() + (1));
    const s0 = seed.get() * 97;
    list.push({ x, y, vx: 0, vy: 0, rot: 0, vr: 0, size: 120, age: 0, ttl: 0.7, color: 2, shape: Shape.Ring, g: 0, drag: 0 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash01(s0 + i) * 0.4;
      const speed = 380 + hash01(s0 + i * 3) * 520;
      const r = hash01(s0 + i * 7);
      const shape = r < 0.3 ? Shape.Star : r < 0.7 ? Shape.Ribbon : Shape.Circle;
      list.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 260,
        rot: hash01(s0 + i * 11) * 6.28,
        vr: (hash01(s0 + i * 13) - 0.5) * 10,
        size: shape === Shape.Star ? 13 + r * 8 : 7 + r * 6,
        age: 0,
        ttl: 1.8 + hash01(s0 + i * 17) * 1.2,
        color: i,
        shape,
        g: 700,
        drag: 0.86,
      });
    }
    spawn(list);
    invite.set(withTiming(0, { duration: MOTION.fast }));
    scheduleOnRN(softTap);
  };

  const tap = useTapGesture({
    maxDuration: 10_000,
    onActivate: (e) => {
      burst(e.x, e.y);
    },
  });

  const inviteTransform = useDerivedValue(() => [
    { translateX: width / 2 },
    { translateY: height / 2 },
    { scale: breath.get() * invite.get() },
    { translateX: -width / 2 },
    { translateY: -height / 2 },
  ]);

  // demo autopilot (Simulator screenshots): four taps
  useDemoBeats([0.5, 1.3, 1.9, 2.8], (i) => {
    'worklet';
    const pts = [
      [0.3, 0.35],
      [0.7, 0.5],
      [0.45, 0.7],
      [0.6, 0.3],
    ];
    burst(pts[i][0] * width, pts[i][1] * height);
  });

  return (
    <ScreenFrame background={accents.sun.tint}>
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }}>
          <Group transform={inviteTransform} opacity={invite}>
            <Path path={star} color={accents.sun.DEFAULT} />
            <Path path={star} color={ink.DEFAULT} style="stroke" strokeWidth={5} strokeJoin="round" />
          </Group>
          <Picture picture={picture} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
