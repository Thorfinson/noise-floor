/**
 * Holding the guitar, and the strumming hand: moving pictures of what the microphone can never hear.
 *
 * The seated player is a small model in space, in millimetres: shoulders, elbows and wrists that bend where they bend,
 * a dreadnought with a 648 mm scale whose neck joins the body at the 14th fret. The pictures only say where the
 * guitar is and what the hands do; how far the wrist has to bend for it comes out of the lengths of the arm. That is the
 * point of the first picture: the wrist is not drawn straight, it becomes straight because the neck went up.
 *
 * The player is seen as in a mirror: the fretting hand on the left of the picture, where the player's own is, and the
 * nut to the left as in every other picture of the app. A left-handed player gets it the other way round.
 */
import { add, between, cross, dot, len, mid, mul, RAD, sub, turn, unit, type P3 } from './wash';
import { clamp, lerp } from '../ui/scene';

/* ------------------------------------------------------------------ the guitar */
export const SCALE = 648;
/** Where a fret wire is, measured from the saddle towards the nut. */
export const fretAt = (f: number): number => SCALE * Math.pow(2, -f / 12);
/** The body ends where the neck joins it, at the 14th fret. */
export const JOIN = fretAt(14);
/** Half the breadth of a dreadnought along its length: from the tail to the neck joint, seen from the saddle. */
export const OUTLINE: [number, number][] = [
  [-219, 0], [-217, 62], [-206, 122], [-176, 170], [-132, 193], [-86, 198], [-36, 188], [12, 163], [48, 144], [80, 137],
  [116, 139], [152, 144], [188, 146], [226, 141], [256, 125], [277, 98], [287, 62], [JOIN, 28],
];
export const HOLE = { u: 152, r: 51 };
/** How far a string is from the middle of the neck, thick strings up; s = 0 is the low E string. */
export const stringV = (s: number, u: number): number => (2.5 - s) * lerp(10.6, 7.2, clamp(u / SCALE));

/** The guitar in the room: a point and three directions: u along the neck, v towards the thick strings, w out of the top. */
export interface Frame {
  o: P3;
  u: P3;
  v: P3;
  w: P3;
}
export const local = (f: Frame, u: number, v: number, w = 0): P3 => add(add(add(f.o, f.u, u), f.v, v), f.w, w);
const along = (f: Frame, d: P3): P3 => unit(add(add(mul(f.u, d[0]), f.v, d[1]), f.w, d[2]));

/** How the guitar sits: neck = how far it rises above level, in degrees; leg = 0 on the right thigh, 1 on the left one. */
export function guitarFrame(neck: number, leg = 0, sway = 0): Frame {
  const a = neck * RAD;
  const yaw = lerp(13, 9, leg) * RAD;
  const back = 3 * RAD; // the face looks a very little up
  let w: P3 = [-Math.sin(yaw), Math.sin(back), Math.cos(yaw)];
  let u: P3 = [Math.cos(yaw), 0, Math.sin(yaw)];
  let v = cross(w, u);
  u = turn(u, w, a);
  v = turn(v, w, a);
  w = unit(w);
  // the waist lies on the thigh: that point stays where it is while the neck rises
  const waist: P3 = mid([-114, 158, 184], [92, 212, 184], leg);
  const o = add(add(add(waist, u, -80), v, 137), w, 55);
  return { o: add(o, [0, sway, 0]), u, v, w };
}

/* ------------------------------------------------------------------ bones */
export const UPPER = 290;
export const FORE = 255;
export const SHOULDER = { left: [184, 556, 0] as P3, right: [-180, 552, 22] as P3 };

/** Two bones between two points: where the joint between them goes, on the side of `towards`. */
export function joint(a: P3, b: P3, la: number, lb: number, towards: P3): P3 {
  const d = sub(b, a);
  const l = Math.min(len(d), la + lb - 0.5);
  const e = unit(d);
  const x = (la * la - lb * lb + l * l) / (2 * l);
  const h = Math.sqrt(Math.max(0, la * la - x * x));
  const t = sub(towards, a);
  return add(add(a, e, x), unit(sub(t, mul(e, dot(t, e)))), h);
}

