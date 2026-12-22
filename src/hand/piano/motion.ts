/**
 * Movement at the keys. A piece of playing is a list of notes with fingers; from it come the way of the hand and of
 * each finger, and at any moment t the pose of the whole hand and how far each key is down. No case is drawn by hand.
 *
 * One rule for the sound, everywhere: `on` is the moment a key reaches the bottom, `off` the moment it begins to
 * rise. The picture and the sound cannot drift apart, because both are read from the same two numbers.
 *
 * judge() says what an eye would object to: a tip beside its key, fingers out of order or through each other or
 * through a black key, a joint bent the wrong way. The unit test runs it over every chord the app has.
 */
import { isBlackKey, whiteStep } from '../../music/theory';
import { asHand, asList, beside, blackNear, clamp, ease, faults, grip, HAND, KEY, keyX, lacks, lerp, midiAtStep, pose, restTip, rotHand, STYLES, surface, toLocal, topAt, toWorld, V, type Grip, type HandAt, type Note, type Pose, type StyleName, type Tip, type Vec } from './skeleton';

/** a note in time: at the bottom from on, begins to rise at off */
export interface Played extends Note {
  on: number;
  off: number;
}
export interface Mark {
  t: number;
  /** on its key (p: how far down), in the air over the keys (h: how high), or wherever the hand carries it */
  at: 'key' | 'air' | 'idle';
  key?: number | null;
  x?: number;
  y?: number;
  p?: number;
  h?: number;
  rest?: Vec;
}
export interface TipAt extends Tip {
  /** the key it is on, and how far down */
  on: number | null;
  p: number;
  free: number;
}
export interface Moment {
  hand: HandAt;
  tips: TipAt[];
  /** every key that is touched, and how far it is down, 0..1 */
  down: Map<number, number>;
}
export interface Movement {
  dur: number;
  left: boolean;
  sx: number;
  notes: Played[];
  at(t: number): Moment;
  /** give: let the last joint buckle on a pressed key, as a flat finger does */
  pose(m: Moment, give?: boolean): Pose;
}

/** a value that rests at each of its marks and moves softly between them */
export function track(marks: [number, number[]][]): (t: number) => number[] {
  return (t) => {
    if (t <= marks[0][0]) return marks[0][1];
    for (let i = 1; i < marks.length; i++)
      if (t <= marks[i][0]) {
        const [ta, a] = marks[i - 1], [tb, b] = marks[i];
        const s = ease((t - ta) / Math.max(1e-6, tb - ta));
        return a.map((v, k) => lerp(v, b[k], s));
      }
    return marks[marks.length - 1][1];
  };
}

const heightOf = (m: number): number => (isBlackKey(m) ? KEY.blackH : 0);

