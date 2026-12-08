import type { SkColor } from '@shopify/react-native-skia';

/** '#RRGGBB' → [r, g, b] in 0..1 (usable on both threads). */
export function rgb01(hex: string): [number, number, number] {
  'worklet';
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Smoothly walks around a palette: t = 0..len wraps. Returns an SkColor (Float32Array RGBA). */
export function paletteAt(pal: [number, number, number][], t: number, alpha: number): SkColor {
  'worklet';
  const n = pal.length;
  const f = ((t % n) + n) % n;
  const i = Math.floor(f);
  const k = f - i;
  const a = pal[i];
  const b = pal[(i + 1) % n];
  return new Float32Array([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, alpha]);
}