/** A hand: the wrist, the direction of the palm (a), the back of the hand (n), the side of the thumb (s). */
export interface HandFrame {
  o: P3;
  a: P3;
  n: P3;
  s: P3;
}
const handFrame = (o: P3, a: P3, n: P3, left: boolean): HandFrame => {
  const A = unit(a);
  const N = unit(sub(n, mul(A, dot(n, A))));
  return { o, a: A, n: N, s: left ? cross(A, N) : cross(N, A) };
};
const inHand = (h: HandFrame, a: number, s: number, n: number): P3 => add(add(add(h.o, h.a, a), h.s, s), h.n, n);

// fingers 1 to 4: knuckle in the hand (along, to the thumb's side, to the back), the three bones, the thickness
const KNUCKLE: P3[] = [[88, 27, 0], [91, 7, 3], [86, -13, 1], [78, -31, -4]];
const BONES: P3[] = [[44, 26, 19], [49, 30, 20], [46, 28, 20], [36, 21, 18]];
const THICK = [8.9, 9.2, 8.8, 7.7];

export interface Chain {
  p: P3[];
  r: number[];
}
/** A finger as balls along its bones, from its joints. */
function flesh(j: P3[], r: number): Chain {
  const p: P3[] = [];
  const rr: number[] = [];
  const R = [r * 1.12, r * 1.04, r * 0.94, r * 0.8];
  for (let i = 0; i < 3; i++) {
    const n = i ? 3 : 4;
    for (let k = 0; k < n; k++) {
      p.push(mid(j[i], j[i + 1], k / n));
      rr.push(lerp(R[i], R[i + 1], k / n) * (k ? 0.965 : 1));
    }
  }
  p.push(j[3]);
  rr.push(R[3]);
  return { p, r: rr };
}
/** The joints of a finger bent by three angles (degrees), spread sideways by a fourth. */
function bent(h: HandFrame, f: number, a: P3, spread = 0): P3[] {
  const out: P3[] = [inHand(h, ...KNUCKLE[f])];
  let d = turn(h.a, h.n, (dot(cross(h.n, h.a), h.s) > 0 ? 1 : -1) * spread * RAD);
  const axis = unit(cross(d, mul(h.n, -1)));
  a.forEach((deg, i) => {
    d = turn(d, axis, deg * RAD);
    out.push(add(out[i], d, BONES[f][i]));
  });
  return out;
}
/** Three bones from one point to another: bent as much as the distance asks for, the joints standing out to one side. k: how the last joint follows. */
function threeBones(m: P3, [l1, l2, l3]: P3, to: P3, outwards: P3, k = 0.62): P3[] {
  const d = sub(to, m);
  const want = Math.min(len(d), l1 + l2 + l3 - 1);
  const e = unit(d);
  const out = unit(sub(outwards, mul(e, dot(outwards, e))));
  const at = (q: number): [number, number][] => {
    const o: [number, number][] = [[0, 0]];
    let a = 0;
    [l1, l2, l3].forEach((l, i) => {
      a -= i === 1 ? q : i === 2 ? q * k : 0;
      o.push([o[i][0] + Math.cos(a) * l, o[i][1] + Math.sin(a) * l]);
    });
    return o;
  };
  let lo = 0;
  let hi = 2.3;
  for (let i = 0; i < 22; i++) {
    const q = (lo + hi) / 2;
    const [x, y] = at(q)[3];
    if (Math.hypot(x, y) > want) lo = q;
    else hi = q;
  }
  const o = at(lo);
  const th = Math.atan2(o[3][1], o[3][0]);
  return o.map(([x, y]) => add(add(m, e, x * Math.cos(th) + y * Math.sin(th)), out, -x * Math.sin(th) + y * Math.cos(th)));
}
/** The joints of a finger whose tip has to be at a place. */
const reach = (h: HandFrame, f: number, to: P3): P3[] => threeBones(inHand(h, ...KNUCKLE[f]), BONES[f], to, add(h.n, h.a, 0.35));

