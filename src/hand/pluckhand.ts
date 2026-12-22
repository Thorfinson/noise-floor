/**
 * The plucking hand as numbers: how it stands at the strings, with a pick or with bare fingers. Nothing is drawn here.
 *
 * The bones are the ones of the hand at the piano (piano/skeleton.ts) and so is the skin over them: a hand is a hand.
 * Only what holds it in place is new. A hand is given by where its wrist is and how it is turned; every finger either
 * by the place its tip has to reach or by how far its joints are bent. The bones never change their length, and what
 * a joint can do is checked by strains(), which the test runs over every clip.
 *
 * The world is the guitar's own (bodymodel.ts, a guitar that lies along the axes), in millimetres: u along the strings
 * from the saddle to the nut, v across them towards the thick ones, w out of the top.
 */
import { bonesOf, clamp, DEG, HAND, LIMIT, V, type Frame, type Turn, type Vec } from './piano/skeleton';
import { SCALE, stringV, STRING_W } from './bodymodel';

export { V };
export type { Vec };

/* ------------------------------------------------------------------ a hand from its parts */
/** How one finger is bent: the way it points and the way its back faces, in the hand's frame, and its joints in degrees. */
export interface Bend {
  u: Vec;
  n: Vec;
  knuckle: number;
  middle: number;
  end: number;
  /** millimetres it falls short of where it was sent */
  miss: number;
}
export interface Posed {
  R: Turn;
  /** the wrist */
  o: Vec;
  elbow: Vec;
  /** thumb to little finger */
  bends: Bend[];
  /** in the world: forearm, hand, then three for each finger from the thumb on */
  bones: Frame[];
  /** the middles of the fingertips */
  tips: Vec[];
}
/** The hand's directions: y towards the fingers, z out of its back, x towards the little finger. */
export const turnOf = (y: Vec, z: Vec): Turn => {
  const Y = V.norm(y);
  const Z = V.norm(V.sub(z, V.mul(Y, V.dot(z, Y))));
  return { x: V.cross(Y, Z), y: Y, z: Z };
};
export const way = (R: Turn, p: Vec): Vec => V.add(V.add(V.mul(R.x, p[0]), V.mul(R.y, p[1])), V.mul(R.z, p[2]));
export const inHand = (R: Turn, o: Vec, p: Vec): Vec => {
  const d = V.sub(p, o);
  return [V.dot(d, R.x), V.dot(d, R.y), V.dot(d, R.z)];
};
const rollOf = (f: number): Vec => [Math.sin(HAND.roll[f] * DEG), 0, Math.cos(HAND.roll[f] * DEG)];
/** A finger whose tip has to be at a place in the hand's frame. end: how the last joint follows the middle one. */
export function reachTo(f: number, target: Vec, n0: Vec = f ? rollOf(f) : HAND.thumbUp, end: (bend: number) => number = f ? (p) => 3 + p * 0.3 : (p) => p * 0.6 + 6): Bend {
  const [L1, L2, whole] = HAND.len[f];
  const L3 = whole - HAND.tipR[f];
  const v = V.sub(target, HAND.base[f]);
  const n = V.norm(n0);
  const vn = V.dot(v, n);
  const flat = V.sub(v, V.mul(n, vn));
  const D = V.len(v);
  const at = (p: number): { e: number; x: number; y: number } => {
    const e = end(p);
    return { e, x: L1 + L2 * Math.cos(p * DEG) + L3 * Math.cos((p + e) * DEG), y: -(L2 * Math.sin(p * DEG) + L3 * Math.sin((p + e) * DEG)) };
  };
  let lo = f ? 0 : -4;
  let hi = f ? 100 : 60;
  const [a, b] = [at(lo), at(hi)];
  const miss = Math.max(0, D - Math.hypot(a.x, a.y)) + Math.max(0, Math.hypot(b.x, b.y) - D);
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    const q = at(m);
    if (Math.hypot(q.x, q.y) > D) lo = m;
    else hi = m;
  }
  const p = (lo + hi) / 2;
  const q = at(p);
  return { u: V.norm(flat), n, knuckle: (Math.atan2(q.y, q.x) - Math.atan2(vn, V.len(flat))) / DEG, middle: p, end: q.e, miss };
}
/** A finger bent by so much at each joint and pointing so many degrees to the little finger's side. */
export function bendBy(f: number, spread: number, knuckle: number, middle: number, end: number): Bend {
  const u: Vec = [Math.sin(spread * DEG), Math.cos(spread * DEG), 0];
  const n = rollOf(f);
  return { u, n: V.norm(V.sub(n, V.mul(u, V.dot(n, u)))), knuckle, middle, end, miss: 0 };
}
/** Between two ways of bending a finger, joint by joint: so it moves in an arc, as fingers do. */
export function between(a: Bend, b: Bend, t: number): Bend {
  const m = (x: number, y: number): number => x + (y - x) * t;
  const u = V.norm(V.lerp(a.u, b.u, t));
  const n = V.lerp(a.n, b.n, t);
  return { u, n: V.norm(V.sub(n, V.mul(u, V.dot(n, u)))), knuckle: m(a.knuckle, b.knuckle), middle: m(a.middle, b.middle), end: m(a.end, b.end), miss: 0 };
}
export function posed(R: Turn, o: Vec, elbow: Vec, bends: Bend[]): Posed {
  const y = V.norm(V.sub(o, elbow));
  const x = V.norm(V.cross(y, R.z));
  const bones: Frame[] = [{ o, x, y, z: V.cross(x, y) }, { o, ...R }];
  const tips: Vec[] = [];
  bends.forEach((b, f) => {
    for (const q of bonesOf({ f, ...b })) bones.push({ o: V.add(o, way(R, q.o)), x: way(R, q.x), y: way(R, q.y), z: way(R, q.z) });
    const last = bones[bones.length - 1];
    tips.push(V.add(last.o, V.mul(last.y, HAND.len[f][2] - HAND.tipR[f])));
  });
  return { R, o, elbow, bends, bones, tips };
}
const over = (v: number, [a, b]: [number, number]): number => (v < a ? a - v : v > b ? v - b : 0);
/** Every way in which a pose asks more of a hand than a hand can do. */
export function strains(P: Posed): string[] {
  const o: string[] = [];
  const chk = (v: number, lim: [number, number], what: string): void => void (over(v, lim) > 1 && o.push(`${what} ${v.toFixed(0)} outside ${lim.join('..')}`));
  P.bends.forEach((b, f) => {
    if (b.miss > 1) o.push(`finger ${f + 1} falls ${b.miss.toFixed(1)} mm short`);
    chk(b.middle, f ? LIMIT.middle : LIMIT.thumbKnuckle, `finger ${f + 1} middle joint`);
    chk(b.end, f ? LIMIT.end : LIMIT.thumbEnd, `finger ${f + 1} end joint`);
    if (f) chk(b.knuckle, [-32, 80], `finger ${f + 1} knuckle`);
    if (f) chk(Math.atan2(b.u[0], b.u[1]) / DEG, LIMIT.spread[f], `finger ${f + 1} spread`);
  });
  const arm = V.norm(V.sub(P.o, P.elbow));
  chk(Math.atan2(V.dot(arm, P.R.x), V.dot(arm, P.R.y)) / DEG, LIMIT.wristSide, 'wrist sideways');
  chk(Math.asin(clamp(-V.dot(arm, P.R.z), -1, 1)) / DEG, [-45, 45], 'wrist up or down');
  return o;
}

