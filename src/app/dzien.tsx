import {
  Canvas,
  Circle,
  Fill,
  Group,
  interpolateColors,
  LinearGradient,
  Path,
  Rect,
  Shader,
  Skia,
  vec,
  BlurMask,
  ImageSVG,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { Extrapolation, interpolate, useDerivedValue, useSharedValue, withTiming, Easing } from 'react-native-reanimated';

import { art } from '@/art/svg';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { lightThump } from '@/feedback/haptics';
import { accents, TOUCH } from '@/theme/tokens';
import { AURORA, STARS } from '@/wow/sksl';
import { useSeconds } from '@/wow/use-seconds';

// phase: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 1 = midnight
const STOPS = [0, 0.2, 0.3, 0.5, 0.7, 0.8, 1];
const TOP = ['#1b1f4b', '#ffb88c', '#8ec5ff', '#6cb4ff', '#f6a05a', '#2a2a6a', '#1b1f4b'];
const BOT = ['#3a3470', '#ffe3c2', '#d8efff', '#c7e6ff', '#ffd9a0', '#5a4a8a', '#3a3470'];

/**
 * Day and night: one `phase` value drives sky colours, a sun and a moon on an arc, a parallax starfield and
 * northern lights that fade in at night. Drag sideways to move time, or press the big sun/moon button.
 */
export default function Dzien() {
  const { width: W, height: H } = useWindowDimensions();
  const t = useSeconds();
  const phase = useSharedValue(0.5);
  const scrub = useSharedValue(0);

  const colors = useDerivedValue(() => [interpolateColors(phase.get(), STOPS, TOP), interpolateColors(phase.get(), STOPS, BOT)]);
  const nightA = useDerivedValue(() => interpolate(phase.get(), [0, 0.15, 0.3, 0.7, 0.85, 1], [1, 0.4, 0, 0, 0.4, 1], Extrapolation.CLAMP));
  const sunPos = useDerivedValue(() => {
    const a = (phase.get() - 0.25) * Math.PI * 2;
    return { x: W / 2 - Math.cos(a + Math.PI) * W * 0.42 * -1, y: H * 0.74 - Math.sin(a) * H * 0.56 };
  });
  const moonPos = useDerivedValue(() => {
    const a = (phase.get() - 0.75) * Math.PI * 2;
    return { x: W / 2 - Math.cos(a + Math.PI) * W * 0.42 * -1, y: H * 0.74 - Math.sin(a) * H * 0.56 };
  });
  const sunX = useDerivedValue(() => sunPos.get().x);
  const sunY = useDerivedValue(() => sunPos.get().y);
  const moonX = useDerivedValue(() => moonPos.get().x);
  const moonY = useDerivedValue(() => moonPos.get().y);
  const u = Math.min(W, H);
  const dusk = useDerivedValue(() => nightA.get() * 0.5);
  const dayA = useDerivedValue(() => 1 - nightA.get() * 0.9);
  const cloudA = useDerivedValue(() => [{ translateX: ((t.get() * 7) % (W + u * 0.5)) - u * 0.45 }]);
  const cloudB = useDerivedValue(() => [{ translateX: W - (((t.get() * 4.5) + W * 0.4) % (W + u * 0.4)) }]);
  const moonT = useDerivedValue(() => [{ translateX: moonPos.get().x }, { translateY: moonPos.get().y }]);
  const starU = useDerivedValue(() => ({ size: [W, H], t: t.get(), scroll: [phase.get() * W * 0.6, 0] }));
  const aurU = useDerivedValue(() => ({ size: [W, H], t: t.get() }));

  const hills = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) p.lineTo(x, H * 0.8 + Math.sin(x / (W * 0.16)) * 14 + Math.sin(x / (W * 0.07) + 1) * 6);
    p.lineTo(W, H);
    p.close();
    return p.build();
  }, [W, H]);
  const hillColor = useDerivedValue(() => interpolateColors(phase.get(), STOPS, ['#2e3b4a', '#9bbf8c', '#8fcf8a', '#86c87f', '#8aa66e', '#35405a', '#2e3b4a']));

  const pan = usePanGesture({
    minDistance: 6,
    onBegin: () => {
      scrub.set(phase.get());
    },
    onUpdate: (e) => {
      phase.set((((scrub.get() + e.translationX / W * 0.8) % 1) + 1) % 1);
    },
  });

  const toNight = useSharedValue(1);
  const toggle = () => {
    const night = phase.get() > 0.25 && phase.get() < 0.75 ? 1 : 0;
    toNight.set(night);
    lightThump();
    // glide along the clock forwards: day -> dusk -> night, night -> dawn -> day
    const cur = phase.get();
    const target = night ? 1.0 : cur < 0.5 ? 0.5 : 1.5;
    phase.set(withTiming(target, { duration: 3600, easing: Easing.inOut(Easing.sin) }, (fin) => {
      'worklet';
      if (fin) phase.set(phase.get() % 1);
    }));
  };
  useDemoBeats([0.5, 6], (i) => {
    'worklet';
    phase.set(withTiming(i === 0 ? 1 : 1.5, { duration: 4000, easing: Easing.inOut(Easing.sin) }, (fin) => {
      'worklet';
      if (fin) phase.set(phase.get() % 1);
    }));
  });

  return (
    <ScreenFrame
      background="#3a3470"
      accessory={
        <Pressable accessibilityRole="button" accessibilityLabel="Dzień albo noc" onPress={toggle} style={styles.btn}>
          <Canvas style={{ width: 44, height: 44 }} pointerEvents="none">
            <Circle cx={22} cy={22} r={11} color={accents.sun.DEFAULT} />
            <Circle cx={31} cy={15} r={8} color={accents.plum.DEFAULT} />
            <Circle cx={34} cy={12} r={7} color="#FFFFFF" />
          </Canvas>
        </Pressable>
      }
    >
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }} opaque>
          <Rect x={0} y={0} width={W} height={H}>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={colors} />
          </Rect>
          <Group opacity={nightA}>
            <Fill>
              <Shader source={STARS} uniforms={starU} />
            </Fill>
            <Fill>
              <Shader source={AURORA} uniforms={aurU} />
            </Fill>
          </Group>
          <Circle cx={sunX} cy={sunY} r={Math.min(W, H) * 0.12} color="#ffe9a8">
            <BlurMask blur={Math.min(W, H) * 0.05} style="solid" />
          </Circle>
          <Circle cx={sunX} cy={sunY} r={Math.min(W, H) * 0.075} color="#fff4c8" />
          <Circle cx={moonX} cy={moonY} r={Math.min(W, H) * 0.085} color="#f4f1ff" />
          <Group transform={moonT}>
            <Circle cx={-u * 0.025} cy={-u * 0.02} r={u * 0.016} color="#d9d3ee" />
            <Circle cx={u * 0.028} cy={u * 0.012} r={u * 0.022} color="#d9d3ee" />
            <Circle cx={-u * 0.004} cy={u * 0.036} r={u * 0.011} color="#d9d3ee" />
          </Group>
          <Circle cx={moonX} cy={moonY} r={Math.min(W, H) * 0.14} color="#f4f1ff" opacity={0.18}>
            <BlurMask blur={22} style="normal" />
          </Circle>
          <Group opacity={dayA}>
            <Group transform={cloudA}>
              <ImageSVG svg={art('cloud')} x={0} y={H * 0.12} width={u * 0.42} height={u * 0.42} />
            </Group>
            <Group transform={cloudB}>
              <ImageSVG svg={art('cloud')} x={0} y={H * 0.27} width={u * 0.3} height={u * 0.3} />
            </Group>
          </Group>
          <Path path={hills} color={hillColor} />
          <ImageSVG svg={art('tree')} x={W * 0.56} y={H * 0.8 - u * 0.4} width={u * 0.5} height={u * 0.5} />
          <ImageSVG svg={art('sheep')} x={W * 0.1} y={H * 0.8 - u * 0.14} width={u * 0.3} height={u * 0.3} />
          <Rect x={0} y={H * 0.45} width={W} height={H * 0.55} color="#1b1f4b" opacity={dusk} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 0px rgba(75, 68, 83, 0.18)',
  },
});