/** Hand and fingers as marks in time, made into a movement: what lies between two marks is worked out here, the same for all pictures. */
export function movement({ dur, hand, fingers, left, style = 'arch', notes, follow = false }: { dur: number; hand: (t: number) => number[]; fingers: Mark[][]; left: boolean; style?: StyleName; notes: Played[]; /** a finger on a key that would be pulled straight takes the hand along */ follow?: boolean }): Movement {
  const sx = left ? -1 : 1;
  interface At { x: number; y: number; key: number | null; h: number; p: number; on: boolean }
  const spot = (m: Mark, f: number, H: HandAt): At => {
    if (m.at !== 'idle') return { x: m.x!, y: m.y!, key: m.key ?? null, h: m.h ?? 0, p: m.p ?? 0, on: m.at === 'key' };
    const nat = toWorld(rotHand(H.yaw, H.pitch, H.roll), H.o, m.rest ?? restTip(f, STYLES[style]));
    return { x: nat[0], y: m.y ?? nat[1], key: null, h: m.h ?? 3, p: 0, on: false };
  };
  const low = (s: At): number => (s.on ? heightOf(s.key!) + topAt(s.p, s.y) : surface(s.x, s.y, sx, 5) + s.h);
  function at(t: number): Moment {
    const H = asHand(hand(t));
    const down = new Map<number, number>();
    const tips = fingers.map((marks, f): TipAt => {
      let i = 0;
      while (i < marks.length - 1 && marks[i + 1].t <= t) i++;
      const a = marks[i], b = marks[Math.min(i + 1, marks.length - 1)];
      const s = b.t > a.t ? clamp((t - a.t) / (b.t - a.t)) : 1;
      const A = spot(a, f, H), B = spot(b, f, H), e = ease(s);
      const x = lerp(A.x, B.x, e), y = lerp(A.y, B.y, e);
      let z = lerp(low(A), low(B), e), on: number | null = null, p = 0;
      if (A.on && B.on && A.key === B.key) {
        on = A.key!;
        p = lerp(A.p, B.p, e);
        z = heightOf(on) + topAt(p, y);
        down.set(on, Math.max(down.get(on) ?? 0, p));
      } else {
        // in the air: never through a key
        const clear = Math.min(A.on ? e * 4 : 1, B.on ? (1 - e) * 4 : 1, 1);
        z = Math.max(z, lerp(z, surface(x, y, sx, 5) + 1.2, clear));
        if (s === 0 && A.on) on = A.key;
        if (s === 1 && B.on) on = B.key;
      }
      return { x, y, z, on, p, free: (a.at === 'idle' ? 1 - e : 0) + (b.at === 'idle' ? e : 0) };
    });
    // a free finger makes room for its neighbour that is holding a key
    const room = 18.5;
    const make = (f: number, x: number): void => {
      const s = tips[f];
      if (!s.free) return;
      s.x = lerp(s.x, x, s.free);
      // over a black key it has moved to, not into it
      s.z = Math.max(s.z, surface(s.x, s.y, sx, 5) + 2 * s.free);
    };
    for (const f of [3, 2, 1]) if (tips[f].x > tips[f + 1].x - room) make(f, tips[f + 1].x - room);
    for (const f of [2, 3, 4]) if (tips[f].x < tips[f - 1].x + room) make(f, tips[f - 1].x + room);
    if (follow) for (let i = 0; i < 3; i++) {
      const R = rotHand(H.yaw, H.pitch, H.roll);
      for (let f = 0; f < 5; f++) {
        const s = tips[f], gap = s.on == null ? null : lacks(f, toLocal(R, H.o, [s.x, s.y, s.z + HAND.tipR[f]]));
        if (gap) H.o = toWorld(R, H.o, gap);
      }
    }
    return { hand: H, tips, down };
  }
  return { dur, left, sx, notes, at, pose: (m, give) => pose(m.hand, give ? m.tips.map((t) => ({ ...t, give: t.p })) : m.tips, left, style) };
}

/** the hand of a grip, moved up or down and tipped a little */
const shifted = (g: Grip, dz = 0, dp = 0): number[] => {
  const q = asList(g.hand);
  q[2] += dz;
  q[4] += dp;
  return q;
};
/** a finger of a grip on its key, so far down */
const press = (g: Grip, f: number, t: number, p: number): Mark => ({ t, at: 'key', key: g.tips[f].key, x: g.tips[f].x, y: g.tips[f].y, p });
/** a finger of a grip over its place, so high; one without a key a little higher */
const hover = (g: Grip, f: number, t: number, h: number): Mark => ({ t, at: 'air', x: g.tips[f].x, y: g.tips[f].y, h: g.tips[f].key != null ? h : h + 2.5 });

export interface StrikeTimes { sink: number; down: number; float: number; off: number; up: number; lift: number; end: number }
/** One chord, struck as one: touch, sink together, the wrist gives and floats back, let go, and come back to the keys. */
export function strike(g: Grip): Movement & { T: StrikeTimes } {
  const T: StrikeTimes = { sink: 1.0, down: 1.32, float: 2.15, off: 3.5, up: 3.72, lift: 4.1, end: 4.9 };
  const hand = track([[0, shifted(g)], [T.sink, shifted(g)], [T.down, shifted(g, -10, 2)], [T.down + 0.14, shifted(g, -13, 4)], [T.float, shifted(g, -5, 0)], [T.off, shifted(g, -6)], [T.up, shifted(g, 4)], [T.lift, shifted(g, 9, 1)], [T.end - 0.15, shifted(g)], [T.end, shifted(g)]]);
  const fingers = g.tips.map((s, f): Mark[] =>
    s.key != null
      ? [press(g, f, 0, 0), press(g, f, T.sink, 0), press(g, f, T.down, 1), press(g, f, T.off, 1), press(g, f, T.up, 0), hover(g, f, T.lift, 9), press(g, f, T.end - 0.15, 0), press(g, f, T.end, 0)]
      : [hover(g, f, 0, 0), hover(g, f, T.up, 0), hover(g, f, T.lift, 8), hover(g, f, T.end, 0)],
  );
  return { ...movement({ dur: T.end, hand, fingers, left: g.left, notes: g.notes.map((n) => ({ ...n, on: T.down, off: T.off })) }), T };
}