/* ------------------------------------------------------------------ turning the hand */
export const turnBy = (v: Vec, k: Vec, a: number): Vec => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return V.add(V.add(V.mul(v, c), V.mul(V.cross(k, v), s)), V.mul(k, V.dot(k, v) * (1 - c)));
};
const spun = (R: Turn, k: Vec, a: number): Turn => ({ x: turnBy(R.x, k, a), y: turnBy(R.y, k, a), z: turnBy(R.z, k, a) });

/* ------------------------------------------------------------------ with a pick */
/** The pick: the middle of where it is held, its tip, and the direction of its breadth. */
export interface Pick {
  grip: Vec;
  tip: Vec;
  wide: Vec;
  /** how much of it can be seen, from the tip on, in millimetres: further back it is inside the closed hand */
  seen?: number;
}
export interface Picking extends Posed {
  pick: Pick;
  hold: Hold;
}
/** The height of the strings above the top, near where they are plucked. */
export const HEIGHT = STRING_W;
export const FORE = 252;
/** Where along the strings the hand plucks. */
export const AT = 112;

/** How a hand holds its pick: all fingers, and the pick in the hand's frame. */
export interface Hold {
  bends: Bend[];
  pick: Pick;
}
/** A loose fist, the pick on the side of the index finger, the thumb on it. index: how that finger is bent; points: where the pick points; rest: the other fingers. */
function holding(index: Bend, points: Vec, rest: Bend[], seen?: number): Hold {
  const I: Turn = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const tip = posed(I, [0, 0, 0], [0, -FORE, 0], [bendBy(0, 0, 0, 0, 0), index]).tips[1];
  const grip = V.add(tip, [-8.6, -3, 0]);
  return {
    bends: [reachTo(0, V.add(grip, [-9, -5, 5]), [-1, -0.1, 0.35], (q) => q * 0.5 + 4), index, ...rest],
    pick: { grip, tip: V.add(grip, V.mul(V.norm(points), 19)), wide: [0, 1, 0], seen },
  };
}
const LOOSE = holding(bendBy(1, -5, 31, 53, 25), [0.05, 0.35, -1], [bendBy(2, 0, 40, 62, 28), bendBy(3, 8, 45, 62, 28), bendBy(4, 17, 46, 58, 26)]);
/** the same hand, a little more closed and flatter, so that its edge can lie on the strings */
const LOW = holding(bendBy(1, -6, 22, 75, 34), [0, 1, -1], [bendBy(2, 0, 18, 88, 40), bendBy(3, 7, 14, 90, 40), bendBy(4, 14, 8, 88, 38)], 17);
export interface Stand {
  y: Vec;
  z: Vec;
  /** from the wrist to the elbow */
  arm: Vec;
  hold: Hold;
}
/** How the hand stands when it plays with a pick over the sound hole. */
export const PICKING: Stand = { y: [0.72, -0.64, -0.2], z: [0.1, 0.3, 0.92], arm: [-0.84, 0.53, 0.1], hold: LOOSE };
/** The edge of the hand on the strings at the bridge; up: 1 the wrist has lifted it off, 0 it lies there. */
const MUTING = (up: number): Stand => ({ y: [0.86, -0.43, 0.25 - 0.21 * up], z: [-0.33 + 0.16 * up, -0.15 + 0.1 * up, 0.92], arm: [-0.8, 0.59, 0.05], hold: LOW });
function withPick(R: Turn, o: Vec, elbow: Vec, hold: Hold): Picking {
  const P = posed(R, o, elbow, hold.bends);
  const at = (p: Vec): Vec => V.add(o, way(R, p));
  return { ...P, hold, pick: { ...hold.pick, grip: at(hold.pick.grip), tip: at(hold.pick.tip), wide: way(R, hold.pick.wide) } };
}
/** The hand with the tip of its pick at a place. */
export function pickHand(tip: Vec, s: Stand = PICKING): Picking {
  const R = turnOf(s.y, s.z);
  const o = V.sub(tip, way(R, s.hold.pick.tip));
  return withPick(R, o, V.add(o, V.mul(V.norm(s.arm), FORE)), s.hold);
}
/** The same hand getting there: shut 0 is open and 1 a loose fist, thumb 1 lies on the pick; lies 0 the pick is still on its way. */
export function takingPick(shut: number, thumb: number, lies: number): Picking {
  const open = [bendBy(1, -9, 4, 16, 8), bendBy(2, -1, 6, 20, 10), bendBy(3, 7, 9, 22, 10), bendBy(4, 17, 10, 20, 10)];
  const up = reachTo(0, [-66, 104, -16], [-0.9, -0.1, 0.45], (q) => q * 0.4);
  const { bends, pick } = LOOSE;
  const far = V.mul([-34, 30, 26], 1 - lies);
  const hold: Hold = { bends: [between(up, bends[0], thumb), ...open.map((b, i) => between(b, bends[i + 1], shut))], pick: { ...pick, grip: V.add(pick.grip, far), tip: V.add(pick.tip, far) } };
  const P = pickHand([AT, 0, HEIGHT]);
  return withPick(P.R, P.o, P.elbow, hold);
}
/** The hand whose edge can lie on the strings at the bridge while the pick plays. */
export const muting = (tip: Vec, up: number): Picking => pickHand(tip, MUTING(up));
/**
 * The hand moved so that the tip of its pick is somewhere else across the strings and above the top. The elbow stays;
 * share: how much of the turn the forearm makes, the rest comes from the wrist. Along the strings the tip follows its arc.
 */
