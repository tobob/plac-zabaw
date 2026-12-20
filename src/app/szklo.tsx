import { Canvas, Circle, Fill, Group, ImageShader, ImageSVG, LinearGradient, rect, Shader, useTexture, vec } from '@shopify/react-native-skia';
import { PixelRatio, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';

import { art } from '@/art/svg';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { accents } from '@/theme/tokens';
import { fx } from '@/wow/sksl';

// Liquid glass lens (rounded-box SDF): refraction bends the picture near the rim, 3 colour channels sampled at slightly
// different offsets give a chromatic fringe, a soft rim light, and the centre magnifies a little.
const GLASS = fx(`
uniform shader image;
uniform float2 center; uniform float2 hs; uniform float rad; uniform float refr; uniform float bevel; uniform float mag;
half4 main(float2 p) {
  float2 q = p - center;
  float d = sdRBox(q, hs, rad);
  half4 base = image.eval(p);
  if (d > 1.0) return base;
  float inside = smoothstep(0.0, -1.5, d);
  float2 g = normalize(float2(sdRBox(q + float2(1.0, 0.0), hs, rad) - sdRBox(q - float2(1.0, 0.0), hs, rad),
                              sdRBox(q + float2(0.0, 1.0), hs, rad) - sdRBox(q - float2(0.0, 1.0), hs, rad)) + 0.0001);
  float k = 1.0 - clamp(-d / bevel, 0.0, 1.0);
  float2 off = g * k * k * refr;
  float2 pm = center + q * mag;
  half4 c = half4(image.eval(pm + off * 1.00).r, image.eval(pm + off * 1.07).g, image.eval(pm + off * 1.14).b, 1.0);
  float hl = pow(k, 3.0) * (0.5 + 0.5 * dot(g, normalize(float2(-1.0, -1.0))));
  c.rgb = mix(c.rgb, half3(1.0), half(0.06 + hl * 0.55));
  return mix(base, c, half(inside));
}`);

type Item = { id: Parameters<typeof art>[0]; x: number; y: number; s: number };

/** Liquid glass: drag the glass lens over the picture; the world bends and magnifies under it. */
export default function Szklo() {
  const { width: W, height: H } = useWindowDimensions();
  const u = Math.min(W, H);
  const pr = Math.min(2, PixelRatio.get());
  const items: Item[] = [
    { id: 'sun', x: W * 0.62, y: H * 0.07, s: u * 0.34 },
    { id: 'cloud', x: W * 0.05, y: H * 0.13, s: u * 0.4 },
    { id: 'tree', x: W * 0.5, y: H * 0.3, s: u * 0.7 },
    { id: 'sheep', x: W * 0.04, y: H * 0.48, s: u * 0.5 },
    { id: 'butterfly', x: W * 0.62, y: H * 0.24, s: u * 0.2 },
    { id: 'ladybug', x: W * 0.14, y: H * 0.74, s: u * 0.2 },
    { id: 'strawberry', x: W * 0.46, y: H * 0.78, s: u * 0.22 },
    { id: 'bee', x: W * 0.72, y: H * 0.76, s: u * 0.2 },
  ];
  const tex = useTexture(
    <Group transform={[{ scale: pr }]}>
      <Fill>
        <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={['#bfe3fb', '#fdf1e1']} />
      </Fill>
      <Circle cx={W * 0.3} cy={H * 1.02} r={H * 0.4} color="#cfe8c4" />
      <Circle cx={W * 0.85} cy={H * 1.06} r={H * 0.45} color="#badeae" />
      {items.map((it, i) => (
        <ImageSVG key={i} svg={art(it.id)} x={it.x} y={it.y} width={it.s} height={it.s} />
      ))}
    </Group>,
    { width: Math.round(W * pr), height: Math.round(H * pr) },
  );
  const R = Math.max(74, u * 0.19);
  const pos = useSharedValue({ x: W * 0.5, y: H * 0.45 });
  const grow = useSharedValue(1);
  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      pos.set(withSpring({ x: e.x, y: e.y - R * 0.9 }, { duration: 260, dampingRatio: 0.8 }));
      grow.set(withSpring(1.12, { duration: 220 }));
    },
    onUpdate: (e) => pos.set({ x: e.x, y: e.y - R * 0.9 }),
    onFinalize: () => grow.set(withSpring(1, { duration: 320, dampingRatio: 0.6 })),
  });
  useDemoFrame((t) => {
    'worklet';
    pos.set({ x: W * (0.5 + 0.28 * Math.sin(t * 0.7)), y: H * (0.45 + 0.17 * Math.sin(t * 0.5 + 1)) });
  });
  const uni = useDerivedValue(() => ({
    center: [pos.get().x, pos.get().y],
    hs: [R * grow.get(), R * grow.get()],
    rad: R * grow.get(),
    refr: R * 0.55,
    bevel: R * 0.45,
    mag: 0.64,
  }));
  return (
    <ScreenFrame background={accents.sky.tint}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }} opaque>
          <Fill>
            <Shader source={GLASS} uniforms={uni}>
              <ImageShader image={tex} fit="fill" rect={rect(0, 0, W, H)} />
            </Shader>
          </Fill>
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
