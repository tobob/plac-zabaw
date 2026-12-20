import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

function report(name: string, avg: number, worst: number, frames: number) {
  console.log(`[fps] ${name} avg=${avg.toFixed(1)}fps worst-frame=${worst.toFixed(0)}ms frames=${frames}`);
}

/** Dev only: logs UI-thread frame rate every 3 s to the Metro console (`[fps] <name> ...`). Release builds do nothing. */
export function useFpsLog(name: string) {
  const acc = useSharedValue({ n: 0, sum: 0, worst: 0 });
  useFrameCallback((info) => {
    'worklet';
    const dt = info.timeSincePreviousFrame;
    if (dt == null || dt <= 0) return;
    const a = acc.get();
    a.n += 1;
    a.sum += dt;
    if (dt > a.worst) a.worst = dt;
    if (a.sum >= 3000) {
      scheduleOnRN(report, name, (a.n * 1000) / a.sum, a.worst, a.n);
      acc.set({ n: 0, sum: 0, worst: 0 });
    } else acc.set(a);
  }, __DEV__);
}
