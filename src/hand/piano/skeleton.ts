/**
 * The hand at the piano as numbers: bones, joints, where a finger can go, and how a whole hand settles over a set
 * of keys. Nothing is drawn here.
 *
 * Everything is worked out for a RIGHT hand, in millimetres; a left hand is the same problem in a mirror (sx = -1),
 * its fingers counted from its own thumb. The world: x along the keys (0 = the middle of middle C), y into the
 * keyboard (0 = the front edge of the white keys), z up (0 = the top of a white key at rest).
 *
 * Why a solver and not drawn poses: the app has 206 chord names and takes any of them to any other. The grip of
 * each is found as the place and tilt of the hand that strains it least, with the measures of an adult hand.
 */
import { isBlackKey, whiteStep } from '../../music/theory';

export type Vec = [number, number, number];
/** A bone, or any body that turns: where it starts, and its three directions (y runs along it, z out of its back). */
export interface Frame {
  o: Vec;
  x: Vec;
  y: Vec;
  z: Vec;
}

export const DEG = Math.PI / 180;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
};
export const V = {
  add: (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a: Vec): number => Math.hypot(a[0], a[1], a[2]),
  norm: (a: Vec): Vec => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};

// ───────────────────────── the keyboard, in the proportions the app draws it with (ui/draw.ts)

export const KEY = { W: 23.5, len: 135, front: 50, blackW: 14.57, blackH: 12, dip: 9.5, pivot: 215 };
export const keyX = (m: number): number => (whiteStep(m) - whiteStep(60)) * KEY.W;
/** the white key so many white keys up */
export const midiAtStep = (s: number): number => {
  const o = Math.floor(s / 7);
  return o * 12 + [0, 2, 4, 5, 7, 9, 11][s - o * 7];
};
/** how high the top of a key lies at y when it is pressed by d (0..1): it turns about a point far behind */
export const topAt = (d: number, y: number): number => -KEY.dip * d * (1 - y / KEY.pivot);
const heightOf = (m: number): number => (isBlackKey(m) ? KEY.blackH : 0);

/** black keys near a place, for a right hand (sx = 1) or for the mirrored problem of a left hand (sx = -1) */
export function blackNear(x: number, sx = 1): { midi: number; x: number }[] {
  const out: { midi: number; x: number }[] = [];
  const c = Math.round(((x * sx) / KEY.W) * 2) / 2 + whiteStep(60);
  for (let s = Math.floor(c) - 1.5; s <= c + 2; s += 1) {
    const m = midiAtStep(Math.floor(s)) + 1;
    if (isBlackKey(m)) out.push({ midi: m, x: keyX(m) * sx });
  }
  return out;
}
/** the height of the keys at rest under a round fingertip of radius r */
export function surface(x: number, y: number, sx = 1, r = 4): number {
  let z = 0;
  for (const b of blackNear(x, sx)) {
    const d = Math.max(Math.abs(x - b.x) - KEY.blackW / 2, KEY.front - y);
    z = Math.max(z, KEY.blackH * (1 - ease((d - 1.8) / r)));
  }
  return z;
}

// ───────────────────────── the bones of an adult hand

/** The hand's own frame: origin in the wrist, x towards the little finger, y towards the fingertips, z out of its back. */
export const HAND = {
  base: [[-19, 25, -9], [-21.5, 87, 1.5], [0, 90.5, 4.5], [18.8, 85, 2.5], [35, 75, -3.5]] as Vec[],
  len: [[48, 36, 31], [45, 27, 23.5], [49.5, 31, 24.5], [46, 29, 24.5], [36.5, 21.5, 22]],
  tipR: [8, 6.6, 6.9, 6.7, 5.9],
  /** how far each finger is rolled about its own length, so that bent fingers draw together */
  roll: [0, -9, -1, 7, 15],
  /** where each finger points when nobody asks anything of it */
  splay: [0, -9, -1, 6.5, 15],
  /** the back of the thumb faces up and away from the hand */
  thumbUp: V.norm([-0.62, -0.12, 0.78]),
};
type Range = [number, number];
/** What a hand can do, in degrees: a wall for the solver and a verdict for the check. */
export const LIMIT = {
  knuckle: [-32, 70] as Range, middle: [2, 100] as Range, end: [-14, 45] as Range,
  spread: [[-90, 90], [-32, 20], [-30, 30], [-20, 30], [-12, 42]] as Range[],
  thumbKnuckle: [-6, 52] as Range, thumbEnd: [-14, 62] as Range, thumbSide: [-34, 66] as Range, thumbDown: [-62, 22] as Range,
  wristUp: [-28, 34] as Range, wristSide: [-30, 30] as Range,
};

