/**
 * Dev-only "autopilot" for screenshots and screen recordings on a Simulator without touch input.
 * iOS launch arguments land in NSUserDefaults, which React Native's Settings can read:
 *
 *   xcrun simctl launch <udid> com.tobob.placzabaw -demoRoute /konfetti -demo 1
 *
 * `demoRoute` opens a screen on start; `demo` makes each screen play itself with scripted touches that
 * call the very same UI-thread handlers as real fingers. Release builds never read these.
 */
import { Platform, Settings } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import type { FrameInfo } from 'react-native-reanimated';

function setting(key: string): unknown {
  if (!__DEV__ || Platform.OS !== 'ios') return undefined;
  try {
    return Settings.get(key);
  } catch {
    return undefined;
  }
}

export const DEMO: boolean = !!setting('demo');
export const DEMO_ROUTE: string | undefined = (setting('demoRoute') as string | undefined) || undefined;

/** Runs `step(seconds)` every frame on the UI thread, only in demo mode. */
export function useDemoFrame(step: (t: number, info: FrameInfo) => void) {
  useFrameCallback((info) => {
    'worklet';
    step(info.timeSinceFirstFrame / 1000, info);
  }, DEMO);
}

/** Fires `fire(i)` once when demo time passes `times[i]` (seconds), on the UI thread. */
export function useDemoBeats(times: number[], fire: (i: number) => void) {
  const next = useSharedValue(0);
  useDemoFrame((t) => {
    'worklet';
    while (next.get() < times.length && t >= times[next.get()]) {
      const i = next.get();
      next.set(i + 1);
      fire(i);
    }
  });
}
