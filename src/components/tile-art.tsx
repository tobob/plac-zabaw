import {
  Blur,
  Canvas,
  Circle,
  ColorMatrix,
  Group,
  ImageSVG,
  LinearGradient,
  Paint,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';

import type { ArtId } from '@/art/pastelki';
import { art } from '@/art/svg';
import type { EffectId } from '@/effects/registry';
import { hash01, starPath } from '@/lib/shapes';
import { accents, type Accent, cream, ink, meadow, night, RAINBOW } from '@/theme/tokens';

/** Static Skia picture for each home tile: one clear motif, no text (the child "reads" the picture). */
export function TileArt({ id, size }: { id: EffectId; size: number }) {
  const s = size / 100; // draw in a 100×100 space
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group transform={[{ scale: s }]}>
        <Motif id={id} />
      </Group>
    </Canvas>
  );
}

function Motif({ id }: { id: EffectId }) {
  const stars = useMemo(() => starPath(50, 50, 22, 10), []);
  const heart = useMemo(
    () => Skia.Path.MakeFromSVGString('M50 80 C20 60 14 42 26 30 C36 21 46 26 50 34 C54 26 64 21 74 30 C86 42 80 60 50 80 Z')!,
    [],
  );
  const wave = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(0, 62);
    for (let x = 0; x <= 100; x += 4) p.lineTo(x, 62 + Math.sin(x / 9) * 4);
    p.lineTo(100, 100);
    p.lineTo(0, 100);
    p.close();
    return p.build();
  }, []);
  const trail = useMemo(() => Skia.Path.MakeFromSVGString('M14 72 C30 20 52 88 66 44 S88 30 90 22')!, []);

  switch (id) {
    case 'chmurka':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44}>
            <RadialGradient c={vec(36, 34)} r={60} colors={[accents.sun.tint, accents.sky.tint, accents.plum.tint]} />
          </Circle>
          <Group opacity={0.9}>
            <Blur blur={2.5} />
            <Circle cx={36} cy={56} r={14} color="white" />
            <Circle cx={50} cy={46} r={18} color="white" />
            <Circle cx={66} cy={55} r={13} color="white" />
            <RoundedRect x={24} y={54} width={54} height={16} r={8} color="white" />
          </Group>
          {[
            [28, 30, 1.6],
            [72, 32, 1.2],
            [62, 78, 1.4],
            [30, 78, 1],
          ].map(([x, y, r], i) => (
            <Circle key={i} cx={x} cy={y} r={r * 2} color={accents.sun.soft} opacity={0.8} />
          ))}
        </Group>
      );
    case 'konfetti':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.sun.tint} />
          {Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * Math.PI * 2;
            const d = 26 + hash01(i) * 14;
            return (
              <Circle key={i} cx={50 + Math.cos(a) * d} cy={50 + Math.sin(a) * d} r={3 + hash01(i + 9) * 3} color={RAINBOW[i % 7]} />
            );
          })}
          <Path path={stars} color={accents.sun.DEFAULT} />
          <Path path={stars} color={ink.DEFAULT} style="stroke" strokeWidth={3} strokeJoin="round" />
        </Group>
      );
    case 'brokat':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.plum.tint} />
          <Path path={trail} style="stroke" strokeWidth={10} strokeCap="round">
            <LinearGradient start={vec(14, 72)} end={vec(90, 22)} colors={[...RAINBOW]} />
          </Path>
          {[
            [24, 30],
            [78, 62],
            [56, 22],
            [40, 80],
          ].map(([x, y], i) => (
            <Path key={i} path={starPath(x, y, 6, 2, 4)} color={accents.sun.DEFAULT} />
          ))}
        </Group>
      );
    case 'galaretki':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.rose.tint} />
          <Group
            layer={
              <Paint>
                <Blur blur={6} />
                <ColorMatrix matrix={[1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 22, -9]} />
              </Paint>
            }
          >
            <Circle cx={36} cy={46} r={18} color={accents.rose.DEFAULT} />
            <Circle cx={62} cy={56} r={16} color={accents.rose.DEFAULT} />
            <Circle cx={56} cy={30} r={9} color={accents.rose.DEFAULT} />
          </Group>
          <Circle cx={30} cy={40} r={4} color="white" opacity={0.7} />
        </Group>
      );
    case 'koszyk':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.leaf.tint} />
          <RoundedRect x={20} y={58} width={60} height={26} r={8} color={accents.peach.soft} />
          <RoundedRect x={20} y={58} width={60} height={26} r={8} color={ink.DEFAULT} style="stroke" strokeWidth={3} />
          <ImageSVG svg={art('apple')} x={30} y={14} width={40} height={40} />
        </Group>
      );
    case 'staw':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.sky.tint} />
          <Group clip={Skia.RRectXY(Skia.XYWHRect(6, 6, 88, 88), 44, 44)}>
            <Path path={wave} color={accents.sky.soft} />
            <ImageSVG svg={art('duck')} x={30} y={34} width={36} height={36} />
          </Group>
        </Group>
      );
    case 'laka':
      return (
        <Group clip={Skia.RRectXY(Skia.XYWHRect(6, 6, 88, 88), 44, 44)}>
          <Rect x={0} y={0} width={100} height={100}>
            <LinearGradient start={vec(0, 0)} end={vec(0, 100)} colors={[meadow.sky, cream.DEFAULT, meadow.blush]} />
          </Rect>
          <Circle cx={30} cy={98} r={46} color={meadow.hillFar} />
          <Circle cx={84} cy={110} r={52} color={meadow.hillNear} />
          <ImageSVG svg={art('sheep')} x={40} y={44} width={38} height={38} />
        </Group>
      );
    case 'niebo':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44}>
            <LinearGradient start={vec(0, 6)} end={vec(0, 94)} colors={[night.top, night.bottom]} />
          </Circle>
          <Path
            path={Skia.Path.MakeFromSVGString('M14 56 C30 40 50 64 86 44')!}
            style="stroke"
            strokeWidth={10}
            strokeCap="round"
            color={accents.leaf.soft}
            opacity={0.5}
          >
            <Blur blur={4} />
          </Path>
          {Array.from({ length: 9 }, (_, i) => (
            <Circle key={i} cx={22 + hash01(i * 3) * 56} cy={22 + hash01(i * 7) * 30} r={1.4 + hash01(i) * 1.6} color={night.star} />
          ))}
          <Path path={starPath(62, 68, 9, 4)} color={accents.sun.DEFAULT} />
        </Group>
      );
    case 'banki':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.sky.tint} />
          {[
            [40, 44, 20],
            [68, 64, 12],
            [62, 28, 8],
          ].map(([x, y, r], i) => (
            <Group key={i}>
              <Circle cx={x} cy={y} r={r}>
                <RadialGradient c={vec(x - r * 0.3, y - r * 0.3)} r={r * 1.2} colors={['#FFFFFF', accents.plum.soft, accents.sky.soft]} />
              </Circle>
              <Circle cx={x} cy={y} r={r} color={ink.DEFAULT} opacity={0.25} style="stroke" strokeWidth={1.5} />
              <Circle cx={x - r * 0.4} cy={y - r * 0.4} r={r * 0.18} color="white" />
            </Group>
          ))}
        </Group>
      );
    case 'ksztalty':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.peach.tint} />
          <Path path={heart} color={accents.peach.DEFAULT} />
          <Path path={heart} color={ink.DEFAULT} style="stroke" strokeWidth={3} strokeJoin="round" />
        </Group>
      );
    case 'cymbalki':
      return (
        <Group>
          <Circle cx={50} cy={50} r={44} color={accents.berry.tint} />
          {RAINBOW.slice(0, 6).map((c, i) => (
            <RoundedRect key={i} x={18 + i * 11} y={26 + i * 3} width={9} height={50 - i * 6} r={4} color={c} />
          ))}
        </Group>
      );
  }
}

/** Tile art for the "Wow" screens: a soft accent disc with a Pastelki picture on it. */
export function WowTile({ art: id, accent, size }: { art: ArtId; accent: Accent; size: number }) {
  const s = size / 100;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group transform={[{ scale: s }]}>
        <Circle cx={50} cy={50} r={44}>
          <RadialGradient c={vec(36, 30)} r={70} colors={['#FFFFFF', accents[accent].soft, accents[accent].DEFAULT]} />
        </Circle>
        <Group transform={[{ translateX: 17 }, { translateY: 17 }, { scale: 0.66 }]}>
          <ImageSVG svg={art(id)} x={0} y={0} width={100} height={100} />
        </Group>
      </Group>
    </Canvas>
  );
}