export interface ChangeTimes { sink: number; down: number; look: number; off: number; up: number; lift: number; over: number; wait: number; sink2: number; down2: number; end: number }
/**
 * From one grip to the next: strike, look ahead, then a finger that keeps its key never leaves it while the others
 * lift low, glide, stop over the new keys, and the new chord sinks as one. It ends with the new chord held.
 */
export function change(a: Grip, b: Grip): Movement & { T: ChangeTimes; keep: boolean[] } {
  const keep = [0, 1, 2, 3, 4].map((f) => a.tips[f].key != null && a.tips[f].key === b.tips[f].key);
  const any = keep.some(Boolean);
  const T: ChangeTimes = { sink: 0.35, down: 0.65, look: 1.6, off: 2.5, up: 2.7, lift: 2.95, over: 3.75, wait: 4.45, sink2: 4.75, down2: 5.05, end: 6.4 };
  const hand = track([
    [0, shifted(a)], [T.sink, shifted(a)], [T.down, shifted(a, -10, 2)], [T.down + 0.6, shifted(a, -5, 0)], [T.off, shifted(a, -5)], [T.up, shifted(a, any ? 1 : 3)], [T.lift, shifted(a, any ? 2 : 9)],
    [T.over, shifted(b, any ? 2 : 8)], [T.wait - 0.12, shifted(b, any ? 2 : 6)], [T.wait, shifted(b)], [T.sink2, shifted(b)], [T.down2, shifted(b, -10, 2)], [T.down2 + 0.14, shifted(b, -13, 4)], [T.down2 + 0.8, shifted(b, -5, 0)], [T.end, shifted(b, -5, 0)],
  ]);
  const fingers = [0, 1, 2, 3, 4].map((f): Mark[] => {
    const A = a.tips[f], B = b.tips[f];
    const M: Mark[] = A.key != null ? [press(a, f, 0, 0), press(a, f, T.sink, 0), press(a, f, T.down, 1), press(a, f, T.off, 1), press(a, f, T.up, 0)] : [hover(a, f, 0, 0), hover(a, f, T.up, 0)];
    // a finger that stays may slide a hair on its key as the hand turns
    if (keep[f]) M.push(press(a, f, T.lift, 0), press(b, f, T.over, 0), press(b, f, T.wait, 0));
    else M.push(hover(a, f, T.lift, 10), hover(b, f, T.over, 9), hover(b, f, T.wait - 0.12, 7), B.key != null ? press(b, f, T.wait, 0) : hover(b, f, T.wait, 0));
    if (B.key != null) M.push(press(b, f, T.sink2, 0), press(b, f, T.down2, 1), press(b, f, T.end, 1));
    else M.push(hover(b, f, T.end, 0));
    return M;
  });
  const notes = [...a.notes.map((n) => ({ ...n, on: T.down, off: T.off })), ...b.notes.map((n) => ({ ...n, on: T.down2, off: T.end }))];
  return { ...movement({ dur: T.end, hand, fingers, left: a.left, notes }), T, keep };
}

/** The five-finger position from a white key outwards, seen from the thumb. */
export const fiveFrom = (key: number, left: boolean, style: StyleName = 'arch'): Grip =>
  grip([0, 1, 2, 3, 4].map((i) => ({ key: midiAtStep(whiteStep(key) + (left ? -i : i)), fg: i + 1 })), left, style);

/**
 * Notes one after another, each with its finger: scales, five-finger tunes. The hand glides so that the finger to
 * play is over its key; where the thumb goes under or a finger goes over, the hand is about half way when the key
 * goes down. ramp: how long a key takes to sink; rest: where a finger waits that the picture should keep out of the way.
 */
