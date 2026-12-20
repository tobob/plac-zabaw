/**
 * SkSL building blocks shared by the "Wow" screens (copied from the skia-mastery shaders cookbook, verified here).
 * Sources: Book of Shaders ch.10-13, Inigo Quilez (palettes, smin, 2D SDFs).
 */
import { Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';

export const LIB = `
float hash21(float2 p) { p = fract(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float2 hash22(float2 p) { float n = hash21(p); return float2(n, hash21(p + n + 19.19)); }
float vnoise(float2 p) {
  float2 i = floor(p); float2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + float2(1.0, 0.0)), f.x),
             mix(hash21(i + float2(0.0, 1.0)), hash21(i + float2(1.0, 1.0)), f.x), f.y);
}
float fbm(float2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + float2(17.1, 9.2); a *= 0.5; }
  return v;
}
float3 pal(float t, float3 a, float3 b, float3 c, float3 d) { return a + b * cos(6.28318 * (c * t + d)); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdRBox(float2 p, float2 b, float r) { float2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }
`;

/** Compile once at module load; a typo throws with a readable message instead of a silent blank canvas. */
export function fx(src: string): SkRuntimeEffect {
  const e = Skia.RuntimeEffect.Make(LIB + src);
  if (!e) throw new Error('SkSL compile failed');
  return e;
}

export const AURORA = fx(`
uniform float2 size; uniform float t;
half4 main(float2 p) {
  float2 uv = p / size;
  float3 acc = float3(0.0);
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float base = 0.42 + 0.10 * fi + 0.10 * sin(uv.x * 3.0 + t * 0.12 + fi * 2.0) + 0.12 * (fbm(float2(uv.x * 2.0, t * 0.03 + fi * 4.0)) - 0.5);
    float up = base - uv.y;
    float curtain = smoothstep(0.0, 0.015, up) * exp(-up * (4.5 + fi * 1.5));
    float rays = 0.55 + 0.45 * vnoise(float2(uv.x * 55.0 + fi * 9.0, t * 0.1));
    float3 col = pal(clamp(up * 2.2, 0.0, 1.0) + fi * 0.18, float3(0.35, 0.65, 0.6), float3(0.35, 0.35, 0.4), float3(1.0, 1.0, 1.0), float3(0.0, 0.33, 0.67));
    acc += col * curtain * rays * (0.55 - 0.15 * fi);
  }
  acc = clamp(acc, 0.0, 1.0);
  float a = max(acc.r, max(acc.g, acc.b));
  return half4(half3(acc), half(a));
}`);

export const STARS = fx(`
uniform float2 size; uniform float t; uniform float2 scroll;
half4 main(float2 p) {
  float acc = 0.0;
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float2 uv = (p + scroll * (0.2 + fl * 0.35)) / size.y * (9.0 + fl * 7.0);
    float2 id = floor(uv); float2 f = fract(uv);
    float2 h = hash22(id + fl * 31.0);
    float d = length(f - (0.2 + 0.6 * h));
    float tw = 0.7 + 0.3 * sin(t * (0.15 + 0.1 * h.x) + h.y * 6.28);
    float star = exp(-d * d * (180.0 - fl * 40.0)) * step(0.55, hash21(id + 5.0)) * tw;
    acc += star * (0.9 - fl * 0.2);
  }
  float k = clamp(acc, 0.0, 1.0);
  return half4(half3(float3(1.0, 0.97, 0.9) * k), half(k));
}`);

export const CAUSTICS = fx(`
uniform float2 size; uniform float t;
half4 main(float2 pos) {
  float2 uv = pos / size.y * 1.4;
  float2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  float2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 5; n++) {
    float tt = t * 0.35 * (1.0 - (3.5 / float(n + 1)));
    i = p + float2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(float2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 5.0; c = 1.17 - pow(c, 1.4);
  float k = clamp(pow(abs(c), 8.0), 0.0, 1.0);
  return half4(half3(float3(0.75, 1.0, 0.95) * k), half(k));
}`);

export const WATERCOLOR = fx(`
uniform float2 size; uniform float t; uniform float3 colA; uniform float3 colB;
half4 main(float2 p) {
  float2 uv = p / size.y * 2.2;
  float2 q = float2(fbm(uv + t * 0.02), fbm(uv + float2(5.2, 1.3) - t * 0.015));
  float n = fbm(uv + 2.5 * q);
  float body = smoothstep(0.42, 0.50, n);
  float rim = smoothstep(0.40, 0.47, n) * (1.0 - smoothstep(0.47, 0.56, n));
  float dens = fbm(uv * 1.7 + 9.0);
  float3 pig = mix(colA, colB, smoothstep(0.3, 0.7, fbm(uv * 0.8 + q)));
  float grain = 0.5 * vnoise(p * 0.8) + 0.3 * vnoise(p * 2.3) + 0.2 * vnoise(p * 6.1);
  float a = clamp((body * (0.35 + 0.4 * dens) + rim * 0.35) * (0.8 + 0.4 * grain), 0.0, 1.0);
  float3 paper = float3(0.985, 0.965, 0.93) * (0.94 + 0.06 * grain);
  return half4(half3(paper * mix(float3(1.0), pig, a)), 1.0);
}`);