export function moved(from: Picking, v: number, w: number, share = 0.2): Picking {
  const fore = V.sub(from.o, from.elbow);
  const up = V.norm(V.cross(V.norm(fore), [0, 0, 1]));
  const make = (a: number, b: number): Picking => {
    const arm = turnBy(turnBy(fore, up, b * share), [0, 0, 1], a * share);
    const R = spun(spun(from.R, up, b), [0, 0, 1], a);
    return withPick(R, V.add(from.elbow, arm), from.elbow, from.hold);
  };
  let a = 0;
  let b = 0;
  let P = from;
  for (let i = 0; i < 12; i++) {
    P = make(a, b);
    const [dv, dw] = [v - P.pick.tip[1], w - P.pick.tip[2]];
    if (Math.abs(dv) + Math.abs(dw) < 0.01) break;
    const [A, B] = [make(a + 1e-3, b).pick.tip, make(a, b + 1e-3).pick.tip];
    const m = [A[1] - P.pick.tip[1], B[1] - P.pick.tip[1], A[2] - P.pick.tip[2], B[2] - P.pick.tip[2]].map((x) => x / 1e-3);
    const det = m[0] * m[3] - m[1] * m[2] || 1;
    a += clamp((dv * m[3] - dw * m[1]) / det, -0.3, 0.3);
    b += clamp((dw * m[0] - dv * m[2]) / det, -0.3, 0.3);
  }
  return P;
}

