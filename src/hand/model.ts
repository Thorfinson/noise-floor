/**
 * A fretting hand in millimetres. Nothing here is set by eye for one chord: a chord's frets and fingers go in, and out
 * comes a hand whose fingers reach their places, bend like fingers, keep out of each other's way and leave the strings
 * alone that have to ring. The pictures are painted from this (paint.ts, cut.ts), so a picture can only show what a
 * hand can do.
 *
 * Axes: x runs along the neck from the nut, y across it (plus is towards the thin strings), z up from the wood.
 */
import { BAKED } from './poses';

export type P3 = [number, number, number];
export type Finger = 1 | 2 | 3 | 4;
export const FINGERS: readonly Finger[] = [1, 2, 3, 4];
/** which chord shape a hand can be asked for; a slur asks for places that are no chord at all */
export interface Shape { frets: readonly number[]; fingers: readonly number[]; spots?: Partial<Record<Finger, Spot>> }
export interface Spot { strings: number[]; fret: number }

export const RAD = Math.PI / 180;
export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };
/** a square that goes on straight from k on: a wish that gives way, not a wall */
const tame = (v: number, k: number): number => { const a = Math.abs(v); return a < k ? a * a : k * (2 * a - k); };
const over = (v: number, lim: number): number => (v > lim ? v - lim : 0);
const sq = (v: number): number => v * v;
const add3 = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub3 = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/* ------------------------------------------------------------------ the neck */
export const SCALE = 648;
/** from string to string */
export const GAP = 7.6;
/** from the middle of the neck to its edge */
export const EDGE = 22.4;
/** height of a fret wire, and of a string nobody presses */
export const WIRE = 1.3;
export const OPEN_Z = 3.1;
export const fretX = (n: number): number => SCALE * (1 - Math.pow(2, -n / 12));
export const stringY = (s: number): number => (s - 2.5) * GAP;
/** half the thickness of each string as drawn, a little more than real */
export const GAUGE = [1.15, 1.0, 0.86, 0.7, 0.58, 0.5];
const NECK_D = 21.5;
/** how deep the back of the neck is at a place across */
export const neckBack = (y: number): number => 6 + (NECK_D - 6) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y) / EDGE, 2.5)), 0.62);

/* ------------------------------------------------------------------ an adult hand */
/** knuckle to middle joint, to end joint, to the middle of the fingertip */
export const BONES: Record<Finger, P3> = { 1: [45, 26, 19], 2: [50, 30, 20], 3: [46, 29, 20], 4: [37, 22, 18] };
export const THICK: Record<Finger, number> = { 1: 7.25, 2: 7.4, 3: 7.05, 4: 6.2 };
const TIP = 0.76;
/** the row of knuckles: along the hand from the index finger, and how far forward */
const ROW: Record<Finger, [number, number]> = { 1: [0, 0], 2: [21, 3.5], 3: [41, 1], 4: [58, -6] };
/** how the fingers fan out by themselves, in degrees */
const FAN: Record<Finger, number> = { 1: -5, 2: 0, 3: 5, 4: 12 };
export const tipR = (f: Finger): number => THICK[f] * TIP;
/** height of the middle of a fingertip that presses: the flesh gives a little */
export const pressZ = (f: Finger): number => tipR(f) * 0.86;
/**
 * A barre lies on the bony side of the index finger, the side of the thumb: seen from above the nail turns towards the
 * nut. Minus is towards the nut. A small barre over two or three strings needs less of it.
 */
export const ROLL_FULL = -0.5;
export const ROLL_SMALL = -0.34;
/**
 * A finger bends about an axis that turns with it. One that lies on its side therefore shows some of its bend to
 * whoever looks from above: the middle joint stands out towards the nut by this many millimetres. Without it a barre
 * looks like a stick.
 */
const BOW = 4.4;

/** where the hand is: x, y, z of the first knuckle, its turn, its slope along the neck */
export type Hand = [number, number, number, number, number];

export function knuckle(hand: Hand, f: Finger): P3 {
  const [u, v] = ROW[f];
  const c = Math.cos(hand[3]);
  const s = Math.sin(hand[3]);
  return [hand[0] + u * c + v * s, hand[1] + u * s - v * c, hand[2] + u * Math.tan(hand[4])];
}

/** where a fingertip is and how the finger comes to it */
export interface Tip {
  x: number; y: number; z: number;
  /** 0 stands on its tip, 1 lies flat */
  flat: number;
  /** how much the end joint follows the middle one */
  k: number;
  /** turned about its own length, minus towards the nut */
  roll: number;
  /** 1 while it presses */
  on: number;
  /** millimetres behind the wire */
  d?: number;
  /** what it holds */
  strings?: number[];
  fret?: number;
}

/** a finger worked out down to its joints */
export interface Bent {
  f: Finger; tip: P3; dip: P3; pip: P3; mcp: P3;
  h: [number, number];
  /** the slopes of the three bones, from the tip */
  ang: P3;
  flexD: number; flexP: number;
  /** how far out of reach, in millimetres */
  bad: number;
  turn: number; flat: number; roll: number;
}

/**
 * One finger from its knuckle and its tip: it bends in the upright plane through both. The end joint follows the middle
 * joint (by k), as in a hand; flat lays the end down for a barre.
 */