/** Half the breadth of the body at a place along it; 0 beyond its ends. */
export function halfAt(u: number): number {
  for (let i = 0; i + 1 < OUTLINE.length; i++) {
    const [a, x] = OUTLINE[i];
    const [b, y] = OUTLINE[i + 1];
    if (u >= a && u <= b) return lerp(x, y, (u - a) / (b - a));
  }
  return 0;
}
/** Millimetres from the top of the guitar to the middle of an arm that lies in front of it (Infinity beside the body). */
export function clearance(g: Frame, a: P3, b: P3, from = 0, to = 1): number {
  let best = Infinity;
  for (let i = 0; i <= 12; i++) {
    const d = sub(mid(a, b, lerp(from, to, i / 12)), g.o);
    if (Math.abs(dot(d, g.v)) < halfAt(dot(d, g.u))) best = Math.min(best, dot(d, g.w));
  }
  return best;
}
/** The strumming elbow: as low as it can hang while the forearm lies on the edge of the body and neither arm runs through it. */
export function restingElbow(g: Frame, wrist: P3, gap = 40): P3 {
  const S = SHOULDER.right;
  const e = unit(sub(wrist, S));
  const out = unit(sub([-1, 0, 0.15], mul(e, dot([-1, 0, 0.15], e))));
  let elbow: P3 = S;
  let best = -Infinity;
  for (let q = -110; q <= 110; q += 2) {
    const x = joint(S, wrist, UPPER, FORE, add(S, turn(out, e, q * RAD), 300));
    // free of the body first; among the free ones the lowest
    const free = Math.min(clearance(g, x, wrist, 0, 0.9) - gap, clearance(g, S, x, 0.6, 1) - gap - 6, 0);
    const worth = free * 100 - x[1];
    if (worth > best) {
      best = worth;
      elbow = x;
    }
  }
  return elbow;
}

export interface Hand {
  frame: HandFrame;
  fingers: Chain[];
  joints: P3[][];
  thumb: Chain;
  /** the joints of the thumb */
  tj: P3[];
  palm: Chain[];
}
const mixP = (a: P3[], b: P3[], t: number): P3[] => a.map((p, i) => mid(p, b[i], t));
const THUMB: P3 = [46, 33, 25];
const ROOT: P3 = [20, 17, -9];
/** The joints of the thumb from the directions of its three bones in the hand (along, to the thumb's side, to the back). */
function thumbBy(h: HandFrame, d: P3[]): P3[] {
  const t: P3[] = [inHand(h, ...ROOT)];
  THUMB.forEach((l, i) => t.push(add(t[i], unit(add(add(mul(h.a, d[i][0]), h.s, d[i][1]), h.n, d[i][2])), l)));
  return t;
}
function makeHand(frame: HandFrame, joints: P3[][], t: P3[]): Hand {
  const wrist = (s: number): P3 => inHand(frame, 0, s, 0);
  const palm: Chain[] = KNUCKLE.map((k, f) => ({ p: [wrist([12, 4, -5, -13][f]), inHand(frame, k[0] * 0.5, lerp([12, 4, -5, -13][f], k[1], 0.62), k[2] - 2), inHand(frame, ...k)], r: [17, 16.5, [11.6, 12, 11.6, 10.4][f]] }));
  palm.push({ p: [wrist(8), t[0], mid(t[0], t[1], 0.55), t[1]], r: [17, 18, 15, 12] });
  return {
    frame,
    joints,
    fingers: joints.map((j, f) => flesh(j, THICK[f])),
    thumb: { p: [mid(t[0], t[1], 0.45), mid(t[0], t[1], 0.75), t[1], mid(t[1], t[2]), t[2], mid(t[2], t[3], 0.5), t[3]], r: [15.4, 14, 12.6, 10.8, 11, 10.4, 8.6] },
    tj: t,
    palm,
  };
}

