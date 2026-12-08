import { Skia, type SkPath, type SkPathBuilder } from '@shopify/react-native-skia';

/** Adds a rounded-ish star to `path` (works on the UI thread). */
export function addStar(path: SkPathBuilder, cx: number, cy: number, outer: number, inner: number, points = 5, rot = 0) {
  'worklet';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot - Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.close();
}

export function starPath(cx: number, cy: number, outer: number, inner: number, points = 5): SkPath {
  const p = Skia.PathBuilder.Make();
  addStar(p, cx, cy, outer, inner, points);
  return p.build();
}

/** Deterministic pseudo-random in [0, 1) — same picture on every render, no Math.random in layout. */
export function hash01(n: number): number {
  'worklet';
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