export interface Turn {
  x: Vec;
  y: Vec;
  z: Vec;
}
/** yaw turns the fingers to the left, pitch lifts the knuckles, roll tips the hand to the little finger; degrees */
export function rotHand(yaw: number, pitch: number, roll: number): Turn {
  const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG), cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG), cr = Math.cos(roll * DEG), sr = Math.sin(roll * DEG);
  const rx = (v: Vec): Vec => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp];
  const rz = (v: Vec): Vec => [v[0] * cy - v[1] * sy, v[0] * sy + v[1] * cy, v[2]];
  return { x: rz(rx([cr, 0, -sr])), y: rz(rx([0, 1, 0])), z: rz(rx([sr, 0, cr])) };
}
export const toWorld = (R: Turn, o: Vec, v: Vec): Vec => [
  o[0] + R.x[0] * v[0] + R.y[0] * v[1] + R.z[0] * v[2],
  o[1] + R.x[1] * v[0] + R.y[1] * v[1] + R.z[1] * v[2],
  o[2] + R.x[2] * v[0] + R.y[2] * v[1] + R.z[2] * v[2],
];
export const dirWorld = (R: Turn, v: Vec): Vec => toWorld(R, [0, 0, 0], v);
export const toLocal = (R: Turn, o: Vec, p: Vec): Vec => {
  const d = V.sub(p, o);
  return [V.dot(d, R.x), V.dot(d, R.y), V.dot(d, R.z)];
};

/** A manner of holding the fingers. end: how the last joint follows the middle one; a pressing fingertip stays a little open. */
export interface Style {
  end: (bend: number) => number;
  middle: number;
  knuckle: number;
  wristZ: number;
  pitch: number;
  firm?: number;
}
export type StyleName = 'arch' | 'flat';
export const STYLES: Record<StyleName, Style> = {
  arch: { end: (p) => 3 + p * 0.12, middle: 45, knuckle: 14, wristZ: 45, pitch: 7 },
  flat: { end: (p) => -9 + p * 0.05, middle: 12, knuckle: 22, wristZ: 30, pitch: 0, firm: 7 },
};

export interface Joints {
  /** 0 thumb .. 4 little finger */
  f: number;
  /** where the finger points, and which way its back faces, in the hand's frame */
  u: Vec;
  n: Vec;
  /** bend of each joint, degrees */
  knuckle: number;
  middle: number;
  end: number;
  /** how many millimetres the finger falls short, 0 if it gets there */
  miss: number;
  spread: number;
}

/** One finger, from its knuckle to a wanted centre of its fingertip, in the hand's frame: the plane it bends in and the bend of each joint. */
export function reach(f: number, target: Vec, style: Style): Joints {
  const [L1, L2, L3full] = HAND.len[f];
  const L3 = L3full - HAND.tipR[f];
  const v = V.sub(target, HAND.base[f]);
  const up: Vec = f === 0 ? HAND.thumbUp : [Math.sin(HAND.roll[f] * DEG), 0, Math.cos(HAND.roll[f] * DEG)];
  const vn = V.dot(v, up);
  const flat = V.sub(v, V.mul(up, vn));
  const u = V.norm(flat);
  const D = V.len(v);
  const bent = (p: number): { e: number; x: number; y: number } => {
    const e = f === 0 ? p * 0.75 + 6 : style.end(p);
    return { e, x: L1 + L2 * Math.cos(p * DEG) + L3 * Math.cos((p + e) * DEG), y: -(L2 * Math.sin(p * DEG) + L3 * Math.sin((p + e) * DEG)) };
  };
  let lo = f === 0 ? -8 : 0, hi = f === 0 ? 75 : 105;
  const a = bent(lo), b = bent(hi);
  const miss = Math.max(0, D - Math.hypot(a.x, a.y)) + Math.max(0, Math.hypot(b.x, b.y) - D);
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2, q = bent(m);
    if (Math.hypot(q.x, q.y) > D) lo = m; else hi = m;
  }
  const p = (lo + hi) / 2, q = bent(p);
  const a1 = Math.atan2(vn, V.len(flat)) - Math.atan2(q.y, q.x);
  return { f, u, n: up, knuckle: -a1 / DEG, middle: p, end: q.e, miss, spread: Math.atan2(u[0], u[1]) / DEG };
}

