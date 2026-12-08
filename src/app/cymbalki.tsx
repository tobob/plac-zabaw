import { Canvas, createPicture, PaintStyle, Picture, Skia, type SkCanvas } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PENTATONIC, reportedLatency, strike, warmUp } from '@/audio/synth';
import { ScreenFrame } from '@/components/screen-frame';
import { DEMO, useDemoFrame } from '@/dev/demo';
import { tick } from '@/feedback/haptics';
import { Shape, type Particle } from '@/fx/particles';
import { useParticles } from '@/fx/use-particles';
import { hash01 } from '@/lib/shapes';
import { accents, cream, FONT, ink, RAINBOW } from '@/theme/tokens';

const BARS = PENTATONIC.length;
const BAR_COLORS = [...RAINBOW, accents.berry.soft];

type Lat = { dispatch: number; base: number; output: number; total: number; n: number };

/**
 * 10. Xylophone: eight pastel bars in C major pentatonic (no wrong notes), drag across for a glissando.
 * The gesture runs on the UI thread; when the finger enters a new bar it stamps the time and schedules
 * the strike on the JS thread, where react-native-audio-api starts the oscillators. The adult overlay
 * shows: touch→JS dispatch (measured) + audio buffer + device output latency (reported by the engine).
 * Not counted: the touchscreen's own scan delay (≈ 10–20 ms, hardware) — so the real total is a bit higher.
 */