export function solveFinger(f: Finger, mcp: P3, tip: Pick<Tip, 'x' | 'y' | 'z'>, flat = 0, k = 0.55, roll = 0): Bent {
  const [P, M, D] = BONES[f];
  let hx = mcp[0] - tip.x;
  let hy = mcp[1] - tip.y;
  const dh = Math.hypot(hx, hy) || 1e-6;
  hx /= dh;
  hy /= dh;
  const zt = tip.z;
  const zm = mcp[2];
  const at = (b: number) => {
    const da = D * Math.cos(b);
    const dz = zt + D * Math.sin(b);
    const ex = dh - da;
    const ez = zm - dz;
    const len = Math.hypot(ex, ez);
    const bad = over(len, P + M - 0.6) + over(Math.abs(P - M) + 1, len);
    const l = clamp(len, Math.abs(P - M) + 1, P + M - 0.6);
    const b2 = Math.atan2(ez, ex) + Math.acos(clamp((M * M + l * l - P * P) / (2 * M * l), -1, 1));
    const pa = da + M * Math.cos(b2);
    const pz = dz + M * Math.sin(b2);
    const b3 = Math.atan2(zm - pz, dh - pa);
    return { b, b2, b3, da, dz, pa, pz, bad, fd: b - b2, fp: b2 - b3 };
  };
  let lo = 12 * RAD;
  let hi = 118 * RAD;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    const r = at(m);
    if (r.fd - k * r.fp > 0) hi = m;
    else lo = m;
  }
  let b = (lo + hi) / 2;
  if (flat > 0) b = lerp(b, 3 * RAD, flat);
  const r = at(b);
  const bow = BOW * flat * clamp(roll / ROLL_FULL);
  const w = (a: number, z: number, out: number): P3 => [tip.x + hx * a - hy * out, tip.y + hy * a + hx * out, z];
  return { f, tip: [tip.x, tip.y, zt], dip: w(r.da, r.dz, bow * 0.6), pip: w(r.pa, r.pz, bow), mcp: [...mcp], h: [hx, hy], ang: [r.b, r.b2, r.b3], flexD: r.fd, flexP: r.fp, bad: r.bad, turn: Math.atan2(-hx, hy), flat, roll };
}

/** a slice of a finger: its middle, its thickness, and the directions along it, out of its back, and to the side */
export interface Ball { p: P3; c: P3; r: number; u: number; t: P3; n: P3; b: P3 }

/* place from the tip in parts of the bone, thickness, how far the flesh hangs to the inside */
const SHAPE: [number, number, number, number][] = [
  [0, 0, TIP, 0.02], [0, 0.26, 0.87, 0.07], [0, 0.62, 0.88, 0.05], [1, 0, 0.955, -0.03], [1, 0.4, 0.92, 0.04], [1, 0.7, 0.98, 0.07], [2, 0, 1.1, -0.04],
  [2, 0.2, 1.02, 0.03], [2, 0.5, 1.07, 0.08], [2, 0.8, 1.2, 0.05], [3, 0, 1.34, -0.04],
];
const shapeOf = {} as Record<Finger, [number, number, number][]>;
for (const f of FINGERS) {
  const [P, M, D] = BONES[f];
  const at = [0, D, D + M, D + M + P];
  shapeOf[f] = SHAPE.map(([j, u, r, o]) => [at[j] + (j < 3 ? u * [D, M, P][j] : 0), r, o]);
}

/** the flesh along a finger, from the tip to the knuckle (or as far as upTo joints) */
export function flesh(sol: Bent, n = 30, upTo = 3): Ball[] {
  const { f, h, ang } = sol;
  const [P, M, D] = BONES[f];
  const at = [0, D, D + M, D + M + P];
  const st = shapeOf[f];
  const pts = [sol.tip, sol.dip, sol.pip, sol.mcp];
  const total = upTo >= 3 ? at[3] : lerp(at[Math.floor(upTo)], at[Math.floor(upTo) + 1], upTo % 1);
  const round = [0, 3.2, 5, 0];
  const out: Ball[] = [];
  let g = 0;
  for (let i = 0; i <= n; i++) {
    const u = (total * i) / n;
    const j = u < at[1] ? 0 : u < at[2] ? 1 : 2;
    let p = add3(pts[j], sub3(pts[j + 1], pts[j]), (u - at[j]) / (at[j + 1] - at[j]));
    let a = ang[j];
    // a joint is a bend, not a corner
    for (const q of [1, 2]) {
      const e = round[q];
      const d = u - at[q];
      if (Math.abs(d) >= e) continue;
      const t = (d + e) / (2 * e);
      const p0 = add3(pts[q], sub3(pts[q - 1], pts[q]), e / (at[q] - at[q - 1]));
      const p2 = add3(pts[q], sub3(pts[q + 1], pts[q]), e / (at[q + 1] - at[q]));
      p = [0, 1, 2].map((c) => (1 - t) * (1 - t) * p0[c] + 2 * t * (1 - t) * pts[q][c] + t * t * p2[c]) as P3;
      a = lerp(ang[q - 1], ang[q], t);
    }
    while (g < st.length - 2 && u > st[g + 1][0]) g++;
    const v = ease((u - st[g][0]) / (st[g + 1][0] - st[g][0]));
    const r = THICK[f] * lerp(st[g][1], st[g + 1][1], v);
    const o = THICK[f] * lerp(st[g][2], st[g + 1][2], v);
    let nrm: P3 = [-h[0] * Math.sin(a), -h[1] * Math.sin(a), Math.cos(a)];
    let side: P3 = [h[1], -h[0], 0];
    if (sol.roll) {
      const c = Math.cos(sol.roll);
      const s = Math.sin(sol.roll);
      const n2 = [0, 1, 2].map((q) => nrm[q] * c + side[q] * s) as P3;
      side = [0, 1, 2].map((q) => side[q] * c - nrm[q] * s) as P3;
      nrm = n2;
    }
    out.push({ p: add3(p, nrm, -o), c: p, r, u, t: [h[0] * Math.cos(a), h[1] * Math.cos(a), Math.sin(a)], n: nrm, b: side });
  }
  return out;
}

