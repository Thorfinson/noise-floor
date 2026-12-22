/**
 * The hand and the neck as the player sees them, painted by code: ink with a pen that swells and thins, washes laid in
 * clear steps, grain in the paper. The bones come from model.ts; nothing here decides where a finger is.
 * The whole hand (fingers, knuckles, back, thumb, wrist) is first worked out as one relief (relief.ts), so that light,
 * shade and the lines between two fingers follow from where the skin really is.
 *
 * All drawing is done in units of 1/5.9 millimetre: a picture is set up with `aim` (which stretch of the neck, how much
 * room above it) and scaled as a whole by whoever calls. Left-handed pictures are mirrored by the caller too; only the
 * writing is turned back here.
 */
import { BONES, EDGE, FINGERS, RAD, SCALE, THICK, alongAt, bodyOf, clamp, ease, fretX, lerp, pressZ, stringY, tipR, type Bent, type Body, type Finger, type Hand, type P3 } from './model';
import { NOTHING, closeSlits, edges, relief, skinAt, type Eye, type Limb, type Piece, type Relief } from './relief';
import { STRING_NAMES } from '../music/theory';

export type XY = [number, number];
export type G = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ vectors */
const V = {
  add: (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k],
  mad: (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a: P3): number => Math.hypot(a[0], a[1], a[2]),
  norm: (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

/* ------------------------------------------------------------------ the view: the player looks down, a little over the thick strings */
/** units per millimetre */
export const K = 5.9;
/** how far the eye is tipped towards the player: 0 straight down on the neck, 90 along the wood */
export const TILT = 35;
let EYE: P3 = [0, 0, 1];
let UP: P3 = [0, 1, 0];
const LIGHT = V.norm([-0.62, 0.34, 0.78]);
/** height at which a string and a fingertip on it are drawn */
const STRING_Z = 1.6;

/** what a picture shows: its size in units, the place on the neck at its left edge, the height of the middle of the neck */
export interface Cam { W: number; H: number; x0: number; cy: number; /** device pixels to a unit */ px: number; /** where the neck runs out into the paper, in units */ end: number; /** dots and writing larger, for a small picture */ big: number; /** another angle than the player's, in degrees */ tilt?: number; /** the whole sheet is turned by this much: writing turns back */ turn?: number }
let cam: Cam = { W: 1180, H: 664, x0: -13.5, cy: 494, px: 1, end: 1180, big: 1 };
export const view = (): Cam => cam;
export function aim(c: Cam): void {
  cam = c;
  const a = (c.tilt ?? TILT) * RAD;
  EYE = [0, -Math.sin(a), Math.cos(a)];
  UP = [0, Math.cos(a), Math.sin(a)];
}
/** a place in millimetres to a place in the picture */
/** (the picture has to be set up with `aim` first) */
export const pj = (p: P3): XY => [(p[0] - cam.x0) * K, cam.cy - (p[1] * UP[1] + p[2] * UP[2]) * K];

/** height of the neck in the player's view, and what the numbers under it need, in millimetres */
export const NECK_H = 2 * EDGE * Math.cos(TILT * RAD);
export const FOOT = 10;
/**
 * How much room a hand needs above the neck, in millimetres of the picture, so that the row of its knuckles and the
 * beginning of its back stand clear of the paper that takes the wash at the upper edge.
 */
export function roomOf(sol: Record<Finger, Bent>): number {
  const seen = (p: P3, r: number): number => p[1] * Math.cos(TILT * RAD) + p[2] * Math.sin(TILT * RAD) + r;
  const tops = FINGERS.map((f) => Math.max(seen(sol[f].mcp, THICK[f] * 1.3), seen(sol[f].pip, THICK[f] * 1.1)));
  return Math.max(Math.max(...tops) + 4, tops.reduce((a, v) => a + v, 0) / 4 + 15) - NECK_H / 2;
}

export const INK = '#33262b';
export const PAL = { board: '#d9cbb9', text: '#26262e', muted: '#5f5a66', faint: '#857d86', now: '#1e6aa8', bad: '#b8402f', paper: '#fbf6ee' };
export const SKIN = { base: '#f5dcc6', rgb: '245,220,198', g1: 'rgba(226,152,112,0.30)', g2: 'rgba(188,102,82,0.26)', g3: 'rgba(92,64,96,0.24)', rose: '214,84,70' };
export const FONT = '"Plex","IBM Plex Sans","Segoe UI",system-ui,sans-serif';

/* ------------------------------------------------------------------ quiet randomness that never changes from frame to frame */
export const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const noise1 = (x: number): number => { const i = Math.floor(x); const f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)); };

const sheet = (w: number, h: number): [HTMLCanvasElement, G] => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
};

let grainTile: HTMLCanvasElement | null = null;
/** pigment settling in the paper: three sizes of noise in one tile that repeats */
export function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const n = 256;
  const [c, g] = sheet(n, n);
  const im = g.createImageData(n, n);
  const lattice = (s: number, per: number): ((x: number, y: number) => number) => {
    const a = new Float32Array(per * per);
    for (let i = 0; i < a.length; i++) a[i] = hash(i * 1.37 + s * 991);
    return (x, y) => {
      const X = (x / n) * per;
      const Y = (y / n) * per;
      const xi = Math.floor(X);
      const yi = Math.floor(Y);
      const fx = ease(X - xi);
      const fy = ease(Y - yi);
      const q = (i: number, j: number): number => a[(j % per) * per + (i % per)];
      return lerp(lerp(q(xi, yi), q(xi + 1, yi), fx), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), fx), fy);
    };
  };
  const A = lattice(1, 4);
  const B = lattice(2, 12);
  const C = lattice(3, 75);
  const D = lattice(4, 128);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = A(x, y) * 0.42 + B(x, y) * 0.28 + C(x, y) * 0.18 + D(x, y) * 0.12;
    const k = clamp((v - 0.5) * 2.6 + 0.5);
    const i = (y * n + x) * 4;
    im.data[i] = 120; im.data[i + 1] = 66; im.data[i + 2] = 58; im.data[i + 3] = Math.round(70 * k * k);
  }
  g.putImageData(im, 0, 0);
  return (grainTile = c);
}

/* where a wash runs out: uneven, as a wet brush leaves it. Opaque where the paper stays free. */
let maskTop: HTMLCanvasElement | null = null;
let maskSide: HTMLCanvasElement | null = null;
function masks(): void {
  if (maskTop) return;
  const field = (w: number, h: number, f: (x: number, y: number) => number): HTMLCanvasElement => {
    const [c, g] = sheet(w, h);
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data[(y * w + x) * 4 + 3] = Math.round(255 * clamp(f(x, y)));
    g.putImageData(im, 0, 0);
    return c;
  };
  const n2 = (x: number, y: number): number => { const xi = Math.floor(x); const yi = Math.floor(y); const fx = ease(x - xi); const fy = ease(y - yi); const q = (i: number, j: number): number => hash(i * 57.3 + j * 131.7); return lerp(lerp(q(xi, yi), q(xi + 1, yi), fx), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), fx), fy); };
  const cloud = (x: number, y: number): number => n2(x / 46, y / 34) * 0.55 + n2(x / 17 + 9, y / 13) * 0.3 + n2(x / 5, y / 5) * 0.15;
  maskTop = field(590, 90, (x, y) => 1 - ease((y * 2 - 10 - (cloud(x * 2, y * 2) - 0.5) * 84) / 58));
  maskSide = field(60, 332, (x, y) => 1 - ease((x * 2 - 22 - (cloud(x * 2, y * 2) - 0.5) * 70) / 42));
}

/* ------------------------------------------------------------------ drawing kit */
/** a smooth line through points */
export function curve(g: G, pts: XY[], first = true): void {
  if (!pts.length) return;
  if (first) g.moveTo(...pts[0]);
  else g.lineTo(...pts[0]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
}
/** more points along the same smooth line, so that a pen can swell along it */
export function dense(pts: XY[], m = 7): XY[] {
  const o: XY[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const e = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < m; j++) {
      const t = j / m;
      const t2 = t * t;
      const t3 = t2 * t;
      const at = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3);
      o.push([at(0), at(1)]);
    }
  }
  if (pts.length) o.push(pts[pts.length - 1]);
  return o;
}
/** a pen line that swells and thins; w(k) is its width along the way (0 to 1) */
export function pen(g: G, pts: XY[], w: (k: number) => number, seed = 0, color = INK): void {
  const n = pts.length;
  if (n < 2) return;
  const L: XY[] = [];
  const R: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const h = Math.max(0.02, (w(i / (n - 1)) * (0.78 + 0.44 * noise1(seed * 17.3 + i * 0.37))) / 2);
    const wob = (noise1(seed * 5.1 + i * 0.21) - 0.5) * 1.1;
    L.push([pts[i][0] - dy * (h + wob), pts[i][1] + dx * (h + wob)]);
    R.push([pts[i][0] + dy * (h - wob), pts[i][1] - dx * (h - wob)]);
  }
  g.beginPath();
  curve(g, L);
  curve(g, R.reverse(), false);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
