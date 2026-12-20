// Pure rig maths shared by the React Native component and the Node check (no react-native imports).
// Pastelki convention: movable parts are <g id="pk-..."> groups (docs/BRAND.md "Części do animacji").

export const PART_NAMES = [
  'head', 'body', 'eye-l', 'eye-r', 'mouth', 'tail', 'arm-l', 'arm-r', 'leg-l', 'leg-r',
  'ear-l', 'ear-r', 'wing-l', 'wing-r', 'beak-top', 'beak-bottom', 'antenna', 'antenna-l', 'antenna-r',
] as const;
export type PartName = (typeof PART_NAMES)[number];

/** Returns the rig part name for an element id ('pk-eye-l' -> 'eye-l'), or null (pk-shine-1, pk-shade-2 are decoration). */
export function partOfId(id: unknown): PartName | null {
  if (typeof id !== 'string' || !id.startsWith('pk-')) return null;
  const n = id.slice(3);
  return (PART_NAMES as readonly string[]).includes(n) ? (n as PartName) : null;
}

export type Xf = { x: number; y: number; r: number; sx: number; sy: number };
export const REST: Xf = { x: 0, y: 0, r: 0, sx: 1, sy: 1 };
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type XNode = { tag: string; props: Record<string, unknown>; children: (XNode | string)[] };

const num = (v: unknown, d = 0): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(+v) ? +v : d);

/** Bounding box of an absolute/relative SVG path (control points included: a slight overestimate, fine for pivots and hit areas). */
export function pathBox(d: string): Box | null {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
  if (!tokens) return null;
  let i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0;
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const add = (x: number, y: number) => { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); };
  const n = () => parseFloat(tokens[i++] as string);
  const isNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i] as string);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i] as string)) cmd = tokens[i++] as string; else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase(); const ox = rel ? cx : 0, oy = rel ? cy : 0;
    switch (cmd.toUpperCase()) {
      case 'M': case 'L': case 'T': { cx = ox + n(); cy = oy + n(); add(cx, cy); if (cmd.toUpperCase() === 'M') { sx = cx; sy = cy; } break; }
      case 'H': { cx = ox + n(); add(cx, cy); break; }
      case 'V': { cy = oy + n(); add(cx, cy); break; }
      case 'C': { add(ox + n(), oy + n()); add(ox + n(), oy + n()); cx = ox + n(); cy = oy + n(); add(cx, cy); break; }
      case 'S': case 'Q': { add(ox + n(), oy + n()); cx = ox + n(); cy = oy + n(); add(cx, cy); break; }
      case 'A': { const rx = n(), ry = n(); n(); n(); n(); cx = ox + n(); cy = oy + n(); add(cx - rx, cy - ry); add(cx + rx, cy + ry); break; }
      case 'Z': { cx = sx; cy = sy; break; }
      default: while (isNum()) i++; i++;
    }
  }
  return isFinite(b.x0) ? b : null;
}