/** How far a nearly straight finger gets from its knuckle: beyond that the hand has to come along. */
const LONG = HAND.len.map(([a, b, c], f) => {
  const l = c - HAND.tipR[f], p = 7 * DEG, q = (f ? 11 : 18) * DEG;
  return Math.hypot(a + b * Math.cos(p) + l * Math.cos(q), b * Math.sin(p) + l * Math.sin(q));
});
/** What is missing between a finger stretched out and this place (in the hand's frame): the way the hand has to go; null if nothing. */
export function lacks(f: number, target: Vec): Vec | null {
  const v = V.sub(target, HAND.base[f]), d = V.len(v);
  return d > LONG[f] ? V.mul(v, 1 - LONG[f] / d) : null;
}

/** The three bones of a finger as frames in the hand's frame. */
export function bonesOf(j: Pick<Joints, 'f' | 'u' | 'n' | 'knuckle' | 'middle' | 'end'>): Frame[] {
  const out: Frame[] = [];
  let a = -j.knuckle * DEG;
  let o = HAND.base[j.f];
  const bends = [0, j.middle, j.end];
  const x = V.norm(V.cross(j.u, j.n));
  for (let i = 0; i < 3; i++) {
    a -= bends[i] * DEG;
    const y = V.add(V.mul(j.u, Math.cos(a)), V.mul(j.n, Math.sin(a)));
    out.push({ o, x, y, z: V.cross(x, y) });
    o = V.add(o, V.mul(y, HAND.len[j.f][i]));
  }
  return out;
}

/** where a fingertip lies when the finger is left alone, in the hand's frame */
export function restTip(f: number, style: Style, extra = 0): Vec {
  if (f === 0) return [-50, 110, -33];
  const middle = style.middle + extra + (f === 4 ? -10 : 0);
  const b = bonesOf({ f, u: [Math.sin(HAND.splay[f] * DEG), Math.cos(HAND.splay[f] * DEG), 0], n: [Math.sin(HAND.roll[f] * DEG), 0, Math.cos(HAND.roll[f] * DEG)], knuckle: style.knuckle, middle, end: style.end(middle) })[2];
  return V.add(b.o, V.mul(b.y, HAND.len[f][2] - HAND.tipR[f]));
}

// ───────────────────────── how a hand settles over the keys it has to press

const over = (v: number, [a, b]: Range): number => (v < a ? a - v : v > b ? v - b : 0);
const sq = (v: number): number => v * v;
/** how far in a fingertip may land on its key: from, to, wanted */
const landing = (f: number, black: boolean): Vec => (black ? [KEY.front + 8, 104, f === 0 ? 62 : 68] : [f === 0 ? 7 : 12, 96, f === 0 ? 13 : 40]);
const inside = ([a, b]: Range, m: number): Range => [a + m, b - m];

