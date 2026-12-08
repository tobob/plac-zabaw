import {
  BlurStyle,
  Canvas,
  createPicture,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  type SkCanvas,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { paletteAt, rgb01 } from '@/lib/color';
import { hash01 } from '@/lib/shapes';
import { accents, RAINBOW } from '@/theme/tokens';

type Pt = { x: number; y: number; age: number; d: number };

const TTL = 1.1; // seconds a trail point lives
const WIDTH = 26;

/**
 * 2. Rainbow glitter finger trail.
 * Pan points live in a shared array; every frame they age, the trail is re-recorded with a rainbow that
 * follows the travelled distance and a width that tapers with age. Sparkles fall off the stroke.
 */
export default function Brokat() {
  const { width, height } = useWindowDimensions();
  const pal = useMemo(() => RAINBOW.map(rgb01), []);
  const sparkleColors = useMemo(() => ['#FFFFFF', accents.sun.DEFAULT, accents.sun.soft, accents.rose.soft], []);
  const { spawn, picture: sparkles } = useParticles(sparkleColors, width, height);
  const pts = useSharedValue<Pt[]>([]);
  const dist = useSharedValue(0);
  const tick = useSharedValue(0);
  const seed = useSharedValue(0);

  useFrameCallback((info) => {
    'worklet';
    if (pts.get().length === 0) return;
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    const next: Pt[] = [];
    for (const p of pts.get()) {
      p.age += dt;
      if (p.age < TTL) next.push(p);
    }
    pts.set(next);
    tick.set(tick.get() + (1));
  });

  const add = (x: number, y: number, fresh: boolean) => {
    'worklet';
    const list = pts.get();
    const last = list.length > 0 ? list[list.length - 1] : null;
    if (!fresh && last) {
      const step = Math.hypot(x - last.x, y - last.y);
      if (step < 2) return;
      dist.set(dist.get() + (step));
    } else {
      dist.set(dist.get() + (400)); // a new stroke starts on a new colour, and is not joined to the old one
    }
    list.push({ x, y, age: 0, d: dist.get() });
    pts.set(list.slice());
    seed.set(seed.get() + (1));
    const s = seed.get();
    if (hash01(s) < 0.55) {
      const sp: Particle[] = [];
      const k = hash01(s * 3);
      sp.push({
        x: x + (k - 0.5) * WIDTH,
        y: y + (hash01(s * 5) - 0.5) * WIDTH,
        vx: (hash01(s * 7) - 0.5) * 60,
        vy: 30 + hash01(s * 11) * 60,
        rot: k * 3,
        vr: (k - 0.5) * 4,
        size: 5 + k * 9,
        age: 0,
        ttl: 0.9 + k * 0.9,
        color: s,
        shape: Shape.Sparkle,
        g: 90,
        drag: 0.6,
      });
      spawn(sp);
    }
  };

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      add(e.x, e.y, true);
    },
    onUpdate: (e) => {
      add(e.x, e.y, false);
    },
  });

  const trail = useDerivedValue(() => {
    void tick.get();
    const list = pts.get();
    return createPicture(
      (canvas: SkCanvas) => {
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        paint.setStyle(PaintStyle.Stroke);
        paint.setStrokeCap(StrokeCap.Round);
        const glow = Skia.Paint();
        glow.setAntiAlias(true);
        glow.setStyle(PaintStyle.Stroke);
        glow.setStrokeCap(StrokeCap.Round);
        glow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 10, true));
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < list.length; i++) {
            const a = list[i - 1];
            const b = list[i];
            if (b.d - a.d > 200) continue; // stroke boundary
            const life = 1 - Math.max(0, b.age) / TTL;
            const c = paletteAt(pal, b.d / 90, pass === 0 ? 0.35 * life : life);
            const p = pass === 0 ? glow : paint;
            p.setColor(c);
            p.setStrokeWidth(pass === 0 ? WIDTH * 1.8 * life : WIDTH * (0.25 + 0.75 * life));
            canvas.drawLine(a.x, a.y, b.x, b.y, p);
          }
        }
      },
      { width, height },
    );
  });

  // demo autopilot: one slow figure-eight stroke
  const demoStarted = useSharedValue(false);
  useDemoFrame((t) => {
    'worklet';
    if (t < 0.3 || t > 3.6) return;
    const a = ((t - 0.3) / 3.3) * Math.PI * 3;
    add(width * (0.5 + 0.32 * Math.sin(a)), height * (0.5 + 0.22 * Math.sin(a * 2)), !demoStarted.get());
    demoStarted.set(true);
  });

  return (
    <ScreenFrame background="#2E2A3A">
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Picture picture={trail} />
          <Picture picture={sparkles} />
        </Canvas>
      </GestureDetector>
    </ScreenFrame>
  );
}