/* ------------------------------------------------------------------ the player */
export interface Pose {
  /** how far the neck rises above level, in degrees */
  neck: number;
  /** 0: the guitar on the right thigh, 1: on the left one */
  leg?: number;
  /** 1: the fretting hand holds a chord, 0: it has let go and hangs beside the neck */
  fret?: number;
  /** 0: the strumming forearm lies on the body, 1: it is lifted off */
  lift?: number;
}
export interface Arm {
  shoulder: P3;
  elbow: P3;
  wrist: P3;
  hand: Hand;
}
export interface Player {
  g: Frame;
  left: Arm;
  right: Arm;
  /** how far the fretting wrist is bent, in degrees */
  bend: number;
}

/** C, as the hand would hold it: finger, string, fret. */
const SHAPE: [number, number, number][] = [[0, 4, 1], [1, 2, 2], [2, 1, 3]];
/** Where the fretting hand is on the neck: in the guitar's own directions, so that it rides along when the neck rises. */
const FRET_WRIST: P3 = [544, -88, -58];
const FRET_ALONG: P3 = [0.42, 0.6, 0.68];
const FRET_BACK: P3 = [-0.1, -0.66, 0.74];

export function player(p: Pose): Player {
  const { neck, leg = 0, fret = 1, lift = 0 } = p;
  const g = guitarFrame(neck, leg);
  // the fretting hand on the neck
  const on = handFrame(local(g, ...FRET_WRIST), along(g, FRET_ALONG), along(g, FRET_BACK), true);
  const S = SHOULDER.left;
  const hang: P3 = [S[0] + 60, S[1] - 400, S[2] - 60]; // the elbow hangs, a little away from the body
  let wrist = on.o;
  let frame = on;
  let elbow = joint(S, wrist, UPPER, FORE, hang);
  // the little finger is free: lifted over the fourth fret beside the others, so that all four are seen
  const held = [0, 1, 2, 3].map((f) => {
    const x = SHAPE.find((q) => q[0] === f);
    const u = x ? fretAt(x[2]) + 7 : fretAt(4) + 12;
    return reach(on, f, x ? local(g, u, stringV(x[1], u), 6 + THICK[f] * 0.7) : local(g, u, 12, 24));
  });
  let joints = held;
  let thumb: P3[] = [[0.5, 0.55, -0.66], [0.8, 0.25, -0.35], [0.9, 0.1, 0.1]];
  if (fret < 1) {
    // it opens, comes out from under the neck and sinks to the player's side, where the arm hangs loose
    const k = 1 - fret;
    const open = clamp(k / 0.35);
    const go = clamp((k - 0.2) / 0.8);
    const g2 = go * go * (3 - 2 * go);
    const under = add(on.o, [30, -90, -10]);
    const side: P3 = [382, 128, 40];
    wrist = mid(mid(on.o, under, g2), mid(under, side, g2), g2);
    elbow = joint(S, wrist, UPPER, FORE, hang);
    frame = handFrame(wrist, mid(on.a, [0.16, -0.96, 0.2], g2), mid(on.n, [0.86, 0.2, 0.44], g2), true);
    const loose = [0, 1, 2, 3].map((f) => bent(frame, f, [lerp(26, 16, go) + f * 2, 30 + f * 4, 16], 6 - f * 5));
    const riding = held.map((j) => j.map((q) => add(q, sub(wrist, on.o))));
    joints = held.map((_, f) => mixP(riding[f], loose[f], open * open * (3 - 2 * open)));
    thumb = thumb.map((d, i) => mid(d, ([[0.62, 0.72, -0.3], [0.85, 0.5, -0.1], [0.9, 0.42, 0]] as P3[])[i], open));
  }
  const left: Arm = { shoulder: S, elbow, wrist, hand: makeHand(frame, joints, thumbBy(frame, thumb)) };

  // the strumming hand: the forearm lies on the edge of the body, the hand hangs near the sound hole
  const R = SHOULDER.right;
  const rw = add(local(g, 74, 84, 52), [0, lift * 70, lift * 70]);
  const re = restingElbow(g, rw, 40 + 80 * lift);
  const right: Arm = { shoulder: R, elbow: re, wrist: rw, hand: strummingHand(g, re, rw, 0).hand };
  return { g, left, right, bend: between(sub(wrist, elbow), frame.a) };
}

