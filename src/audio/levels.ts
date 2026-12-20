import { useEffect, useRef } from 'react';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { engine } from '@/audio/synth';

/**
 * Analyser -> shared values (overall level + low/mid/high bands), polled at ~20 Hz on the JS thread.
 * The analyser listens to the playback bus BEFORE the silent-simulator gain, so glows still move on simulators.
 * No microphone involved: it reads our own synth output only.
 */
export function useAudioLevels(hz = 20) {
  const level = useSharedValue(0);
  const low = useSharedValue(0);
  const mid = useSharedValue(0);
  const high = useSharedValue(0);
  const bins = useRef<Uint8Array | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const { tap } = engine();
      const b = (bins.current ??= new Uint8Array(tap.frequencyBinCount));
      tap.getByteFrequencyData(b);
      const n = b.length;
      const avg = (from: number, to: number) => {
        let s = 0;
        for (let i = from; i < to; i++) s += b[i];
        return s / Math.max(1, to - from) / 255;
      };
      const l = avg(0, n >> 3);
      const m = avg(n >> 3, n >> 1);
      const h = avg(n >> 1, n);
      const d = { duration: 140 };
      level.set(withTiming(Math.min(1, (l + m + h) * 1.4), d));
      low.set(withTiming(Math.min(1, l * 1.6), d));
      mid.set(withTiming(Math.min(1, m * 2.2), d));
      high.set(withTiming(Math.min(1, h * 3), d));
    }, 1000 / hz);
    return () => clearInterval(id);
  }, [hz, level, low, mid, high]);
  return { level, low, mid, high };
}
