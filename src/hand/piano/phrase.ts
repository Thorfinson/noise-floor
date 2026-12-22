/**
 * One hand plays a phrase: a list of strokes in time, each with its keys and fingers, becomes a movement of the whole
 * hand. The fingers come from the piece; how the hand gets from one to the next follows from them.
 *
 * Places. As long as the keys to come lie under the fingers, the hand stays where it is: that is what it looks like
 * when somebody plays, and it is what the player is to copy. Only where a finger is asked for a key it cannot have
 * from here does the hand go to a new place, and then all of it goes: the arm carries it, the free fingers travel
 * with it and are over their next keys when it arrives.
 *
 * The way from place to place (see Way): joined, with the old key held until the new one is down, where one hand can
 * have both of them (the thumb passes under, a finger crosses over it, or the hand simply glides on); with a small gap
 * where it cannot. Nothing is decided per piece.
 */
import { whiteStep } from '../../music/theory';
import { movement, type Mark, type Movement, type Played } from './motion';
import { asHand, asList, clamp, ease, grip, HAND, KEY, landOn, lerp, reach, restTip, rotHand, strainAt, STYLES, surface, toLocal, toWorld, V, type Grip, type HandAt, type Note, type Vec } from './skeleton';

/** What one hand strikes at one moment. on: the keys are down; off: they begin to rise, if nothing asks for it sooner. */
export interface Stroke {
  on: number;
  off: number;
  notes: Note[];
  /** a new chord broken into its keys begins here: these are all of them, and the hand takes its place for them at once */
  fresh?: Note[];
}
/**
 * How the hand gets to a stroke. first: it lies there. stays: the next finger, in the same place. again: the same
 * keys once more. hop: the same finger on the key beside it. under, over: the thumb passes under, or a finger crosses
 * over the thumb. glides: on to a new place with the old key still down. swaps: another finger on the same key.
 * leaps: it lets go, moves and lands.
 */
export type Way = 'first' | 'stays' | 'again' | 'hop' | 'under' | 'over' | 'glides' | 'swaps' | 'leaps';
/** Where the hand lies for a while: the strokes from .. to are played from here. */
export interface Place {
  grip: Grip;
  from: number;
  to: number;
  notes: Note[];
}
export interface Phrase extends Movement {
  strokes: Stroke[];
  places: Place[];
  /** which place a stroke is played from */
  placeOf: number[];
  ways: Way[];
  /** when the hand is on its way to the place of this stroke, for the strokes that open a new one */
  moves: ({ from: number; to: number } | null)[];
}

/** White keys between two fingers of a hand that lies still, least and most; and how far it can be pulled open. */
const REACH: Record<string, [number, number, number]> = {
  '12': [0.5, 4, 5], '13': [1, 5, 6], '14': [2, 6, 7], '15': [3, 7, 8], '23': [0.5, 2, 3], '24': [1, 3.5, 4], '25': [2, 5, 6], '34': [0.5, 2, 2], '35': [1, 3, 4], '45': [0.5, 2, 2],
};
const between = (a: Note, b: Note, left: boolean): { w: number; up: boolean; pair: [number, number, number] | null } => {
  // counted from the thumb outwards, so that one table does for both hands
  const w = (whiteStep(b.key) - whiteStep(a.key)) * (left ? -1 : 1), up = b.fg > a.fg;
  return { w: Math.abs(w), up: w > 0, pair: a.fg !== b.fg && up === w > 0 && w !== 0 ? REACH[`${Math.min(a.fg, b.fg)}${Math.max(a.fg, b.fg)}`] : null };
};
/** whether these two can be played from one place */
function together(a: Note, b: Note, left: boolean): boolean {
  if (a.fg === b.fg) return Math.abs(a.key - b.key) <= 1;
  if (a.key === b.key) return false;
  const { w, pair } = between(a, b, left);
  return !!pair && w >= pair[0] && w <= pair[1];
}
/** the way from one single key to the next where they are not played from one place */
function wayTo(a: Note, b: Note, left: boolean): Way {
  if (a.key === b.key) return 'swaps';
  const { w, up, pair } = between(a, b, left);
  if (pair) return w >= pair[0] && w <= pair[2] ? 'glides' : 'leaps';
  if (b.fg === 1 && a.fg > 1 && up && a.fg < 5 && w <= 2.5) return 'under';
  if (a.fg === 1 && b.fg > 1 && !up && b.fg < 5 && w <= 2.5) return 'over';
  return 'leaps';
}
/** white keys: how far the hand glides at most with a key held */
const FAR = 2.6;
/** white keys under one place from which on the hand leans to and fro in it */
const WIDE = 5.5;
/** how much of that it does: to the side, in and out, up, round, tipped, rolled */
const LEAN = [0.85, 0.5, 0.6, 0.85, 0.5, 0.5];
/** and at most so many millimetres to the side */
const ASIDE = 12;
/** white keys: further than this the hand does not go with the thumb under it, it lets go */
const PASS = 4.4;
/** and how much holding both keys may cost it (strainAt) */
const MOST = 14;
const same = (a: Note[], b: Note[]): boolean => a.length === b.length && a.every((n) => b.some((m) => m.key === n.key && m.fg === n.fg));