/**
 * The same flesh at fourteen places, as bare numbers (x, y, z, thickness in a row): what the search for a hand measures
 * thousands of times, where the full slices would cost most of the time.
 */
const SPARSE = 14;
const sparseAt = {} as Record<Finger, { j: number; v: number; r: number; o: number }[]>;
for (const f of FINGERS) {
  const [P, M, D] = BONES[f];
  const at = [0, D, D + M, D + M + P];
  sparseAt[f] = Array.from({ length: SPARSE }, (_, i) => {
    const u = (at[3] * i) / (SPARSE - 1);
    const j = u < at[1] ? 0 : u < at[2] ? 1 : 2;
    const st = shapeOf[f];
    let g = 0;
    while (g < st.length - 2 && u > st[g + 1][0]) g++;
    const k = ease((u - st[g][0]) / (st[g + 1][0] - st[g][0]));
    return { j, v: (u - at[j]) / (at[j + 1] - at[j]), r: THICK[f] * lerp(st[g][1], st[g + 1][1], k), o: THICK[f] * lerp(st[g][2], st[g + 1][2], k) };
  });
}
type Sparse = Float64Array;
function sparse(sol: Bent): Sparse {
  const out = new Float64Array(SPARSE * 4);
  const pts = [sol.tip, sol.dip, sol.pip, sol.mcp];
  const rows = sparseAt[sol.f];
  const s = [Math.sin(sol.ang[0]), Math.sin(sol.ang[1]), Math.sin(sol.ang[2])];
  const c = [Math.cos(sol.ang[0]), Math.cos(sol.ang[1]), Math.cos(sol.ang[2])];
  for (let i = 0; i < SPARSE; i++) {
    const { j, v, r, o } = rows[i];
    const a = pts[j];
    const b = pts[j + 1];
    out[i * 4] = a[0] + (b[0] - a[0]) * v + sol.h[0] * s[j] * o;
    out[i * 4 + 1] = a[1] + (b[1] - a[1]) * v + sol.h[1] * s[j] * o;
    out[i * 4 + 2] = a[2] + (b[2] - a[2]) * v - c[j] * o;
    out[i * 4 + 3] = r;
  }
  return out;
}
function clashSparse(a: Sparse, b: Sparse, give: number): number {
  let w = 0;
  for (let i = 0; i < a.length; i += 4) for (let k = 0; k < b.length; k += 4) {
    const need = (a[i + 3] + b[k + 3]) * give - w;
    const dx = a[i] - b[k];
    if (dx > need || dx < -need) continue;
    const dy = a[i + 1] - b[k + 1];
    if (dy > need || dy < -need) continue;
    const dz = a[i + 2] - b[k + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < need * need) w += need - Math.sqrt(d2);
  }
  return w;
}
function airSparse(a: Sparse, s: number): number {
  let m = 99;
  const y = stringY(s);
  for (let i = 0; i < a.length; i += 4) m = Math.min(m, Math.hypot(a[i + 1] - y, a[i + 2] - OPEN_Z) - a[i + 3] - GAUGE[s]);
  return m;
}

/* ------------------------------------------------------------------ from a chord to a hand */
/** finger number to where it presses */
export function spotsOf(chord: Shape): Partial<Record<Finger, Spot>> {
  if (chord.spots) return chord.spots;
  const m: Partial<Record<Finger, Spot>> = {};
  chord.fingers.forEach((f, s) => {
    if (f > 0 && chord.frets[s] > 0) (m[f as Finger] ??= { strings: [], fret: chord.frets[s] }).strings.push(s);
  });
  return m;
}
const spanOf = (s: Spot): number => Math.max(...s.strings) - Math.min(...s.strings) + 1;
/** the finger that lies across several strings, if the shape has one */
export const barreOf = (spots: Partial<Record<Finger, Spot>>): Finger | null => FINGERS.find((f) => (spots[f]?.strings.length ?? 0) > 1) ?? null;

/** the tip of a finger on its spot, d millimetres behind the wire; a barre reaches a little past its thickest string */
function tipOn(f: Finger, spot: Spot, d: number): { x: number; y: number; z: number; flat: number } {
  const bar = spot.strings.length > 1;
  return { x: fretX(spot.fret) - d, y: stringY(Math.min(...spot.strings)) - (bar ? 3.4 : 0), z: bar ? tipR(f) * 0.93 : pressZ(f), flat: bar ? 1 : 0 };
}
/** seen from the player what stands up from the wood leans away: millimetres up count as this many across */
const LEAN = 0.7;
/** and all of it is seen shorter by this much */
const SHORT = 0.82;
/** the tip and the middle bone of a finger in the bare numbers of its flesh */
const SEEN_TO = 4 * 8;