function strainOf(j: Joints, style: Style): number {
  let c = 0;
  if (j.f === 0) {
    c += sq((j.middle - 17) / 12) + sq(j.miss * 1.5) * 6;
    c += 4 * (sq(over(j.middle, inside(LIMIT.thumbKnuckle, 10)) / 3) + sq(over(j.end, LIMIT.thumbEnd) / 3));
  } else {
    c += sq((j.spread - HAND.splay[j.f]) / 11) + (j.f === 4 ? sq((j.middle - style.middle + 5) / 13) : sq((j.middle - style.middle) / 24)) * (style.firm ?? 1) + sq((j.knuckle - 14) / 24) + sq(j.miss * 1.5) * 6;
    c += 6 * (sq(over(j.middle, inside(LIMIT.middle, 8)) / 3) + sq(over(j.knuckle, inside(LIMIT.knuckle, 10)) / 3) + sq(over(j.spread, inside(LIMIT.spread[j.f], 4)) / 3));
  }
  return c;
}

/**
 * A finger on a white key, wanted y far in: in front of the black keys, right in between two of them, or, where
 * there is a black key on one side only (C, E, F, B), a little way in beside it.
 */
export function beside(f: number, key: number, y: number, sx: number): { y: number; dx: number; deep?: boolean } {
  const x = keyX(key) * sx, edge = KEY.front - HAND.tipR[f] + 1.8;
  const near = blackNear(x, sx).filter((b) => Math.abs(b.x - x) < KEY.W);
  if (y <= edge || !near.length) return { y, dx: 0 };
  if (near.length === 1) {
    const free = near[0].x < x ? 1 : -1;
    const top = f === 0 ? edge : KEY.front + 12;
    const yy = y > KEY.front + 30 ? y : Math.min(y, top);
    return { y: yy, dx: free * 3.6 * ease((yy - edge) / 7), deep: yy > KEY.front + 20 };
  }
  return y < edge + 16 ? { y: edge, dx: 0 } : { y: Math.max(y, KEY.front + 7), dx: 0, deep: true };
}

export interface HandAt {
  o: Vec;
  yaw: number;
  pitch: number;
  roll: number;
}
export const asList = (h: HandAt): number[] => [h.o[0], h.o[1], h.o[2], h.yaw, h.pitch, h.roll];
export const asHand = (q: number[]): HandAt => ({ o: [q[0], q[1], q[2]], yaw: q[3], pitch: q[4], roll: q[5] });

/** the best place on its key for a finger, given where the hand is */
function landAt(f: number, key: number, hand: HandAt, R: Turn, rest: Vec, style: Style, sx: number): { x: number; y: number; z: number; toll: number } {
  const black = isBlackKey(key);
  const [lo, hi, w0] = landing(f, black), want = style.firm ? w0 - 14 : w0;
  let y = clamp(lerp(want, toWorld(R, hand.o, rest)[1], 0.8), lo, hi);
  let toll = 0, dx = 0;
  if (!black) {
    const s = beside(f, key, y, sx);
    if (s.y !== y || s.deep) toll = s.deep ? 1.2 + (s.y - KEY.front) / 40 : 0;
    y = s.y;
    dx = s.dx;
  }
  toll += sq((y - want) / (black ? 26 : 22)) * 0.5;
  return { x: keyX(key) * sx + dx, y, z: heightOf(key), toll };
}

/** Nelder and Mead's downhill walk; small, good enough for six numbers */
function downhill(fn: (q: number[]) => number, x0: number[], size: number[], rounds: number): { x: number[]; cost: number } {
  const n = x0.length;
  let S = [x0.slice(), ...x0.map((_, i) => x0.map((v, k) => (k === i ? v + size[i] : v)))];
  let F = S.map(fn);
  for (let it = 0; it < rounds; it++) {
    const ord = F.map((_, i) => i).sort((a, b) => F[a] - F[b]);
    S = ord.map((i) => S[i]);
    F = ord.map((i) => F[i]);
    if (F[n] - F[0] < 1e-3) break;
    const c = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) c[k] += S[i][k] / n;
    const at = (t: number): number[] => c.map((v, k) => v + t * (v - S[n][k]));
    const r = at(1), fr = fn(r);
    if (fr < F[0]) {
      const e = at(2), fe = fn(e);
      [S[n], F[n]] = fe < fr ? [e, fe] : [r, fr];
    } else if (fr < F[n - 1]) [S[n], F[n]] = [r, fr];
    else {
      const k = at(fr < F[n] ? 0.5 : -0.5), fk = fn(k);
      if (fk < Math.min(fr, F[n])) [S[n], F[n]] = [k, fk];
      else for (let i = 1; i <= n; i++) {
        S[i] = S[i].map((v, m) => S[0][m] + 0.5 * (v - S[0][m]));
        F[i] = fn(S[i]);
      }
    }
  }
  let b = 0;
  for (let i = 1; i <= n; i++) if (F[i] < F[b]) b = i;
  return { x: S[b], cost: F[b] };
}

