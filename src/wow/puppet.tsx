// Puppet: animate the pk-* parts of a Pastelki SVG (react-native-svg 15.16 + Reanimated 4.7 + RNGH 3.3).
import React, { createContext, useContext, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { makeMutable, useAnimatedProps, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, Easing, ReduceMotion, type SharedValue } from 'react-native-reanimated';
import { G, parse, SvgAst, type JsxAST, type XmlAST } from 'react-native-svg';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { PART_NAMES, REST, blinkAt, boxOf, partOfId, partXf, pivotFor, xfArray, type Box, type PartName, type PoseInput, type Xf, type XNode } from '@/wow/rig-core';

const AG = Animated.createAnimatedComponent(G);

export type Rig = { ast: JsxAST; boxes: Partial<Record<PartName, Box>>; pivots: Partial<Record<PartName, [number, number]>> };
type Ctx = { xf: Record<PartName, SharedValue<Xf>>; pivots: Rig['pivots'] };
const RigCtx = createContext<Ctx | null>(null);

/** Wraps one pk-* group in an animated <G>. Rendered in place of the original <g> by the parse middleware. */
function RigPart({ children, ...rest }: { id?: string; children?: React.ReactNode } & Record<string, unknown>) {
  const ctx = useContext(RigCtx);
  const name = partOfId(rest.id);
  const xf = ctx && name ? ctx.xf[name] : null;
  const [px, py] = (ctx && name && ctx.pivots[name]) || [50, 50];
  const animatedProps = useAnimatedProps(() => ({ transform: xfArray(px, py, xf ? xf.get() : REST) }));
  return <AG animatedProps={animatedProps}><G {...rest}>{children}</G></AG>;
}

/** Parse once per drawing (useMemo on the xml string): finds pk-* groups, measures them, swaps their tag for RigPart. */
export function buildRig(xml: string): Rig | null {
  const boxes: Rig['boxes'] = {}; const pivots: Rig['pivots'] = {};
  const ast = parse(xml, (root: XmlAST) => {
    const visit = (n: XmlAST | string) => {
      if (typeof n === 'string') return;
      const name = partOfId(n.props.id);
      if (name && !boxes[name]) {
        const b = boxOf(n as unknown as XNode);
        if (b) { boxes[name] = b; pivots[name] = pivotFor(name, b); n.Tag = RigPart as unknown as typeof n.Tag; }
      }
      n.children.forEach(visit);
    };
    visit(root);
    return root;
  });
  return ast ? { ast, boxes, pivots } : null;
}

export type Puppet = {
  xf: Record<PartName, SharedValue<Xf>>;
  look: SharedValue<{ x: number; y: number; on: boolean }>;
  fx: { wave: SharedValue<number>; nod: SharedValue<number>; wiggle: SharedValue<number>; talk: SharedValue<number>; walk: SharedValue<number>; hop: SharedValue<number> };
};

/** All puppet state lives in shared values: gestures and effects write them, the frame callback composes poses on the UI thread. */
export function usePuppet(): Puppet {
  const xf = useMemo(() => Object.fromEntries(PART_NAMES.map((n) => [n, makeMutable<Xf>(REST)])) as unknown as Record<PartName, SharedValue<Xf>>, []);
  const look = useSharedValue({ x: 0, y: 0, on: false });
  const fx = { wave: useSharedValue(0), nod: useSharedValue(0), wiggle: useSharedValue(0), talk: useSharedValue(0), walk: useSharedValue(0), hop: useSharedValue(0) };
  return useMemo(() => ({ xf, look, fx }), [xf, look]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** One frame callback = the whole character's life: breathing, blink, ear/tail idle, look-at-finger (smoothed), reactions. Paused for Reduce Motion. */
export function useAlive(p: Puppet, rig: Rig | null) {
  const reduce = useReducedMotion();
  const sm = useSharedValue({ x: 0, y: 0 });
  const sides = useMemo(() => Object.fromEntries(PART_NAMES.map((n) => [n, (rig?.pivots[n]?.[0] ?? 50) < 50 ? -1 : 1])) as Record<PartName, number>, [rig]);
  useFrameCallback((fi) => {
    'worklet';
    const t = (fi.timeSinceFirstFrame ?? 0) / 1000;
    const l = p.look.get(); const s = sm.get();
    const nx = s.x + ((l.on ? l.x : 0) - s.x) * 0.12, ny = s.y + ((l.on ? l.y : 0) - s.y) * 0.12; // critically calm easing
    sm.set({ x: nx, y: ny });
    const k: PoseInput = { t, blink: blinkAt(t), lx: nx, ly: ny, wave: p.fx.wave.get(), nod: p.fx.nod.get(), wiggle: p.fx.wiggle.get(), talk: p.fx.talk.get(), walk: p.fx.walk.get() };
    for (const n of PART_NAMES) p.xf[n].set(partXf(n, sides[n], k));
  }, !reduce);
}

/** A reaction = ramp the effect up, hold, ease it back. Overlapping taps just restart it. */
export function play(sv: SharedValue<number>, ms = 1400) {
  'worklet';
  sv.set(withSequence(withTiming(1, { duration: 200, reduceMotion: ReduceMotion.System }), withTiming(1, { duration: ms }), withTiming(0, { duration: 400, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System })));
}
/** Squash and stretch hop for the wrapper: -1 = squash, +1 = stretch in the air. */
export function hop(sv: SharedValue<number>) {
  'worklet';
  sv.set(withSequence(withTiming(-0.8, { duration: 140 }), withSpring(1, { duration: 320, dampingRatio: 0.55, reduceMotion: ReduceMotion.System }), withSpring(0, { duration: 520, dampingRatio: 0.5, reduceMotion: ReduceMotion.System })));
}

function reactionFor(boxes: Rig['boxes'], ux: number, uy: number) {
  'worklet';
  const hit = (n: PartName) => { const b = boxes[n]; return !!b && ux >= b.x0 - 4 && ux <= b.x1 + 4 && uy >= b.y0 - 4 && uy <= b.y1 + 4; };
  if (hit('tail')) return 'wiggle';
  if (hit('ear-l') || hit('ear-r') || hit('wing-l') || hit('wing-r')) return 'wiggle';
  if (hit('arm-l') || hit('arm-r')) return 'wave';
  if (hit('leg-l') || hit('leg-r')) return 'walk';
  if (hit('mouth') || hit('beak-top')) return 'talk';
  return 'nod';
}

/** Tap a part and it answers; keep a finger down and the eyes and head follow it; tap anywhere gives a soft hop. */
export function PuppetView({ xml, size, puppet, finger }: { xml: string; size: number; puppet: Puppet; finger?: SharedValue<{ x: number; y: number; on: number }> }) {
  const rig = useMemo(() => buildRig(xml), [xml]);
  useAlive(puppet, rig);
  const ctx = useMemo<Ctx>(() => ({ xf: puppet.xf, pivots: rig?.pivots ?? {} }), [puppet, rig]);
  const boxes = rig?.boxes ?? {}; // plain numbers only: never capture rig.ast (React elements) in a worklet
  const u = 100 / size; // screen px -> viewBox units
  const tap = useTapGesture({
    maxDistance: 40, maxDuration: 1500,
    onActivate: (e) => {
      const r = reactionFor(boxes, e.x * u, e.y * u);
      hop(puppet.fx.hop);
      if (r === 'wiggle') play(puppet.fx.wiggle); else if (r === 'wave') play(puppet.fx.wave); else if (r === 'walk') play(puppet.fx.walk, 1800); else if (r === 'talk') play(puppet.fx.talk, 1600); else play(puppet.fx.nod, 900);
    },
  });
  const pan = usePanGesture({
    minDistance: 0, maxPointers: 1,
    onBegin: (e) => { puppet.look.set({ x: (e.x / size - 0.5) * 2, y: (e.y / size - 0.5) * 2, on: true }); finger?.set({ x: e.absoluteX, y: e.absoluteY, on: 1 }); },
    onUpdate: (e) => { puppet.look.set({ x: Math.max(-1, Math.min(1, (e.x / size - 0.5) * 2)), y: Math.max(-1, Math.min(1, (e.y / size - 0.5) * 2)), on: true }); finger?.set({ x: e.absoluteX, y: e.absoluteY, on: 1 }); },
    onFinalize: () => { puppet.look.set({ x: 0, y: 0, on: false }); finger?.set({ x: -999, y: -999, on: 0 }); },
  });
  const gesture = useSimultaneousGestures(tap, pan);
  const wrap = useAnimatedStyle(() => { const h = puppet.fx.hop.get(); const sy = 1 + (h > 0 ? 0.05 : 0.09) * h; return { transform: [{ translateY: -Math.max(h, 0) * size * 0.06 }, { scaleY: sy }, { scaleX: 1 / sy }] }; });
  if (!rig) return <View style={{ width: size, height: size }} />;
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false} style={[{ width: size, height: size }, wrap]}>
        <RigCtx.Provider value={ctx}>
          <SvgAst ast={rig.ast} width={size} height={size} />
        </RigCtx.Provider>
      </Animated.View>
    </GestureDetector>
  );
}
