/**
 * Tiny output-only synth on react-native-audio-api (Web Audio API on native).
 * Soft timbres only (BRAND.md §13): sine/triangle partials, short envelopes, a master gain as limiter
 * headroom. No microphone, no recording, no background audio (see app.json plugin options).
 */
import * as Device from 'expo-device';
import { AudioContext, AudioManager, type AnalyserNode, type GainNode } from 'react-native-audio-api';

/**
 * Simulators and emulators play silently (studio rule, Bob 2026-12-20): the agents' test runs would come out of his
 * Mac's speakers. Everything still runs, only the master gain is 0. Real devices and store builds are untouched.
 * `EXPO_PUBLIC_SIM_SOUND=1` turns the sound back on for a listening check.
 */
const SILENT = !Device.isDevice && process.env.EXPO_PUBLIC_SIM_SOUND !== '1';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let tap: AnalyserNode | null = null;

function context(): { ctx: AudioContext; master: GainNode } {
  if (!ctx || !master) {
    // Ambient: respects the silent switch and mixes with other audio (a toy, not a media player).
    AudioManager.setSystemOptions({ ios: { category: 'ambient', mode: 'default', options: ['mixWithOthers'] } });
    ctx = new AudioContext({ latencyHint: 'interactive' });
    // voices -> bus (`master`, unity) -> analyser tap (audio-reactive visuals still move on a silent simulator)
    //                                  -> output gain (0 when SILENT, 0.5 otherwise) -> speakers
    master = ctx.createGain();
    const out = ctx.createGain();
    out.gain.value = SILENT ? 0 : 0.5;
    master.connect(out);
    out.connect(ctx.destination);
    tap = ctx.createAnalyser();
    tap.fftSize = 256;
    tap.smoothingTimeConstant = 0.85;
    master.connect(tap);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, master };
}

/** Context, bus (connect voices here) and analyser tap, for the sfx kit and audio-reactive screens. */
export function engine(): { ctx: AudioContext; master: GainNode; tap: AnalyserNode } {
  const { ctx: c, master: m } = context();
  return { ctx: c, master: m, tap: tap as AnalyserNode };
}

/** Prepare the context on screen mount so the first touch is not the one paying for start-up. */
export function warmUp(): void {
  context();
}

/** Seconds of latency the audio stack reports (buffer + device output). */
export function reportedLatency(): { base: number; output: number } {
  const { ctx: c } = context();
  return { base: c.baseLatency || 0, output: c.outputLatency || 0 };
}

/** Marimba-like strike: fundamental + a soft 4× partial that dies quickly. */
export function strike(freq: number, velocity = 1): void {
  const { ctx: c, master: m } = context();
  const t = c.currentTime;
  const v = 0.35 * Math.min(1, Math.max(0.2, velocity));
  const partials: [number, number, number][] = [
    // [ratio, gain, decay seconds]
    [1, v, 1.2],
    [4, v * 0.18, 0.18],
    [10, v * 0.04, 0.05],
  ];
  for (const [ratio, gain, decay] of partials) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g);
    g.connect(m);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }
}

/** Bubble "plop": a sine that glides up quickly, very short. Pitch varies with bubble size. */
export function plop(size01: number): void {
  const { ctx: c, master: m } = context();
  const t = c.currentTime;
  const base = 520 + (1 - size01) * 520;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(base, t);
  osc.frequency.exponentialRampToValueAtTime(base * 2.2, t + 0.07);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.28, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(g);
  g.connect(m);
  osc.start(t);
  osc.stop(t + 0.2);
}

/** C major pentatonic from C5: C D E G A C D E (no wrong notes, ever). */
export const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