/** A key and the finger on it, 1 thumb .. 5 little finger. */
export interface Note {
  key: number;
  fg: number;
}
/** Where the underside of a fingertip lies; key is null for a finger that has none. */
export interface Spot {
  x: number;
  y: number;
  key: number | null;
}
export interface Grip {
  hand: HandAt;
  tips: Spot[];
  cost: number;
  left: boolean;
  style: StyleName;
  notes: Note[];
}

const memo = new Map<string, Grip>();
/**
 * Which finger holds which key: gives the place and tilt of the hand that strains it least, and for all five
 * fingers where the tip lies (the ones without a key rest lightly on the keys between).
 *
 * near: where the hand comes from. In a phrase it lies almost where it lay before, and is not to be turned or drawn
 * back without a reason; and the search, which begins there, takes a quarter of the time.
 */
export function grip(notes: Note[], left = false, styleName: StyleName = 'arch', near?: HandAt): Grip {
  const id = notes.map((n) => `${n.key}/${n.fg}`).join() + left + styleName + (near ? [near.o[1], near.yaw, near.roll].map((v) => Math.round(v)).join() : '');
  const known = memo.get(id);
  if (known) return known;
  const style = STYLES[styleName];
  const sx = left ? -1 : 1;
  const mid = notes.reduce((s, n) => s + keyX(n.key) * sx, 0) / notes.length;
  const rest = [0, 1, 2, 3, 4].map((f) => restTip(f, style));
  const cost = (q: number[]): number => {
    const hand = asHand(q);
    const R = rotHand(q[3], q[4], q[5]);
    let c = sq((q[2] - style.wristZ) / 6) + sq((q[3] - 3) / 7) + 4 * sq(over(q[3], [-14, 14]) / 3) + sq((q[4] - style.pitch) / 6) + sq(q[5] / 4);
    if (near) c += sq((q[1] - near.o[1]) / 30) + sq((q[3] - near.yaw) / 9);
    for (const n of notes) {
      const f = n.fg - 1;
      const s = landAt(f, n.key, hand, R, rest[f], style, sx);
      // it has to be comfortable with the keys down: they sink a little further than the hand does
      const tip = toLocal(R, hand.o, [s.x, s.y, s.z + HAND.tipR[f] - 4]);
      const j = reach(f, tip, style);
      c += strainOf(j, style) + s.toll;
      // between two black keys a finger has to go in straight
      if (f > 0 && !isBlackKey(n.key) && s.y > KEY.front) c += sq((j.spread - q[3]) / 8);
      if (f === 0) c += sq((tip[0] - rest[0][0]) / 26) + sq((tip[1] - rest[0][1]) / 16);
    }
    return c;
  };
  const starts: Range[] = [[-98, 3], [-72, 3], [-52, 6], [-80, -8]];
  if (style.firm) starts.push([-135, 3], [-150, 3]);
  let best = { x: [] as number[], cost: Infinity };
  if (near) {
    // where the hand would be if these fingers lay on neighbouring keys
    const at = notes.reduce((s, n) => s + keyX(n.key) * sx - (n.fg - 3) * KEY.W, 0) / notes.length;
    for (const y of near.o[1] < -94 ? [near.o[1], -80] : [near.o[1], -104]) {
      const r = downhill(cost, [at - 1, y, style.wristZ - 2, near.yaw, style.pitch - 2, 0], [8, 9, 4, 5, 3, 3], 150);
      if (r.cost < best.cost) best = r;
    }
    // not at ease yet: once more from there, with fresh legs
    if (best.cost > 4) best = downhill(cost, best.x, [7, 7, 4, 4, 3, 3], 220);
  } else {
    for (const [dy, yaw] of starts) {
      const r = downhill(cost, [mid - 1, dy, style.wristZ, yaw, style.pitch, 0], [14, 14, 5, 6, 4, 3], 140);
      if (r.cost < best.cost) best = r;
    }
    best = downhill(cost, best.x, [4, 4, 2, 2, 2, 2], 200);
  }
  const hand = asHand(best.x);
  const R = rotHand(hand.yaw, hand.pitch, hand.roll);
  const tips: (Spot | null)[] = [null, null, null, null, null];
  for (const n of notes) {
    const s = landAt(n.fg - 1, n.key, hand, R, rest[n.fg - 1], style, sx);
    tips[n.fg - 1] = { x: s.x, y: s.y, key: n.key };
  }
  for (let f = 0; f < 5; f++) tips[f] ??= idle(f, tips, hand, R, style, sx);
  const g: Grip = { hand, tips: tips as Spot[], cost: best.cost, left, style: styleName, notes };
  memo.set(id, g);
  return g;
}