/** how much two fingers run into each other, in millimetres; give: flesh gives way */
export function clash(a: Ball[], b: Ball[], give = 0.84): number {
  let w = 0;
  for (const p of a) for (const q of b) {
    const need = (p.r + q.r) * give;
    const dx = p.p[0] - q.p[0];
    if (dx > need || dx < -need) continue;
    const d = Math.hypot(dx, p.p[1] - q.p[1], p.p[2] - q.p[2]);
    if (need - d > w) w = need - d;
  }
  return w;
}
/** whether finger a lies left of finger b all the way: how far it fails to, in millimetres */
export function crossing(a: Bent, b: Bent): number {
  let w = 0;
  const y0 = Math.max(a.tip[1], b.tip[1]);
  const y1 = Math.min(a.mcp[1], b.mcp[1]);
  const xAt = (s: Bent, y: number): number => s.tip[0] + (s.mcp[0] - s.tip[0]) * ((y - s.tip[1]) / (s.mcp[1] - s.tip[1] || 1e-6));
  for (let i = 0; i <= 4; i++) {
    const y = lerp(y0, y1, i / 4);
    w = Math.max(w, xAt(a, y) + 1 - xAt(b, y));
  }
  return w;
}
/** the way a finger points in the player's view, from its middle joint to its tip: 0 straight across the neck, minus towards the nut */
export const seenTurn = (s: Bent): number => Math.atan2(s.tip[0] - s.pip[0], (s.pip[1] - s.tip[1] + LEAN * (s.pip[2] - s.tip[2])) * SHORT);
/** how far two fingers cover each other in the player's view, in millimetres, air: what is to be seen between them; from their first bones on they may */
function coverSparse(a: Sparse, b: Sparse, air: number): number {
  let w = 0;
  for (let i = 0; i < SEEN_TO; i += 4) for (let k = 0; k < SEEN_TO; k += 4) {
    const need = a[i + 3] + b[k + 3] + air - w;
    const dx = a[i] - b[k];
    if (dx > need || dx < -need) continue;
    const dy = (a[i + 1] - b[k + 1] + LEAN * (a[i + 2] - b[k + 2])) * SHORT;
    const d2 = dx * dx + dy * dy;
    if (d2 < need * need) w += need - Math.sqrt(d2);
  }
  return w;
}
/** the strings a finger must keep clear of: those that ring from a lower fret than the one it presses */
export const mustRing = (frets: readonly number[], spot: Spot): number[] => frets.map((fr, s) => (fr >= 0 && fr < spot.fret && !spot.strings.includes(s) ? s : -1)).filter((s) => s >= 0);
/** the air between a finger and a string, in millimetres (minus: it touches) */
export function air(balls: Ball[], s: number): number {
  let m = 99;
  const y = stringY(s);
  for (const p of balls) m = Math.min(m, Math.hypot(p.p[1] - y, p.p[2] - OPEN_Z) - p.r - GAUGE[s]);
  return m;
}

export interface Pose { shape: Shape; spots: Partial<Record<Finger, Spot>>; hand: Hand; tips: Record<Finger, Tip>; used: Finger[]; bar: Finger | null; cost: number }
const poses = new Map<string, Pose>();
const PAIRS: [Finger, Finger][] = [[1, 2], [2, 3], [3, 4], [1, 3], [2, 4], [1, 4]];

/** downhill in small steps, always the same way: the same chord always gets the same hand */
function descend(p0: number[], step0: number[], cost: (p: number[]) => number, rounds: number, valleys: [number, number, number][] = []): { p: number[]; c: number } {
  let p = p0;
  let c = cost(p);
  const step = step0.slice();
  for (let round = 0; round < rounds; round++) {
    let better = false;
    const was = c;
    const tryOut = (q: number[]): boolean => {
      const cq = cost(q);
      if (cq >= c - 1e-7) return false;
      c = cq;
      p = q;
      better = true;
      return true;
    };
    for (let i = 0; i < p.length; i++) for (const dir of [1, -1]) {
      const q = p.slice();
      q[i] += dir * step[i];
      if (tryOut(q)) break;
    }
    // two values that must change together: a valley the single steps climb badly
    for (const [i, j, r] of valleys) for (const dir of [1, -1]) {
      const q = p.slice();
      q[i] += dir * step[j] * r;
      q[j] += dir * step[j];
      if (tryOut(q)) break;
    }
    if (!better || was - c < 0.0015 * c) {
      if (step[0] < 0.05) break;
      for (let i = 0; i < step.length; i++) step[i] *= 0.5;
    }
  }
  return { p, c };
}

/** what the search below found for a shape, in a row of numbers: for the list of the chords of the app in poses.ts */
export const bake = (shape: Shape): number[] => { const q = fit(shape); return [q.cost, ...q.hand, ...q.used.map((f) => q.tips[f].d!)].map((v) => Math.round(v * 1000) / 1000); };
/**
 * The hand for a shape: where the knuckles must be and how far behind its wire each finger can stand, so that every
 * finger reaches, bends like a finger, stays out of its neighbours' way and clear of the strings that ring. The fingers
 * the shape does not use wait well above the strings, half bent. A pinned finger keeps the place behind the wire it is
 * given: one that stays down through a change must not creep.
 */
