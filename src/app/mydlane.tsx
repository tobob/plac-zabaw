import { Canvas, Fill, LinearGradient, Picture, Shader, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bubble, play, pop } from '@/audio/kit';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01 } from '@/lib/shapes';
import { accents } from '@/theme/tokens';
import { fx } from '@/wow/sksl';
import { useSeconds } from '@/wow/use-seconds';

// Thin-film iridescence: 4 hero bubbles in one shader. b[i] = (x, y, radius px, opacity).
const BUBBLES = fx(`
uniform float t; uniform float4 b[4];
half4 main(float2 p) {
  float3 outc = float3(0.0); float outa = 0.0;
  for (int i = 0; i < 4; i++) {
    float r = b[i].z;
    if (r > 0.5) {
      float2 d = (p - b[i].xy) / r; float l = length(d);
      if (l < 1.0) {
        float z = sqrt(1.0 - l * l);
        float3 n = float3(d, z);
        float thick = 0.5 + 0.5 * vnoise(d * 2.5 + float2(t * 0.05, float(i) * 3.0));
        float3 film = mix(float3(1.0), pal(thick * 1.6 + (1.0 - z) * 0.9, float3(0.5), float3(0.5), float3(1.0), float3(0.0, 0.33, 0.67)), 0.8);
        float fres = 0.04 + 0.96 * pow(1.0 - z, 3.0);
        float3 L = normalize(float3(-0.5, -0.6, 0.65));
        float spec = pow(max(dot(n, normalize(L + float3(0.0, 0.0, 1.0))), 0.0), 80.0);
        float edge = smoothstep(1.0, 0.96, l);
        float k = b[i].w;
        float a = clamp((0.05 + 0.75 * fres) * edge + spec, 0.0, 1.0) * k;
        float3 c = (film * (0.05 + 0.75 * fres) * edge + float3(spec)) * k;
        outc = outc * (1.0 - a) + c; outa = outa * (1.0 - a) + a;
        outa = max(outa, a);
      }
    }
  }
  return half4(half3(min(outc, float3(outa))), half(outa));
}`);

type B = { x: number; y: number; r: number; vy: number; ph: number; pop: number; seed: number };
const N = 4;

function sfxPop(size01: number) {
  play(pop, 520 + (1 - size01) * 520);
  play(bubble, 880 + size01 * 200);
  softTap();
}

/**
 * Soap bubbles: four big thin-film bubbles with swirling rainbow film, fresnel rim and a window highlight.
 * Tap one to pop it (ring + droplets, pop sound, haptic); a new one floats up from below.
 */
export default function Mydlane() {
  const { width: W, height: H } = useWindowDimensions();
  const u = Math.min(W, H);
  const rMin = u * 0.15;
  const rMax = u * 0.24;
  const t = useSeconds();
  const dropColors = useMemo(() => [accents.sky.soft, accents.plum.soft, accents.rose.soft, '#FFFFFF'], []);
  const { spawn, picture: burst } = useParticles(dropColors, W, H);
  const bubbles = useSharedValue<B[]>(
    Array.from({ length: N }, (_, i) => ({
      x: rMax + (W - rMax * 2) * (i / (N - 1)) + (hash01(i) - 0.5) * 20,
      y: H * (0.2 + 0.2 * ((i * 3) % N) + hash01(i * 3) * 0.1),
      r: rMin + hash01(i * 9.3) * (rMax - rMin),
      vy: 14 + hash01(i * 5.5) * 28,
      ph: hash01(i) * 6.28,
      pop: 0,
      seed: i,
    })),
  );
  const sim = useSharedValue(0);

  useEffect(() => warmUp(), []);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    sim.set(sim.get() + dt);
    const list = bubbles.get();
    for (const b of list) {
      if (b.pop > 0) {
        b.pop += dt * 3.2;
        if (b.pop >= 1) {
          b.seed += 13;
          b.pop = 0;
          b.r = rMin + hash01(b.seed) * (rMax - rMin);
          b.x = b.r + hash01(b.seed * 1.3) * (W - b.r * 2);
          b.y = H + b.r * 1.3;
        }
        continue;
      }
      b.y -= b.vy * dt;
      b.x += Math.sin(sim.get() * 0.5 + b.ph) * 10 * dt;
      if (b.y < -b.r * 1.3) b.y = H + b.r * 1.3;
    }
    bubbles.set(list.slice());
  });

  const popAt = (x: number, y: number) => {
    'worklet';
    const list = bubbles.get();
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (b.pop > 0) continue;
      if (Math.hypot(x - b.x, y - b.y) < b.r + 14) {
        const parts: Particle[] = [
          { x: b.x, y: b.y, vx: 0, vy: 0, rot: 0, vr: 0, size: b.r * 1.15, age: 0, ttl: 0.5, color: 3, shape: Shape.Ring, g: 0, drag: 0 },
        ];
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2;
          const sp = 120 + hash01(k + b.seed) * 200;
          parts.push({
            x: b.x + Math.cos(a) * b.r * 0.9,
            y: b.y + Math.sin(a) * b.r * 0.9,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            rot: 0,
            vr: 0,
            size: 3 + hash01(k * 3 + b.seed) * 4,
            age: 0,
            ttl: 0.6 + hash01(k * 7) * 0.3,
            color: k,
            shape: Shape.Circle,
            g: 500,
            drag: 0.9,
          });
        }
        spawn(parts);
        b.pop = 0.001;
        bubbles.set(list.slice());
        scheduleOnRN(sfxPop, (b.r - rMin) / (rMax - rMin));
        return;
      }
    }
  };

  const tap = useTapGesture({ onActivate: (e) => popAt(e.x, e.y) });
  useDemoBeats([1.0, 2.2, 3.4], () => {
    'worklet';
    for (const b of bubbles.get()) {
      if (b.pop > 0 || b.y < H * 0.15 || b.y > H * 0.9) continue;
      popAt(b.x, b.y);
      return;
    }
  });

  const uni = useDerivedValue(() => {
    const arr: number[] = [];
    for (const b of bubbles.get()) {
      const k = b.pop;
      arr.push(b.x, b.y, b.pop > 0 ? b.r * (1 + 0.28 * k) : b.r, 1 - k);
    }
    return { t: t.get(), b: arr };
  });

  return (
    <ScreenFrame background={accents.sky.tint}>
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }}>
          <Fill>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[accents.sky.tint, '#F6E9FA', accents.rose.tint]} />
          </Fill>
          <Fill>
            <Shader source={BUBBLES} uniforms={uni} />
          </Fill>
          <Picture picture={burst} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
