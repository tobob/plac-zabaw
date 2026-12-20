import { BlurMask, Canvas, Circle, Fill, LinearGradient, RadialGradient, vec } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { useAnimatedReaction, useAnimatedStyle, type SharedValue, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { warmKit, marimba, chime, noteHz, play, playVerb } from '@/audio/kit';
import { useAudioLevels } from '@/audio/levels';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { RAINBOW } from '@/theme/tokens';

const PADS = [0, 1, 2, 3, 4, 5].map((i) => ({ step: i, color: RAINBOW[[5, 4, 3, 2, 1, 6][i]] }));

function playPad(step: number) {
  const f = noteHz(step + 5) * (1 + (Math.random() - 0.5) * 0.004);
  play(marimba, f, ((step % 3) - 1) * 0.4);
  playVerb(chime, f * 2, ((step % 3) - 1) * 0.5);
}

/**
 * Music pads: six big colour pads on a pentatonic scale (no wrong notes), any number of fingers at once.
 * A marimba strike + soft chime per pad; the glow behind listens to the sound through an analyser.
 */
export default function Pady() {
  const { width: W, height: H } = useWindowDimensions();
  const { level, low, high } = useAudioLevels(20);
  const demo = useSharedValue({ i: -1, n: 0 });
  useEffect(() => {
    warmUp();
    warmKit();
  }, []);

  const glowR = useDerivedValue(() => Math.min(W, H) * (0.34 + 0.12 * level.get()));
  const glowO = useDerivedValue(() => 0.3 + 0.45 * level.get());
  const haloR = useDerivedValue(() => Math.min(W, H) * (0.5 + 0.1 * low.get()));
  const sparkO = useDerivedValue(() => 0.2 + 0.6 * high.get());

  const strike = (i: number) => {
    playPad(PADS[i].step);
    softTap();
  };
  useDemoBeats([0.5, 0.9, 1.3, 1.9, 2.3, 2.7, 3.4, 3.6], (k) => {
    'worklet';
    const i = [0, 2, 4, 1, 3, 5, 2, 4][k];
    demo.set({ i, n: demo.get().n + 1 });
    scheduleOnRN(strike, i);
  });
  const landscape = W > H;
  const cols = landscape ? 3 : 2;
  const rows = PADS.length / cols;
  const gap = 14;
  const padW = Math.min(240, (W - 48 - gap * (cols - 1)) / cols);
  const padH = Math.min(240, (H * 0.68 - gap * (rows - 1)) / rows);

  return (
    <ScreenFrame background="#2f2a3d">
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none" opaque>
        <Fill>
          <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={['#2f2a3d', '#4b4453']} />
        </Fill>
        <Circle cx={W / 2} cy={H * 0.55} r={haloR}>
          <RadialGradient c={vec(W / 2, H * 0.55)} r={Math.min(W, H) * 0.6} colors={['rgba(246,201,69,0.35)', 'rgba(155,107,201,0.0)']} />
        </Circle>
        <Circle cx={W / 2} cy={H * 0.55} r={glowR} color="#ffd9a8" opacity={glowO}>
          <BlurMask blur={46} style="normal" />
        </Circle>
        <Circle cx={W * 0.18} cy={H * 0.2} r={26} color="#fff4d6" opacity={sparkO}>
          <BlurMask blur={22} style="normal" />
        </Circle>
        <Circle cx={W * 0.84} cy={H * 0.26} r={20} color="#d2bde8" opacity={sparkO}>
          <BlurMask blur={18} style="normal" />
        </Circle>
      </Canvas>
      <View style={[styles.grid, { top: Math.max(H * 0.2, 130), gap }]}>
        {PADS.map((p, i) => (
          <PadView key={i} w={padW} h={padH} color={p.color} index={i} demo={demo} onHit={() => strike(i)} />
        ))}
      </View>
    </ScreenFrame>
  );
}

function PadView({ w, h, color, index, demo, onHit }: { w: number; h: number; color: string; index: number; demo: SharedValue<{ i: number; n: number }>; onHit: () => void }) {
  const press = useSharedValue(0);
  const lit = useSharedValue(0);
  useAnimatedReaction(
    () => demo.get().n,
    () => {
      if (demo.get().i === index) lit.set(withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 700 })));
    },
  );
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.07 * press.get() + 0.04 * lit.get() }],
    boxShadow: `0px ${Math.round(8 - 6 * press.get())}px 0px rgba(0,0,0,0.25), 0px 0px ${Math.round(30 * lit.get())}px ${Math.round(8 * lit.get())}px ${color}`,
  }));
  return (
    <Pressable
      accessibilityRole="button"
      onPressIn={() => {
        press.set(withSpring(1, { duration: 120, dampingRatio: 0.8 }));
        lit.set(withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 700 })));
        onHit();
      }}
      onPressOut={() => press.set(withSpring(0, { duration: 260, dampingRatio: 0.6 }))}
    >
      <Animated.View style={[{ width: w, height: h, borderRadius: 34, backgroundColor: color, borderWidth: 4, borderColor: 'rgba(255,255,255,0.55)' }, style]}>
        <View style={{ position: 'absolute', top: 10, left: 14, right: 14, height: h * 0.3, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.22)' }} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