export function fit(shape: Shape, pin: Partial<Record<Finger, number>> = {}): Pose {
  const key = `${shape.frets.join()}|${shape.fingers.join()}|${shape.spots ? JSON.stringify(shape.spots) : ''}|${JSON.stringify(pin)}`;
  const known = poses.get(key);
  if (known) return known;
  const spots = spotsOf(shape);
  const used = FINGERS.filter((f) => spots[f]);
  const bar = barreOf(spots);
  // fingers in one fret stand side by side, the highest number nearest the wire
  const d0 = used.map((f) => 4.2 + used.filter((g) => g > f && spots[g]!.fret === spots[f]!.fret && spots[f]!.strings.length === 1).length * 9.6);
  const n = used.length;
  const guess = used.reduce((a, f, i) => a + fretX(spots[f]!.fret) - d0[i] - ROW[f][0] - FAN[f] * 0.6, 0) / n;
  // beside a small barre the knuckles lie low, and the other fingers bend their end joints more to stand on their tips
  const small = !!bar && spanOf(spots[bar]!) < 4;
  // a finger across all strings is all but straight: its knuckle stays up beside the board and does not hang behind it
  const full = !!bar && !small;
  const kStand = small ? 0.74 : 0.55;
  const rollOf = (f: Finger): number => (spots[f]!.strings.length > 1 ? (spanOf(spots[f]!) >= 5 ? ROLL_FULL : ROLL_SMALL) : 0);
  const cost = (p: number[]): number => {
    const hand = p as unknown as Hand;
    let c = sq((hand[2] + (full ? 3 : 9)) / (full ? 5 : 9)) * 0.6 + sq(over(-17, hand[2]) / 4) + sq(hand[3] / 0.2) * 0.8 + sq(over(Math.abs(hand[3]), 0.2) / 0.05) + sq(hand[4] / 0.14) * 0.8 + sq((hand[1] - EDGE - 27) / 14) * 0.5 + over(EDGE + 13, hand[1]) * 2;
    const sols: Bent[] = [];
    const bodies: Sparse[] = [];
    for (let i = 0; i < n; i++) {
      const f = used[i];
      const spot = spots[f]!;
      const d = p[5 + i];
      const wide = fretX(spot.fret) - fretX(spot.fret - 1);
      c += sq((d - 4.2) / 3.2) * 0.55 + over(3.8, d) * 60 + over(d, wide - 5) * 40;
      const tip = tipOn(f, spot, d);
      const flat = tip.flat > 0;
      const s = solveFinger(f, knuckle(hand, f), tip, tip.flat, flat ? 0.55 : kStand, rollOf(f));
      sols.push(s);
      c += s.bad * 30;
      if (flat) {
        if (spanOf(spot) >= 5) c += sq((s.ang[1] - 4 * RAD) / (5 * RAD)) * 1.6;
        else c += sq(over(-16 * RAD, s.flexD) / (5 * RAD)) * 2;
        c += sq(over(s.flexP, (small ? 60 : 85) * RAD) / (8 * RAD)) + sq(s.turn / (3 * RAD)) * 0.7;
        // the barre lies behind the wire over its whole length, not only at the tip
        const top = fretX(spot.fret) - alongAt(s, stringY(Math.max(...spot.strings)));
        c += sq(over(3.4, top)) * 5 + sq(over(top, 7));
      } else {
        c += sq(over(66 * RAD, s.ang[0]) / (7 * RAD)) * 1.1 + sq(over(s.ang[0], 84 * RAD) / (7 * RAD));
        c += sq(over(38 * RAD, s.flexP) / (8 * RAD)) + sq(over(s.flexP, 88 * RAD) / (8 * RAD));
        c += sq((s.turn - (FAN[f] * RAD + hand[3])) / (11 * RAD)) * 0.9;
      }
      c += sq(over(s.ang[2], -12 * RAD) / (9 * RAD));
      bodies.push(sparse(s));
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) c += sq(clashSparse(bodies[i], bodies[j], bar ? 0.97 : 0.84)) * 6 + sq(crossing(sols[i], sols[j])) * 4;
      // beside a barre two fingers in one fret stand next to each other and are seen as two: a finger's breadth apart if the
      // fret is long enough for it
      if (bar && i + 1 < n && !sols[i].flat && !sols[i + 1].flat && spots[used[i]]!.fret === spots[used[i + 1]]!.fret) {
        const fret = spots[used[i]]!.fret;
        const wide = fretX(fret) - fretX(fret - 1);
        c += sq(over(Math.min(9.6, (wide - 10) / used.filter((g) => spots[g]!.fret === fret).length), sols[i + 1].tip[0] - sols[i].tip[0]) / 1.2) * 2;
      }
      // seen by the player, no finger may hide the place where another one presses
      for (let j = 0; j < n; j++) if (j !== i && !sols[i].flat && !sols[j].flat) {
        let w = 0;
        const q = bodies[i];
        for (let k = 0; k < q.length; k += 4) w = Math.max(w, q[k + 3] + 1.3 - Math.hypot(q[k] - sols[j].tip[0], q[k + 1] + LEAN * q[k + 2] - sols[j].tip[1]));
        c += sq(w) * 2.2;
      }
      if (!sols[i].flat) for (const s of mustRing(shape.frets, spots[used[i]]!)) c += sq(over(1.4, airSparse(bodies[i], s))) * 40;
    }
    return c;
  };
  let best: { p: number[]; c: number } | null = null;
  const pinned = Object.keys(pin).length > 0;
  const ready = pinned || shape.spots ? undefined : BAKED[`${shape.frets.join()}|${shape.fingers.join()}`];
  if (ready) best = { p: ready.slice(1), c: ready[0] };
  else if (pinned) {
    // the free hand is a good place to start from: only what the pinned finger asks for has to give
    const free = fit(shape);
    const steps = [6, 5, 4, 0.08, 0.05, ...used.map((f) => (pin[f] === undefined ? 2.5 : 0))];
    best = descend([...free.hand, ...used.map((f) => pin[f] ?? free.tips[f].d!)], steps, cost, 60, [[0, 3, -35], [0, 3, 35]]);
  } else for (const [y0, turn] of [[24, 0], [36, 0.14], [36, 0], [24, 0.14]]) {
    // a hand that sits well needs no second try
    if (best && best.c < 9) break;
    const r = descend([guess, EDGE + y0, -9, turn, 0, ...d0], [9, 8, 6, 0.12, 0.08, ...used.map(() => 2.5)], cost, 60, [[0, 3, -35], [1, 2, 0.8], [0, 3, 35]]);
    if (!best || r.c < best.c) best = r;
  }
  const hand = best!.p.slice(0, 5) as Hand;
  const tips = {} as Record<Finger, Tip>;
  const bodies = {} as Record<Finger, { s: Bent; b: Sparse }>;
  used.forEach((f, i) => {
    const d = best!.p[5 + i];
    const flat = spots[f]!.strings.length > 1;
    tips[f] = { ...tipOn(f, spots[f]!, d), d, k: flat ? 0.55 : kStand, roll: rollOf(f), on: 1, strings: spots[f]!.strings, fret: spots[f]!.fret };
    const s = solveFinger(f, knuckle(hand, f), tips[f], tips[f].flat, tips[f].k, tips[f].roll);
    bodies[f] = { s, b: sparse(s) };
  });
  // waiting fingers: over the thin edge of the neck, two finger-breadths up, never close to a string
  for (const f of FINGERS.filter((g) => !tips[g])) {
    const m = knuckle(hand, f);
    // it points the way its neighbours do
    const beside = FINGERS.filter((g) => bodies[g] && Math.abs(g - f) === 1).map((g) => bodies[g].s.turn + (FAN[f] - FAN[g]) * RAD);
    const near = used.reduce((a, g) => (Math.abs(g - f) < Math.abs(a - f) ? g : a), used[0]);
    // (with none beside it yet it goes a little with the nearest that presses: an index finger that waits stays by the hand)
    const lean = beside.length ? beside.reduce((a, v) => a + v, 0) / beside.length
      : lerp(FAN[f] * RAD + hand[3], near ? bodies[near].s.turn : 0, near ? 1 / (1 + Math.abs(near - f)) : 0);
    // one that waits between two that press hangs in their row: as far over the strings as its bend asks for, in the middle
    // of the gap they leave, and in the picture neither over the one nor over the other
    const [before, after] = [used.filter((g) => g < f).pop(), used.find((g) => g > f)];
    const between = !!before && !!after;
    const rows = FINGERS.filter((g) => bodies[g] && Math.abs(g - f) === 1).map((g) => bodies[g].b);
    const way = between ? lerp(seenTurn(bodies[before].s), seenTurn(bodies[after].s), (f - before) / (after - before)) : 0;
    const mk = (p: number[]) => ({ x: m[0] + Math.sin(p[1]) * p[0], y: m[1] - Math.cos(p[1]) * p[0], z: p[2] });
    const co = (p: number[]): number => {
      const t = mk(p);
      const s = solveFinger(f, m, t, 0, 0.5);
      const b = sparse(s);
      const [low, seen] = [(t.y - REST_Y[f]) / 5, over(SEEN, t.y + LEAN * p[2]) / 2];
      let c = tame(low, 1) + tame(seen, 0.9) + sq(between ? (seenTurn(s) - way) / (5 * RAD) : (p[1] - lean) / (6 * RAD))
        + sq((p[2] - REST_Z) / 7) + sq(over(20, p[2]) / 0.8) + s.bad * 20 + sq(over(s.flexP, 90 * RAD) / (8 * RAD)) + sq(over(-s.ang[2], (between ? 73 : 69) * RAD) / (4 * RAD));
      for (const g of FINGERS) if (bodies[g]) c += sq(clashSparse(b, bodies[g].b, 0.95)) * 5 + sq(f < g ? crossing(s, bodies[g].s) : crossing(bodies[g].s, s)) * 4;
      for (const r of rows) c += sq(coverSparse(b, r, between ? 1.5 : 0.6)) * 3;
      return c;
    };
    const steps = [6, 0.12, 3];
    let r = descend([m[1] - REST_Y[f], lean, REST_Z], steps, co, 40);
    // a knuckle low beside the neck: from up there the way down is over a hill, so it is looked for from below too
    if (between) for (const [y, z] of [[2, 26], [-6, 22]]) { const q = descend([m[1] - y, way, z], steps, co, 40); if (q.c < r.c) r = q; }
    tips[f] = { ...mk(r.p), flat: 0, k: 0.5, roll: 0, on: 0 };
    const s = solveFinger(f, m, tips[f], 0, 0.5);
    bodies[f] = { s, b: sparse(s) };
  }
  const out: Pose = { shape, spots, hand, tips, used, bar, cost: best!.c };
  poses.set(key, out);
  return out;
}
const REST_Z = 33;
/** and the player must see it off the strings: how far across the neck its tip seems to be */
const SEEN = 30;
const REST_Y: Record<Finger, number> = { 1: 12, 2: 12, 3: 13, 4: 16 };

