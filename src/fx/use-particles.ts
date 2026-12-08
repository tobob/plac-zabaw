import { createPicture, Skia, type SkCanvas, type SkColor } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { drawParticles, stepParticles, type Particle } from './particles';

/** Hard cap so a toddler mashing the screen never drops frames. */
const MAX = 600;

/**
 * Particles on the UI thread. `spawn` is a worklet: call it straight from gesture callbacks.
 * `under` draws extra things below the particles in the same picture (worklet).
 */
export function useParticles(palette: readonly string[], width: number, height: number) {
  const colors = useMemo<SkColor[]>(() => palette.map((c) => Skia.Color(c)), [palette]);
  const particles = useSharedValue<Particle[]>([]);
  const tick = useSharedValue(0);

  useFrameCallback((info) => {
    'worklet';
    if (particles.get().length === 0) return;
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    particles.set(stepParticles(particles.get(), dt));
    tick.set(tick.get() + (1));
  });

  const spawn = (list: Particle[]) => {
    'worklet';
    const next = particles.get().concat(list);
    particles.set(next.length > MAX ? next.slice(next.length - MAX) : next);
  };

  const picture = useDerivedValue(() => {
    // read `tick` so the picture re-records every stepped frame
    void tick.get();
    const list = particles.get();
    return createPicture((canvas: SkCanvas) => drawParticles(canvas, list, colors), { width, height });
  });

  return { spawn, picture, particles };
}