export function run(notes: Played[], { left = false, beat = 0.9, tail = 1, style = 'arch', ramp = 0.14, hold, lift = 5, rest = {} }: { left?: boolean; beat?: number; tail?: number; style?: StyleName; ramp?: number; hold?: Grip; lift?: number; rest?: Record<number, Vec> }): Movement {
  const sx = left ? -1 : 1;
  const W = KEY.W;
  // the five-finger position every run is measured from
  const five = hold ?? fiveFrom(notes[0].key, left, style);
  const base = asList(five.hand);
  // where the thumb's key is in that position, whichever finger it is known by
  const a0 = five.tips.findIndex((s) => s.key != null), x0 = keyX(five.tips[a0].key!) * sx - a0 * W;
  const want = notes.map((n) => keyX(n.key) * sx - (n.fg - 1) * W - x0);
  const steps: { t0: number; wide: number; d: number; under: boolean; over: boolean }[] = [];
  for (let i = 1; i < notes.length; i++) {
    const d = want[i] - want[i - 1];
    if (Math.abs(d) < 1) continue;
    const under = notes[i].fg === 1 && d > 0, over = notes[i - 1].fg === 1 && d < 0;
    // how much of the way is done when the key goes down
    const part = under ? 0.4 : over ? 0.7 : 0.8;
    const wide = beat * (under || over ? 2.0 : 1.2);
    let u = 0.5;
    for (let k = 0; k < 20; k++) u += (part - ease(u)) * 0.5;
    steps.push({ t0: notes[i].on - 0.07 - u * wide, wide, d, under, over });
  }
  const way = (t: number): number => want[0] + steps.reduce((s, q) => s + q.d * ease((t - q.t0) / q.wide), 0);
  const lean = (t: number): number => steps.reduce((s, q) => s + (q.under || q.over ? Math.sin(Math.PI * clamp((t - q.t0) / q.wide)) * (q.under ? 1 : 0.8) : 0), 0);
  const hand = (t: number): number[] => {
    const q = base.slice(), l = lean(t);
    q[0] += way(t);
    // a little room for the thumb, hardly any turn
    q[2] += 4 * l;
    q[3] += 2 * l;
    // the weight goes along with each key, a millimetre or two
    q[2] -= 5 * clamp(ease((t - notes[0].on + 0.2) / 0.3) - ease((t - notes[notes.length - 1].off) / 0.3));
    for (const n of notes) q[2] -= 1.6 * Math.exp(-(((t - n.on) / 0.16) ** 2));
    return q;
  };
  const dur = Math.max(...notes.map((n) => n.off)) + tail;
  const fingers = [0, 1, 2, 3, 4].map((f): Mark[] => {
    const mine = notes.map((n, i) => ({ ...n, i })).filter((n) => n.fg === f + 1);
    const y = five.tips[f].y;
    const idle: Omit<Mark, 't'> = rest[f] ? { at: 'idle', h: lift, rest: rest[f] } : { at: 'idle', h: lift, y };
    const M: Mark[] = [{ t: 0, ...idle }];
    mine.forEach((n, j) => {
      const b = isBlackKey(n.key) ? { y: Math.max(y, KEY.front + 12), dx: 0 } : beside(f, n.key, y, sx);
      const x = keyX(n.key) * sx + b.dx;
      const k: Omit<Mark, 't'> = { at: 'key', key: n.key, x, y: b.y };
      const prev = mine[j - 1];
      const crossing = n.i > 0 && ((f === 0 && want[n.i] - want[n.i - 1] > 1) || (f > 0 && notes[n.i - 1].fg === 1 && want[n.i] - want[n.i - 1] < -1));
      const free = prev ? prev.off + ramp + 0.18 : 0;
      if (prev && prev.key === n.key && n.on - prev.off < beat * 1.3) M.push({ t: n.on - ramp, ...k, p: 0 });
      else {
        if (n.on > 0.3) {
          if (crossing && f === 0) M.push({ t: Math.max(free + 0.05, n.on - beat * 0.66), at: 'air', x: x - 1, y: b.y + 1, h: 5 });
          else if (crossing) M.push({ t: Math.max(free, n.on - beat * 0.85), ...idle }, { t: n.on - beat * 0.35, at: 'air', x: x + 5, y: b.y + 1, h: 8 });
          else M.push({ t: Math.max(free, n.on - beat * 0.75), ...idle });
        }
        M.push({ t: Math.max(0, n.on - ramp), ...k, p: 0 });
      }
      M.push({ t: n.on, ...k, p: 1 }, { t: n.off, ...k, p: 1 }, { t: n.off + ramp, ...k, p: 0 });
      const next = mine[j + 1];
      if (!(next && next.key === n.key && next.on - n.off < beat * 1.3)) {
        const under = next && f === 0 && want[next.i] - want[next.i - 1] > 1;
        if (!under) M.push({ t: n.off + ramp + 0.2, ...idle });
        else M.push({ t: n.off + ramp + 0.12, at: 'air', x: x + 3, y: y - 2, h: 6 });
      }
    });
    M.sort((p, q) => p.t - q.t);
    const last = M[M.length - 1];
    M.push({ ...(last.at === 'key' ? idle : last), t: dur + 1 });
    return M;
  });
  return movement({ dur, hand, fingers, left, style, notes });
}

