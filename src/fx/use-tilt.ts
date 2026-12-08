import { Platform } from 'react-native';
import { SensorType, useAnimatedSensor, useFrameCallback, useSharedValue } from 'react-native-reanimated';

/**
 * Phone tilt on the UI thread, from Reanimated's gravity sensor (no permission needed, no expo-sensors).
 *
 * - `angle`: roll in radians (+ = right edge down), absolute — for liquids that stay level with the world;
 * - `x`, `y`: -1..1 parallax offsets relative to how the phone was held a moment ago (slow high-pass),
 *   so a child lying on the sofa still gets a centred scene.
 * - `manual`: a finger fallback (the iOS Simulator has no sensors) — set it from a pan gesture.
 *
 * Sign conventions: iOS CoreMotion reports upright gravity as y = −g; Android reports y = +g.
 */
export function useTilt() {
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: 'auto', adjustToInterfaceOrientation: true });
  const angle = useSharedValue(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const base = useSharedValue({ x: 0, y: 0, ready: false });
  const manual = useSharedValue({ x: 0, y: 0, active: false });
  const flip = Platform.OS === 'android' ? -1 : 1;

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    const g = gravity.sensor.get();
    const gx = (g.x * flip) / 9.81;
    const gy = (-g.y * flip) / 9.81; // 1 when upright
    const has = Math.abs(g.x) + Math.abs(g.y) + Math.abs(g.z) > 0.5;
    let rawAngle = 0;
    let px = 0;
    let py = 0;
    if (has) {
      rawAngle = Math.atan2(gx, gy);
      if (!base.get().ready) base.set({ x: gx, y: g.z / 9.81, ready: true });
      const b = base.get();
      // high-pass: the "rest" pose follows the phone within ~3 s
      const k = Math.min(1, dt * 0.35);
      const nb = { x: b.x + (gx - b.x) * k, y: b.y + (g.z / 9.81 - b.y) * k, ready: true };
      base.set(nb);
      px = Math.max(-1, Math.min(1, (gx - nb.x) * 2.5));
      py = Math.max(-1, Math.min(1, (g.z / 9.81 - nb.y) * 2.5));
    }
    const m = manual.get();
    if (m.active) {
      rawAngle = m.x * 0.45;
      px = m.x;
      py = m.y;
    }
    // critically-damped-ish smoothing so sensor noise never jitters the picture
    const s = Math.min(1, dt * 6);
    angle.set(angle.get() + ((rawAngle - angle.get()) * s));
    x.set(x.get() + ((px - x.get()) * s));
    y.set(y.get() + ((py - y.get()) * s));
  });

  return { angle, x, y, manual, available: gravity.isAvailable };
}
