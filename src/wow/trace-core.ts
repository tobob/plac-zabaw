// Pure (no imports): testable in Node.
/** Pure worklet: where does the finger move the progress index to? Never goes backwards, never jumps further than `reach` samples. */
export function advance(pts: number[], n: number, cur: number, x: number, y: number, tol: number, reach: number): number {
  'worklet';
  let best = cur, bestD = tol * tol;
  const hi = Math.min(n - 1, cur + reach);
  for (let i = cur; i <= hi; i++) {
    const dx = pts[2 * i] - x, dy = pts[2 * i + 1] - y; const d = dx * dx + dy * dy;
    if (d <= bestD) { bestD = d; best = i; }
  }
  return best;
}

