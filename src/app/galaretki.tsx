import { Blur, Canvas, ColorMatrix, createPicture, Group, Paint, Picture, Skia, type SkCanvas } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { accents } from '@/theme/tokens';

type Blob = { x: number; y: number; vx: number; vy: number; hx: number; hy: number; r: number; c: number; held: boolean };

const COLORS = [accents.rose.DEFAULT, accents.plum.DEFAULT, accents.sky.DEFAULT, accents.peach.DEFAULT, accents.leaf.DEFAULT];
const MAX_BLOBS = 10;

/**
 * 3. Jelly blobs (metaballs).
 * The blobs are drawn blurred into a layer; a colour matrix then multiplies alpha and subtracts a threshold,
 * so blurry edges that overlap snap into one gooey surface. Each blob's outline also wobbles with time
 * and stretches along its velocity, so it feels like jelly while dragging.
 */
export default function Galaretki() {
  const { width, height } = useWindowDimensions();
  const colors = useMemo(() => COLORS.map((c) => Skia.Color(c)), []);
  const unit = Math.min(width, height);
  const blobs = useSharedValue<Blob[]>(
    [
      [0.3, 0.35, 0.16],
      [0.68, 0.42, 0.13],
      [0.45, 0.62, 0.15],
      [0.72, 0.72, 0.1],
      [0.25, 0.75, 0.09],
    ].map(([fx, fy, fr], i) => ({
      x: fx * width,
      y: fy * height,
      vx: 0,
      vy: 0,
      hx: fx * width,
      hy: fy * height,
      r: fr * unit,
      c: i,
      held: false,
    })),
  );
  const held = useSharedValue(-1);
  const finger = useSharedValue({ x: 0, y: 0 });
  const time = useSharedValue(0);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    time.set(time.get() + (dt));
    const list = blobs.get();
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (i === held.get()) {
        // follow the finger with a soft spring (feels heavy, never teleports)
        const ax = (finger.get().x - b.x) * 160 - b.vx * 18;
        const ay = (finger.get().y - b.y) * 160 - b.vy * 18;
        b.vx += ax * dt;
        b.vy += ay * dt;
      } else {
        // drift home slowly + a tiny ambient sway
        const sway = Math.sin(time.get() * 0.6 + i * 1.7) * 10;
        const ax = (b.hx + sway - b.x) * 6 - b.vx * 3.2;
        const ay = (b.hy + Math.cos(time.get() * 0.5 + i) * 8 - b.y) * 6 - b.vy * 3.2;
        b.vx += ax * dt;
        b.vy += ay * dt;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    blobs.set(list.slice());
  });

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      finger.set({ x: e.x, y: e.y });
      const list = blobs.get();
      let best = -1;
      let bestD = 1e9;
      for (let i = 0; i < list.length; i++) {
        const d = Math.hypot(list[i].x - e.x, list[i].y - e.y) - list[i].r;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD < 40) {
        held.set(best);
      } else if (list.length < MAX_BLOBS) {
        // touching empty space makes a new little jelly right under the finger
        list.push({ x: e.x, y: e.y, vx: 0, vy: 0, hx: e.x, hy: e.y, r: unit * 0.07, c: list.length, held: false });
        blobs.set(list.slice());
        held.set(list.length - 1);
      } else {
        held.set(best);
      }
      scheduleOnRN(softTap);
    },
    onUpdate: (e) => {
      finger.set({ x: e.x, y: e.y });
    },
    onFinalize: () => {
      const i = held.get();
      if (i >= 0) {
        // where you let go becomes its new home
        const b = blobs.get()[i];
        b.hx = Math.min(width - b.r, Math.max(b.r, finger.get().x));
        b.hy = Math.min(height - b.r, Math.max(b.r, finger.get().y));
      }
      held.set(-1);
    },
  });

  const picture = useDerivedValue(() => {
    const list = blobs.get();
    const t = time.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        const path = Skia.PathBuilder.Make();
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const speed = Math.hypot(b.vx, b.vy);
          const stretch = Math.min(0.35, speed / 2400);
          const dir = Math.atan2(b.vy, b.vx);
          path.reset();
          const N = 28;
          for (let k = 0; k <= N; k++) {
            const a = (k / N) * Math.PI * 2;
            const wob = 1 + 0.045 * Math.sin(a * 3 + t * 2.4 + i) + 0.03 * Math.sin(a * 5 - t * 3.1 + i * 2);
            // stretch along velocity, squash across it (area roughly preserved)
            const rel = a - dir;
            const sx = 1 + stretch;
            const sy = 1 / (1 + stretch);
            const lx = Math.cos(rel) * b.r * wob * sx;
            const ly = Math.sin(rel) * b.r * wob * sy;
            const x = b.x + lx * Math.cos(dir) - ly * Math.sin(dir);
            const y = b.y + lx * Math.sin(dir) + ly * Math.cos(dir);
            if (k === 0) path.moveTo(x, y);
            else path.lineTo(x, y);
          }
          path.close();
          paint.setColor(colors[b.c % colors.length]);
          canvas.drawPath(path.detach(), paint);
        }
      },
      { width, height },
    );
  });

  const shine = useDerivedValue(() => {
    const list = blobs.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        paint.setColor(Skia.Color('white'));
        paint.setAlphaf(0.55);
        for (const b of list) {
          canvas.drawCircle(b.x - b.r * 0.38, b.y - b.r * 0.4, b.r * 0.16, paint);
          canvas.drawCircle(b.x - b.r * 0.12, b.y - b.r * 0.55, b.r * 0.07, paint);
        }
      },
      { width, height },
    );
  });

  // demo autopilot: drag the big jelly across the others
  useDemoFrame((t) => {
    'worklet';
    if (t < 0.4) return;
    if (t < 3.4) {
      if (held.get() < 0) held.set(0);
      const p = (t - 0.4) / 3;
      finger.set({ x: width * (0.3 + 0.42 * p), y: height * (0.35 + 0.32 * Math.sin(p * Math.PI)) });
    } else if (held.get() === 0) {
      held.set(-1);
    }
  });

  return (
    <ScreenFrame background={accents.rose.tint}>
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Group
            layer={
              <Paint>
                <Blur blur={unit * 0.035} />
                {/* alpha' = 40·alpha − 18: soft edges become a crisp gooey outline */}
                <ColorMatrix matrix={[1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 40, -18]} />
              </Paint>
            }
          >
            <Picture picture={picture} />
          </Group>
          <Picture picture={shine} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
