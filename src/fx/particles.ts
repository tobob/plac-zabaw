/**
 * A tiny particle system that lives entirely on the UI thread.
 * State is a plain array inside a shared value; gestures push particles, a frame callback steps them,
 * and a derived value records them into one SkPicture per frame. No React state per frame.
 */
import { PaintStyle, Skia, type SkCanvas, type SkColor } from '@shopify/react-native-skia';

import { addStar } from '@/lib/shapes';

export const Shape = { Circle: 0, Star: 1, Ribbon: 2, Sparkle: 3, Ring: 4 } as const;
export type ShapeKind = (typeof Shape)[keyof typeof Shape];

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  /** seconds lived / seconds to live */
  age: number;
  ttl: number;
  color: number;
  shape: ShapeKind;
  /** gravity in px/s² and air drag per second (0..1) */
  g: number;
  drag: number;
};

export function stepParticles(list: Particle[], dt: number): Particle[] {
  'worklet';
  const out: Particle[] = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    p.age += dt;
    if (p.age >= p.ttl) continue;
    const k = Math.pow(1 - p.drag, dt);
    p.vx *= k;
    p.vy = p.vy * k + p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    out.push(p);
  }
  return out;
}

/** Draws every particle; `colors` are pre-parsed SkColors indexed by `Particle.color`. */
export function drawParticles(canvas: SkCanvas, list: Particle[], colors: SkColor[]) {
  'worklet';
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  const path = Skia.PathBuilder.Make();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const t = p.age / p.ttl;
    // fade in fast, fade out slow: never pops in or out abruptly
    const alpha = Math.min(1, t * 12) * (1 - t * t);
    paint.setColor(colors[p.color % colors.length]);
    paint.setAlphaf(alpha);
    paint.setStyle(PaintStyle.Fill);
    switch (p.shape) {
      case Shape.Circle:
        canvas.drawCircle(p.x, p.y, p.size, paint);
        break;
      case Shape.Ring:
        paint.setStyle(PaintStyle.Stroke);
        paint.setStrokeWidth(p.size * 0.12 * (1 - t));
        canvas.drawCircle(p.x, p.y, p.size * (0.3 + t * 0.9), paint);
        break;
      case Shape.Star:
      case Shape.Sparkle: {
        path.reset();
        const sparkle = p.shape === Shape.Sparkle;
        const s = sparkle ? p.size * (1 - t * 0.6) : p.size;
        addStar(path, p.x, p.y, s, s * (sparkle ? 0.28 : 0.48), sparkle ? 4 : 5, p.rot);
        canvas.drawPath(path.detach(), paint);
        break;
      }
      case Shape.Ribbon: {
        canvas.save();
        canvas.translate(p.x, p.y);
        canvas.rotate((p.rot * 180) / Math.PI, 0, 0);
        // fake 3D flutter: the ribbon gets thinner as it "turns"
        const w = p.size * 1.6;
        const h = p.size * 0.7 * Math.abs(Math.cos(p.rot * 2.3));
        canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(-w / 2, -h / 2, w, h + 0.5), 2, 2), paint);
        canvas.restore();
        break;
      }
    }
  }
}
