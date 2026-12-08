import { router, Stack, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DEMO_ROUTE } from '@/dev/demo';
import { cream } from '@/theme/tokens';

export default function RootLayout() {
  useEffect(() => {
    if (!DEMO_ROUTE) return;
    const t = setTimeout(() => router.push(DEMO_ROUTE as Href), 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: cream.DEFAULT }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: cream.DEFAULT },
          animation: 'fade',
          animationDuration: 250,
          // Edge swipes would steal finger-painting strokes; the big back button is the way out.
          gestureEnabled: false,
        }}
      />
    </GestureHandlerRootView>
  );
}