/* ------------------------------------------------------------------ the strumming hand */
/** Where the tip of the pick is in the hand: a little out from between thumb and index finger, towards the strings. */
export interface Strummer {
  hand: Hand;
  /** the pick: the middle of its grip and its tip */
  grip: P3;
  tip: P3;
}
/** The hand at the end of the forearm, holding a pick; lag: degrees by which it trails behind the forearm. */
export function strummingHand(g: Frame, elbow: P3, wrist: P3, lag: number, fist = 1, lies = 1): Strummer {
  const fore = unit(sub(wrist, elbow));
  // the hand carries the forearm on, a little down towards the strings
  const a = unit(add(add(mul(fore, 0.8), g.v, -0.34), g.w, -0.12));
  const h = handFrame(wrist, turn(a, g.w, lag * RAD), turn(add(add(mul(g.w, 0.86), g.v, 0.3), g.u, -0.2), g.w, lag * RAD), false);
  const open: P3[] = [[16, 24, 12], [22, 28, 16], [26, 32, 18], [28, 32, 18]];
  const shut: P3[] = [[46, 68, 38], [50, 58, 34], [50, 54, 32], [46, 50, 28]];
  const joints = shut.map((c, f) => bent(h, f, [0, 1, 2].map((i) => lerp(open[f][i], c[i], fist)) as P3, [4, 0, -4, -9][f]));
  // the thumb lies on the side of the index finger's last bone
  const on = add(add(mid(joints[0][2], joints[0][3], 0.55), h.s, 12.5), h.n, 5);
  const down = threeBones(inHand(h, ...ROOT), THUMB, add(on, h.a, -4), add(mul(h.s, 0.8), h.n, 0.9), 0.5);
  const t = lies < 1 ? mixP(thumbBy(h, [[0.3, 0.9, 0.12], [0.28, 0.95, 0.1], [0.42, 0.9, 0.1]]), down, lies) : down;
  const grip = add(mid(joints[0][2], joints[0][3], 0.75), h.s, 7);
  // it points at the strings, at right angles to the thumb
  const tip = add(grip, unit(add(add(mul(g.w, -0.72), g.u, 0.42), g.v, -0.32)), 24);
  return { hand: makeHand(h, joints, t), grip, tip };
}

/** One swing of the hand through the strings: when (in slots of the bar), which way, and whether it touches them. */
export interface Pass {
  at: number;
  dir: 'D' | 'U';
  sounds: boolean;
}
/**
 * The swings behind a strumming pattern. The hand goes down and up without a break; where the pattern is silent it goes past
 * the strings in the air. Between two strokes down there has to be at least one way back up, however short the time is.
 */
export function passes(slots: readonly string[]): Pass[] {
  const n = slots.length;
  const hits = slots.map((c, i) => ({ c, i })).filter((x) => x.c === 'D' || x.c === 'U');
  const out: Pass[] = [];
  hits.forEach(({ c, i }, k) => {
    const dir = c as 'D' | 'U';
    out.push({ at: i, dir, sounds: true });
    const next = hits[(k + 1) % hits.length];
    const gap = (next.i - i + n - 1) % n; // silent slots between the two
    const odd = next.c === c;
    let air = gap;
    if (air % 2 !== (odd ? 1 : 0)) air += air ? -1 : 1;
    for (let j = 1; j <= air; j++) out.push({ at: i + (j * (gap + 1)) / (air + 1), dir: (j % 2 === 1) === (dir === 'D') ? 'U' : 'D', sounds: false });
  });
  return out.sort((a, b) => a.at - b.at);
}

