import {
  Canvas,
  Fill,
  Group,
  ImageSVG,
  Mask,
  Path,
  Paint,
  ColorMatrix,
  Shader,
  Blur,
  usePathValue,
} from '@shopify/react-native-skia';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import { art } from '@/art/svg';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { WATERCOLOR } from '@/wow/sksl';
import { useSeconds } from '@/wow/use-seconds';

const MAX_PTS = 900;
// pencil look for the un-painted scene: desaturated + faint
const PENCIL = [0.33, 0.33, 0.33, 0, 0, 0.33, 0.33, 0.33, 0, 0, 0.33, 0.33, 0.33, 0, 0, 0, 0, 0, 0.55, 0] as const;

type Item = { id: Parameters<typeof art>[0]; x: number; y: number; s: number };

/**
 * Watercolor: a pencil-grey meadow lies on paper. Drag a finger and a wet brush paints the colours in, inside a
 * drifting watercolor wash with pooled edges (domain-warped noise shader, rendered at half resolution).
 */
export default function Akwarela() {
  const { width: W, height: H } = useWindowDimensions();
  const t = useSeconds();
  const pts = useSharedValue<number[]>([]); // x,y pairs; x = -1 starts a new stroke
  const u = Math.min(W, H);
  const brush = Math.max(70, u * 0.17);
  const items: Item[] = [
    { id: 'sun', x: W * 0.62, y: H * 0.08, s: u * 0.34 },
    { id: 'cloud', x: W * 0.06, y: H * 0.14, s: u * 0.36 },
    { id: 'tree', x: W * 0.54, y: H * 0.36, s: u * 0.62 },
    { id: 'sheep', x: W * 0.06, y: H * 0.5, s: u * 0.5 },
    { id: 'butterfly', x: W * 0.62, y: H * 0.28, s: u * 0.26 },
    { id: 'strawberry', x: W * 0.3, y: H * 0.74, s: u * 0.26 },
    { id: 'ladybug', x: W * 0.68, y: H * 0.76, s: u * 0.24 },
  ];

  const push = (x: number, y: number, begin: boolean) => {
    'worklet';
    const a = pts.get().slice(-(MAX_PTS * 2) + 4);
    if (begin) a.push(-1, -1);
    a.push(x, y);
    pts.set(a);
  };
  const pan = usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    onBegin: (e) => push(e.x, e.y, true),
    onUpdate: (e) => push(e.x, e.y, false),
  });
  useDemoFrame((tt) => {
    'worklet';
    if (tt < 0.4 || tt > 5.5) return;
    const k = (tt - 0.4) * 1.2;
    if (tt < 0.45) push(W * 0.1, H * 0.55, true);
    else push(W * (0.1 + 0.8 * Math.abs(Math.sin(k * 1.1))), H * (0.2 + 0.6 * ((k * 0.19) % 1)), false);
  });

  const stroke = usePathValue((b) => {
    'worklet';
    const a = pts.get();
    let pen = false;
    for (let i = 0; i < a.length; i += 2) {
      if (a[i] < 0) {
        pen = false;
        continue;
      }
      if (!pen) {
        b.moveTo(a[i], a[i + 1]);
        b.lineTo(a[i] + 0.01, a[i + 1]);
        pen = true;
      } else b.lineTo(a[i], a[i + 1]);
    }
  });
  const uni = useDerivedValue(() => ({ size: [W, H], t: t.get(), colA: [0.95, 0.55, 0.6], colB: [0.4, 0.7, 0.95] }));

  return (
    <ScreenFrame background="#FBF6EC">
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill}>
          <Canvas style={StyleSheet.absoluteFill} opaque>
            <Fill color="#FBF6EC" />
            <Group layer={<Paint><ColorMatrix matrix={PENCIL as unknown as number[]} /></Paint>}>
              {items.map((it, i) => (
                <ImageSVG key={i} svg={art(it.id)} x={it.x} y={it.y} width={it.s} height={it.s} />
              ))}
            </Group>
            <Mask
              mode="luminance"
              mask={
                <Group>
                  <Fill color="black" />
                  <Path path={stroke} style="stroke" strokeWidth={brush} strokeCap="round" strokeJoin="round" color="white">
                    <Blur blur={10} />
                  </Path>
                </Group>
              }
            >
              <Group>
                <Fill>
                  <Shader source={WATERCOLOR} uniforms={uni} />
                </Fill>
                <Group blendMode="multiply" layer>
                  {items.map((it, i) => (
                    <ImageSVG key={i} svg={art(it.id)} x={it.x} y={it.y} width={it.s} height={it.s} />
                  ))}
                </Group>
              </Group>
            </Mask>
          </Canvas>
        </View>
      </GestureDetector>
    </ScreenFrame>
  );
}
