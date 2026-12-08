/**
 * SkSL shaders for the "cloud" feel (Bob, 2026-12-08): low contrast, pastel, slow.
 * Written for this app (technique: value-noise fBm + radial glows, as in the Skia shader docs; no code copied).
 * Every motion here has a period of 4–8 s or slower; nothing flickers.
 */
import { Skia } from '@shopify/react-native-skia';

import { rgb01 } from '@/lib/color';

/**
 * Pastel sky with drifting radial glows and soft fBm clouds.
 * uniforms: res, time, strength (0..1 = how much glow/cloud over the base), base + four glow colours.
 */
export const CLOUD_SKY = Skia.RuntimeEffect.Make(`
uniform float2 res;
uniform float time;
uniform float strength;
uniform half3 base;
uniform half3 cA;
uniform half3 cB;
uniform half3 cC;
uniform half3 cD;

const float TAU = 6.2831853;

float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1.0, 0.0)), u.x),
             mix(hash(i + float2(0.0, 1.0)), hash(i + float2(1.0, 1.0)), u.x), u.y);
}
float fbm(float2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + float2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

half3 glow(half3 col, half3 c, float2 p, float2 centre, float radius, float period, float amount) {
  float breath = 0.82 + 0.18 * sin(time * TAU / period);
  float g = smoothstep(radius * breath, 0.0, length(p - centre));
  return mix(col, c, g * amount);
}

half4 main(float2 xy) {
  float2 uv = xy / res;
  float aspect = res.x / res.y;
  float2 p = float2(uv.x * aspect, uv.y);
  float t = time;
  half3 col = base;
  // four glows wander on slow Lissajous paths and breathe on 4, 5, 7 and 8 s cycles
  col = glow(col, cA, p, float2(aspect * (0.22 + 0.08 * sin(t * 0.07)), 0.18 + 0.06 * cos(t * 0.05)), 0.75, 7.0, 0.85 * strength);
  col = glow(col, cB, p, float2(aspect * (0.82 + 0.06 * cos(t * 0.06)), 0.36 + 0.07 * sin(t * 0.045)), 0.7, 8.0, 0.8 * strength);
  col = glow(col, cC, p, float2(aspect * (0.35 + 0.1 * cos(t * 0.04)), 0.78 + 0.05 * sin(t * 0.06)), 0.8, 5.0, 0.75 * strength);
  col = glow(col, cD, p, float2(aspect * (0.75 + 0.07 * sin(t * 0.05)), 0.92 + 0.04 * cos(t * 0.07)), 0.6, 4.0, 0.6 * strength);
  // clouds: two fBm layers drifting at different speeds; they swell on an 8 s breath
  float n = fbm(p * 1.8 + float2(t * 0.012, t * 0.004));
  float n2 = fbm(p * 3.6 - float2(t * 0.008, 0.0) + n * 1.3);
  float swell = 0.04 * sin(t * TAU / 8.0);
  float cloud = smoothstep(0.48 - swell, 0.9 - swell, n * 0.75 + n2 * 0.45);
  col = mix(col, half3(1.0, 0.995, 0.985), cloud * 0.6 * strength);
  return half4(col, 1.0);
}
`)!;

/**
 * Soft light shafts from the top-left corner. Meant to be drawn with additive blending (plus/screen):
 * returns premultiplied warm light, alpha ≤ ~0.2.
 */
export const LIGHT_SHAFTS = Skia.RuntimeEffect.Make(`
uniform float2 res;
uniform float time;
uniform half3 warm;

float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }

half4 main(float2 xy) {
  float2 o = float2(-0.15 * res.x, -0.2 * res.y);
  float2 d = xy - o;
  float a = atan(d.y, d.x);
  float r = length(d) / length(res);
  float sway = 0.06 * sin(time * 6.2831853 / 9.0);
  float s = 0.0;
  // a handful of rays with their own width and a slow 6–8 s brightness breath
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float centre = 0.25 + fi * 0.13 + 0.05 * hash(fi) + sway * (0.5 + hash(fi + 3.0));
    float width = 0.018 + 0.03 * hash(fi + 7.0);
    float breath = 0.6 + 0.4 * sin(time * 6.2831853 / (6.0 + 2.0 * hash(fi + 1.0)) + fi * 1.7);
    s += exp(-pow((a - centre) / width, 2.0)) * breath;
  }
  float fall = smoothstep(1.15, 0.05, r) * smoothstep(0.0, 0.12, r);
  float i = clamp(s * fall * 0.26, 0.0, 0.32);
  return half4(warm * i, i);
}
`)!;

export type CloudPalette = { base: string; a: string; b: string; c: string; d: string };

export function cloudUniforms(pal: CloudPalette) {
  return {
    base: rgb01(pal.base),
    cA: rgb01(pal.a),
    cB: rgb01(pal.b),
    cC: rgb01(pal.c),
    cD: rgb01(pal.d),
  };
}