export interface PlayOptions {
  left?: boolean;
  /** seconds after the last stroke */
  tail?: number;
  /** how high the free fingers wait over the keys, in millimetres */
  lift?: number;
  /** keys the hand is to have in mind in its first place although the phrase does not strike them */
  hold?: Note[];
}

export function phrase(strokes: Stroke[], { left = false, tail = 1, lift = 6, hold }: PlayOptions = {}): Phrase {
  const sx = left ? -1 : 1, n = strokes.length;
  // ── places
  const places: Place[] = [], placeOf: number[] = [], ways: Way[] = [];
  strokes.forEach((s, i) => {
    const cur = places[places.length - 1], was = strokes[i - 1];
    if (!cur) {
      places.push({ grip: null!, from: 0, to: 0, notes: [...(s.fresh ?? s.notes), ...(hold ?? []).filter((h) => !(s.fresh ?? s.notes).some((q) => q.fg === h.fg))] });
      ways.push('first');
    } else {
      const single = s.notes.length === 1 && was.notes.length === 1, a = was.notes[0], b = s.notes[0];
      const all = s.fresh ?? s.notes, fits = all.every((n) => cur.notes.every((q) => (q.key === n.key && q.fg === n.fg) || (single && together(q, n, left))));
      ways.push(same(was.notes, s.notes) ? 'again' : !single ? 'leaps' : fits ? (a.fg === b.fg ? 'hop' : 'stays') : wayTo(a, b, left));
      if (fits) {
        cur.to = i;
        for (const q of all) if (!cur.notes.some((x) => x.key === q.key && x.fg === q.fg)) cur.notes.push(q);
      } else places.push({ grip: null!, from: i, to: i, notes: [...all] });
    }
    placeOf.push(places.length - 1);
  });
  let near: HandAt = NEUTRAL();
  // a place that comes back looks as it did the first time
  places.forEach((p, i) => (near = (p.grip = places.slice(0, i).find((q) => same(q.notes, p.notes))?.grip ?? settle(p.notes, left, near)).hand));
  /**
   * How the hand lies at each stroke. Opened over an octave it does not stand spread out from the first key to the last:
   * it leans towards the keys that are being played, and is on its way to the next ones.
   */
  const lies: HandAt[] = strokes.map((_, i) => {
    const p = places[placeOf[i]], w = p.notes.map((q) => whiteStep(q.key));
    if (p.from === p.to || Math.max(...w) - Math.min(...w) < WIDE) return p.grip.hand;
    const about = [i - 1, i, i + 1].filter((j) => j >= p.from && j <= p.to).flatMap((j) => strokes[j].notes), once = about.filter((q, j) => about.findIndex((x) => x.key === q.key && x.fg === q.fg) === j);
    // less in and out than to the side: the tips stay where they are on their keys
    const own = asList(p.grip.hand), to = asList(settle(once.sort((a, b) => a.fg - b.fg), left, p.grip.hand).hand);
    const far = Math.min(1, ASIDE / (Math.abs(to[0] - own[0]) * LEAN[0] + 1e-9));
    return asHand(own.map((v, q) => lerp(v, to[q], LEAN[q] * (q ? 1 : far))));
  });
  const farOf = (i: number): number => Math.abs(lies[i].o[0] - lies[i - 1].o[0]) / KEY.W;
  /**
   * How far on its way the hand is at the moment at which it holds the old key and has the new one, as a share: where
   * that costs it least. Where even that is too much, it is not joined but a leap: the arm carries the hand, and nobody
   * holds on to a key meanwhile.
   */
  const share = strokes.map((_, i): number => {
    if (!i || !(ways[i] === 'glides' || ways[i] === 'under' || ways[i] === 'over')) return 0;
    const A = asList(lies[i - 1]), B = asList(lies[i]);
    const pair = [i - 1, i].map((j) => ({ n: strokes[j].notes[0], at: landOn(places[placeOf[j]].grip, strokes[j].notes[0], lies[j]) }));
    let u = 0.5, least = Infinity;
    for (let x = 0.2; x <= 0.86; x += 0.06) {
      const c = strainAt(asHand(A.map((v, q) => lerp(v, B[q], x))), pair);
      if (c < least) [u, least] = [x, c];
    }
    if (ways[i] === 'glides' ? farOf(i) > FAR || least > MOST : farOf(i) > PASS) ways[i] = 'leaps';
    return u;
  });

  // ── when each key is let go
  const lasts = strokes.map((s, i) => (i + 1 < n ? strokes[i + 1].on : s.off) - s.on);
  const ramps = strokes.map((_, i) => Math.min(0.15, 0.2 * Math.min(lasts[i], lasts[i - 1] ?? Infinity)));
  const off = strokes.map((s, i) => {
    const next = strokes[i + 1], way = ways[i + 1];
    if (!next) return s.off;
    const d = next.on - s.on, held = (gap: number): number => Math.min(s.off, next.on - gap);
    // a joined note lets go a moment after the new one has reached the bottom; one that is over before that is over
    if (way === 'stays' || way === 'under' || way === 'over' || way === 'glides') return s.off < next.on - 0.02 ? s.off : next.on + (way === 'under' ? 0.015 : Math.min(0.05, 0.08 * d));
    if (way === 'again') return held(Math.min(0.3, 0.42 * d));
    if (way === 'hop' || way === 'swaps') return held(Math.min(0.45, 0.55 * d));
    // time to lift, to get there and to stand over the new keys: what the player is to take as well
    return held(Math.min(0.58 + 0.06 * Math.min(8, farOf(i + 1)), 0.6 * d));
  });

  // ── the hand on its way
  const base = asList(lies[0]);
  const steps: { a: number; wide: number; d: number[]; lift: number }[] = [];
  const moves: Phrase['moves'] = strokes.map(() => null);
  for (let i = 1; i < n; i++) {
    if (lies[i] === lies[i - 1]) continue;
    const way = ways[i], T = strokes[i].on, A = asList(lies[i - 1]), B = asList(lies[i]), d = B.map((v, q) => v - A[q]);
    if (placeOf[i] === placeOf[i - 1]) {
      const wide = 0.9 * lasts[i - 1];
      steps.push({ a: T + 0.05 - wide, wide, d, lift: 0 });
      moves[i] = { from: T + 0.05 - wide, to: T + 0.05 };
      continue;
    }
    if (way === 'leaps' || way === 'swaps') {
      // it lets go, goes at once, and waits over the new keys until it is time
      const free = off[i - 1] + ramps[i - 1] * 0.4, room = T - ramps[i] * 1.1 - free;
      const wide = Math.min(room, 0.45 + 0.075 * farOf(i));
      steps.push({ a: free, wide, d, lift: way === 'leaps' ? 6 + Math.min(12, farOf(i) * 2.2) : 4 });
      moves[i] = { from: free, to: free + wide };
      continue;
    }
    let r = 0.5;
    for (let q = 0; q < 24; q++) r += (share[i] - ease(r)) * 0.5;
    // that moment is the one at which the old key is let go; where a finger crosses, the hand swings over the thumb first,
    // with the thumb as its hinge, and the finger comes down where the hand already is
    const at = way === 'over' ? T - 0.3 * lasts[i - 1] : off[i - 1] + (way === 'under' ? ramps[i - 1] * 0.9 : 0);
    const before = lasts[i - 1] * (way === 'glides' ? 0.75 : way === 'over' ? 0.75 : 1.15), after = lasts[i] * (way === 'glides' ? 0.55 : 0.7) + (T - at), wide = Math.min(before / r, after / (1 - r));
    const a = at - r * wide;
    steps.push({ a, wide, d, lift: way === 'glides' ? 1 : 4 });
    moves[i] = { from: a, to: a + wide };
  }
  const first = strokes[0].on, last = off[n - 1], many = strokes.map((s) => (s.notes.length > 1 ? 1 : 0));
  const hand = (t: number): number[] => {
    const q = base.slice();
    for (const s of steps) {
      const e = ease((t - s.a) / s.wide);
      if (e > 0) for (let j = 0; j < 6; j++) q[j] += s.d[j] * e;
      if (e > 0 && e < 1) q[2] += s.lift * Math.sin(Math.PI * e);
    }
    // the weight of the arm goes along with each key, a millimetre or two; under a chord a little more
    q[2] -= (many[0] ? 6 : 5) * clamp(ease((t - first + 0.2) / 0.3) - ease((t - last) / 0.3));
    strokes.forEach((s, i) => {
      const x = (t - s.on - 0.02) / (many[i] ? 0.22 : 0.15);
      if (Math.abs(x) < 3) q[2] -= (many[i] ? 4 : 1.6) * Math.exp(-x * x);
    });
    return q;
  };

  // ── each finger
  /** what finger f has in mind while stroke i is on: its next key in this place, or the one it had there */
  const ahead = (i: number, f: number): Note | undefined => {
    const p = places[placeOf[i]], own = (j: number): Note | undefined => strokes[j].notes.find((q) => q.fg === f + 1);
    for (let j = i; j <= p.to; j++) if (own(j)) return own(j);
    for (let j = i - 1; j >= p.from; j--) if (own(j)) return own(j);
    return p.notes.find((q) => q.fg === f + 1);
  };
  /**
   * Where a finger waits while the hand lies as at stroke i, in the hand's own measures, so that the hand carries it
   * along: over its key where that is near, else on the way there, as far as a loose finger goes by itself.
   */
  const wait = (i: number, f: number): { rest: Vec; h: number } => {
    const g = places[placeOf[i]].grip, h = lies[i], q = ahead(i, f), R = rotHand(h.yaw, h.pitch, h.roll), nat = toWorld(R, h.o, restTip(f, STYLES.arch, 3));
    const s = q ? landOn(g, q, h) : h === g.hand ? g.tips[f] : { x: nat[0], y: nat[1] };
    let x = s.x, y = s.y;
    for (let k = 0.8; q && k > -0.1 && !loose(f, toLocal(R, h.o, [x, y, surface(x, y, sx, 5) + HAND.tipR[f]])); k -= 0.2) [x, y] = [lerp(nat[0], s.x, k), lerp(nat[1], s.y, k)];
    // over a black key a finger hangs lower: it need not be held up on top of that
    const z = surface(x, y, sx, 5), up = z > 5 ? lift * 0.45 : lift;
    return { rest: toLocal(R, h.o, [x, y, z + up]), h: up };
  };
  const dur = Math.max(last, ...strokes.map((s) => s.off)) + tail;
  const fingers = [0, 1, 2, 3, 4].map((f): Mark[] => {
    const mine = strokes.flatMap((s, i) => s.notes.filter((q) => q.fg === f + 1).map((note) => ({ i, note, on: s.on, off: off[i], ramp: ramps[i] })));
    const M: Mark[] = [];
    const rest = (t: number, i: number, r = wait(i, f)): void => void M.push({ t, at: 'idle', ...r });
    /** the finger is in the air from t0 to t1, after stroke i0 and until stroke i1: it goes where the hand goes */
    const fly = (t0: number, t1: number, i0: number, i1: number): void => {
      if (t1 <= t0) return;
      let c = Math.max(0, i0);
      rest(t0, c);
      for (let i = i0 + 1; i <= Math.min(i1, n - 1); i++) {
        // stroke i has begun, or the hand is on its way to it: from now on the finger thinks of what comes after
        const go = moves[i] ?? { from: strokes[i].on - 0.6 * ((i ? lasts[i - 1] : 0.6) || 0.6), to: strokes[i].on };
        const a = clamp(go.from, t0, t1), b = clamp(go.to, t0, t1);
        if (b <= a) { c = i; continue; }
        rest(a, c);
        if (ways[i] === 'leaps' && b - a > 0.12) {
          const p = wait(c, f), q = wait(i, f);
          rest((a + b) / 2, c, { h: lift + 5, rest: V.lerp(p.rest, q.rest, 0.5) });
        }
        c = i;
        rest(b, c);
      }
      rest(t1, c);
    };
    if (!mine.length || mine[0].on > 0.3) rest(0, 0);
    let free = 0, from = -1;
    mine.forEach((m, j) => {
      const s = landOn(places[placeOf[m.i]].grip, m.note, lies[m.i]), key = { at: 'key' as const, key: m.note.key, x: s.x, y: s.y }, prev = mine[j - 1], way = ways[m.i];
      const down = m.on - m.ramp;
      if (prev && prev.i === m.i - 1 && way === 'again') M.push({ t: down, ...key, p: 0 });
      else if ((way === 'under' && f === 0) || (way === 'over' && f > 0)) {
        // the thumb sets out early and waits over its key under the hand; a finger that crosses comes from above
        const d = lasts[m.i - 1], over = f > 0, start = Math.max(free, m.on - d * (over ? 0.8 : 1)), there = Math.max(start + 0.1, m.on - d * (over ? 0.26 : 0.42));
        fly(free, start, from, m.i - 1);
        if (there < down - 0.02) M.push({ t: there, at: 'air', x: s.x + (over ? 4 : -1), y: s.y + 1, h: over ? 9 : 5 });
        M.push({ t: down, ...key, p: 0 });
      } else {
        const ready = Math.max(free, down - Math.min(way === 'leaps' || way === 'swaps' ? 0.05 : 0.16, m.ramp * 1.6));
        if (down > 0.02) fly(free, ready, from, m.i);
        M.push({ t: Math.max(0, down), ...key, p: 0 });
      }
      M.push({ t: m.on, ...key, p: 1 }, { t: m.off, ...key, p: 1 }, { t: m.off + m.ramp, ...key, p: 0 });
      free = m.off + m.ramp + (ways[m.i + 1] === 'leaps' || ways[m.i + 1] === 'swaps' ? 0.05 : 0.14);
      from = m.i;
      const next = mine[j + 1];
      // no time to lift before the same finger is needed again
      if (next) free = Math.min(free, Math.max(m.off + m.ramp, next.on - next.ramp - 0.05));
    });
    fly(free, dur + 1, from, n);
    M.sort((a, b) => a.t - b.t);
    return M;
  });
  const notes: Played[] = strokes.flatMap((s, i) => s.notes.map((q) => ({ ...q, on: s.on, off: off[i] })));
  return { ...movement({ dur, hand, fingers, left, notes, follow: true }), strokes: strokes.map((s, i) => ({ ...s, off: off[i] })), places, placeOf, ways, moves };
}