/** all four fingers for a hand and its tips */
export const solveHand = (hand: Hand, tips: Record<Finger, Tip>): Record<Finger, Bent> =>
  Object.fromEntries(FINGERS.map((f) => [f, solveFinger(f, knuckle(hand, f), tips[f], tips[f].flat, tips[f].k, tips[f].roll)])) as Record<Finger, Bent>;

/**
 * Fingers on the move keep out of each other's way: whoever is in the air gives way sideways, never one that presses.
 * A finger about to touch down gives way less and less, so that it lands on its spot and does not jump onto it.
 */
export function giveWay(hand: Hand, tips: Record<Finger, Tip>): Record<Finger, Tip> {
  const t = Object.fromEntries(FINGERS.map((f) => [f, { ...tips[f] }])) as Record<Finger, Tip>;
  const free = Object.fromEntries(FINGERS.map((f) => [f, tips[f].on > 0.5 ? 0 : clamp((tips[f].z - lerp(pressZ(f), tipR(f) * 0.93, tips[f].flat)) / 7)])) as Record<Finger, number>;
  for (let it = 0; it < 10; it++) {
    let moved = 0;
    const sol = solveHand(hand, t);
    const body = Object.fromEntries(FINGERS.map((f) => [f, sparse(sol[f])])) as Record<Finger, Sparse>;
    for (const [i, j] of PAIRS) {
      const w = Math.max(clashSparse(body[i], body[j], 0.86), Math.min(6, crossing(sol[i], sol[j])));
      if (w <= 0.05) continue;
      const [fi, fj] = [free[i], free[j]];
      const all = Math.max(1, fi + fj);
      const by = Math.min(w, 5) * 0.75;
      t[i].x -= (by * fi) / all;
      t[j].x += (by * fj) / all;
      moved = Math.max(moved, w * Math.max(fi, fj));
    }
    if (moved < 0.1) break;
  }
  return t;
}

