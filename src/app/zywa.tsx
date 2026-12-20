import { Canvas, Circle, Fill, LinearGradient, RadialGradient, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';

import { ART, type ArtId } from '@/art/pastelki';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { accents, TOUCH } from '@/theme/tokens';
import { MagicDust } from '@/wow/magic-dust';
import { PuppetView, usePuppet, play } from '@/wow/puppet';

const CAST: ArtId[] = ['sheep', 'fish', 'bee', 'butterfly', 'hedgehog'];

/**
 * Living Pastelka: the pk-* parts of a Pastelki drawing are rigged (blink, breathing, tail and ear idle, eyes and head
 * follow the finger, tap a part and it answers). A finger trail leaves magic dust. Pick another friend from the row.
 */
export default function Zywa() {
  const { width: W, height: H } = useWindowDimensions();
  const [pick, setPick] = useState<ArtId>('sheep');
  const puppet = usePuppet();
  const finger = useSharedValue({ x: -999, y: -999, on: 0 });
  const size = Math.min(W * 0.86, H * 0.56, 520);

  const bg = useDustPan(finger);
  useDemoBeats([0.7, 1.6, 2.6], (i) => {
    'worklet';
    if (i === 0) play(puppet.fx.wiggle);
    if (i === 1) play(puppet.fx.wave);
    if (i === 2) play(puppet.fx.talk, 1500);
  });
  const chip = Math.min(TOUCH + 8, (W - 40) / CAST.length - 10);
  return (
    <ScreenFrame background={accents.rose.tint}>
      <GestureDetector gesture={bg}>
        <View style={StyleSheet.absoluteFill}>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none" opaque>
            <Fill>
              <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[accents.sky.tint, accents.rose.tint]} />
            </Fill>
            <Circle cx={W / 2} cy={H * 0.44} r={size * 0.62}>
              <RadialGradient c={vec(W / 2, H * 0.44)} r={size * 0.62} colors={['rgba(255,255,255,0.85)', 'rgba(255,255,255,0)']} />
            </Circle>
          </Canvas>
          <View style={[styles.hero, { top: H * 0.44 - size / 2 }]}>
            <PuppetView key={pick} xml={ART[pick]} size={size} puppet={puppet} finger={finger} />
          </View>
          <View style={[styles.row, { bottom: Math.max(24, H * 0.05) }]}>
            {CAST.map((id) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={id}
                onPress={() => setPick(id)}
                style={[styles.chip, { width: chip, height: chip, borderColor: id === pick ? accents.plum.DEFAULT : 'transparent' }]}
              >
                <SvgXml xml={ART[id]} width={chip - 14} height={chip - 14} />
              </Pressable>
            ))}
          </View>
        </View>
      </GestureDetector>
      <MagicDust w={W} h={H} finger={finger} />
    </ScreenFrame>
  );
}

function useDustPan(finger: ReturnType<typeof useSharedValue<{ x: number; y: number; on: number }>>) {
  return usePanGesture({
    minDistance: 0,
    onBegin: (e) => finger.set({ x: e.absoluteX, y: e.absoluteY, on: 1 }),
    onUpdate: (e) => finger.set({ x: e.absoluteX, y: e.absoluteY, on: 1 }),
    onFinalize: () => finger.set({ x: -999, y: -999, on: 0 }),
  });
}

const styles = StyleSheet.create({
  hero: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  chip: {
    borderRadius: 24,
    borderWidth: 3,
    backgroundColor: 'rgba(255,255,255,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