export default function Cymbalki() {
  const { width: W, height: H } = useWindowDimensions();
  const portrait = H >= W;
  const hits = useSharedValue<number[]>(Array.from({ length: BARS }, () => 0));
  const current = useSharedValue(-1);
  const { spawn, picture: notes } = useParticles(RAINBOW, W, H);
  const insets = useSafeAreaInsets();
  const [showLat, setShowLat] = useState(DEMO);
  const [lat, setLat] = useState<Lat | null>(null);
  const samples = useRef<number[]>([]);
  const colors = useMemo(() => BAR_COLORS.map((c) => Skia.Color(c)), []);

  useEffect(() => warmUp(), []);

  // geometry: bars along the long axis; low notes are the longest
  const pad = Math.min(W, H) * 0.08;
  // leave room for the back button (76 pt + safe area) above the first bar
  const top = portrait ? insets.top + 104 : insets.top + 24;
  const startMain = portrait ? top : insets.left + 120;
  const span = portrait ? (H - top - pad - insets.bottom) / BARS : (W - startMain - pad - insets.right) / BARS;
  const crossCenter = portrait ? W / 2 : H / 2;
  const crossMax = (portrait ? W : H) - pad * 2;

  const play = (i: number, touchedAt: number) => {
    const dispatch = Date.now() - touchedAt;
    strike(PENTATONIC[i]);
    tick();
    const { base, output } = reportedLatency();
    const s = samples.current;
    s.push(dispatch);
    if (s.length > 20) s.shift();
    const sorted = [...s].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    setLat({ dispatch: med, base: base * 1000, output: output * 1000, total: med + (base + output) * 1000, n: s.length });
  };

  const hitBar = (x: number, y: number) => {
    'worklet';
    const along = portrait ? y : x;
    const i = Math.floor((along - startMain) / span);
    return i >= 0 && i < BARS ? i : -1;
  };

  const strikeAt = (i: number, x: number, y: number) => {
    'worklet';
    const h = hits.get().slice();
    h[i] = 1;
    hits.set(h);
    const list: Particle[] = [];
    const s = Date.now() % 997;
    list.push({ x, y, vx: 0, vy: 0, rot: 0, vr: 0, size: span * 0.9, age: 0, ttl: 0.5, color: i, shape: Shape.Ring, g: 0, drag: 0 });
    list.push({
      x,
      y,
      vx: (hash01(s) - 0.5) * 80,
      vy: -160 - hash01(s * 3) * 80,
      rot: 0,
      vr: 1,
      size: 9 + hash01(s * 5) * 6,
      age: 0,
      ttl: 1.1,
      color: i,
      shape: Shape.Star,
      g: -40,
      drag: 0.5,
    });
    spawn(list);
    scheduleOnRN(play, i, Date.now());
  };

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      const i = hitBar(e.x, e.y);
      current.set(i);
      if (i >= 0) strikeAt(i, e.x, e.y);
    },
    onUpdate: (e) => {
      const i = hitBar(e.x, e.y);
      if (i !== current.get()) {
        current.set(i);
        if (i >= 0) strikeAt(i, e.x, e.y);
      }
    },
    onFinalize: () => {
      current.set(-1);
    },
  });

  // demo autopilot: a glissando down the bars and back up
  useDemoFrame((t) => {
    'worklet';
    if (t < 0.4 || t > 3.2) return;
    const p = (t - 0.4) / 2.8;
    const q = p < 0.5 ? p * 2 : 2 - p * 2;
    const along = startMain + span * (0.5 + q * (BARS - 1));
    const x = portrait ? crossCenter + Math.sin(t * 3) * 30 : along;
    const y = portrait ? along : crossCenter + Math.sin(t * 3) * 30;
    const i = hitBar(x, y);
    if (i !== current.get()) {
      current.set(i);
      if (i >= 0) strikeAt(i, x, y);
    }
  });

  useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    const h = hits.get();
    let any = false;
    for (let i = 0; i < h.length; i++) if (h[i] > 0.001) any = true;
    if (!any) return;
    const k = Math.pow(0.02, dt);
    hits.set(h.map((v) => v * k));
  });

  const bars = useDerivedValue(() => {
    const h = hits.get();
    const t = Date.now() / 1000;
    return createPicture(
      (canvas: SkCanvas) => {
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        const line = Skia.Paint();
        line.setAntiAlias(true);
        line.setStyle(PaintStyle.Stroke);
        line.setStrokeWidth(4);
        line.setColor(Skia.Color(ink.DEFAULT));
        for (let i = 0; i < BARS; i++) {
          const len = crossMax * (1 - (i / BARS) * 0.42);
          const thick = span * 0.74;
          const e = h[i];
          // struck bar: quick damped wobble along its length
          const wobble = 1 + e * 0.05 * Math.sin(t * 40);
          const main = startMain + i * span + span / 2;
          const w = portrait ? len * wobble : thick;
          const hh = portrait ? thick : len * wobble;
          const x = portrait ? crossCenter - w / 2 : main - w / 2;
          const y = portrait ? main - hh / 2 : crossCenter - hh / 2;
          const rr = Skia.RRectXY(Skia.XYWHRect(x, y, w, hh), thick * 0.4, thick * 0.4);
          paint.setColor(colors[i]);
          paint.setAlphaf(1);
          canvas.drawRRect(rr, paint);
          // highlight stripe glows when struck
          paint.setColor(Skia.Color('white'));
          paint.setAlphaf(0.35 + e * 0.45);
          const hl = portrait
            ? Skia.RRectXY(Skia.XYWHRect(x + thick * 0.4, y + thick * 0.14, w - thick * 0.8, thick * 0.18), 6, 6)
            : Skia.RRectXY(Skia.XYWHRect(x + thick * 0.14, y + thick * 0.4, thick * 0.18, hh - thick * 0.8), 6, 6);
          canvas.drawRRect(hl, paint);
          canvas.drawRRect(rr, line);
          // nails
          paint.setColor(Skia.Color(ink.DEFAULT));
          paint.setAlphaf(0.8);
          if (portrait) {
            canvas.drawCircle(x + w * 0.12, main, 5, paint);
            canvas.drawCircle(x + w * 0.88, main, 5, paint);
          } else {
            canvas.drawCircle(main, y + hh * 0.12, 5, paint);
            canvas.drawCircle(main, y + hh * 0.88, 5, paint);
          }
        }
      },
      { width: W, height: H },
    );
  });

  return (
    <ScreenFrame
      background={cream.DEFAULT}
      accessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Opóźnienie dźwięku (dla dorosłych)"
          onPress={() => setShowLat((v) => !v)}
          style={styles.latButton}
          hitSlop={8}
        >
          <Text style={styles.latButtonText}>ms</Text>
        </Pressable>
      }
    >
      <GestureDetector gesture={pan}>
        <Canvas style={{ flex: 1 }}>
          <Picture picture={bars} />
          <Picture picture={notes} />
        </Canvas>
      </GestureDetector>
      {showLat ? (
        <View style={styles.overlay} pointerEvents="none">
          {lat ? (
            <>
              <Text style={styles.big}>≈ {Math.round(lat.total)} ms</Text>
              <Text style={styles.small}>
                dotyk→JS {lat.dispatch} ms (mediana z {lat.n}) · bufor {lat.base.toFixed(1)} ms · wyjście{' '}
                {lat.output.toFixed(1)} ms
              </Text>
              <Text style={styles.small}>bez opóźnienia ekranu dotykowego (sprzęt, ok. 10–20 ms)</Text>
            </>
          ) : (
            <Text style={styles.small}>Dotknij sztabki, żeby zmierzyć.</Text>
          )}
        </View>
      ) : null}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  latButton: {
    minWidth: 52,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  latButtonText: { fontFamily: FONT, fontSize: 14, fontWeight: '700', color: ink.faint },
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    padding: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  big: { fontFamily: FONT, fontSize: 22, fontWeight: '800', color: ink.DEFAULT },
  small: { fontFamily: FONT, fontSize: 12, color: ink.soft, marginTop: 2 },
});