/**
 * Whoever waits stands aside until the player sees air between it and the finger beside it; those that are down stay where
 * they are.
 */
export function standAside(hand: Hand, tips: Record<Finger, Tip>, down: readonly Finger[]): Record<Finger, Tip> {
  const t = { ...tips };
  for (let it = 0; it < 8; it++) {
    const sol = solveHand(hand, t);
    let most = 0;
    for (const i of [1, 2, 3] as const) {
      const j = (i + 1) as Finger;
      const n = +!down.includes(i) + +!down.includes(j);
      const w = n ? Math.min(6, coverSparse(sparse(sol[i]), sparse(sol[j]), 0.5)) : 0;
      if (w <= 0) continue;
      most = Math.max(most, w);
      if (!down.includes(i)) t[i] = { ...t[i], x: t[i].x - (w * 0.8) / n };
      if (!down.includes(j)) t[j] = { ...t[j], x: t[j].x + (w * 0.8) / n };
    }
    if (most < 0.2) break;
  }
  return t;
}

/**
 * Where the thumb's tip rests on the back of the neck: x along it, y across. Behind the neck between index and middle
 * finger for an open shape; lower, that is nearer the thin strings, and opposite the index finger for a barre.
 */
export function thumbFor(pose: Pose): { x: number; y: number } {
  const sol = solveHand(pose.hand, pose.tips);
  const x1 = alongAt(sol[1], 8);
  const x2 = alongAt(sol[2], 8);
  const span = pose.bar ? spanOf(pose.spots[pose.bar]!) : 0;
  return span >= 5 ? { x: x1, y: 6 } : span ? { x: lerp(x1, x2, 0.2), y: 2 } : { x: lerp(x1, x2, 0.4), y: -4 };
}
/** the place along the neck where a finger passes over a line across it: from joint to joint, as it really lies */
export function alongAt(s: Bent, y: number): number {
  const pts = [s.tip, s.dip, s.pip, s.mcp];
  if (y <= pts[0][1]) return pts[0][0];
  for (let i = 0; i < 3; i++) if (y <= pts[i + 1][1]) return lerp(pts[i][0], pts[i + 1][0], (y - pts[i][1]) / (pts[i + 1][1] - pts[i][1] || 1e-6));
  return pts[3][0];
}