/**
 * What an eye would object to at one moment, in words; empty if nothing. order: false for a scale, where the thumb
 * is meant to pass the others.
 */
export function judge(mv: Movement, m: Moment, order = true): string[] {
  const P = mv.pose(m), bad = faults(P), sx = mv.sx;
  /** the line of a finger: its joints and the centre of its tip */
  const line = P.fingers.map((j) => {
    const b = j.bones[2];
    return [...j.bones.map((q) => q.o), V.add(b.o, V.mul(b.y, HAND.len[j.f][2] - HAND.tipR[j.f]))].map((p) => toWorld(P.R, P.hand.o, p));
  });
  m.tips.forEach((t, f) => {
    if (t.on == null) return;
    const black = isBlackKey(t.on), end = line[f][3], aside = Math.abs(end[0] - keyX(t.on) * sx);
    if (aside > (black ? KEY.blackW / 2 : KEY.W / 2) - 1) bad.push(`finger ${f + 1} beside its key by ${aside.toFixed(1)} mm`);
    if (end[1] < (black ? KEY.front + 2 : 2) || end[1] > KEY.len - 4) bad.push(`finger ${f + 1} off the end of its key, y ${end[1].toFixed(0)}`);
    const z = heightOf(t.on) + topAt(t.p, end[1]) + HAND.tipR[f];
    if (Math.abs(end[2] - z) > 1.2) bad.push(`finger ${f + 1} ${(end[2] - z).toFixed(1)} mm off the surface of its key`);
  });
  const thick = [[11, 10, 9, 8], [8.8, 8.8, 7.7, 6.6], [9, 9, 7.9, 6.9], [8.7, 8.7, 7.6, 6.7], [7.6, 7.6, 6.7, 5.9]];
  for (let a = 0; a < 5; a++)
    for (let b = a + 1; b < 5; b++) {
      if (order && m.tips[a].x > m.tips[b].x - 2) bad.push(`tips ${a + 1} and ${b + 1} out of order`);
      for (let i = 1; i < 3; i++)
        for (let k = 1; k < 3; k++) {
          const need = (thick[a][i] + thick[b][k] + thick[a][i + 1] + thick[b][k + 1]) / 2;
          if (apart(line[a][i], line[a][i + 1], line[b][k], line[b][k + 1]) < need * 0.74) bad.push(`fingers ${a + 1} and ${b + 1} run into each other`);
        }
      if (order && a > 0) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (cross(line[a][i], line[a][i + 1], line[b][k], line[b][k + 1])) bad.push(`fingers ${a + 1} and ${b + 1} cross`);
    }
  // no finger through a black key it does not play: the tip and the two bones behind it
  line.forEach((w, f) => {
    for (let i = 1; i < 3; i++)
      for (let s = 0; s <= 1; s += 0.25) {
        const p = V.lerp(w[i], w[i + 1], s), r = lerp(thick[f][i], thick[f][i + 1], s);
        if (p[1] <= KEY.front + 1 || p[1] >= KEY.len || p[2] - r * 0.7 >= KEY.blackH) continue;
        for (const b of blackNear(p[0], sx)) {
          // a black key is narrower at the top, as it is drawn
          const half = KEY.blackW / 2 - 1.6 * clamp((p[2] - r * 0.7 + 12) / 24);
          if (Math.abs(p[0] - b.x) < half - 1 && p[2] - r * 0.7 < KEY.blackH + topAt(m.down.get(b.midi) ?? 0, p[1]) - 2) bad.push(`finger ${f + 1} inside the black key ${b.midi}`);
        }
      }
  });
  return [...new Set(bad)];
}
/** how near two stretches come, looked at in five places each */
function apart(p1: Vec, q1: Vec, p2: Vec, q2: Vec): number {
  // two stretches whose middles are far apart need no closer look
  const far = V.len(V.sub(V.lerp(p1, q1, 0.5), V.lerp(p2, q2, 0.5))) - (V.len(V.sub(q1, p1)) + V.len(V.sub(q2, p2))) / 2;
  if (far > 16) return far;
  let m = 1e9;
  for (let i = 0; i <= 6; i++) for (let k = 0; k <= 6; k++) m = Math.min(m, V.len(V.sub(V.lerp(p1, q1, i / 6), V.lerp(p2, q2, k / 6))));
  return m;
}
function cross(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const o = (p: Vec, q: Vec, r: Vec): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
