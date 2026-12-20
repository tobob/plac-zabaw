import { Canvas, Fill, Group, ImageShader, LinearGradient, rect, Vertices, useTexture, vec, ImageSVG, Circle, RadialGradient, type SkPoint } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SvgXml } from 'react-native-svg';

import { ART, type ArtId } from '@/art/pastelki';
import { art } from '@/art/svg';
import { boing, play } from '@/audio/kit';
import { warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { useDemoFrame } from '@/dev/demo';
import { softTap } from '@/feedback/haptics';
import { accents, TOUCH } from '@/theme/tokens';

const GX = 10;
const GY = 10;
const CAST: ArtId[] = ['bee', 'hedgehog', 'strawberry', 'sheep', 'banana'];

function boingSound(f: number) {
  play(boing, f);
  softTap();
}

/**
 * Jelly: the picture is a 10x10 mesh. Drag a spot and the jelly stretches there (Gaussian pull), let go and
 * an under-damped spring wobbles it back, with a springy "boing". Pick another friend from the row.
 */
export default function Galareta() {
  const { width: W, height: H } = useWindowDimensions();
  const [pick, setPick] = useState<ArtId>('bee');
  const size = Math.min(W * 0.84, H * 0.6, 560);
  const ox = (W - size) / 2;
  const oy = H * 0.46 - size / 2;
  // texture at device resolution (pr x), so the jelly stays crisp; uv coordinates are in texture pixels
  const pr = Math.min(3, PixelRatio.get());
  const tex = useTexture(
    <Group transform={[{ scale: pr }]}>
      <ImageSVG svg={art(pick)} x={0} y={0} width={size} height={size} />
    </Group>,
    { width: Math.round(size * pr), height: Math.round(size * pr) },
  );

  // spring state: displacement (px) and velocity, pull point in mesh coordinates
  const st = useSharedValue({ dx: 0, dy: 0, vx: 0, vy: 0, px: size / 2, py: size / 2, held: false });
  const anchor = useSharedValue({ x: 0, y: 0 });

  useEffect(() => warmUp(), []);

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.033, (info.timeSincePreviousFrame ?? 16) / 1000);
    const s = st.get();
    if (s.held) return;
    const k = 190; // stiffness
    const c = 5.5; // damping: under-damped, visible 2-3 wobbles
    s.vx += (-k * s.dx - c * s.vx) * dt;
    s.vy += (-k * s.dy - c * s.vy) * dt;
    s.dx += s.vx * dt;
    s.dy += s.vy * dt;
    st.set({ ...s });
  });

  const { uvs, indices } = useMemo(() => {
    const uv: SkPoint[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) uv.push(vec((i / GX) * size * pr, (j / GY) * size * pr));
    for (let j = 0; j < GY; j++)
      for (let i = 0; i < GX; i++) {
        const a = j * (GX + 1) + i;
        const b = a + 1;
        const c = a + GX + 1;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    return { uvs: uv, indices: idx };
  }, [size, pr]);

  const verts = useDerivedValue(() => {
    const s = st.get();
    const sig = size * 0.3;
    const out: SkPoint[] = [];
    for (const q of uvs) {
      const qx = q.x / pr;
      const qy = q.y / pr;
      const ddx = qx - s.px;
      const ddy = qy - s.py;
      const g = Math.exp(-(ddx * ddx + ddy * ddy) / (2 * sig * sig));
      // keep the bottom edge a little planted: the jelly sits on the ground
      const plant = 1 - 0.6 * Math.max(0, (qy / size - 0.7) / 0.3);
      out.push(vec(qx + s.dx * g * plant, qy + s.dy * g * plant));
    }
    return out;
  });

  const pan = usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    onBegin: (e) => {
      const px = e.x - ox;
      const py = e.y - oy;
      anchor.set({ x: e.x, y: e.y });
      st.set({ dx: 0, dy: 0, vx: 0, vy: 0, px, py, held: true });
    },
    onUpdate: (e) => {
      const s = st.get();
      const m = size * 0.28;
      s.dx = Math.max(-m, Math.min(m, (e.x - anchor.get().x) * 0.8));
      s.dy = Math.max(-m, Math.min(m, (e.y - anchor.get().y) * 0.8));
      st.set({ ...s });
    },
    onFinalize: () => {
      const s = st.get();
      const pull = Math.hypot(s.dx, s.dy);
      s.held = false;
      st.set({ ...s });
      if (pull > 12) scheduleOnRN(boingSound, 190 + Math.min(120, pull));
    },
  });
  useDemoFrame((t) => {
    'worklet';
    if (t > 0.8 && t < 0.85) st.set({ dx: 0, dy: 0, vx: 0, vy: 0, px: size * 0.5, py: size * 0.3, held: true });
    if (t >= 0.85 && t < 1.3) {
      const s = st.get();
      const k = (t - 0.85) / 0.45;
      st.set({ ...s, dx: size * 0.2 * k, dy: -size * 0.16 * k, held: true });
    }
    if (t >= 1.3 && t < 1.34) st.set({ ...st.get(), held: false });
  });

  const chip = Math.min(TOUCH + 8, (W - 40) / CAST.length - 10);
  return (
    <ScreenFrame background={accents.peach.tint}>
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill}>
          <Canvas style={StyleSheet.absoluteFill} opaque>
            <Fill>
              <LinearGradient start={vec(0, 0)} end={vec(0, H)} colors={[accents.peach.tint, accents.rose.tint]} />
            </Fill>
            <Circle cx={W / 2} cy={oy + size * 0.98} r={size * 0.4}>
              <RadialGradient c={vec(W / 2, oy + size * 0.98)} r={size * 0.4} colors={['rgba(75,68,83,0.22)', 'rgba(75,68,83,0)']} />
            </Circle>
            <Group transform={[{ translateX: ox }, { translateY: oy }]}>
              <Group>
                <ImageShader image={tex} fit="fill" rect={rect(0, 0, size * pr, size * pr)} />
                <Vertices vertices={verts} textures={uvs} indices={indices} />
              </Group>
            </Group>
          </Canvas>
        </View>
      </GestureDetector>
      <View style={[styles.row, { bottom: Math.max(24, H * 0.05) }]}>
        {CAST.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={id}
            onPress={() => setPick(id)}
            style={[styles.chip, { width: chip, height: chip, borderColor: id === pick ? accents.peach.DEFAULT : 'transparent' }]}
          >
            <SvgXml xml={ART[id]} width={chip - 14} height={chip - 14} />
          </Pressable>
        ))}
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 10 },
  chip: { borderRadius: 24, borderWidth: 3, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center' },
});