/* ------------------------------------------------------------------ the check of a shape, in numbers */
export interface Report { ok: boolean; notes: string[]; behind: number[]; airs: number[] }
/** (0.3 mm of a soft fingertip against a string is not felt, and the string beside it is often held down and lies lower.) */
/** Looks a shape over: is every tip in its fret, does every finger reach and bend like one, does nothing cross or touch. */
export function checkShape(chord: Shape): Report {
  const pose = fit(chord);
  const sol = solveHand(pose.hand, pose.tips);
  const body = Object.fromEntries(FINGERS.map((f) => [f, flesh(sol[f], 40, 3)])) as Record<Finger, Ball[]>;
  const res: Report = { ok: true, notes: [], behind: [], airs: [] };
  const say = (t: string): void => { res.ok = false; res.notes.push(t); };
  for (const f of pose.used) {
    const spot = pose.spots[f]!;
    const s = sol[f];
    const bar = spot.strings.length > 1;
    for (const str of spot.strings) {
      const x = bar ? alongAt(s, stringY(str)) : s.tip[0];
      const behind = fretX(spot.fret) - x;
      res.behind.push(behind);
      if (!bar && Math.abs(s.tip[1] - stringY(str)) > 0.2) say(`finger ${f} is off its string`);
      if (behind < 1.5 || behind > fretX(spot.fret) - fretX(spot.fret - 1) - 3) say(`finger ${f} not inside fret ${spot.fret} on string ${str}: ${behind.toFixed(1)} mm behind`);
    }
    if (bar && !(s.roll < 0)) say(`finger ${f} is not rolled towards the nut`);
    if (s.bad > 0.05) say(`finger ${f} cannot reach (${s.bad.toFixed(1)} mm)`);
    if (s.flexP < 0 || s.flexP > 110 * RAD) say(`finger ${f} middle joint ${Math.round(s.flexP / RAD)}`);
    if (s.flexD < -26 * RAD || s.flexD > 75 * RAD) say(`finger ${f} end joint ${Math.round(s.flexD / RAD)}`);
    if (Math.abs(s.turn - pose.hand[3]) > 32 * RAD) say(`finger ${f} splayed ${Math.round(s.turn / RAD)}`);
    if (!bar) for (const q of mustRing(chord.frets, spot)) { const v = air(body[f], q); if (v < -0.3) say(`finger ${f} touches string ${q} (${v.toFixed(1)})`); }
  }
  for (const f of FINGERS) if (!pose.spots[f]) for (let s = 0; s < 6; s++) { const v = air(body[f], s); res.airs.push(v); if (v < 4) say(`waiting finger ${f} only ${v.toFixed(1)} mm from string ${s}`); }
  for (const [i, j] of PAIRS) {
    const w = clash(body[i], body[j], 1);
    const x = crossing(sol[i], sol[j]);
    if (x > 0) say(`fingers ${i} and ${j} cross (${x.toFixed(1)})`);
    if (w > 3.8) say(`fingers ${i} and ${j} are ${w.toFixed(1)} mm inside each other`);
  }
  return res;
}

/* ------------------------------------------------------------------ the hand behind the fingers */
/** the back of the hand, the wrist, the way to the elbow, and the thumb: what the fingers grow out of */
export interface Body {
  /** from the index finger's knuckle to the little finger's, from the knuckles to the wrist, out of the back of the hand */
  t: P3; b: P3; n: P3;
  knuckles: Record<Finger, P3>;
  /** where the long bones of the hand meet the wrist */
  roots: Record<Finger, P3>;
  wrist: P3;
  /** from the wrist to the elbow */
  arm: P3;
  /** root, knuckle, end joint and tip of the thumb */
  thumb: [P3, P3, P3, P3];
}
/** how far towards the nut the thumb is seen beside the neck: the outline of its knuckle and its end joint along the neck */
export function thumbEdge(hand: Hand, thumb: { x: number; y: number }): number { const [, a, b] = bodyOf(hand, thumb).thumb; return Math.min(a[0] - 10.6, b[0] - 9.4); }
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot3 = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** the long bone of the thumb, and the two after it to the middle of its tip */
const THUMB: P3 = [47, 35, 24];
/**
 * What a guitarist sees above the neck: from the knuckles the back of the hand drops away, down past the neck and behind
 * it, to a wrist nearly straight, and the arm goes on towards the body of the guitar, where the elbow hangs.
 */
export function bodyOf(hand: Hand, thumb: { x: number; y: number }): Body {
  const knuckles = { 1: knuckle(hand, 1), 2: knuckle(hand, 2), 3: knuckle(hand, 3), 4: knuckle(hand, 4) };
  const t = unit([Math.cos(hand[3]), Math.sin(hand[3]), Math.tan(hand[4])]);
  const down = unit([0.12 - 0.3 * hand[3], 0.82, -0.5]);
  const b = unit(add3(down, t, -0.5 * dot3(down, t)));
  const n = unit(cross3(t, b));
  const mid = add3(knuckles[2], sub3(knuckles[3], knuckles[2]), 0.4);
  const wrist = add3(add3(mid, b, 80), n, -5);
  const roots = Object.fromEntries(FINGERS.map((f) => [f, add3(add3(add3(wrist, t, [-15, -5, 6, 16][f - 1]), b, [-14, -15, -14, -12][f - 1]), n, [1, 2.5, 2, -1.5][f - 1])])) as Record<Finger, P3>;
  const arm = unit([0.46, 0.86, -0.16]);
  // the thumb: from the root beside the wrist round to the back of the neck, its knuckle standing off towards the nut
  const tip: P3 = [thumb.x, thumb.y, -(neckBack(thumb.y) + 6.6)];
  let root = add3(add3(add3(wrist, t, -24), b, -27), n, -10);
  const [A, B, C] = THUMB;
  const way = sub3(tip, root);
  const far = Math.hypot(...way);
  const most = A + B + C - 3;
  if (far > most) root = add3(root, way, (far - most) / far);
  const u = unit(sub3(tip, root));
  const d = Math.min(far, most);
  const pole: P3 = [-1, 0.1, -0.1];
  const side = unit(add3(pole, u, -dot3(pole, u)));
  // the two end bones nearly in one line, the bend at the knuckle
  const l = B + C - 0.8;
  const x = (d * d + A * A - l * l) / (2 * d);
  const bow = Math.sqrt(Math.max(0, A * A - x * x));
  const mcp = add3(add3(root, u, x), side, bow);
  // and that joint a little off the neck: a thumb closes round it and is no straight peg
  const ip = add3(add3(add3(mcp, sub3(tip, mcp), B / (B + C)), side, 2.4), [0, -0.25, -1], 4);
  return { t, b, n, knuckles, roots, wrist, arm, thumb: [root, mcp, ip, tip] };
}
