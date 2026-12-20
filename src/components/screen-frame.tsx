import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFpsLog } from '@/dev/fps';
import { ink, TOUCH } from '@/theme/tokens';

const ARROW = Skia.Path.MakeFromSVGString('M30 14 L18 26 L30 38')!;

/**
 * Full-bleed effect screen with one big round "back" button (≈ 2 cm). The effect fills the whole window
 * and reads its own size, so it adapts to rotation, iPad split view and resizable windows.
 */
export function ScreenFrame({
  children,
  background,
  accessory,
}: {
  children: ReactNode;
  background: string;
  /** Optional small adult-only control, shown at the top right. */
  accessory?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  useFpsLog(usePathname());
  return (
    <View style={[styles.root, { backgroundColor: background }]}>
      {children}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Wróć"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        hitSlop={12}
        style={({ pressed }) => [
          styles.back,
          { top: insets.top + 12, left: insets.left + 16, transform: [{ translateY: pressed ? 3 : 0 }] },
        ]}
      >
        <Canvas style={styles.arrow} pointerEvents="none">
          <Path path={ARROW} style="stroke" strokeWidth={5} strokeCap="round" strokeJoin="round" color={ink.DEFAULT} />
        </Canvas>
      </Pressable>
      {accessory ? (
        <View style={[styles.accessory, { top: insets.top + 12, right: insets.right + 16 }]}>{accessory}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  back: {
    position: 'absolute',
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 0px rgba(75, 68, 83, 0.18)',
  },
  arrow: { width: 48, height: 52 },
  accessory: { position: 'absolute' },
});