/** Where a finger lands on this key when the hand lies as in this grip: a finger may have two keys in one place, D♯ and D. */
export function landOn(g: Grip, n: Note, hand: HandAt = g.hand): Spot {
  const style = STYLES[g.style], s = landAt(n.fg - 1, n.key, hand, rotHand(hand.yaw, hand.pitch, hand.roll), restTip(n.fg - 1, style), style, g.left ? -1 : 1);
  return { x: s.x, y: s.y, key: n.key };
}
/** How much these keys under these fingers ask of a hand that lies here: for the moment at which it is between two places. */
export function strainAt(hand: HandAt, notes: { n: Note; at: Spot }[], styleName: StyleName = 'arch'): number {
  const style = STYLES[styleName], R = rotHand(hand.yaw, hand.pitch, hand.roll);
  return notes.reduce((sum, { n, at }) => sum + strainOf(reach(n.fg - 1, toLocal(R, hand.o, [at.x, at.y, heightOf(n.key) - 6 + HAND.tipR[n.fg - 1]]), style), style), 0);
}

/** A finger without a key: between its neighbours, where it would lie by itself, over the middle of a key if one is near. */
function idle(f: number, tips: (Spot | null)[], hand: HandAt, R: Turn, style: Style, sx: number): Spot {
  const nat = toWorld(R, hand.o, restTip(f, style, 3));
  let x = nat[0];
  const w = [-50, -26, 0, 23, 45];
  let a = -1, b = -1;
  for (let i = f - 1; i >= 0; i--) if (tips[i]?.key != null) { a = i; break; }
  for (let i = f + 1; i < 5; i++) if (tips[i]?.key != null) { b = i; break; }
  const px = (i: number): number => tips[i]!.x;
  if (f > 0 && a > 0 && b > 0) x = lerp(px(a), px(b), (w[f] - w[a]) / (w[b] - w[a]));
  else if (f > 0 && b > 0) x = lerp(x, px(b) + (w[f] - w[b]), 0.7);
  else if (f > 0 && a > 0) x = lerp(x, px(a) + (w[f] - w[a]), 0.7);
  if (f > 0) {
    const c = Math.round(x / KEY.W) * KEY.W;
    if (Math.abs(c - x) < 9 && !tips.some((t) => t?.key != null && Math.abs(t.x - c) < 3)) x = lerp(x, c, 0.75);
  }
  let y = nat[1];
  if (f > 0) y = clamp(y, 14, 112);
  const edge = KEY.front - HAND.tipR[f] + 1.8;
  if (f > 0 && y > edge && y < edge + 16) y = y < edge + 7 ? edge : edge + 16;
  if (f === 0) y = Math.max(y, -4);
  // a free finger that would have to curl backwards reaches further in instead
  for (let i = 0; f > 0 && i < 20; i++) {
    const j = reach(f, toLocal(R, hand.o, [x, y, surface(x, y, sx, 5) + 2 + HAND.tipR[f]]), style);
    if (j.knuckle > -13 && j.middle < 78) break;
    y += 3;
    if (y > edge && y < edge + 16) y = edge + 16;
  }
  return { x, y, key: null };
}