/* ------------------------------------------------------------------ with bare fingers */
/** Where each finger touches its string: thumb, index, middle, ring. */
export const TOUCH = [152, 128, 114, 99];
/** The strings of index, middle and ring finger. The thumb has the three thick ones. */
export const OWN = [0, 3, 4, 5];
/** The index finger's knuckle, from which the whole hand hangs. */
const PLUCKING = { y: [0.5, -0.84, -0.1] as Vec, z: [0.1, 0.24, 0.96] as Vec, knuckle: [134, 24, 76] as Vec, arm: [-0.78, 0.62, 0.04] as Vec };
const FINGERS = ((): { R: Turn; o: Vec; elbow: Vec } => {
  const R = turnOf(PLUCKING.y, PLUCKING.z);
  const o = V.sub(PLUCKING.knuckle, way(R, HAND.base[1]));
  return { R, o, elbow: V.add(o, V.mul(V.norm(PLUCKING.arm), FORE)) };
})();
/**
 * One finger at its string s. step: 0 waits just off it, 1 touches it, 2 has pulled through into the hand (the thumb: down
 * and out). back: it has played and opens again, over the string and not through it.
 */
export function fingerAt(f: number, s: number, step: number, back = false): Bend {
  const u = TOUCH[f];
  const v = stringV(s, u);
  const to = (p: Vec): Bend => reachTo(f, inHand(FINGERS.R, FINGERS.o, p));
  if (!f) {
    const [waits, on, through] = [to([u + 6, v + 9, HEIGHT + 8]), to([u, v + HAND.tipR[0] * 0.8, HEIGHT + 1]), to([u - 4, v - 11, HEIGHT + 15])];
    if (back) return between(waits, through, step / 2);
    return step <= 1 ? between(waits, on, step) : between(on, through, step - 1);
  }
  const waits = to([u, v - 11, HEIGHT + 7]);
  const on = to([u, v - HAND.tipR[f] * 0.8, HEIGHT - 1]);
  const more = (knuckle: number, middle: number, end: number): Bend => ({ ...on, knuckle: on.knuckle + knuckle, middle: on.middle + middle, end: on.end + end });
  const through = f === 3 ? more(7, 27, 7) : more(10, 32, 8);
  // off the string and over the next one, then on from the big knuckle into the hand; the way back is higher
  const way: [number, Bend][] = back ? [[0, waits], [1, more(-9, 21, 5)], [2, through]] : [[0, waits], [1, on], [1.45, more(0, 22, 5)], [2, through]];
  const i = Math.max(1, way.findIndex(([x]) => step <= x + 1e-9));
  return between(way[i - 1][1], way[i][1], clamp((step - way[i - 1][0]) / (way[i][0] - way[i - 1][0]), 0, 1));
}
/** The hand that plucks with its fingers; the wrist does not move. */
export const fingerHand = (four: Bend[]): Posed => posed(FINGERS.R, FINGERS.o, FINGERS.elbow, [...four, bendBy(4, 24, 8, 34, 16)]);