const merge = (a: Box | null, b: Box | null): Box | null => (!a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/** Box of a subtree (ignores nested transforms: Pastelki parts carry none). Stroke width included. */
export function boxOf(n: XNode | string): Box | null {
  if (typeof n === 'string') return null;
  const p = n.props; let own: Box | null = null;
  const half = num(p.strokeWidth, 0) / 2;
  if (n.tag === 'rect') own = { x0: num(p.x), y0: num(p.y), x1: num(p.x) + num(p.width), y1: num(p.y) + num(p.height) };
  else if (n.tag === 'circle') own = { x0: num(p.cx) - num(p.r), y0: num(p.cy) - num(p.r), x1: num(p.cx) + num(p.r), y1: num(p.cy) + num(p.r) };
  else if (n.tag === 'ellipse') own = { x0: num(p.cx) - num(p.rx), y0: num(p.cy) - num(p.ry), x1: num(p.cx) + num(p.rx), y1: num(p.cy) + num(p.ry) };
  else if (n.tag === 'path' && typeof p.d === 'string') own = pathBox(p.d);
  if (own && p.stroke !== 'none') own = { x0: own.x0 - half, y0: own.y0 - half, x1: own.x1 + half, y1: own.y1 + half };
  return n.children.reduce<Box | null>((acc, c) => merge(acc, boxOf(c)), own);
}

/** Where a part turns: head = chin, eyes/mouth = centre, everything else = the point of its box nearest the body centre (leg top, ear base, tail root). */
export function pivotFor(name: PartName, b: Box, body: [number, number] = [50, 55]): [number, number] {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  if (name === 'head') return [cx, b.y1];
  if (name === 'eye-l' || name === 'eye-r' || name === 'mouth' || name === 'body') return [cx, cy];
  return [Math.min(Math.max(body[0], b.x0), b.x1), Math.min(Math.max(body[1], b.y0), b.y1)];
}

export type PoseInput = { t: number; blink: number; lx: number; ly: number; wave: number; nod: number; wiggle: number; talk: number; walk: number };
export const CALM: PoseInput = { t: 0, blink: 0, lx: 0, ly: 0, wave: 0, nod: 0, wiggle: 0, talk: 0, walk: 0 };

/** Transform of one part at one instant. Pure and worklet-safe; every oscillation stays <= ~1.5 Hz and every angle <= 20 deg (calm rule). `side` = -1 left of the body centre, +1 right. */
export function partXf(name: PartName, side: number, k: PoseInput): Xf {
  'worklet';
  const s = Math.sin;
  switch (name) {
    case 'eye-l': case 'eye-r': return { x: k.lx * 1.7, y: k.ly * 1.3, r: 0, sx: 1, sy: 1 - 0.9 * k.blink };
    case 'head': return { x: k.lx * 0.8, y: k.nod * 1.6 * (0.5 + 0.5 * s(k.t * 7)), r: k.lx * 3 + 0.9 * s(k.t * 1.1) + k.nod * 4 * s(k.t * 7), sx: 1, sy: 1 };
    case 'mouth': return { x: 0, y: 0, r: 0, sx: 1, sy: 1 + k.talk * (0.25 + 0.25 * s(k.t * 9)) };
    case 'body': return { x: 0, y: 0, r: 0, sx: 1 - 0.006 * s(k.t * 1.5), sy: 1 + 0.012 * s(k.t * 1.5) };
    case 'tail': return { x: 0, y: 0, r: 6 * s(k.t * 1.9) + k.wiggle * 14 * s(k.t * 8), sx: 1, sy: 1 };
    case 'arm-l': case 'arm-r': return { x: 0, y: 0, r: side * 2.5 * s(k.t * 1.2) - side * k.wave * 16 * s(k.t * 6) + side * k.walk * 14 * s(k.t * 6 + side), sx: 1, sy: 1 };
    case 'leg-l': case 'leg-r': return { x: 0, y: 0, r: k.walk * 18 * s(k.t * 6 + (side > 0 ? Math.PI : 0)), sx: 1, sy: 1 };
    case 'ear-l': case 'ear-r': return { x: 0, y: 0, r: side * (2 * s(k.t * 1.3) + k.wiggle * 9 * s(k.t * 8)), sx: 1, sy: 1 };
    case 'wing-l': case 'wing-r': return { x: 0, y: 0, r: side * (4 * s(k.t * 3) + k.wiggle * 14 * s(k.t * 9)), sx: 1, sy: 1 };
    case 'beak-bottom': return { x: 0, y: 0, r: k.talk * (4 + 4 * s(k.t * 9)), sx: 1, sy: 1 };
    default: return { x: 0, y: 0, r: side * 2 * s(k.t * 1.4) + k.wiggle * 8 * s(k.t * 8), sx: 1, sy: 1 };
  }
}

/** SVG-transform array (react-native-svg accepts translateX/Y, rotate, scaleX/Y) turning a part about (px,py). */
export function xfArray(px: number, py: number, f: Xf) {
  'worklet';
  return [{ translateX: px + f.x }, { translateY: py + f.y }, { rotate: `${f.r}deg` }, { scaleX: f.sx }, { scaleY: f.sy }, { translateX: -px }, { translateY: -py }];
}
/** Same transform as an SVG attribute string (Node checks, resvg renders, SvgXml without a rig). */
export function xfString(px: number, py: number, f: Xf): string {
  return `translate(${px + f.x} ${py + f.y}) rotate(${f.r}) scale(${f.sx} ${f.sy}) translate(${-px} ${-py})`;
}

/** Blink schedule without timers: closes eyes for 0.22 s about every 4-6 s (deterministic pseudo-random, so it is pure). */
export function blinkAt(t: number): number {
  'worklet';
  const period = 4.6, n = Math.floor(t / period);
  const start = n * period + 1.2 + ((n * 7919) % 100) / 100 * 1.6;
  const d = t - start;
  return d < 0 || d > 0.22 ? 0 : Math.sin((d / 0.22) * Math.PI);
}