/** How far the pick swings beyond the middle of the strings, and how deep and how high it goes, in millimetres. */
export const SWING = 48;
export const STRING_W = 11.8;
const IN = STRING_W - 3;
const CLEAR = STRING_W + 10;
const PAST = STRING_W + 34;
/** Where the tip of the pick is at a moment of the bar (in slots): v across the strings, w above the top of the guitar. */
export function swing(list: Pass[], x: number, n: number): { v: number; w: number; pass: Pass; near: number } {
  const all = [...list.map((p) => ({ ...p, at: p.at - n })), ...list, ...list.map((p) => ({ ...p, at: p.at + n }))];
  let i = 0;
  while (i + 2 < all.length && all[i + 1].at <= x) i++;
  const [a, b] = [all[i], all[i + 1]];
  const q = clamp((x - a.at) / (b.at - a.at));
  const v = (a.dir === 'D' ? -1 : 1) * SWING * Math.sin(Math.PI * q);
  const soft = (from: number, to: number): number => { const t = clamp((q - from) / (to - from)); return t * t * (3 - 2 * t); };
  // a stroke up leaves the strings again after the thin ones
  const ha = a.sounds ? IN : PAST;
  const hb = b.sounds ? IN : PAST;
  const top = Math.max(CLEAR, Math.min(PAST, (ha + hb) / 2 + 6));
  const leave = a.sounds && a.dir === 'U' ? soft(0.038, 0.092) : soft(0.185, 0.42);
  const w = lerp(ha, top, leave) + (hb - top) * soft(0.6, 0.83);
  const pass = q < 0.5 ? a : b;
  return { v, w, pass, near: Math.abs(x - pass.at) };
}
/** The strings a swing touches, from the first to the last (0 = low E). */
export const touched = (p: Pass): number[] => (!p.sounds ? [] : p.dir === 'D' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2]);
/** Where along the strings the pick goes through them. */
export const PLUCK = 118;
/** When, in slots after the middle of the swing, the pick meets a string. gap: slots between this swing and its neighbour. */
export const meets = (p: Pass, s: number, gap: number): number => ((p.dir === 'D' ? -1 : 1) * Math.asin(stringV(s, PLUCK) / SWING) * gap) / Math.PI;

const GIVE = 0.45;
/** The strumming arm with the tip of its pick at a place: the forearm swings about the elbow, the wrist follows. */
export function strumArm(g: Frame, rest: { elbow: P3; wrist: P3 }, v: number, w: number, lag: number): { arm: Arm; strum: Strummer } {
  const { elbow, wrist } = rest;
  const make = (a: number, up: number): { s: Strummer; wr: P3 } => {
    const wr = add(elbow, unit(add(turn(sub(wrist, elbow), g.w, a), g.w, up)), FORE);
    // the wrist gives way: the hand keeps its direction while the forearm turns
    return { s: strummingHand(g, elbow, wr, lag - (a / RAD) * GIVE), wr };
  };
  const tipAt = (s: Strummer, d: P3): number => dot(sub(s.tip, g.o), d);
  let a = 0;
  let up = 0;
  // the tip is where it should be: two turns of the elbow, found step by step
  for (let i = 0; i < 9; i++) {
    const { s } = make(a, up);
    const [dv, dw] = [v - tipAt(s, g.v), w - tipAt(s, g.w)];
    const t = make(a + 0.01, up).s;
    const z = make(a, up + 1).s;
    const m = [(tipAt(t, g.v) - tipAt(s, g.v)) / 0.01, tipAt(z, g.v) - tipAt(s, g.v), (tipAt(t, g.w) - tipAt(s, g.w)) / 0.01, tipAt(z, g.w) - tipAt(s, g.w)];
    const det = m[0] * m[3] - m[1] * m[2] || 1;
    a += (dv * m[3] - dw * m[1]) / det;
    up += (dw * m[0] - dv * m[2]) / det;
    if (Math.abs(dv) + Math.abs(dw) < 0.02) break;
  }
  const { s, wr } = make(a, up);
  return { arm: { shoulder: SHOULDER.right, elbow, wrist: wr, hand: s.hand }, strum: s };
}

