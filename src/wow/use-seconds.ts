import { useClock } from '@shopify/react-native-skia';
import { useDerivedValue, useReducedMotion } from 'react-native-reanimated';

/** Seconds since mount; frozen when the OS asks for reduced motion. */
export function useSeconds(speed = 1) {
  const clock = useClock();
  const reduce = useReducedMotion();
  return useDerivedValue(() => (reduce ? 0 : (clock.get() / 1000) * speed));
}