/** whether a finger gets to this place without being pulled at: well inside of what its joints can do */
function loose(f: number, p: Vec): boolean {
  const j = reach(f, p, STYLES.arch);
  return !j.miss && (f ? j.middle > 12 && j.knuckle > -24 && Math.abs(j.spread - HAND.splay[f]) < 15 : j.middle > 0 && j.middle < 40);
}
const NEUTRAL = (): HandAt => ({ o: [0, -104, 43], yaw: 4, pitch: 4, roll: 0 });

/**
 * The grip for a place, the same in every octave: worked out once around middle C and moved. A piece asks for the same
 * few places again and again.
 */
function settle(notes: Note[], left: boolean, near: HandAt): Grip {
  const octave = Math.floor((notes[0].key - 60) / 12), by = octave * 12, dx = octave * 7 * KEY.W * (left ? -1 : 1);
  const g = grip(notes.map((q) => ({ key: q.key - by, fg: q.fg })), left, 'arch', { ...near, o: [near.o[0] - dx, near.o[1], near.o[2]] });
  return !octave ? g : { ...g, notes, hand: { ...g.hand, o: [g.hand.o[0] + dx, g.hand.o[1], g.hand.o[2]] }, tips: g.tips.map((s) => ({ x: s.x + dx, y: s.y, key: s.key === null ? null : s.key + by })) };
}