/* ------------------------------------------------------------------ the thumb, at the neck cut through near the first fret */
/** A guitar that lies along the axes: for the cut through its neck. */
export const STRAIGHT: Frame = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] };
/** The top of the fingerboard, of the fret wires and the middle of the strings above the top of the guitar; the back of the neck lies at -16. */
export const BOARD_W = 6;
export const NUT_HALF = 22.5;
/** The back of the neck from its edge at the thin strings (0) round to its edge at the thick ones (1), then up over the fingerboard's edge (to 1.4). */
export function neckBack(q: number): { v: number; w: number; nv: number; nw: number } {
  const at = (x: number): [number, number] => {
    if (x > 1) return [NUT_HALF - 5 * clamp((x - 1.25) / 0.15), clamp((x - 1) / 0.25) * (BOARD_W + 4)];
    const a = Math.PI * (1 - x);
    return [NUT_HALF * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.86, -16 * Math.sin(a) ** 0.8];
  };
  const [v, w] = at(q);
  const [v1, w1] = at(q - 0.03);
  const [v2, w2] = at(q + 0.03);
  const l = Math.hypot(v2 - v1, w2 - w1) || 1;
  return { v, w, nv: (w2 - w1) / l, nw: -(v2 - v1) / l };
}
/** Where the thumb touches: behind the neck, lower for a barre, over the edge. */
export const THUMB_AT = { behind: 0.56, barre: 0.34, over: 1.27 };
export interface Grip {
  hand: Hand;
  elbow: P3;
  /** the spot where the thumb touches the neck */
  touch: P3;
}
/** The fretting hand at the first frets. barre: 0 an open chord, 1 the index finger lies across all strings; over: the thumb comes round the edge. */
export function grip(barre: number, over: number): Grip {
  const way = (a: P3, b: P3, c: P3): P3 => mid(mid(a, b, barre), c, over);
  const wrist = way([548, -96, -50], [556, -125.2, -32], [546, -54, -61]);
  const h = handFrame(wrist, way([0.4, 0.68, 0.6], [0.32, 0.78, 0.56], [0.42, 0.46, 0.78]), way([-0.1, -0.62, 0.77], [-0.1, -0.6, 0.79], [-0.1, -0.76, 0.64]), true);
  const lift = 12 * Math.sin(Math.PI * barre);
  const tip = (f: number, a: [number, number, number], b: [number, number, number]): P3 => {
    const [s, u, w] = [0, 1, 2].map((i) => lerp(a[i], b[i], barre));
    return [u, stringV(s, u), BOARD_W + THICK[f] * 0.72 + w + lift];
  };
  const f1 = fretAt(1) + 8;
  const f2 = fretAt(2) + 8;
  const f3 = fretAt(3) + 8;
  const joints = [
    reach(h, 0, tip(0, [3, f1, 0], [-0.55, f1 - 2, 1.5])),
    reach(h, 1, tip(1, [1, f2, 0], [3, f2, 0])),
    reach(h, 2, tip(2, [2, f2 - 9, 0], [1, f3, 0])),
    reach(h, 3, tip(3, [4.6, f3, 24], [2, f3 - 8, 0])),
  ];
  const q = lerp(lerp(THUMB_AT.behind, THUMB_AT.barre, barre), THUMB_AT.over, over);
  const b = neckBack(q);
  const rad = 8.2;
  const u = lerp(592, 584, over);
  const touch: P3 = [u, b.v, b.w];
  const end: P3 = [u, b.v + b.nv * rad, b.w + b.nw * rad];
  const t = threeBones(inHand(h, ...ROOT), THUMB, end, [0.2, lerp(0.1, 0.5, over), -1], lerp(0.55, 1.7, over));
  const dir = unit([-0.44, -0.64, -0.63]);
  return { hand: makeHand(h, joints, t), elbow: add(wrist, dir, FORE), touch };
}

/* ------------------------------------------------------------------ holding the pick */
/** The strumming hand where it hangs when it plays, seen closer. fist: how far it has closed; lies: how far the thumb has come down on the pick. */
export function pickHand(fist: number, lies: number): Strummer & { elbow: P3 } {
  const elbow: P3 = [-137, 206, 70];
  const wrist = add(elbow, unit([190, -145, 26]), FORE);
  return { ...strummingHand(STRAIGHT, elbow, wrist, 0, fist, lies), elbow };
}