/* ------------------------------------------------------------------ the other hand */
// It is a left hand, which in the mirror is a right one: it is posed as a right hand in a world whose first number runs
// the other way (minus u), and painted turned back (pluckview.ts, other).

/**
 * The fretting hand flat across all strings about a place along the neck: it touches them, it does not press. off: 0 it
 * lies there, 1 it has let go and stands clear of the strings, in front of the neck's lower edge.
 */
export function flatHand(u: number, off = 0): Posed {
  const lift = 24 * Math.sin((Math.min(1, off * 1.6) * Math.PI) / 2); // first away from the strings, then down
  const down = 44 * off * off;
  const R = turnOf([0.1, 0.97, 0.17], [-0.05, -0.12, 1]);
  const o = V.sub([-u, -56 - down, 25 + lift], way(R, HAND.base[2]));
  const W = (x: number): number => 13 - 5 * (-x / SCALE);
  const bends = [1, 2, 3, 4].map((f) => {
    const k = V.add(o, way(R, HAND.base[f]));
    const x = k[0] + [0, -5, 1, 7, 13][f];
    const v = [0, 31, 39, 27, -3][f] - down;
    return reachTo(f, inHand(R, o, [x, v, W(x) + HAND.tipR[f] + 0.6 + lift]), undefined, (p) => p * 0.35);
  });
  const thumb = reachTo(0, inHand(R, o, [-u - 8, -22 - down - 12 * Math.sin(Math.PI * off), -24 + lift * off * off]));
  return posed(R, o, V.add(o, V.mul(V.norm([-0.3, -0.88, -0.36]), FORE)), [thumb, ...bends]);
}

/* ------------------------------------------------------------------ strings that are in the way */
/** Where a string is, above the top: it comes down a little towards the nut. */
export const stringAt = (s: number, u: number, dv = 0): Vec => [u, stringV(s, u) + dv, 13 - 5 * (u / SCALE)];
