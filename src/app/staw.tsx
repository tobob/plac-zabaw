import { Canvas, Group, ImageSVG, LinearGradient, Path, Picture, Rect, Skia, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { art } from '@/art/svg';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { useTilt } from '@/fx/use-tilt';
import { hash01 } from '@/lib/shapes';
import { accents, cream, meadow } from '@/theme/tokens';

const MIN_LEVEL = 0.18;
const MAX_LEVEL = 0.78;

type Water = {
  level: number;
  slope: number;
  slopeV: number;
  energy: number;
  t: number;
  duckX: number;
  duckV: number;
  pouring: boolean;
  px: number;
  py: number;
};

function surface(w: Water, x: number, W: number, H: number) {
  'worklet';
  const base = H * (1 - w.level);
  const a = 6 + w.energy * 16;
  return (
    base +
    w.slope * (x - W / 2) +
    a * (0.6 * Math.sin(x * 0.012 + w.t * 1.6) + 0.4 * Math.sin(x * 0.027 - w.t * 2.3)) +
    w.energy * 10 * Math.sin(x * 0.05 - w.t * 5)
  );
}

/**
 * 5. Liquid wave fill: hold above the water to pour and fill the pond; it drains slowly by itself.
 * The surface is a sum of travelling sines plus a "slosh" spring driven by the gravity sensor
 * (and by stirring the water with a finger, which also works in the Simulator). The duck rides it.
 */
export default function Staw() {
  const { width: W, height: H } = useWindowDimensions();
  const tilt = useTilt();
  const drops = useMemo(() => [accents.sky.DEFAULT, accents.sky.soft, '#FFFFFF'], []);
  const { spawn, picture: dropPic } = useParticles(drops, W, H);
  const water = useSharedValue<Water>({
    level: 0.32,
    slope: 0,
    slopeV: 0,
    energy: 0,
    t: 0,
    duckX: W * 0.55,
    duckV: 0,
    pouring: false,
    px: 0,
    py: 0,
  });
  const n = useSharedValue(0);
  const duckSize = Math.min(W, H) * 0.24;
  const fishSize = Math.min(W, H) * 0.16;

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.033, (info.timeSincePreviousFrame ?? 16) / 1000);
    const w = { ...water.get() };
    w.t += dt;
    // water stays level with the world: on screen its slope is −tan(roll); an underdamped spring sloshes
    const target = -Math.tan(Math.max(-0.6, Math.min(0.6, tilt.angle.get())));
    w.slopeV += ((target - w.slope) * 14 - w.slopeV * 1.6) * dt;
    w.slope += w.slopeV * dt;
    w.energy *= Math.pow(0.35, dt);
    if (w.pouring) {
      w.level = Math.min(MAX_LEVEL, w.level + dt * 0.07);
      w.energy = Math.min(1, w.energy + dt * 1.2);
      n.set(n.get() + (1));
      if (n.get() % 2 === 0) {
        const s = n.get();
        const list: Particle[] = [];
        for (let k = 0; k < 2; k++) {
          list.push({
            x: w.px + (hash01(s + k) - 0.5) * 18,
            y: w.py,
            vx: (hash01(s * 3 + k) - 0.5) * 40,
            vy: 80,
            rot: 0,
            vr: 0,
            size: 5 + hash01(s * 7 + k) * 5,
            age: 0,
            // fall time until the surface, roughly
            ttl: Math.max(0.15, Math.sqrt((2 * Math.max(10, surface(w, w.px, W, H) - w.py)) / 1400)),
            color: k + s,
            shape: Shape.Circle,
            g: 1400,
            drag: 0,
          });
        }
        spawn(list);
      }
    } else {
      w.level = Math.max(MIN_LEVEL, w.level - dt * 0.006);
    }
    // the duck slides gently downhill and bobs back from the edges
    const ds = (surface(w, w.duckX + 4, W, H) - surface(w, w.duckX - 4, W, H)) / 8;
    w.duckV += (ds * 900 - w.duckV * 0.9) * dt;
    if (w.duckX < duckSize) w.duckV += (duckSize - w.duckX) * 6 * dt;
    if (w.duckX > W - duckSize) w.duckV -= (w.duckX - (W - duckSize)) * 6 * dt;
    w.duckX += w.duckV * dt;
    water.set(w);
  });

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      const w = { ...water.get() };
      if (e.y < surface(w, e.x, W, H) - 10) {
        w.pouring = true;
        w.px = e.x;
        w.py = e.y;
      } else {
        w.energy = Math.min(1, w.energy + 0.25);
      }
      water.set(w);
    },
    onUpdate: (e) => {
      const w = { ...water.get() };
      if (w.pouring) {
        w.px = e.x;
        w.py = e.y;
      } else {
        // stirring: finger speed pushes the slosh spring
        w.slopeV += (e.changeX ?? 0) * 0.0009;
        w.energy = Math.min(1, w.energy + Math.abs(e.changeX ?? 0) * 0.002);
      }
      water.set(w);
    },
    onFinalize: () => {
      water.set({ ...water.get(), pouring: false });
    },
  });

  const paths = useDerivedValue(() => {
    const w = water.get();
    const front = Skia.PathBuilder.Make();
    const back = Skia.PathBuilder.Make();
    const step = 8;
    front.moveTo(0, H);
    back.moveTo(0, H);
    for (let x = 0; x <= W + step; x += step) {
      const y = surface(w, x, W, H);
      front.lineTo(x, y);
      back.lineTo(x, y - 10 + 6 * Math.sin(x * 0.02 + w.t * 1.1 + 1));
    }
    front.lineTo(W, H);
    back.lineTo(W, H);
    front.close();
    back.close();
    return { front: front.build(), back: back.build() };
  });
  const frontPath = useDerivedValue(() => paths.get().front);
  const backPath = useDerivedValue(() => paths.get().back);

  const duck = useDerivedValue(() => {
    const w = water.get();
    const y = surface(w, w.duckX, W, H);
    const slope = (surface(w, w.duckX + 10, W, H) - surface(w, w.duckX - 10, W, H)) / 20;
    return [
      { translateX: w.duckX },
      { translateY: y - duckSize * 0.32 },
      { rotate: Math.atan(slope) },
      { translateX: -duckSize / 2 },
      { translateY: -duckSize / 2 },
    ];
  });
  const fish = useDerivedValue(() => {
    const w = water.get();
    const top = surface(w, W / 2, W, H);
    const depth = H - top;
    const fx = W / 2 + Math.sin(w.t * 0.35) * (W * 0.32);
    const dir = Math.cos(w.t * 0.35) >= 0 ? 1 : -1;
    return [
      { translateX: fx },
      { translateY: top + depth * 0.55 + Math.sin(w.t * 1.3) * 8 },
      { scaleX: dir },
      { translateX: -fishSize / 2 },
      { translateY: -fishSize / 2 },
    ];
  });
  const fishOpacity = useDerivedValue(() => {
    const depth = water.get().level * H;
    return Math.max(0, Math.min(1, (depth - fishSize * 1.6) / fishSize));
  });

  // demo autopilot: pour for a few seconds
  useDemoFrame((t) => {
    'worklet';
    if (t > 0.4 && t < 3.4) {
      water.set({ ...water.get(), pouring: true, px: W * (0.35 + 0.12 * Math.sin(t * 1.3)), py: H * 0.22 });
    } else if (t >= 3.4 && water.get().pouring) {
      water.set({ ...water.get(), pouring: false });
    }
  });

  return (
    <ScreenFrame background={meadow.sky}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Rect x={0} y={0} width={W} height={H}>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[meadow.sky, cream.DEFAULT, meadow.blush]} />
          </Rect>
          <Path path={backPath} color={accents.sky.soft} opacity={0.6} />
          <Group opacity={fishOpacity} transform={fish}>
            <ImageSVG svg={art('fish')} x={0} y={0} width={fishSize} height={fishSize} />
          </Group>
          <Path path={frontPath} opacity={0.88}>
            <LinearGradient start={vec(0, H * 0.3)} end={vec(0, H)} colors={[accents.sky.soft, accents.sky.DEFAULT]} />
          </Path>
          <Path path={frontPath} style="stroke" strokeWidth={4} color="#FFFFFF" opacity={0.7} />
          <Group transform={duck}>
            <ImageSVG svg={art('duck')} x={0} y={0} width={duckSize} height={duckSize} />
          </Group>
          <Picture picture={dropPic} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