// ───────────────────────── the whole hand at one moment

/** The underside of a fingertip; give 0..1: how far the last joint buckles as the key resists. */
export interface Tip {
  x: number;
  y: number;
  z: number;
  give?: number;
}
export interface Pose {
  R: Turn;
  hand: HandAt;
  fingers: (Joints & { bones: Frame[] })[];
  /** in the world of a right hand: forearm, hand, then three for each finger from the thumb on */
  bones: Frame[];
  wrist: { side: number; up: number };
  left: boolean;
  elbow: Vec;
}

export function pose(hand: HandAt, tips: Tip[], left = false, styleName: StyleName = 'arch', elbow?: Vec): Pose {
  const style = STYLES[styleName];
  const R = rotHand(hand.yaw, hand.pitch, hand.roll);
  const fingers = tips.map((t, f) => {
    const give = t.give ?? 0;
    const st = give ? { ...style, end: (p: number) => style.end(p) - 15 * give } : style;
    const j = reach(f, toLocal(R, hand.o, [t.x, t.y, t.z + HAND.tipR[f]]), st);
    return { ...j, bones: bonesOf(j) };
  });
  const el: Vec = elbow ?? [hand.o[0] * 0.6 + 58 + hand.yaw * 1.3, hand.o[1] - 252, hand.o[2] + 3];
  const ay = V.norm(V.sub(hand.o, el));
  const ax = V.norm(V.cross(ay, V.norm(V.add(R.z, [0, 0, 0.6]))));
  const world: Frame[] = [{ o: hand.o, x: ax, y: ay, z: V.cross(ax, ay) }, { o: hand.o, ...R }];
  for (const j of fingers) for (const b of j.bones) world.push({ o: toWorld(R, hand.o, b.o), x: dirWorld(R, b.x), y: dirWorld(R, b.y), z: dirWorld(R, b.z) });
  const ly: Vec = [V.dot(ay, R.x), V.dot(ay, R.y), V.dot(ay, R.z)];
  return { R, hand, fingers, bones: world, wrist: { side: Math.atan2(ly[0], ly[1]) / DEG, up: Math.asin(clamp(-ly[2], -1, 1)) / DEG }, left, elbow: el };
}

/** Every way in which a pose asks more of a hand than a hand can do. */
export function faults(P: Pose): string[] {
  const out: string[] = [];
  const chk = (v: number, lim: Range, what: string): void => void (over(v, lim) > 0.5 && out.push(`${what} ${v.toFixed(0)} outside ${lim.join('..')}`));
  for (const j of P.fingers) {
    if (j.miss > 0.6) out.push(`finger ${j.f + 1} cannot reach, ${j.miss.toFixed(1)} mm short`);
    if (j.f === 0) {
      chk(j.middle, LIMIT.thumbKnuckle, 'thumb knuckle');
      chk(j.end, LIMIT.thumbEnd, 'thumb end joint');
      const d = j.bones[0].y;
      chk(Math.atan2(-d[0], d[1]) / DEG, LIMIT.thumbSide, 'thumb sideways');
      chk(Math.asin(d[2]) / DEG, LIMIT.thumbDown, 'thumb down');
    } else {
      chk(j.knuckle, LIMIT.knuckle, `finger ${j.f + 1} knuckle`);
      chk(j.middle, LIMIT.middle, `finger ${j.f + 1} middle joint`);
      chk(j.end, LIMIT.end, `finger ${j.f + 1} end joint`);
      chk(j.spread, LIMIT.spread[j.f], `finger ${j.f + 1} spread`);
    }
  }
  chk(P.wrist.side, LIMIT.wristSide, 'wrist sideways');
  chk(P.wrist.up, LIMIT.wristUp, 'wrist up/down');
  return out;
}
