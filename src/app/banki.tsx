import {
  Canvas,
  BlendMode,
  createPicture,
  LinearGradient,
  PaintStyle,
  Picture,
  Rect,
  Skia,
  TileMode,
  vec,
  type SkCanvas,
} from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { plop, warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoBeats } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01 } from '@/lib/shapes';
import { accents } from '@/theme/tokens';

type Bubble = { x: number; y: number; r: number; vy: number; ph: number; wait: number; seed: number };

const COUNT = 9;

function popSound(size01: number) {
  plop(size01);
  softTap();
}

/**
 * 8. Bubble pop: iridescent bubbles rise with a wobble; tap one to pop it with a droplet burst,
 * a soft "plop" (react-native-audio-api) and a haptic. Popped bubbles come back from below later.
 */
export default function Banki() {
  const { width: W, height: H } = useWindowDimensions();
  const u = Math.min(W, H);
  const rMin = Math.max(42, u * 0.09);
  const rMax = Math.max(70, u * 0.16);
  const dropColors = useMemo(() => [accents.sky.soft, accents.plum.soft, accents.rose.soft, '#FFFFFF'], []);
  const { spawn, picture: burst } = useParticles(dropColors, W, H);
  const bubbles = useSharedValue<Bubble[]>(
    Array.from({ length: COUNT }, (_, i) => ({
      x: rMax + hash01(i * 4.1) * (W - rMax * 2),
      y: H * 0.2 + hash01(i * 2.7) * H * 0.9,
      r: rMin + hash01(i * 9.3) * (rMax - rMin),
      vy: 26 + hash01(i * 5.5) * 30,
      ph: hash01(i) * 6.28,
      wait: 0,
      seed: i,
    })),
  );
  const time = useSharedValue(0);

  useEffect(() => warmUp(), []);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    time.set(time.get() + (dt));
    const list = bubbles.get();
    for (const b of list) {
      if (b.wait > 0) {
        b.wait -= dt;
        if (b.wait <= 0) {
          b.seed += 17;
          b.r = rMin + hash01(b.seed) * (rMax - rMin);
          b.x = b.r + hash01(b.seed * 1.3) * (W - b.r * 2);
          b.y = H + b.r;
        }
        continue;
      }
      b.y -= b.vy * dt;
      if (b.y < -b.r * 1.2) b.y = H + b.r;
    }
    bubbles.set(list.slice());
  });

  const popAt = (x: number, y: number) => {
    'worklet';
    const list = bubbles.get();
    const t = time.get();
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (b.wait > 0) continue;
      const bx = b.x + Math.sin(t * 0.9 + b.ph) * 14;
      // generous hit area: little fingers are not precise
      if (Math.hypot(x - bx, y - b.y) < b.r + 18) {
        const parts: Particle[] = [
          { x: bx, y: b.y, vx: 0, vy: 0, rot: 0, vr: 0, size: b.r * 1.3, age: 0, ttl: 0.45, color: 3, shape: Shape.Ring, g: 0, drag: 0 },
        ];
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const sp = 160 + hash01(k + b.seed) * 220;
          parts.push({
            x: bx + Math.cos(a) * b.r * 0.9,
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
            g: 600,
            drag: 0.9,
          });
        }
        spawn(parts);
        b.wait = 1.5 + hash01(b.seed * 2.2) * 2;
        bubbles.set(list.slice());
        scheduleOnRN(popSound, (b.r - rMin) / (rMax - rMin));
        return;
      }
    }
  };

  const tap = useTapGesture({
    onActivate: (e) => {
      popAt(e.x, e.y);
    },
  });

  // demo autopilot: pop whichever bubble is fully on screen
  useDemoBeats([0.8, 1.6, 2.3, 3.1], () => {
    'worklet';
    const t = time.get();
    for (const b of bubbles.get()) {
      if (b.wait > 0 || b.y < H * 0.2 || b.y > H * 0.85) continue;
      popAt(b.x + Math.sin(t * 0.9 + b.ph) * 14, b.y);
      return;
    }
  });

  const picture = useDerivedValue(() => {
    const list = bubbles.get();
    const t = time.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const fill = Skia.Paint();
        fill.setAntiAlias(true);
        const rim = Skia.Paint();
        rim.setAntiAlias(true);
        rim.setStyle(PaintStyle.Stroke);
        const shine = Skia.Paint();
        shine.setAntiAlias(true);
        shine.setColor(Skia.Color('white'));
        for (const b of list) {
          if (b.wait > 0) continue;
          const x = b.x + Math.sin(t * 0.9 + b.ph) * 14;
          // wobble: the bubble breathes wider/taller in opposite phase
          const wx = b.r * (1 + 0.045 * Math.sin(t * 3.1 + b.ph));
          const wy = b.r * (1 - 0.045 * Math.sin(t * 3.1 + b.ph));
          const rect = Skia.XYWHRect(x - wx, b.y - wy, wx * 2, wy * 2);
          // iridescence: a slowly rotating sweep of pastel hues, mostly transparent in the middle
          const hue = Skia.Shader.MakeSweepGradient(
            x,
            b.y,
            [
              Skia.Color('rgba(169,205,241,0.55)'),
              Skia.Color('rgba(210,189,232,0.55)'),
              Skia.Color('rgba(248,202,218,0.55)'),
              Skia.Color('rgba(251,229,158,0.5)'),
              Skia.Color('rgba(174,221,181,0.5)'),
              Skia.Color('rgba(169,205,241,0.55)'),
            ],
            null,
            TileMode.Clamp,
            Skia.Matrix().translate(x, b.y).rotate(t * 0.4 + b.ph).translate(-x, -b.y),
          );
          const center = Skia.Shader.MakeRadialGradient(
            vec(x, b.y),
            b.r,
            [Skia.Color('rgba(255,255,255,0.05)'), Skia.Color('rgba(255,255,255,0.0)'), Skia.Color('rgba(255,255,255,1)')],
            [0, 0.62, 1],
            TileMode.Clamp,
          );
          fill.setShader(Skia.Shader.MakeBlend(BlendMode.Modulate, hue, center));
          canvas.drawOval(rect, fill);
          rim.setShader(hue);
          rim.setStrokeWidth(3);
          canvas.drawOval(rect, rim);
          shine.setAlphaf(0.85);
          canvas.drawOval(Skia.XYWHRect(x - wx * 0.55, b.y - wy * 0.62, wx * 0.34, wy * 0.2), shine);
          shine.setAlphaf(0.6);
          canvas.drawCircle(x + wx * 0.42, b.y + wy * 0.45, b.r * 0.07, shine);
        }
      },
      { width: W, height: H },
    );
  });

  return (
    <ScreenFrame background={accents.sky.tint}>
      <GestureDetector gesture={tap}>
        <Canvas style={{ flex: 1 }}>
          <Rect x={0} y={0} width={W} height={H}>
            <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[accents.sky.tint, accents.plum.tint]} />
          </Rect>
          <Picture picture={picture} />
          <Picture picture={burst} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
