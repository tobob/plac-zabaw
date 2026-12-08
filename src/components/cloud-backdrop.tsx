import { Canvas, Fill, Shader } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { CLOUD_SKY, cloudUniforms, type CloudPalette } from '@/fx/cloud-shaders';
import { accents, cream } from '@/theme/tokens';

export const SHELL_PALETTE: CloudPalette = {
  base: cream.DEFAULT,
  a: accents.sky.tint,
  b: accents.rose.tint,
  c: accents.plum.tint,
  d: accents.sun.tint,
};

/** Slowly drifting pastel cloud sky behind the app shell (one full-screen shader, no blur layers). */
export function CloudBackdrop({ palette = SHELL_PALETTE, strength = 1 }: { palette?: CloudPalette; strength?: number }) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const time = useSharedValue(30);
  useEffect(() => {
    if (reduce) return;
    time.set(withRepeat(withTiming(3630, { duration: 3_600_000, easing: Easing.linear }), -1, false));
  }, [time, reduce]);
  const colors = useMemo(() => cloudUniforms(palette), [palette]);
  const uniforms = useDerivedValue(() => ({ res: [width, height], time: time.get(), strength, ...colors }));
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={CLOUD_SKY} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