/** a soft round spot of colour */
export function spot(g: G, p: XY, r: number, rgb: string, a: number, sy = 1): void {
  g.save();
  g.translate(p[0], p[1]);
  g.scale(1, sy);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(0.55, `rgba(${rgb},${a * 0.55})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  g.restore();
}
const sheets: Record<string, HTMLCanvasElement> = {};
/** a clean sheet of its own to paint on before it is laid into the picture; kept and used again */
export function layer(name: string, w: number, h: number): [HTMLCanvasElement, G] {
  const c = (sheets[name] ??= document.createElement('canvas'));
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  return [c, g];
}
/** a clean sheet of the size of the picture, in its units */
export const own = (name: string, k = 1): [HTMLCanvasElement, G] => {
  const [c, g] = layer(name, cam.W * cam.px * k, cam.H * cam.px * k);
  g.setTransform(c.width / cam.W, 0, 0, c.height / cam.H, 0, 0);
  return [c, g];
};

/* ------------------------------------------------------------------ from bones to a finger with skin */
/** half the width of a finger along its length: 0 knuckle, 1 middle joint, 2 end joint, 3 middle of the fingertip */
const GIRTH = [[0, 9.7], [0.3, 8.95], [0.58, 8.05], [0.82, 8.3], [1, 8.75], [1.2, 8.15], [1.52, 7.4], [1.82, 7.25], [2, 7.45], [2.25, 7.0], [2.6, 6.65], [3, 5.85]];
const SIZE: Record<Finger, number> = { 1: 1, 2: 1.04, 3: 0.98, 4: 0.86 };
const girth = (f: Finger, u: number): number => {
  let i = 0;
  while (i < GIRTH.length - 2 && u > GIRTH[i + 1][0]) i++;
  const [a, b] = [GIRTH[i], GIRTH[i + 1]];
  return SIZE[f] * lerp(a[1], b[1], ease((u - a[0]) / (b[0] - a[0])));
};

interface Slice { p: P3; u: number; t: P3; w: number; nv: P3; bv: P3; n: P3; side: P3 }
type Cut = Omit<Slice, 'u'>;

function skin(b: Bent): Slice[] {
  const f = b.f;
  const [L1, L2, L3] = BONES[f];
  const { mcp: M, pip: P, dip: D, tip: C } = b;
  const pts: Slice[] = [];
  const add = (p: P3, u: number): void => { pts.push({ p, u } as Slice); };
  const r1 = 0.24; // how much of the bones the bend of a joint takes up
  const r2 = 0.26;
  const seg = (A: P3, B: P3, u0: number, k0: number, k1: number, n: number): void => { for (let i = 0; i < n; i++) { const k = lerp(k0, k1, i / n); add(V.lerp(A, B, k), u0 + k); } };
  const bend = (A: P3, J: P3, B: P3, ka: number, kb: number, u: number, n: number): void => {
    const a = V.lerp(J, A, ka);
    const c = V.lerp(J, B, kb);
    for (let i = 0; i < n; i++) { const t = i / n; add(V.lerp(V.lerp(a, J, t), V.lerp(J, c, t), t), u + lerp(-ka, kb, t)); }
  };
  seg(M, P, 0, 0, 1 - r1, 10);
  bend(M, P, D, r1, r1 * (L1 / L2) * 0.8, 1, 9);
  seg(P, D, 1, r1 * (L1 / L2) * 0.8, 1 - r2, 6);
  bend(P, D, C, r2, r2 * (L2 / L3) * 0.8, 2, 8);
  seg(D, C, 2, r2 * (L2 / L3) * 0.8, 1, 8);
  add(C, 3);
  const e = V.norm(V.sub(C, M));
  const side = V.norm(V.cross([0, 0, 1], e));
  const n = pts.length;
  pts.forEach((s, i) => {
    s.t = V.norm(V.sub(pts[Math.min(n - 1, i + 1)].p, pts[Math.max(0, i - 1)].p));
    s.w = girth(f, s.u) * (1 + s.p[2] / 520);
    // towards the eye, square to the finger; and sideways: where the outline lies
    s.nv = V.norm(V.mad(EYE, s.t, -V.dot(EYE, s.t)));
    let bv = V.cross(s.t, s.nv);
    if (V.dot(bv, side) < 0) bv = V.mul(bv, -1);
    // a bone that points straight at the eye has no outline of its own: there the sides of the finger decide
    const slant = V.len(V.cross(s.t, EYE));
    if (slant < 0.75) bv = V.norm(V.lerp(V.norm(V.mad(side, EYE, -V.dot(side, EYE))), bv, ease((slant - 0.3) / 0.45)));
    s.bv = bv;
    s.n = V.norm(V.cross(s.t, side));
    if (V.dot(s.n, [0, 0, 1]) < 0 && s.u < 1.5) s.n = V.mul(s.n, -1);
    s.side = side;
  });
  // the back of the finger keeps its side all the way to the nail
  for (let i = 1; i < n; i++) if (V.dot(pts[i].n, pts[i - 1].n) < 0) pts[i].n = V.mul(pts[i].n, -1);
  return pts;
}

/** a finger ready to be painted: outlines, the rounded end, where its own wash begins */
export interface FingerShape { f: Finger; s: Slice[]; L: XY[]; R: XY[]; cap: XY[]; b: Bent; roll: number; fwd: P3; main: XY; i0: number; iL: number; iR: number }

export function fingerShape(b: Bent): FingerShape {
  const s = skin(b);
  const last = s[s.length - 1];
  const calm = (a: XY[]): XY[] => { for (let k = 0; k < 3; k++) a = a.map((p, i): XY => (i === 0 || i === a.length - 1 ? p : [(a[i - 1][0] + 2 * p[0] + a[i + 1][0]) / 4, (a[i - 1][1] + 2 * p[1] + a[i + 1][1]) / 4])); return a; };
  const L = calm(s.map((q) => pj(V.mad(q.p, q.bv, -q.w))));
  const R = calm(s.map((q) => pj(V.mad(q.p, q.bv, q.w))));
  let fwd = V.cross(last.bv, EYE);
  if (fwd[1] > 0) fwd = V.mul(fwd, -1);
  const flat = Math.hypot(last.t[0], last.t[1] * UP[1] + last.t[2] * UP[2]);
  const cap: XY[] = [];
  for (let i = 1; i < 12; i++) {
    const a = lerp(-Math.PI / 2, Math.PI / 2, i / 12);
    cap.push(pj(V.mad(V.mad(last.p, last.bv, last.w * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.88)), fwd, last.w * (0.98 + 0.22 * flat) * Math.pow(Math.cos(a), 0.92))));
  }
  const A = pj(at(s, 1).p);
  const Z = pj(last.p);
  const l = Math.hypot(Z[0] - A[0], Z[1] - A[1]) || 1;
  const main: XY = [(Z[0] - A[0]) / l, (Z[1] - A[1]) / l];
  const leave = (side: XY[]): number => {
    let i = s.findIndex((q) => q.u > 0.34);
    for (let j = i; j < s.length - 12 && s[j].u < 1.05; j++) {
      const dx = side[j + 1][0] - side[j][0];
      const dy = side[j + 1][1] - side[j][1];
      if ((dx * main[0] + dy * main[1]) / (Math.hypot(dx, dy) || 1) < 0.45) i = j + 1;
    }
    return i;
  };
  // seen end-on, the first bone points at the eye and folds back over itself: the finger then begins at the furthest
  // point of the knuckle, with the round of that knuckle as its upper edge
  let i0 = 0;
  let far = 1e9;
  for (let i = 0; i < s.length && s[i].u < 1.15; i++) { const q = pj(s[i].p); const k = q[0] * main[0] + q[1] * main[1]; if (k < far) { far = k; i0 = i; } }
  const folded = i0 > 2;
  // its own wash starts where the finger leaves the web; before that it is part of the hand
  i0 = Math.max(folded ? i0 : 0, s.findIndex((q) => q.u > 0.46));
  return { f: b.f, s, L, R, cap, b, roll: b.roll * b.flat, fwd, main, i0, iL: Math.max(leave(L), folded ? i0 : 0), iR: Math.max(leave(R), folded ? i0 : 0) };
}
function at(s: Slice[], u: number): Cut {
  let i = 0;
  while (i < s.length - 2 && s[i + 1].u < u) i++;
  const a = s[i];
  const b = s[i + 1];
  const k = clamp((u - a.u) / (b.u - a.u || 1));
  return { p: V.lerp(a.p, b.p, k), w: lerp(a.w, b.w, k), n: V.norm(V.lerp(a.n, b.n, k)), side: a.side, t: V.norm(V.lerp(a.t, b.t, k)), bv: V.norm(V.lerp(a.bv, b.bv, k)), nv: V.norm(V.lerp(a.nv, b.nv, k)) };
}
/** a point on the skin of the back of the finger: across -1 to 1 */
const back = (q: Cut, a: number, roll = 0, lift = 1): XY => { const ph = a * 1.35 + roll; return pj(V.mad(V.mad(q.p, q.side, Math.sin(ph) * q.w), q.n, Math.cos(ph) * q.w * 0.94 * lift)); };
const facing = (q: Cut, a: number, roll = 0): number => { const ph = a * 1.35 + roll; return V.dot(V.add(V.mul(q.side, Math.sin(ph)), V.mul(q.n, Math.cos(ph))), EYE); };

function bodyPath(g: G, sh: FingerShape): void {
  g.beginPath();
  curve(g, sh.L.slice(sh.i0));
  curve(g, sh.cap, false);
  curve(g, sh.R.slice(sh.i0).reverse(), false);
  g.closePath();
}

/** one finger: colour on the sheet for washes, lines on the sheet for ink */
export function paintFinger(wc: G, ic: G, sh: FingerShape): void {
  const { s, L, R, cap, f, iL, iR, main } = sh;
  // the wash of a finger begins in the hand and is full where its outline begins
  const base = pj(s[sh.i0].p);
  const web: XY = [base[0] + main[0] * 40, base[1] + main[1] * 40];
  // what lies under this finger falls into its shade
  wc.save();
  wc.globalCompositeOperation = 'source-atop';
  const shade = (a: number): CanvasGradient => { const gr = wc.createLinearGradient(...web, web[0] + main[0] * 60, web[1] + main[1] * 60); gr.addColorStop(0, 'rgba(96,58,70,0)'); gr.addColorStop(1, `rgba(96,58,70,${a})`); return gr; };
  wc.translate(3, 5);
  bodyPath(wc, sh);
  wc.fillStyle = shade(0.2);
  wc.fill();
  wc.translate(2, 3);
  wc.fillStyle = shade(0.1);
  wc.fill();
  wc.restore();
  ic.save();
  ic.globalCompositeOperation = 'destination-out';
  ic.fillStyle = '#000';
  bodyPath(ic, sh);
  ic.fill();
  ic.restore();

  wc.save();
  const root = wc.createLinearGradient(...base, ...web);
  root.addColorStop(0, `rgba(${SKIN.rgb},0)`);
  root.addColorStop(1, `rgba(${SKIN.rgb},1)`);
  bodyPath(wc, sh);
  wc.fillStyle = root;
  wc.fill();
  wc.clip();
  // glazes: laid where the skin turns away from the light, each a clear step like a wash that dried
  const last = s[s.length - 1];
  const more: (Slice & { end?: number })[] = [...s, ...[0.5, 1.15].map((k) => ({ ...last, p: V.mad(last.p, sh.fwd, k * last.w), end: k }))];
  const glaze = (thr: number, color: string, seed: number): void => {
    const Pr: XY[] = [];
    const Pl: XY[] = [];
    const El: XY[] = [];
    const Er: XY[] = [];
    more.forEach((q, i) => {
      if (i < sh.i0) return;
      const A = V.dot(q.bv, LIGHT);
      const B = V.dot(q.nv, LIGHT);
      const m = Math.hypot(A, B);
      const ph = Math.atan2(A, B);
      const open = Math.acos(clamp(thr / (m || 1), -1, 1));
      const fade = ease((q.u - s[sh.i0].u) / 0.45);
      const wob = (noise1(seed * 9.7 + i * 0.16 + f * 31) - 0.5) * 0.2;
      let r = lerp(1.05, Math.sin(clamp(ph + open, -Math.PI / 2, Math.PI / 2)) + wob, fade);
      const l = lerp(-1.05, Math.sin(clamp(ph - open, -Math.PI / 2, Math.PI / 2)) + wob, fade);
      if (q.end) r = lerp(r, 1, 0.35 * q.end);
      Pr.push(pj(V.mad(q.p, q.bv, r * q.w)));
      Er.push(pj(V.mad(q.p, q.bv, 1.2 * q.w)));
      Pl.push(pj(V.mad(q.p, q.bv, l * q.w)));
      El.push(pj(V.mad(q.p, q.bv, -1.2 * q.w)));
    });
    wc.fillStyle = color;
    wc.beginPath(); curve(wc, Pr); curve(wc, Er.reverse(), false); wc.closePath(); wc.fill();
    if (seed < 3) { wc.beginPath(); curve(wc, Pr.slice(6)); wc.strokeStyle = 'rgba(176,92,70,0.20)'; wc.lineWidth = 1.6; wc.stroke(); }
    wc.beginPath(); curve(wc, Pl); curve(wc, El.reverse(), false); wc.closePath(); wc.fill();
  };
  // warmth where blood shows: joints and fingertip
  const q1 = at(s, 1);
  spot(wc, back(at(s, 2), 0, 0, 0.6), 56, SKIN.rose, 0.17, 0.8);
  spot(wc, pj(at(s, 2.75).p), 60, SKIN.rose, 0.24);
  glaze(0.74, SKIN.g1, 1);
  glaze(0.46, SKIN.g2, 2);
  glaze(0.16, SKIN.g3, 3);
  // light left standing on the joints
  spot(wc, back(at(s, 1.55), -0.42), 22, '255,246,234', 0.38, 1.6);
  // the warm joint and the light on it lie over finger and hand alike, so that no edge cuts them
  wc.restore();
  wc.save();
  wc.globalCompositeOperation = 'source-atop';
  spot(wc, back(q1, 0, 0, 0.6), 66, SKIN.rose, 0.17, 0.8);
  spot(wc, back(at(s, 0.93), -0.35), 28, '255,246,234', 0.5, 1.2);
  bodyPath(wc, sh);
  wc.clip();
  // pigment gathers along the edge of a wash
  const eg = wc.createLinearGradient(...base, ...web);
  eg.addColorStop(0, 'rgba(150,78,64,0)');
  eg.addColorStop(1, 'rgba(150,78,64,0.16)');
  bodyPath(wc, sh);
  wc.strokeStyle = eg;
  for (const lw of [15, 8, 4]) { wc.lineWidth = lw; wc.stroke(); }
  wc.restore();

  /* ink */
  // on the outer side of the hand the contour of its back runs on into the finger, so the finger's own line starts later
  const inkL = L.slice(iL);
  const line = [...inkL, ...cap, ...R.slice(iR).reverse()];
  const n = line.length;
  pen(ic, line, (k) => {
    const right = k * (n - 1) > inkL.length + 5;
    return (right ? 3.3 : 2.1) * Math.min(ease(k / 0.09), ease((1 - k) / 0.09));
  }, f * 3 + 1);
  wc.save();
  wc.globalCompositeOperation = 'source-atop';
  creases(wc, sh);
  wc.restore();
  nail(wc, ic, sh);
}

function nail(wc: G, ic: G, sh: FingerShape): void {
  const { s, f, roll } = sh;
  const q = s[s.length - 1];
  const face = V.add(V.mul(q.side, Math.sin(roll)), V.mul(at(s, 2.7).n, Math.cos(roll)));
  if (V.dot(face, EYE) < 0.08) return;
  const k = SIZE[f];
  const t = q.t;
  const side = V.norm(V.cross(t, face));
  const sd = V.dot(side, q.side) < 0 ? V.mul(side, -1) : side;
  const wn = 4.05 * k;
  const len0 = -7.8 * k;
  const len1 = 4.3 * k;
  const r = q.w;
  // a across -1 to 1, m along
  const P = (a: number, m: number): XY => {
    const h = r * 0.98 * Math.sqrt(1 - (a * 0.7) ** 2) * (m > 0 ? Math.sqrt(Math.max(0, 1 - (m / (r * 1.45)) ** 2)) : 1);
    return pj(V.add(V.add(V.mad(q.p, t, m), V.mul(sd, a * wn)), V.mul(face, h)));
  };
  const row = (n: number, a0: number, a1: number, fn: (a: number) => XY): XY[] => Array.from({ length: n + 1 }, (_, i) => fn(lerp(a0, a1, i / n)));
  const out = row(10, -1, 1, (a) => P(a * 0.93, len0 + 2.6 * k * Math.pow(Math.abs(a), 2.4)));
  const free = row(10, 1, -1, (a) => P(a, len1 - 2.0 * k * a * a));
  wc.save();
  wc.beginPath(); curve(wc, out); curve(wc, free, false); wc.closePath();
  wc.fillStyle = '#f3cdbd';
  wc.fill();
  wc.clip();
  // the little moon, the free edge, a stripe of light
  const moon = row(8, -0.55, 0.55, (a) => P(a, len0 + 1.7 * k * (1 - (a / 0.55) ** 2) + 0.5));
  wc.beginPath(); curve(wc, moon); wc.lineTo(...P(0.5, len0 - 1)); wc.lineTo(...P(-0.5, len0 - 1)); wc.closePath(); wc.fillStyle = 'rgba(255,248,238,0.6)'; wc.fill();
  const edge2 = row(10, -1, 1, (a) => P(a, len1 - 1.3 * k - 1.9 * k * a * a));
  wc.beginPath(); curve(wc, free); curve(wc, edge2, false); wc.closePath(); wc.fillStyle = 'rgba(255,250,242,0.85)'; wc.fill();
  wc.beginPath(); curve(wc, [P(-0.55, len0 + 2.4 * k), P(-0.6, -2 * k), P(-0.52, 2.2 * k), P(-0.3, 2.2 * k), P(-0.36, -2 * k), P(-0.36, len0 + 2.6 * k)]); wc.closePath(); wc.fillStyle = 'rgba(255,255,250,0.6)'; wc.fill();
  wc.beginPath(); curve(wc, [P(0.98, len0), P(0.72, -2 * k), P(0.98, len1)]); wc.closePath(); wc.fillStyle = 'rgba(168,84,74,0.20)'; wc.fill();
  wc.restore();
  pen(ic, [...out, ...free, out[0]], (x) => (x < 0.5 ? 1.35 : 1.7), f * 11 + 5, 'rgba(92,48,48,0.85)');
}

type Shapes = Record<Finger, FingerShape>;
/** who lies over whom: the finger that is higher above the board where two of them pass */
function order(shapes: Shapes): Finger[] {
  const mid = Object.fromEntries(FINGERS.map((f) => [f, shapes[f].s.filter((_, i) => i % 2 === 0 && shapes[f].s[i].u >= 0.6).map((q) => ({ v: pj(q.p), h: V.dot(q.p, EYE) }))])) as Record<Finger, { v: XY; h: number }[]>;
  const score = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const a of FINGERS) for (const b of FINGERS) if (a < b) {
    let best = 1e9;
    let dz = 0;
    for (const p of mid[a]) for (const q of mid[b]) { const d = (p.v[0] - q.v[0]) ** 2 + (p.v[1] - q.v[1]) ** 2; if (d < best) { best = d; dz = p.h - q.h; } }
    score[dz > 0 ? a : b]++;
  }
  return FINGERS.slice().sort((a, b) => score[a] - score[b] || a - b);
}
/** the shadow of the fingers on the board: round like they are, and further off the higher they stand */
function shadows(g: G, shapes: Shapes): void {
  g.lineCap = 'round';
  g.strokeStyle = g.fillStyle;
  const fall = (p: P3): XY => { const z = Math.max(0, p[2] - 5); return pj([p[0] + 0.42 * z, p[1] - 0.3 * z, 0]); };
  for (const f of FINGERS) {
    const s = shapes[f].s.filter((q) => q.u >= 0.3);
    for (let i = 1; i < s.length; i++) {
      g.beginPath();
      g.moveTo(...fall(s[i - 1].p));
      g.lineTo(...fall(s[i].p));
      g.lineWidth = 1.9 * s[i].w * K;
      g.stroke();
    }
  }
}

/** where the thumb's tip rests on the back of the neck, and how clearly it is shown through the wood */
export interface Thumb { x: number; y: number; a: number }

/* ------------------------------------------------------------------ where the wash of the hand ends */
const wipe = (x: G, img: HTMLCanvasElement, ...r: [number, number, number, number]): void => { x.save(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1; x.drawImage(img, ...r); x.restore(); };
/** lets a wash run out at the upper edge of the picture */
export function fadeTop(x: G, ink = false): void {
  masks();
  if (ink) { // the pen runs a little further out than the brush
    x.save();
    x.globalCompositeOperation = 'destination-out';
    const gr = x.createLinearGradient(0, 4, 0, 56);
    gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr;
    x.fillRect(-4, -4, cam.W + 8, 78);
    x.restore();
    return;
  }
  // pigment is carried to the rim of a wash, so it ends warm and not white
  x.save();
  x.globalCompositeOperation = 'source-atop';
  const gr = x.createLinearGradient(0, 0, 0, 120);
  gr.addColorStop(0, 'rgba(214,166,136,0.66)'); gr.addColorStop(0.45, 'rgba(222,178,150,0.36)'); gr.addColorStop(1, 'rgba(228,184,156,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, cam.W, 120);
  x.restore();
  for (let at0 = -4; at0 < cam.W; at0 += 1184) wipe(x, maskTop!, at0, -3, 1188, 104);
}

/* ------------------------------------------------------------------ the whole hand: one relief, washed and inked */
/** how a picture looks at the hand: to its right, up, towards the eye, and where the point 0, 0, 0 lies on it, in its units */
export interface Sight { r: P3; u: P3; e: P3; ox: number; oy: number }
/** the view of a picture set up with `aim` */
const fromAbove = (): Sight => ({ r: [1, 0, 0], u: UP, e: EYE, ox: -cam.x0 * K, oy: cam.cy });
const piece = (a: P3, b: P3, ra: number, rb: number, soft: number): Piece => ({ a, b, ra, rb, soft });

/** a finger as pieces, from its knuckle to its tip */
function fingerLimb(f: Finger, s: Slice[]): Limb {
  const pieces: Piece[] = [];
  const last = s.length - 1;
  for (let i = 0; i < last; i += 2) {
    const a = s[i];
    const b = s[Math.min(last, i + 2)];
    // it goes on where the piece before it ended; only the tip is round
    pieces.push({ a: a.p, b: b.p, ra: a.w, rb: b.w, soft: 0.05, swell: false, ta: a.t, tb: b === s[last] ? undefined : b.t });
  }
  // a tip that lies flat is pressed a little longer
  const e = s[last];
  const flat = Math.hypot(e.t[0], e.t[1] * UP[1] + e.t[2] * UP[2]);
  const on = V.dot(e.t, V.sub(e.p, s[last - 2].p)) > 0 ? 1 : -1;
  if (flat > 0.05) pieces.push(piece(e.p, V.mad(e.p, e.t, on * 0.24 * flat * e.w), e.w, e.w * 0.95, 0.05));
  return { id: f, pieces, melt: 7 };
}
/**
 * What the fingers grow out of: the back of the hand with its knuckles and tendons, the webs, the wrist, the arm and the
 * thumb. roots: a place on the first bone of each finger, as far as the skin between two of them reaches. A hand that is
 * cut open to show one finger has only the bones up to that one.
 */
export function bodyLimb(b: Body, roots: Partial<Record<Finger, P3>>, upTo: Finger = 4): Limb {
  const { knuckles: M, roots: R, t, n, wrist, arm, thumb } = b;
  const to = (p: P3, x: number, y = 0): P3 => V.mad(V.mad(p, t, x), n, y);
  const out: Piece[] = [];
  const pair = (p: P3, a: number, ra: number, q: P3, c: number, rb: number, soft: number): void => { for (const k of [-1, 1]) out.push(piece(to(p, k * a), to(q, k * c), ra, rb, soft)); };
  pair(wrist, 10.5, 15.5, V.mad(wrist, arm, 190), 17, 25, 10);
  pair(V.lerp(wrist, V.lerp(R[2], R[3], 0.5), 0.9), 9, 14, wrist, 10.5, 15.5, 10);
  const thick = { 1: 10.2, 2: 10.4, 3: 10, 4: 9 };
  const here = FINGERS.filter((f) => f <= upTo);
  for (const f of here) out.push(piece(V.mad(M[f], n, -1), R[f], thick[f], 12.5, 7));
  // the edge of the hand below the little finger, and the ball of the thumb
  if (upTo === 4) out.push(piece(to(V.lerp(M[4], R[4], 0.25), 1, -5), to(wrist, 13, -4), 9, 13, 8));
  out.push(piece(to(thumb[0], 3, 1), thumb[1], 14, 10.6, 9));
  for (const f of here) {
    const g = (f + 1) as Finger;
    const [p0, q0] = [roots[f], roots[g]];
    if (!p0 || !q0) continue;
    // a skin stretched between two fingers: from the knuckles it sinks towards the palm and never stands out
    for (const [k, r] of [[0, 7.4], [0.35, 6.2], [0.65, 5], [0.9, 4.2]]) {
      const p = V.mad(V.lerp(M[f], p0, k), n, -4.5 - 6 * k);
      const q = V.mad(V.lerp(M[g], q0, k), n, -4.5 - 6 * k);
      const m = V.mad(V.mad(V.lerp(p, q, 0.5), n, -2.5 * k), b.b, 2 * k);
      out.push(piece(p, m, r, r * 0.9, 7), piece(m, q, r * 0.9, r, 7));
    }
  }
  // and the skin from the thumb to the index finger
  out.push(piece(thumb[1], V.mad(V.mad(M[1], n, -5), t, -1), 6.5, 6.5, 8));
  if (roots[1] && !roots[2]) {
    // seen from the side it is a round bow and no straight bar
    const from = V.lerp(thumb[1], thumb[2], 0.45);
    const over = V.mad(V.lerp(thumb[1], M[1], 0.5), b.b, 1);
    const bow = [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((k) => V.mad(V.lerp(V.lerp(from, over, k), V.lerp(over, roots[1]!, k), k), t, -4 * Math.sin(Math.PI * k)));
    for (let i = 1; i < bow.length; i++) out.push(piece(bow[i - 1], bow[i], 4.5 + 2 * Math.sin((Math.PI * (i - 1)) / 6), 4.5 + 2 * Math.sin((Math.PI * i) / 6), 10));
  }
  for (const [k, l, r] of [[0.15, 0.2, 7], [0.4, 0.4, 8.5], [0.7, 0.7, 10]]) out.push(piece(V.lerp(thumb[1], thumb[0], k), V.mad(V.lerp(M[1], R[1], l), n, -4), r, r + 1, 8));
  // knuckles stand out of the back, and from each a tendon runs to the wrist
  for (const f of here) {
    out.push(piece(V.mad(M[f], n, 1.6), V.mad(M[f], n, 1.6), thick[f] - 1.2, thick[f] - 1.2, 3));
    out.push(piece(V.mad(M[f], n, thick[f] - 1.4), V.mad(V.lerp(M[f], R[f], 0.86), n, 9.4), 2.1, 1.7, 3));
  }
  out.push(piece(thumb[1], thumb[2], 10.6, 9.4, 4), piece(thumb[2], thumb[3], 9.4, 8, 3));
  return { id: 0, pieces: out, melt: 0 };
}

/** the part of the picture some limbs take up: spots as fine as the picture has them, but never too many */
function eyeOn(limbs: Limb[], v: Sight, most: number): Eye | null {
  let a = Infinity;
  let b = -Infinity;
  let c = Infinity;
  let d = -Infinity;
  for (const l of limbs) for (const p of l.pieces) for (const [q, w] of [[p.a, p.ra], [p.b, p.rb]] as [P3, number][]) {
    const x = V.dot(q, v.r);
    const y = V.dot(q, v.u);
    a = Math.min(a, x - w); b = Math.max(b, x + w); c = Math.min(c, y - w); d = Math.max(d, y + w);
  }
  a = Math.max(a - 1, -v.ox / K);
  b = Math.min(b + 1, (cam.W - v.ox) / K);
  d = Math.min(d + 1, v.oy / K);
  c = Math.max(c - 1, (v.oy - cam.H) / K);
  if (b - a < 1 || d - c < 1) return null;
  const q = Math.min(cam.px * K, Math.sqrt(most / ((b - a) * (d - c))));
  return { r: v.r, u: v.u, e: v.e, x: a, y: d, q, w: Math.ceil((b - a) * q), h: Math.ceil((d - c) * q) };
}

let uneven: Float32Array | null = null;
/** a slow quiet unevenness, 128 spots square, repeating */
function unrest(): Float32Array {
  if (uneven) return uneven;
  const n = 128;
  const out = new Float32Array(n * n);
  for (const [per, k] of [[6, 0.55], [14, 0.3], [32, 0.15]]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x / n) * per;
    const Y = (y / n) * per;
    const xi = Math.floor(X);
    const yi = Math.floor(Y);
    const v = (i: number, j: number): number => hash((i % per) * 17.3 + (j % per) * 91.7 + per);
    out[y * n + x] += k * lerp(lerp(v(xi, yi), v(xi + 1, yi), ease(X - xi)), lerp(v(xi, yi + 1), v(xi + 1, yi + 1), ease(X - xi)), ease(Y - yi));
  }
  return (uneven = out);
}
/** the same three washes as on a single finger: from where on, how sharp the step, the colour, how strong */
const STEPS: readonly (readonly [number, number, number, number, number, number])[] = [[0.74, 0.045, 226, 152, 112, 0.3], [0.46, 0.04, 188, 102, 82, 0.27], [0.16, 0.05, 92, 64, 96, 0.25]];
/** kept and used again, like the relief itself */
let shades: Float32Array[] = [];
/**
 * Evens out a sheet of values along the skin, and never across an edge where one thing stands before another: r spots to
 * either side, first along the rows, then down the columns.
 */
function even(v: Float32Array, tmp: Float32Array, rl: Relief, r: number, step: number): void {
  const { w, h } = rl.eye;
  const { z, id } = rl;
  const run = (from: Float32Array, to: Float32Array, start: number, by: number, n: number): void => {
    for (let a = 0; a < n;) {
      let i = start + a * by;
      if (id[i] === NOTHING) { a++; continue; }
      let b = a + 1;
      for (; b < n; b++) { const j = i + by; if (id[j] === NOTHING || Math.abs(z[j] - z[i]) > step) break; i = j; }
      // a running sum over the stretch from a to b
      let sum = 0;
      let c = 0;
      for (let k = a; k < Math.min(b, a + r); k++) { sum += from[start + k * by]; c++; }
      for (let k = a; k < b; k++) {
        if (k + r < b) { sum += from[start + (k + r) * by]; c++; }
        if (k - r - 1 >= a) { sum -= from[start + (k - r - 1) * by]; c--; }
        to[start + k * by] = sum / c;
      }
      a = b;
    }
  };
  for (let y = 0; y < h; y++) run(v, tmp, y * w, 1, w);
  for (let x = 0; x < w; x++) run(tmp, v, x, w, h);
}
/**
 * The washes of a relief, laid out as an image: clear steps where the skin turns away from the light, a shade where
 * something nearer stands between a spot and the light, hollows darker than what stands out, and what drops away from the
 * eye quieter than what is near.
 */
function washes(rl: Relief, light: P3): HTMLCanvasElement {
  const { w, h, q, r, u, e } = rl.eye;
  const { z, nx, ny, nz, id } = rl;
  const [c, g] = layer('relief', w, h);
  const im = g.createImageData(w, h);
  const lx = V.dot(light, r);
  const ly = -V.dot(light, u);
  const lz = V.dot(light, e);
  const un = unrest();
  const ox = 1000 + Math.round(rl.eye.x * 1.7);
  const oy = 1000 - Math.round(rl.eye.y * 1.7);
  const per = 1.7 / q;
  const flat = Math.hypot(lx, ly) || 1;
  // on the way to the light: how far, in spots, and how much higher something must stand there to be in its way
  const rays = [2.2, 4.4, 7.5].map((mm) => [Math.round((lx / flat) * mm * q), Math.round((ly / flat) * mm * q), (mm * lz) / flat + 0.8] as const);
  const ring = [0, 1, 2, 3, 4, 5].map((k) => { const mm = k % 2 ? 9 : 5; return [Math.round(Math.cos(k * 1.047 + 0.3) * mm * q), Math.round(Math.sin(k * 1.047 + 0.3) * mm * q)] as const; });
  let near = -1e6;
  for (let i = 0; i < w * h; i++) if (z[i] > near) near = z[i];
  const d = im.data;
  if (!shades.length || shades[0].length < w * h) shades = Array.from({ length: 3 }, () => new Float32Array(w * h));
  const [light1, dark1, tmp] = shades;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? -1e6 : z[y * w + x]);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (id[i] === NOTHING) continue;
    light1[i] = nx[i] * lx + ny[i] * ly + nz[i] * lz;
    const zi = z[i];
    let dark = 0;
    for (let j = 0; j < rays.length; j++) {
      const t = rays[j];
      const over = at(x + t[0], y + t[1]) - zi - t[2];
      if (over > 0) dark = Math.max(dark, over > 2.4 ? 1 : over / 2.4);
    }
    let deep = 0;
    for (let j = 0; j < ring.length; j++) {
      const t = ring[j];
      const over = at(x + t[0], y + t[1]) - zi - 1.6;
      if (over > 0) deep += over > 7 ? 1 : over / 7;
    }
    // between two fingers the hand lies deep in their shade
    dark1[i] = (id[i] === 0 ? 0.34 : 0.4) * dark + (id[i] === 0 ? 0.17 : 0.1) * deep;
  }
  // light runs softly over skin; without this the seams between the pieces of the hand would show as blots
  const step = 1.6 / q + 0.5;
  even(light1, tmp, rl, Math.max(1, Math.round(0.9 * q)), step);
  even(light1, tmp, rl, Math.max(1, Math.round(0.6 * q)), step);
  for (const mm of [1.3, 0.9]) even(dark1, tmp, rl, Math.max(1, Math.round(mm * q)), step);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (id[i] === NOTHING) continue;
    const lit = light1[i] - 0.2 * (un[((((y * per + oy) | 0) & 127) << 7) | (((x * per + ox) | 0) & 127)] - 0.5);
    // a step is never sharper than the spots can show
    const slope = 1.3 * (Math.abs(x + 1 < w && id[i + 1] !== NOTHING ? light1[i + 1] - light1[i] : 0) + Math.abs(y + 1 < h && id[i + w] !== NOTHING ? light1[i + w] - light1[i] : 0));
    let R = 245;
    let G2 = 220;
    let B = 198;
    const lay = (r2: number, g2: number, b2: number, k: number): void => { R += (r2 - R) * k; G2 += (g2 - G2) * k; B += (b2 - B) * k; };
    for (let j = 0; j < STEPS.length; j++) {
      const t = STEPS[j];
      const k = (t[0] - lit) / Math.max(t[1], slope) + 0.5;
      if (k <= 0) break;
      lay(t[2], t[3], t[4], t[5] * (k > 1 ? 1 : k));
    }
    if (dark1[i] > 0.003) lay(108, 60, 69, Math.min(0.6, dark1[i]));
    const low = (near - z[i] - 22) / 60;
    if (low > 0) lay(178, 118, 100, 0.3 * (low > 1 ? 1 : low));
    // pigment gathers where the form turns out of sight
    if (nz[i] < 0.55) { const k = (0.55 - nz[i]) / 0.55; lay(150, 78, 64, 0.2 * k * k); }
    const o = i * 4;
    d[o] = R; d[o + 1] = G2; d[o + 2] = B; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
/** lays an image of the size of the relief onto its place in the picture */
const lay = (g: G, c: HTMLCanvasElement, e: Eye, v: Sight): void => g.drawImage(c, 0, 0, e.w, e.h, v.ox + e.x * K, v.oy - e.y * K, (e.w / e.q) * K, (e.h / e.q) * K);

/** height of the middle of the wood under a place of the view from above, in the direction of the eye */
const woodAt = (up: number): number => (up / UP[1]) * EYE[1];
/** a fingertip that presses is flat below and reaches this far into the wood as the round thing it is drawn as */
const SQUASHED = 5;
/** whether a place of the view from above that high towards the eye is hidden by the neck */
const hiddenAt = (up: number, z: number): boolean => up / UP[1] < EDGE && z < woodAt(up) - SQUASHED;
/** what of the hand lies behind the neck: solid there, clear everywhere else */
function behind(rl: Relief): HTMLCanvasElement {
  const { w, h, q, y: top } = rl.eye;
  const [c, g] = layer('behind', w, h);
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const up = top - (y + 0.5) / q;
    if (up / UP[1] > EDGE) continue;
    const wood = woodAt(up) - SQUASHED;
    // (where there is no hand at all goes with it, or a thin seam of the thumb would stay)
    for (let i = y * w, end = i + w; i < end; i++) if (rl.z[i] < wood) im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

/** a place on the edge of the hand in the units of the picture, how thick the pen is there (0 where the picture cuts it off), whether the neck hides it */
interface Rim { p: XY; w: number; hid: boolean }
function rims(rl: Relief, v: Sight): Rim[][] {
  const { q, x: ex, y: ey } = rl.eye;
  const wide = Math.max(2, Math.round(1.1 * q));
  const every = Math.max(1, Math.round(1.1 * q));
  const out: Rim[][] = [];
  for (const loop of edges(rl)) {
    const n = loop.length;
    if (n < 12 * q) continue;
    let X = loop.map((p) => p.x);
    let Y = loop.map((p) => p.y);
    // stairs to a line: every place moved to the middle of its neighbourhood, three times
    const calm = (S: number[]): number[] => {
      let sum = 0;
      for (let j = -wide; j <= wide; j++) sum += S[(j + n) % n];
      return S.map((_, i) => { const a = sum / (2 * wide + 1); sum += S[(i + wide + 1) % n] - S[(i - wide + n) % n]; return a; });
    };
    for (let pass = 0; pass < 3; pass++) { X = calm(X); Y = calm(Y); }
    const row: Rim[] = [];
    for (let i = 0; i < n; i += every) {
      const a = (i - wide + n) % n;
      const b = (i + wide) % n;
      const l = Math.hypot(X[b] - X[a], Y[b] - Y[a]) || 1;
      // outwards is to the left of the way; the line is heavier on the side away from the light
      const away = (0.8 * (Y[b] - Y[a]) - 0.6 * (X[b] - X[a])) / l;
      const up = ey - Y[i] / q;
      let cut = false;
      for (let j = -2; j <= 2; j++) cut ||= loop[(i + j * every + 5 * n) % n].cut;
      row.push({ p: [v.ox + (ex + X[i] / q) * K, v.oy - up * K], w: cut ? 0 : 2.6 + 0.7 * away, hid: v.r[0] === 1 && hiddenAt(up, loop[i].z) });
    }
    out.push(row);
  }
  return out;
}
/** the paper outside the hand stays clean: a wash ends where the pen runs */
function trim(x: G, rows: Rim[][]): void {
  x.save();
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = '#000';
  x.beginPath();
  for (const r of rows) { r.forEach((q, i) => (i ? x.lineTo(...q.p) : x.moveTo(...q.p))); x.closePath(); }
  x.fill('evenodd');
  x.restore();
}
function inkRims(x: G, rows: Rim[][], hidden: boolean): void {
  rows.forEach((r, k) => {
    const n = r.length;
    const on = r.map((q) => q.w > 0 && (hidden || !q.hid));
    // begin where the line is broken, so that no run is cut in two
    let from = on.findIndex((v, i) => v && !on[(i + n - 1) % n]);
    const whole = from < 0;
    if (whole) { if (!on[0]) return; from = 0; }
    for (let i = 0; i < n;) {
      if (!on[(from + i) % n]) { i++; continue; }
      const part: Rim[] = [];
      while (i < n && on[(from + i) % n]) { part.push(r[(from + i) % n]); i++; }
      if (part.length < 4) continue;
      const m = part.length - 1;
      pen(x, part.map((q) => q.p), (u) => { const o = u * m; const a = Math.floor(o); return lerp(part[a].w, part[Math.min(m, a + 1)].w, o - a) * (whole ? 1 : Math.min(1, 0.4 + o / 5, 0.4 + (m - o) / 5)); }, 40 + k);
    }
  });
}

/** where the back of a finger ends and its flesh begins, seen from in front: how much nearer to the eye than its middle its own skin can be */
const NEARER: Record<Finger, number> = { 1: 8.6, 2: 8.8, 3: 8.4, 4: 7.4 };
/** the line between a finger and what lies deeper beside it: strong where that is far below, gone where the finger grows out of the hand */
function inkFinger(ic: G, rl: Relief, sh: FingerShape, v: Sight): void {
  const { s, L, R, cap, f } = sh;
  const row: { p: XY; z: number; o: XY; right: boolean }[] = [];
  const add = (p: XY, c: P3, right: boolean): void => { const m: XY = [v.ox + V.dot(c, v.r) * K, v.oy - V.dot(c, v.u) * K]; const l = Math.hypot(p[0] - m[0], p[1] - m[1]) || 1; row.push({ p, z: V.dot(c, v.e), o: [(p[0] - m[0]) / l, (p[1] - m[1]) / l], right }); };
  L.forEach((p, i) => add(p, s[i].p, false));
  const end = s[s.length - 1].p;
  cap.forEach((p, i) => add(p, end, i > 7));
  for (let i = R.length - 1; i >= 0; i--) add(R[i], s[i].p, true);
  const beside = ({ p, o }: (typeof row)[number], mm: number): { z: number; id: number } => skinAt(rl, (p[0] - v.ox) / K + o[0] * mm, (v.oy - p[1]) / K - o[1] * mm);
  // the edge against the paper is drawn with the rim of the hand
  const paper = row.map((q) => beside(q, 0.9).id === NOTHING);
  const weight = row.map((q, i) => {
    if (paper[i]) return 0;
    const { z, id } = beside(q, 0.9);
    // hidden where something stands in front of it; its own tip that hangs towards the player hides nothing
    const own = beside(q, -0.9);
    if (own.z > q.z + NEARER[f] && (own.id !== f || id === f || Math.min(i, row.length - 1 - i) < s.length * 0.6)) return 0;
    const deep = q.z - z;
    // against another finger always, against itself only where its tip stands far above it, against the hand where that lies deeper
    return clamp(id === f ? (beside(q, 2.8).id === f ? (deep - 4) / 4 : 0) : id ? (deep + 1.5) / 3.5 : (deep - 1) / 4.5);
  });
  // a line does not flicker: a gap of one place is closed, a lone place is dropped
  const calm = weight.map((_, i) => [weight[Math.max(0, i - 1)], weight[i], weight[Math.min(weight.length - 1, i + 1)]].sort((p, q) => p - q)[1]);
  for (let i = 0; i < row.length; i++) {
    if (calm[i] < 0.05) continue;
    let a = i;
    let b = i;
    while (b + 1 < row.length && calm[b + 1] >= 0.05) b++;
    i = b;
    // it runs on a little into the line it meets at the edge of the hand
    for (let k = 0; k < 2; k++) { if (a > 0 && paper[a - 1]) { a--; calm[a] = calm[a + 1]; } if (b + 1 < row.length && paper[b + 1]) { b++; calm[b] = calm[b - 1]; } }
    const m = b - a;
    if (m < 3) continue;
    // a short stroke that hangs on nothing is a scratch and no edge
    if (!paper[a] && !paper[b] && Math.hypot(row[a].p[0] - row[b].p[0], row[a].p[1] - row[b].p[1]) < 13 * K) continue;
    pen(ic, row.slice(a, b + 1).map((q) => q.p), (k) => {
      const o = k * m;
      const j = a + Math.floor(o);
      const j2 = Math.min(b, j + 1);
      const w = (n: number): number => (row[n].right ? 3.3 : 2.2) * calm[n];
      return lerp(w(j), w(j2), o - Math.floor(o)) * Math.min(1, 0.25 + o / 6, 0.25 + (m - o) / 6);
    }, f * 3 + 1);
  }
}

/**
 * Where two fingers press against each other neither stands in front of the other, and neither outline is seen: there the
 * line runs where one skin meets the next, a little thinner than an outline.
 */
function inkBetween(ic: G, rl: Relief, v: Sight): void {
  const { w, h, q, x: ex, y: ey } = rl.eye;
  const { id, z } = rl;
  for (let f = 1; f < 4; f++) {
    let row: { x: number; y: number; k: number }[] = [];
    const flush = (): void => {
      const n = row.length;
      if (n > 5 * q) {
        const r = Math.round(1.6 * q);
        const calm = (get: (i: number) => number): number[] => row.map((_, i) => { let sum = 0; let c = 0; for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) { sum += get(j); c++; } return sum / c; });
        const X = calm((i) => row[i].x);
        const W = calm((i) => row[i].k);
        const every = Math.max(1, Math.round(1.1 * q));
        const pts: XY[] = [];
        const wd: number[] = [];
        for (let i = 0; i < n; i += every) { pts.push([v.ox + (ex + X[i] / q) * K, v.oy - (ey - row[i].y / q) * K]); wd.push(W[i]); }
        const m = pts.length - 1;
        pen(ic, pts, (u) => { const o = u * m; const a = Math.floor(o); return 2.4 * lerp(wd[a], wd[Math.min(m, a + 1)], o - a) * Math.min(1, 0.15 + o / 8, 0.35 + (m - o) / 4); }, f * 5 + 2);
      }
      row = [];
    };
    for (let y = 0; y < h; y++) {
      let hit = -1;
      for (let x = 0, i = y * w; x < w - 1; x++, i++) if ((id[i] === f && id[i + 1] === f + 1) || (id[i] === f + 1 && id[i + 1] === f)) { hit = i; break; }
      if (hit < 0) { flush(); continue; }
      const x = hit - y * w + 1;
      if (row.length && Math.abs(x - row[row.length - 1].x) > 2 * q) flush();
      // where one stands well above the other its own outline is there already
      row.push({ x, y: y + 0.5, k: clamp((5 - Math.abs(z[hit] - z[hit + 1])) / 2.5) });
    }
    flush();
  }
}

/** creases over the joints of a finger: deep when it is straight, drawn smooth when it bends */
function creases(wc: G, sh: FingerShape): void {
  const { s, f } = sh;
  const crease = (u: number, a0: number, a1: number, w: number, seed: number): void => {
    const pts: XY[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = lerp(a0, a1, i / 8);
      const q = at(s, u + 0.035 * Math.sin((i / 8) * Math.PI) * (u % 1 > 0.5 ? -1 : 1));
      if (facing(q, a, sh.roll) > 0.06) pts.push(back(q, a, sh.roll));
    }
    // laid on the colour, not on the ink: a crease never stands outside the skin
    if (pts.length > 3) pen(wc, pts, (k) => w * Math.sin(Math.PI * clamp(k, 0.02, 0.98)), seed, 'rgba(92,52,52,0.62)');
  };
  const st1 = 1 - clamp((sh.b.flexP / RAD - 10) / 75);
  const st2 = 1 - clamp((sh.b.flexD / RAD - 5) / 50);
  crease(0.93, -0.3, 0.36, 0.9 + 0.7 * st1, f * 7);
  crease(0.975, -0.5, 0.42, 1.2 + 0.9 * st1, f * 7 + 1);
  crease(1.02, -0.38, 0.56, 1.5 + 0.9 * st1, f * 7 + 2);
  crease(1.065, -0.46, 0.34, 1.1 + 0.9 * st1, f * 7 + 5);
  crease(1.12, -0.18, 0.4, 0.8 + 0.7 * st1, f * 7 + 6);
  crease(1.985, -0.44, 0.36, 1.0 + 0.6 * st2, f * 7 + 3);
  crease(2.05, -0.3, 0.5, 1.2 + 0.6 * st2, f * 7 + 4);
}
/** the warm joints, the light on them, the folds and the nail of one finger, over washes that are already there */
function finish(wc: G, ic: G, sh: FingerShape): void {
  const { s } = sh;
  // a nearer finger covers what is drawn on the one below it
  for (const c of [wc, ic]) { c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; bodyPath(c, sh); c.fill(); c.restore(); }
  wc.save();
  bodyPath(wc, sh);
  wc.clip();
  spot(wc, back(at(s, 2), 0, 0, 0.6), 50, SKIN.rose, 0.15, 0.8);
  spot(wc, pj(at(s, 2.75).p), 56, SKIN.rose, 0.22);
  spot(wc, back(at(s, 1.55), -0.42), 20, '255,246,234', 0.32, 1.6);
  wc.restore();
  // at the middle joint a bent finger folds back over the hand: nothing may cut the colour off there
  spot(wc, back(at(s, 1), 0, 0, 0.6), 60, SKIN.rose, 0.16, 0.8);
  spot(wc, back(at(s, 0.93), -0.35), 26, '255,246,234', 0.42, 1.2);
  creases(wc, sh);
  nail(wc, ic, sh);
}

/** A hand on two sheets: washes and ink; rim: the ink of its whole outline, where the ink sheet has only what the neck leaves to be seen. */
export interface Painted { wash: HTMLCanvasElement; ink: HTMLCanvasElement; rim: HTMLCanvasElement; rl: Relief; v: Sight }
/**
 * Paints limbs as they are seen: one relief, its washes, the grain of the paper, and the pen round all of it. Null when
 * nothing of them is in the picture. on: what is drawn on the skin before the outlines.
 */
export function paintLimbs(limbs: Limb[], v: Sight, light: P3, drift: XY, on: (wash: G, ink: G, rl: Relief) => void, most = 70000, slits = false): Painted | null {
  const eye = eyeOn(limbs, v, most);
  if (!eye) return null;
  const rl = relief(limbs, eye);
  if (slits) closeSlits(rl, 2.6, 14);
  const [wash, wg] = own('wash');
  const [ink, ig] = own('ink');
  const [rim, rg] = own('rim');
  lay(wg, washes(rl, light), eye, v);
  on(wg, ig, rl);
  // the paint settles in the paper; the pattern goes along with the hand, or it would crawl over the skin
  wg.save();
  wg.globalCompositeOperation = 'source-atop';
  wg.globalAlpha = 0.5;
  wg.translate(drift[0] % 256, drift[1] % 256);
  wg.fillStyle = wg.createPattern(grain(), 'repeat')!;
  wg.fillRect(-600, -600, cam.W + 1200, cam.H + 1200);
  wg.restore();
  const rows = rims(rl, v);
  trim(wg, rows);
  trim(ig, rows);
  inkRims(rg, rows, true);
  inkRims(ig, rows, false);
  fadeTop(wg);
  fadeTop(ig, true);
  fadeTop(rg, true);
  return { wash, ink, rim, rl, v };
}
/** the whole fretting hand from above */
function paintHand(m: Moment, shapes: Shapes): Painted | null {
  const roots = Object.fromEntries(FINGERS.map((f) => [f, at(shapes[f].s, 0.4).p])) as Record<Finger, P3>;
  const v = fromAbove();
  return paintLimbs([bodyLimb(bodyOf(m.hand, m.thumb), roots), ...FINGERS.map((f) => fingerLimb(f, shapes[f].s))], v, LIGHT, pj([m.hand[0], m.hand[1], 0]), (wash, ink, rl) => {
    const [dc, dg] = own('detail');
    for (const f of order(shapes)) finish(dg, ink, shapes[f]);
    wash.save();
    wash.globalCompositeOperation = 'source-atop';
    wash.drawImage(dc, 0, 0, cam.W, cam.H);
    wash.restore();
    for (const f of FINGERS) inkFinger(ink, rl, shapes[f], v);
    inkBetween(ink, rl, v);
  }, undefined, true);
}
/** the thumb behind the neck, as if the wood were glass: from where the neck's edge hides it to its tip */
function thumbThrough(hand: Hand, thumb: Thumb): XY[] {
  const [, k, , tip] = bodyOf(hand, thumb).thumb;
  // on the neck its tip is shown where it lies across it, not where the slanted view would put it
  const a = pj(k);
  const b = pj([tip[0], tip[1], -6]);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d: XY = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const lf: XY[] = [];
  const rt: XY[] = [];
  const cap: XY[] = [];
  const wd = (t: number): number => (11 - 1.9 * ease(t / 0.45) + 0.9 * ease((t - 0.45) / 0.3) - 1.2 * ease((t - 0.78) / 0.22)) * K;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const c: XY = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    lf.push([c[0] - d[1] * wd(t), c[1] + d[0] * wd(t)]);
    rt.push([c[0] + d[1] * wd(t), c[1] - d[0] * wd(t)]);
  }
  const w1 = wd(1);
  for (let i = 1; i < 8; i++) { const an = Math.PI * (i / 8); const c = Math.cos(an) * w1; const e = Math.sin(an) * w1 * 1.1; cap.push([b[0] - d[1] * c + d[0] * e, b[1] + d[0] * c + d[1] * e]); }
  return [...lf, ...cap, ...rt.reverse()];
}

/* ------------------------------------------------------------------ the neck */
const STRING_W = [3.6, 3.2, 2.8, 2.1, 1.7, 1.4];
function drawNeck(g: G): void {
  const xb = cam.x0 + cam.W / K;
  const from = Math.max(0, cam.x0 - 5);
  const to = xb + 5;
  const e = (x: number, s: number): XY => pj([x, s * EDGE, 0]);
  const steps = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  const xs = steps(from, to, 12);
  g.save();
  if (headed()) headstock(g, steps(0, cam.x0 - 5, 10));
  // the side of the neck that looks at the player, then the board as a wash with its own grain
  const low = xs.map((x): XY => { const p = e(x, -1); return [p[0], p[1] + 11]; });
  g.beginPath(); curve(g, xs.map((x) => e(x, -1))); curve(g, low.slice().reverse(), false); g.closePath();
  g.fillStyle = '#a98f78'; g.fill();
  g.fillStyle = 'rgba(70,48,50,0.22)'; g.fill();
  g.beginPath(); curve(g, xs.map((x) => e(x, 1))); curve(g, xs.map((x) => e(x, -1)).reverse(), false); g.closePath();
  const gr = g.createLinearGradient(0, e(from, 1)[1], 0, e(from, -1)[1]);
  gr.addColorStop(0, '#d2c0aa'); gr.addColorStop(0.5, '#dccdb9'); gr.addColorStop(1, '#cbb7a0');
  g.fillStyle = gr;
  g.fill();
  g.save();
  g.clip();
  // wood: long quiet lines
  for (let i = 0; i < 26; i++) {
    const s = lerp(-0.98, 0.98, hash(i * 3.1));
    pen(g, steps(from, to, 12).map((x, j) => pj([x, s * EDGE + (noise1(i * 7 + j * 0.6 + x * 0.004) - 0.5) * 1.6, 0])), (k) => 1.2 + 1.5 * Math.sin(k * 9 + i), i, `rgba(110,80,62,${0.05 + 0.08 * hash(i)})`);
  }
  g.globalAlpha = 0.3;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(0, 0, cam.W, cam.H);
  g.restore();
  for (const n of [3, 5, 7, 9, 15]) { const p = pj([(fretX(n) + fretX(n - 1)) / 2, 0, 0]); g.beginPath(); g.ellipse(p[0], p[1], 10, 9.2, 0, 0, 7); g.fillStyle = 'rgba(120,98,84,0.34)'; g.fill(); }
  for (const y of [-7.6, 7.6]) { const p = pj([(fretX(12) + fretX(11)) / 2, y, 0]); g.beginPath(); g.ellipse(p[0], p[1], 9, 8.2, 0, 0, 7); g.fillStyle = 'rgba(120,98,84,0.34)'; g.fill(); }
  // fret wires: a dark line with light on it
  for (let n = 1; n <= 19; n++) {
    const x = fretX(n);
    if (x < cam.x0 - 4 || x > xb + 4) continue;
    const a = pj([x, EDGE, 0.8]);
    const b = pj([x, -EDGE, 0.8]);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(80,58,52,0.35)'; g.lineWidth = 7.5; g.beginPath(); g.moveTo(a[0] + 2.4, a[1] + 1); g.lineTo(b[0] + 2.4, b[1]); g.stroke();
    g.strokeStyle = '#847a78'; g.lineWidth = 5.6; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    g.strokeStyle = '#efe8dd'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(a[0] - 0.9, a[1] + 2); g.lineTo(b[0] - 0.9, b[1] - 2); g.stroke();
  }
  if (cam.x0 < 0) { const a = pj([0, EDGE, 0]); const b = pj([0, -EDGE, 0]); g.fillStyle = '#3b3136'; g.beginPath(); g.roundRect(a[0] - 12, a[1] - 2, 12, b[1] - a[1] + 4, 3); g.fill(); }
  // outline of the board
  pen(g, dense(xs.map((x) => e(x, 1)), 4), () => 2.0, 91);
  pen(g, dense(low, 4), () => 2.6, 92);
  pen(g, dense(xs.map((x) => e(x, -1)), 4), () => 1.3, 93, 'rgba(51,38,43,0.6)');
  g.restore();
}
/**
 * Beyond the nut the wood goes on: a hint of the headstock, a little lower than the board and widening, with the strings
 * on their way to the pegs. It is what a hand in the first fret lies behind; without it the hand would hang in the air.
 */
function headstock(g: G, xs: number[]): void {
  const wide = (x: number): number => EDGE + 0.6 + 11 * ease((-x - 4) / 26);
  const e = (x: number, s: number): XY => pj([x, s * wide(x), -2 + 0.12 * x]);
  const low = xs.map((x): XY => { const p = e(x, -1); return [p[0], p[1] + 13]; });
  g.beginPath(); curve(g, xs.map((x) => e(x, 1))); curve(g, low.slice().reverse(), false); g.closePath();
  g.fillStyle = '#8f7864'; g.fill();
  g.beginPath(); curve(g, xs.map((x) => e(x, 1))); curve(g, xs.map((x) => e(x, -1)).reverse(), false); g.closePath();
  g.fillStyle = '#bfa88f'; g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < 12; i++) { const s = lerp(-0.95, 0.95, hash(i * 5.3 + 2)); pen(g, xs.map((x, j) => { const p = e(x, s); return [p[0], p[1] + (noise1(i * 5 + j * 0.7) - 0.5) * 8]; }), () => 1.8, 60 + i, `rgba(96,66,50,${0.07 + 0.08 * hash(i + 40)})`); }
  g.globalAlpha = 0.3;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(0, 0, cam.W, cam.H);
  g.restore();
  for (let s = 0; s < 6; s++) { g.beginPath(); curve(g, xs.map((x) => pj([x, stringY(s) * (1 - 0.007 * x), STRING_Z + 0.1 * x]))); g.strokeStyle = 'rgba(93,82,87,.62)'; g.lineWidth = STRING_W[s] * 0.85; g.stroke(); }
  pen(g, dense(xs.map((x) => e(x, 1)), 4), () => 1.9, 95);
  pen(g, dense(low, 4), () => 2.4, 96);
  pen(g, dense(xs.map((x) => e(x, -1)), 4), () => 1.2, 97, 'rgba(51,38,43,0.6)');
}
/* the wood does not move: it is painted once for a view and kept */
let woodKey = '';
let wood: HTMLCanvasElement | null = null;
function woodSheet(): HTMLCanvasElement {
  const key = [cam.W, cam.H, cam.x0, cam.cy, cam.px].map((v) => v.toFixed(2)).join('|');
  if (wood && key === woodKey) return wood;
  const [c, g] = own('wood');
  drawNeck(g);
  woodKey = key;
  return (wood = c);
}

/** how a string swings now: from which fret, how strongly, where in its swing */
export interface Swing { fret: number; a: number; ph: number; buzz?: boolean }
/** a string pulled aside by a finger at x */
export interface Hooked { s: number; x: number; dy: number; from: number }

function strings(g: G, m: Moment): void {
  const xb = cam.x0 + cam.W / K + 4;
  for (let s = 0; s < 6; s++) {
    const xs = Math.max(0, cam.x0 - 4);
    const vib = m.vib[s];
    const stop = Math.max(xs, vib && vib.fret > 0 ? fretX(vib.fret) : 0);
    // a finger that hooks the string pulls it aside: a corner at the finger, straight on both sides
    const bd = m.bend?.s === s ? m.bend : m.pushed?.find((b) => b.s === s) ?? null;
    const b0 = bd ? Math.max(xs, bd.from) : 0;
    const aside = (x: number): number => (bd ? bd.dy * (x < bd.x ? clamp(1 - (bd.x - x) / (bd.x - b0 || 1)) : clamp(1 - (x - bd.x) / (SCALE - bd.x))) : 0);
    const P = (x: number, dz = 0): XY => { const p = pj([x, stringY(s) + aside(x), STRING_Z]); return [p[0], p[1] + dz]; };
    const hue = vib?.buzz ? '184,64,47' : '30,106,168';
    g.strokeStyle = m.muted[s] ? '#b9aca0' : '#5d5257';
    g.lineWidth = STRING_W[s];
    g.lineCap = 'butt';
    const still = !vib || vib.a < 0.02;
    g.beginPath();
    g.moveTo(...P(xs));
    if (bd) { g.lineTo(...P(b0)); if (bd.x < (still ? xb : stop)) g.lineTo(...P(bd.x)); }
    g.lineTo(...P(still ? xb : stop));
    g.stroke();
    if (still) continue;
    // a sounding string: the blur between its two turning points
    const len = SCALE - stop;
    const amp = (x: number): number => vib.a * 15 * Math.sin(Math.PI * clamp((x - stop) / len)) ** 0.6 * (1 - Math.exp(-(x - stop) / 14)) * (vib.buzz ? 0.55 + 0.5 * noise1(x * 0.4 + 7) : 1);
    const N = 26;
    const up: XY[] = [];
    const dn: XY[] = [];
    for (let i = 0; i <= N; i++) { const x = lerp(stop, xb, i / N); up.push(P(x, -amp(x))); dn.push(P(x, amp(x))); }
    g.beginPath(); curve(g, up); curve(g, dn.slice().reverse(), false); g.closePath();
    g.fillStyle = `rgba(${hue},0.2)`;
    g.fill();
    g.strokeStyle = `rgba(${hue},0.75)`;
    g.lineWidth = 1.5;
    g.beginPath(); curve(g, up); g.stroke();
    g.beginPath(); curve(g, dn); g.stroke();
    const mid: XY[] = [];
    for (let i = 0; i <= 60; i++) { const x = lerp(stop, xb, i / 60); mid.push(P(x, amp(x) * Math.sin(x * 0.16 + vib.ph))); }
    g.strokeStyle = vib.buzz ? PAL.bad : PAL.now;
    g.lineWidth = Math.max(2.2, STRING_W[s]);
    g.beginPath(); curve(g, mid); g.stroke();
  }
}

/* ------------------------------------------------------------------ one moment, painted */
/** how a dot looks: down (dark), stays (dark with a ring), moving (blue), air (blue outline) */
export interface Dot { f: Finger; state: 'down' | 'stays' | 'moving' | 'air'; strings: number[]; fret: number; /** strings of a barre no other finger takes over */ own: number[] }
export interface Ring { f: Finger; s: number; x: number; kind: 'old' | 'new'; a: number; lead?: boolean; small?: boolean }
export interface Way { pts: P3[]; a: number; solid?: boolean; arrow?: boolean }
export interface Tag { f: Finger; text: string; a: number }
export interface Moment {
  hand: Hand;
  sol: Record<Finger, Bent>;
  /** 0 to 1: how much of the hand is there */
  fade: number;
  thumb: Thumb;
  vib: (Swing | null)[];
  muted: boolean[];
  /** strings that ring open, for the small rings at the nut; null: no chord is meant */
  open: boolean[] | null;
  dead: number[];
  bend: Hooked | null;
  /** the strings beside a bent one, which it pushes along */
  pushed?: Hooked[];
  dots: Dot[];
  rings: Ring[];
  ways: Way[];
  tags: Tag[];
  /** fingers that keep their form are tied together while they travel */
  tie: Finger[];
  pick: { y: number; a: number; tilt: number } | null;
  /** the wire at which the picture beside it cuts the neck, 0 for none */
  cutAt: number;
  cutA: number;
}

/** whether a picture shows how the wood goes on beyond the nut; where the hand does not reach so far the neck simply begins there */
const headed = (): boolean => cam.x0 < -20;
/** Lets neck and hand run out together before the names of the strings, which stand on paper, and so do the signs beside them. */
function fadeSide(g: G): void {
  if (!headed() && cam.x0 <= -13.5) return;
  const wide = 120;
  // a picture that goes along with the hand leaves the nut behind: the paper comes in from the side
  const from = headed() ? 56 : lerp(44, -100, clamp(-cam.x0 / 13.5));
  wipe(g, maskSide!, from, -4, wide, cam.H + 8);
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  g.fillRect(-4, 0, from + 4 + 0.03 * wide, cam.H);
  g.restore();
}

/** the view from above: neck, strings, the hand, and over all of it the numbered dots */
export function paintTop(g: G, m: Moment, mirror: boolean, withHand: boolean): void {
  masks();
  const shapes = {} as Shapes;
  const hand = withHand && m.fade > 0.01;
  let done: Painted | null = null;
  // hand and neck are put together on a sheet of their own: where the picture ends at the side, both run out together
  const [all, sheetG] = own('all');
  const page = g;
  g = sheetG;
  const put = (c: HTMLCanvasElement, a: number): void => { g.save(); g.globalAlpha *= a * m.fade; g.drawImage(c, 0, 0, cam.W, cam.H); g.restore(); };
  if (hand) {
    for (const f of FINGERS) shapes[f] = fingerShape(m.sol[f]);
    done = paintHand(m, shapes);
    // all of it first; what lies in front of the neck comes once more over the neck
    if (done) {
      g.save();
      g.beginPath();
      // no further down than the edge of the neck: where the neck ends nothing hangs below it
      g.rect(0, 0, cam.W, pj([0, EDGE, 0])[1] + 5);
      g.clip();
      put(done.wash, 0.97);
      put(done.rim, 1);
      put(done.ink, 1);
      g.restore();
    }
  }
  const [nc, ng] = own('neck');
  ng.drawImage(woodSheet(), 0, 0, cam.W, cam.H);
  strings(ng, m);
  // the neck runs out into the paper where the picture ends
  ng.save();
  ng.translate(cam.end, 0);
  ng.scale(-1, 1);
  wipe(ng, maskSide!, -3, -4, 120, cam.H + 8);
  ng.globalCompositeOperation = 'destination-out';
  ng.fillStyle = '#000';
  ng.fillRect(-cam.W, 0, cam.W + 2, cam.H);
  ng.restore();
  g.drawImage(nc, 0, 0, cam.W, cam.H);
  if (done) {
    // a small sheet drawn large is soft at its edges: a shadow
    const [sc, sg] = own('shade', 0.16);
    sg.fillStyle = '#4a3340';
    shadows(sg, shapes);
    g.save();
    const a = pj([Math.max(0, cam.x0 + 14), EDGE, 0]);
    const b = pj([0, -EDGE, 0]);
    g.beginPath();
    g.rect(a[0], a[1], cam.end - 30 - a[0], b[1] - a[1]);
    g.clip();
    g.globalAlpha *= 0.24 * m.fade;
    g.drawImage(sc, 0, 0, cam.W, cam.H);
    g.restore();
    if (m.thumb.a > 0.01) {
      g.save();
      g.beginPath();
      g.rect(pj([Math.max(0.5, cam.x0), 0, 0])[0], a[1] - 0.5, cam.W, b[1] - a[1]);
      g.clip();
      g.globalAlpha *= m.thumb.a * m.fade;
      g.beginPath();
      curve(g, thumbThrough(m.hand, m.thumb));
      g.closePath();
      g.fillStyle = 'rgba(214,140,110,0.34)';
      g.fill();
      g.setLineDash([9, 7]);
      g.strokeStyle = 'rgba(80,48,48,0.75)';
      g.lineWidth = 2.2;
      g.stroke();
      g.restore();
    }
    const hid = behind(done.rl);
    const x = done.wash.getContext('2d')!;
    x.save();
    x.globalCompositeOperation = 'destination-out';
    lay(x, hid, done.rl.eye, done.v);
    x.restore();
    put(done.wash, 1);
    put(done.ink, 1);
  }
  fadeSide(g);
  g = page;
  g.drawImage(all, 0, 0, cam.W, cam.H);
  marks(g, m, mirror, shapes, hand);
}

/** writing that stays readable in a mirrored picture */
export function write(g: G, mirror: boolean, s: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'center'): void {
  g.save();
  g.font = `${weight} ${size}px ${FONT}`;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.textAlign = mirror && align !== 'center' ? (align === 'left' ? 'right' : 'left') : align;
  g.translate(x, y);
  if (cam.turn) g.rotate(-cam.turn);
  if (mirror) g.scale(-1, 1);
  g.fillText(s, 0, 0);
  g.restore();
}

/** a blue arrow, soft paper round it so that it can be read over a hand */
export function arrow(g: G, pts: XY[], a: number, size = 1): void {
  const e = pts[pts.length - 1];
  const b = pts[Math.max(0, pts.length - 3)];
  const an = Math.atan2(e[1] - b[1], e[0] - b[0]);
  g.save();
  g.globalAlpha *= a;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, c] of [[11, 'rgba(251,246,238,.9)'], [5, PAL.now]] as [number, string][]) {
    g.strokeStyle = c;
    g.lineWidth = w * size;
    g.beginPath(); curve(g, pts); g.stroke();
    g.beginPath();
    g.moveTo(e[0] + Math.cos(an + 2.5) * 15 * size, e[1] + Math.sin(an + 2.5) * 15 * size);
    g.lineTo(...e);
    g.lineTo(e[0] + Math.cos(an - 2.5) * 15 * size, e[1] + Math.sin(an - 2.5) * 15 * size);
    g.stroke();
  }
  g.restore();
}

const DOT = 21;
function marks(g: G, m: Moment, mirror: boolean, shapes: Shapes, hand: boolean): void {
  const names = [0, 1, 2, 3, 4, 5].map((s) => STRING_NAMES[s]);
  const R = DOT * (1 + (cam.big - 1) * 0.35);
  const text = (s: string | number, x: number, y: number, size: number, color: string, weight = 600): void => write(g, mirror, String(s), x, y, size, color, weight);
  // names of the strings; a string left out is crossed, an open one has its ring
  for (let s = 0; s < 6; s++) {
    const y = pj([0, stringY(s), STRING_Z])[1];
    const v = m.vib[s];
    const on = !!v && v.a > 0.05;
    const dead = m.dead.includes(s);
    text(names[s], 20, y + 0.5, 24 * cam.big, dead || v?.buzz ? PAL.bad : m.muted[s] ? '#a0948b' : on ? PAL.now : PAL.muted, on || dead ? 700 : 600);
    if (cam.x0 > 0) continue;
    const x = 52;
    if (m.muted[s] || dead) { g.strokeStyle = dead ? PAL.bad : '#8d8791'; g.lineWidth = 2.8; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
    else if (m.open?.[s]) { g.strokeStyle = on ? PAL.now : PAL.text; g.lineWidth = 2.4; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.stroke(); }
  }
  const under = pj([0, -EDGE, 0])[1];
  for (let n = 1; n <= 15; n++) {
    const x = pj([(fretX(n) + fretX(n - 1)) / 2, 0, 0])[0];
    if (x < (cam.x0 > 0 ? 96 : 40) || x > cam.end - 62) continue;
    text(n, x, under + 32, 23 * cam.big, PAL.faint, 600);
  }
  if (m.cutAt && m.cutA > 0.01) {
    // where the picture beside it cuts through the neck
    const x = pj([fretX(m.cutAt), 0, 0])[0];
    const top = pj([0, EDGE, 0])[1];
    g.save();
    g.globalAlpha *= m.cutA;
    g.strokeStyle = PAL.now;
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, under + 6); g.lineTo(x, under + 26); g.moveTo(x, top - 24); g.lineTo(x, top - 6); g.stroke();
    g.globalAlpha *= 0.3;
    g.lineWidth = 9;
    g.beginPath(); g.moveTo(x, top); g.lineTo(x, under); g.stroke();
    g.restore();
  }
  /** where a finger touches (or would touch) the board, under the fingertip that carries it */
  const touch = (f: Finger): P3 => { const b = m.sol[f]; const y = b.tip[1] + 3.4 * b.flat; return [alongAt(b, y), y, STRING_Z + Math.max(0, b.tip[2] - lerp(pressZ(f), tipR(f) * 0.93, b.flat))]; };
  const base = g.globalAlpha;
  for (const q of m.ways) {
    const pts = q.pts.map((p) => pj(p));
    if (q.arrow) { arrow(g, pts, q.a); continue; }
    g.globalAlpha = base * q.a;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(251,246,238,.75)';
    g.lineWidth = 6;
    g.beginPath(); curve(g, pts); g.stroke();
    g.strokeStyle = PAL.now;
    g.lineWidth = 3;
    g.setLineDash(q.solid ? [] : [2, 8]);
    g.beginPath(); curve(g, pts); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = base;
  }
  // where a finger was, where it will be
  for (const r of m.rings) {
    const p = pj([r.x, stringY(r.s), STRING_Z]);
    const d = m.dots.find((q) => q.f === r.f);
    const t = d ? pj(touch(r.f)) : null;
    const near = !!t && Math.hypot(t[0] - p[0], t[1] - p[1]) < 1.6 * R;
    const rr = r.small ? R * 0.62 : R - 1;
    g.globalAlpha = base * r.a * (r.kind === 'old' ? 0.8 : 1);
    g.beginPath(); g.arc(p[0], p[1], rr, 0, 7);
    if (r.kind === 'old') {
      g.strokeStyle = 'rgba(251,246,238,.8)'; g.lineWidth = 5; g.stroke();
      g.setLineDash([4, 5]); g.strokeStyle = '#7d6f6c'; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]);
    } else {
      g.fillStyle = 'rgba(252,248,242,0.86)'; g.fill();
      g.strokeStyle = PAL.now; g.lineWidth = r.lead ? 4.6 : 3; g.stroke();
      if (r.lead) { g.beginPath(); g.arc(p[0], p[1], rr + 7, 0, 7); g.strokeStyle = 'rgba(30,106,168,0.35)'; g.lineWidth = 3; g.stroke(); }
      if (!near && !r.small) text(r.f, p[0], p[1] + 1, 23 * (R / DOT), PAL.now, 700);
    }
    g.globalAlpha = base;
  }
  // fingers that keep their form are tied together while they move
  if (m.tie.length > 1) {
    const pts = m.tie.map((f) => pj(touch(f)));
    g.strokeStyle = 'rgba(30,106,168,0.42)';
    g.lineWidth = 15; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
  }
  // the numbered fingertips: always on top
  const disc = (p: XY, f: number, fill: string, ink: string, k = 1, ring = ''): void => {
    g.beginPath(); g.arc(p[0], p[1], R * k, 0, 7); g.fillStyle = fill; g.fill();
    g.strokeStyle = 'rgba(252,248,242,0.95)'; g.lineWidth = 2.4; g.stroke();
    if (ring) { g.beginPath(); g.arc(p[0], p[1], R * k + 5.5, 0, 7); g.strokeStyle = 'rgba(252,248,242,0.9)'; g.lineWidth = 6; g.stroke(); g.strokeStyle = ring; g.lineWidth = 3.2; g.stroke(); }
    if (f) text(f, p[0], p[1] + 1, 26 * k * (R / DOT), ink, 700);
  };
  const air = (d: Dot): boolean => d.state === 'air' || d.state === 'moving';
  for (const d of m.dots.slice().sort((a, b) => (air(a) ? 1 : 0) - (air(b) ? 1 : 0))) {
    const b = m.sol[d.f];
    g.globalAlpha = base;
    const col = d.state === 'moving' ? PAL.now : PAL.text;
    const t = touch(d.f);
    const p = pj(t);
    if (b.flat > 0.02 && d.strings.length > 1) {
      // a lying finger: one mark on every string of its fret, tied by a line; hollow where another finger holds the string
      const grow = clamp((b.flat - 0.4) * 2.2);
      const on = (s: number): XY => { const y = stringY(s); return pj([alongAt(b, y), y, t[2]]); };
      const lo = Math.min(...d.strings);
      const hi = Math.max(...d.strings);
      const all = g.globalAlpha;
      g.globalAlpha = all * grow;
      g.strokeStyle = col; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(...p); g.lineTo(...on(hi)); g.stroke();
      for (let s = lo + 1; s <= hi; s++) if (Math.abs(stringY(s) - t[1]) > 3) {
        const q = on(s);
        if (d.own.includes(s)) disc(q, d.f, col, '#fff', 0.8);
        else { g.beginPath(); g.arc(q[0], q[1], R * 0.5, 0, 7); g.fillStyle = PAL.paper; g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); }
      }
      g.globalAlpha = all;
    }
    const hi = 1 + clamp(t[2] - STRING_Z, 0, 20) * 0.012; // nearer to the eye: larger
    if (d.state === 'air') {
      // a finger in the air wears its number like a ring: a disc always means a place on a string, and one hanging
      // beside its own target would look like a second place to press
      if (!hand) { g.beginPath(); g.arc(p[0], p[1], R * 0.9 * hi, 0, 7); g.setLineDash([3, 6]); g.strokeStyle = PAL.now; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]); }
      g.save();
      g.shadowColor = 'rgba(252,248,242,0.95)';
      g.shadowBlur = 7 * cam.px;
      for (let k = 0; k < 3; k++) text(d.f, p[0], p[1] + 1, 27 * hi * (R / DOT), PAL.now, 700);
      g.restore();
    }
    else if (d.state === 'moving') disc(p, d.f, PAL.now, '#fff', hi);
    else if (d.state === 'stays') disc(p, d.f, PAL.text, '#fbf6ee', 1, PAL.text);
    else disc(p, d.f, PAL.text, '#fbf6ee', 1);
    g.globalAlpha = base;
  }
  // a word written on the finger it is about, where no string and no dot is hidden by it
  for (const t of m.tags) {
    const size = 23 * Math.min(1.25, cam.big);
    // on the finger, but above the neck, so that it never lies over a dot or a string
    const at0 = hand ? pj(at(shapes[t.f].s, 1.5).p) : pj([m.sol[t.f].tip[0], EDGE + 6, 0]);
    const top = pj([0, EDGE, 0])[1] - size * 0.95;
    if (at0[1] > top) { const u = shapes[t.f].s.find((q) => pj(q.p)[1] < top); if (hand && u) at0[0] = pj(u.p)[0]; at0[1] = top; }
    g.save();
    g.globalAlpha = base * t.a;
    g.font = `600 ${size}px ${FONT}`;
    const wd = g.measureText(t.text).width + 20;
    g.fillStyle = 'rgba(252,248,242,0.95)';
    g.beginPath(); g.roundRect(at0[0] - wd / 2, at0[1] - size * 0.78, wd, size * 1.5, 9); g.fill();
    g.strokeStyle = 'rgba(51,38,43,.28)'; g.lineWidth = 1.4; g.stroke();
    text(t.text, at0[0], at0[1] + 1, size, PAL.text, 600);
    g.restore();
  }
  if (m.pick && m.pick.a > 0.01) plectrum(g, cam.end - 74, pj([0, m.pick.y, 6])[1], m.pick.a, m.pick.tilt);
}

/** a pick with a little shade on it, crossing the strings */
function plectrum(g: G, x: number, y: number, a: number, tilt: number): void {
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.rotate(-0.12 + 0.16 * tilt);
  g.scale(K, K);
  const p = new Path2D();
  p.moveTo(-5.6, 0);
  p.bezierCurveTo(-4.4, -2.2, 0.5, -5.8, 4.6, -5.2);
  p.bezierCurveTo(7.6, -4.2, 7.6, 4.2, 4.6, 5.2);
  p.bezierCurveTo(0.5, 5.8, -4.4, 2.2, -5.6, 0);
  g.fillStyle = '#9fb9cc';
  g.fill(p);
  g.save();
  g.clip(p);
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath(); g.ellipse(2.4, -2, 3.2, 2, -0.4, 0, 7); g.fill();
  g.fillStyle = 'rgba(30,70,110,.28)';
  g.beginPath(); g.ellipse(-2, 3.6, 7, 2.2, 0.3, 0, 7); g.fill();
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 0.4;
  g.stroke(p);
  g.restore();
}
