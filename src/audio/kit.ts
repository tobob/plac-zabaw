/**
 * SFX kit: short synthesized sounds from the audio-mastery sfx-cookbook (react-native-audio-api 1.x).
 * Every recipe is (ctx, out, t, ...) => seconds, so it can be played live or scheduled ahead.
 * Soft timbres only; vary pitch a little on every call so repeated taps never sound identical.
 */
import type { AudioNode, BaseAudioContext as Ctx, GainNode, OscillatorType } from 'react-native-audio-api';

import { engine } from '@/audio/synth';

export const PENTA = [0, 2, 4, 7, 9] as const;
/** step 0 = C4, 5 = next octave. Always consonant (major pentatonic). */
export const noteHz = (step: number, base = 261.63): number => base * 2 ** ((PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

/** Attack-decay envelope into `dest`; returns the gain node to feed. */
export function ad(c: Ctx, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + Math.max(attack, 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

export function panned(c: Ctx, dest: AudioNode, pan: number): AudioNode {
  const p = c.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(dest);
  return p;
}

function partial(c: Ctx, dest: AudioNode, t: number, f: number, peak: number, dec: number, type: OscillatorType = 'sine', att = 0.005) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.connect(ad(c, dest, t, peak, att, dec));
  o.start(t);
  o.stop(t + att + dec + 0.05);
}

let wet: AudioNode | null = null;
/** Shared reverb send (convolver, built once per app run) for chimes and sparkles. */
export function reverb(): AudioNode {
  const { ctx, master } = engine();
  if (!wet) {
    const input = ctx.createGain();
    const conv = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 1.4);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    }
    conv.buffer = buf;
    const w = ctx.createGain();
    w.gain.value = 0.22;
    input.connect(master);
    input.connect(conv);
    conv.connect(w);
    w.connect(master);
    wet = input;
  }
  return wet;
}

/** Soft bubble pop: sine, pitch falls 700 -> 180 Hz in 70 ms. */
export function pop(c: Ctx, out: AudioNode, t: number, f = 700): number {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.26, t + 0.07);
  o.connect(ad(c, out, t, 0.4, 0.004, 0.09));
  o.start(t);
  o.stop(t + 0.2);
  return 0.15;
}

/** Rising "bloop": pitch up 300 -> 900 Hz. */
export function bubble(c: Ctx, out: AudioNode, t: number, f = 300): number {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 3, t + 0.11);
  o.connect(ad(c, out, t, 0.28, 0.006, 0.12));
  o.start(t);
  o.stop(t + 0.25);
  return 0.2;
}

/** Springy wobble (damped sine on the frequency), 0.6 s. */
export function boing(c: Ctx, out: AudioNode, t: number, base = 260): number {
  const n = 96;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    curve[i] = base * (1 + 0.9 * Math.exp(-4.2 * x) * Math.sin(2 * Math.PI * 4.5 * x + 0.6));
  }
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(base, t);
  o.frequency.setValueCurveAtTime(curve, t, 0.6);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1800;
  lp.connect(out);
  o.connect(ad(c, lp, t, 0.34, 0.008, 0.55));
  o.start(t);
  o.stop(t + 0.7);
  return 0.65;
}

/** Glass bell, three inharmonic partials. */
export function chime(c: Ctx, out: AudioNode, t: number, freq = noteHz(5), pan = 0): number {
  const p = panned(c, out, pan);
  for (const [r, g, d] of [[1, 0.2, 1.6], [2.76, 0.06, 0.7], [5.4, 0.018, 0.25]] as const) partial(c, p, t, freq * r, g, d);
  return 1.7;
}

/** Wooden mallet: sine + fast 4x partial. */
export function marimba(c: Ctx, out: AudioNode, t: number, freq = noteHz(2), pan = 0): number {
  const p = panned(c, out, pan);
  partial(c, p, t, freq, 0.34, 0.45, 'sine', 0.004);
  partial(c, p, t, freq * 4, 0.07, 0.07, 'sine', 0.003);
  return 0.5;
}

/** Fairy dust: a handful of high pentatonic ticks. */
export function sparkle(c: Ctx, out: AudioNode, t: number, count = 6): number {
  for (let i = 0; i < count; i++) {
    const when = t + i * 0.085 + Math.random() * 0.03;
    const f = noteHz(10 + Math.floor(Math.random() * 5) + (i > 3 ? 5 : 0));
    partial(c, panned(c, out, Math.random() * 1.4 - 0.7), when, f, 0.1, 0.35, 'sine', 0.004);
  }
  return count * 0.085 + 0.5;
}

/** Fire-and-forget helpers for screens: run a recipe now on the shared bus. */
export function play(recipe: (c: Ctx, out: AudioNode, t: number, ...a: number[]) => number, ...args: number[]): void {
  const { ctx, master } = engine();
  recipe(ctx, master, ctx.currentTime + 0.005, ...args);
}
export function playVerb(recipe: (c: Ctx, out: AudioNode, t: number, ...a: number[]) => number, ...args: number[]): void {
  const { ctx } = engine();
  recipe(ctx, reverb(), ctx.currentTime + 0.005, ...args);
}

/** Build the reverb send ahead of time (its impulse response costs a moment on first use). Call on screen mount. */
export function warmKit(): void {
  reverb();
}
