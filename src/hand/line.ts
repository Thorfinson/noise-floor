/**
 * The fretting hand plays one line of a song: which finger takes which note, and how the hand gets from one to the next.
 *
 *   const { lineClip, hasLineClip } = await import('../hand/line');
 *   if (hasLineClip(m, 0)) handStage(box, lineClip(m, 0));
 *
 * On one side the neck as the player sees it, on the other the line as tab, left to right, with the finger under every
 * number and the note that sounds now in blue. Tunes, riffs and picking patterns are shown note by note, strummed lines
 * and power chords by the changes of their chords.
 *
 * What the hand does follows from the fingers (fingering.ts), never from the song: a finger stays down while it is
 * needed again soon, or while the next note is higher on the same string; it goes when its string has to sound lower or
 * open, or when it has another place to be. Whoever has nothing to do waits close over the strings, over its own fret.
 * The hand itself follows about half of the way from string to string, the fingers do the rest, and along the neck it
 * moves while there is time: during an open string or a long note.
 *
 * The slow part keeps the rhythm of the line, only slower; at the change of a chord, and where the hand moves along the
 * neck, there is a little more time. Then once more at the tempo of the song. Both begin and end with the hand on the
 * first note: from there the player starts.
 */
import { L, lang } from '../core/i18n';
import type { Line, Material, Step } from '../music/material';
import { planChange } from '../music/moves';
import { OPEN_STRINGS, STRING_NAMES, changeTip, stringName, type Chord } from '../music/theory';
import type { Clip, Look, Sound, Stop } from '../ui/handstage';
import { nutEdge } from './clips';
import { fingersOf, type Fingered, type Held } from './fingering';
import {
  FINGERS, alongAt, clamp, ease, fit, fretX, giveWay, knuckle, lerp, pressZ, solveFinger, solveHand, standAside, stringY, thumbFor, tipR,
  type Bent, type Finger, type Hand, type P3, type Pose, type Shape, type Spot, type Tip,
} from './model';
import { FOOT, K, NECK_H, PAL, aim, paintTop, pj, roomOf, write, type Dot, type G, type Moment, type Ring, type Swing, type Tag, type Way } from './paint';

/* ------------------------------------------------------------------ words */
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const nameOf = (f: number): string => L(['', 'index finger', 'middle finger', 'ring finger', 'little finger'][f], ['', 'Zeigefinger', 'Mittelfinger', 'Ringfinger', 'kleiner Finger'][f]);
const the = (f: number): string => L(`the ${nameOf(f)}`, f === 4 ? 'der kleine Finger' : `der ${nameOf(f)}`);
const The = (f: number): string => cap(the(f));
const listed = (a: string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${L('and', 'und')} ${a[a.length - 1]}`);

/* ------------------------------------------------------------------ the hand over a place on the neck */
/** where the hand is, and where each finger waits over the strings */
interface Stand { hand: Hand; wait: Record<Finger, Tip>; thumb: { x: number; y: number } }
const mixTip = (a: Tip, b: Tip, k: number): Tip => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), flat: lerp(a.flat, b.flat, k), k: lerp(a.k, b.k, k), roll: lerp(a.roll, b.roll, k), on: 0 });
const each = <T>(f: (x: Finger) => T): Record<Finger, T> => ({ 1: f(1), 2: f(2), 3: f(3), 4: f(4) });
const mixStand = (a: Stand, b: Stand, k: number): Stand =>
  (k <= 0 ? a : k >= 1 ? b : { hand: a.hand.map((v, i) => lerp(v, b.hand[i], k)) as Hand, wait: each((f) => mixTip(a.wait[f], b.wait[f], k)), thumb: { x: lerp(a.thumb.x, b.thumb.x, k), y: lerp(a.thumb.y, b.thumb.y, k) } });
/** how high over the wood a finger waits that may be next: clear of the strings, and seen to be */
const HOVER = 13;

const boxes = new Map<string, Stand>();
/** The hand with one finger over each fret from pos on, all of them on one string: every place a tune is played from. */
function box(pos: number, s: number): Stand {
  const key = `${pos}|${s}`;
  let st = boxes.get(key);
  if (!st) {
    const spots = Object.fromEntries(FINGERS.map((f) => [f, { strings: [s], fret: pos + f - 1 }])) as Record<Finger, Spot>;
    const pose = fit({ frets: [0, 1, 2, 3, 4, 5].map((q) => (q === s ? pos + 3 : -1)), fingers: [], spots });
    st = { hand: pose.hand, thumb: thumbFor(pose), wait: each((f) => ({ ...pose.tips[f], y: pose.tips[f].y + 2.5, z: pressZ(f) + HOVER, on: 0, strings: undefined, fret: undefined })) };
    boxes.set(key, st);
  }
  return st;
}
/**
 * The same with the fingers over any place across the strings. The hand does not go all the way there with them: over the
 * thin strings the fingers curl more, over the thick ones they reach, and the palm stays by the neck.
 */
function over(pos: number, s: number): Stand {
  const at = (v: number): Stand => { const y = clamp(v, 0, 5); const low = Math.min(4, Math.floor(y)); return mixStand(box(pos, low), box(pos, low + 1), y - low); };
  const palm = at(2.3 + (s - 2.3) * 0.55);
  return { ...at(s), hand: palm.hand, thumb: palm.thumb };
}
/** a whole shape: who is not in it waits as the shape lets it, who is waits over its place */
const standOf = (p: Pose): Stand => ({
  hand: p.hand, thumb: thumbFor(p),
  wait: each((f) => { const t = p.tips[f]; return t.on ? { ...t, z: (t.flat ? tipR(f) : pressZ(f)) + HOVER, y: t.y + (t.flat ? 8 : 3), flat: t.flat ? 0.3 : 0, on: 0, strings: undefined, fret: undefined } : t; }),
});

/* ------------------------------------------------------------------ what is played */
/** one moment of the line: what is struck, how the hand stands, and which fingers are down */
interface Beat {
  t: number;
  /** seconds until the next one */
  d: number;
  /** which column of the tab, -1 where the hand only goes back to the beginning */
  col: number;
  hits: { s: number; f: number }[];
  stroke?: 'down' | 'up';
  chord?: Chord;
  pos: number;
  stand: Stand;
  down: Partial<Record<Finger, Tip>>;
  /** the hand has further to go than to the next string */
  move: 'no' | 'neck' | 'chord';
}
/** a finger on the strings, from when to when; the tip may roll on the way; slid: it came along its string */
interface Stay { on: number; off: number; slid: boolean; keys: { t0: number; t1: number; tip: Tip }[] }

const sameSpot = (a?: Tip, b?: Tip): boolean => !!a && !!b && a.fret === b.fret && a.strings!.join() === b.strings!.join();
/** from one fret to another on its own string, one note after the other: it need not leave it */
const slidesTo = (a?: Tip, b?: Tip): boolean => !!a && !!b && a.strings!.length === 1 && b.strings!.length === 1 && a.strings![0] === b.strings![0] && a.fret !== b.fret;
/** still the same finger on the same fret, though it lies down there, stands up, or reaches on */
const hinge = (a?: Tip, b?: Tip): boolean => !!a && !!b && a.fret === b.fret && (a.strings![0] === b.strings![0] || (a.strings!.length > 1 && b.strings!.length > 1));

/** Everything that moves, worked out once: afterwards a picture is a look at a moment of it. */
interface Film {
  beats: Beat[];
  stays: Record<Finger, Stay[]>;
  /** when the hand sets out for beat i, and when it is there */
  turns: { t0: number; t1: number; to: Stand }[];
  rung: { t: number; s: number; fret: number; a: number; tau: number }[];
  rings: { f: Finger; s: number; x: number; t0: number; t1: number }[];
  ways: { pts: P3[]; solid: boolean; t0: number; t1: number }[];
  tags: { f: Finger; text: string; t0: number; t1: number }[];
  picks: { t: number; a: number; b: number }[];
  sounds: Sound[];
  stops: Stop[];
  cols: Col[];
  span: [number, number];
  /** what the hand needs above the neck, worked out when it is first drawn */
  room?: number;
  /** the camera goes along: its left edge at every beat; null where the picture stands still */
  pan: number[] | null;
  /** end of the slow part */
  slow: number;
  length: number;
  fast?: { from: number; to: number; rate: number };
  /** the quickest a finger goes up or down here */
  pace: (t: number) => number;
}

/* ------------------------------------------------------------------ the columns of the tab */
interface Col {
  /** note units since the column before began, for the room it gets */
  len: number;
  bar: boolean;
  chord?: string;
  /** fret numbers on their strings, thickest first; empty for a strum that only repeats the chord */
  notes: Held[];
  stroke?: 'down' | 'up';
  /** the lowest and the highest string a strum goes over */
  over?: [number, number];
  /** the first chord of the next line, shown as the way out of this one */
  beyond?: boolean;
}

/* ------------------------------------------------------------------ which steps are shown */
interface Shown { step: Step; hold: Fingered; len: number; beyond?: boolean }
const lenOf = (l: Line, i: number): number => (l.steps[i + 1]?.at ?? l.units) - l.steps[i].at;
/** without the word for the small size of a shape: the picture shows which it is */
const short = (c: Chord): string => c.name.replace(/ \(.*\)$/, '');
const isPower = (c: Chord): boolean => /5$/.test(c.id) && c.frets.filter((f) => f >= 0).length <= 3;

/** The steps of a line that can be shown, with the chord the next line begins with where this one has only one. */
function shownOf(m: Material, line: number, o: { from?: number; to?: number }): Shown[] | null {
  const l = m.lines[line];
  if (m.piano || !l?.steps.length) return null;
  const holds = fingersOf(m);
  const from = clamp(o.from ?? 0, 0, l.steps.length - 1);
  const to = clamp(o.to ?? l.steps.length - 1, from, l.steps.length - 1);
  const out: Shown[] = [];
  for (let i = from; i <= to; i++) {
    const hold = holds[line][i];
    if (!hold) return null;
    out.push({ step: l.steps[i], hold, len: lenOf(l, i) });
  }
  const next = m.lines[line + 1];
  const goes = holds[line + 1]?.[0];
  const last = out[out.length - 1].hold;
  if (o.to === undefined && next && goes?.chord && last.chord && goes.chord.id !== last.chord.id && out.every((x) => x.hold.chord?.id === last.chord!.id)) {
    // one chord all the way through: its last bar is enough, what counts is the way on
    const bar = out[out.length - 1].step.bar;
    if (o.from === undefined) out.splice(0, out.findIndex((x) => x.step.bar === bar));
    out.push({ step: next.steps[0], hold: goes, len: lenOf(next, 0), beyond: true });
  }
  return out;
}

/** Is there something to see: notes under fingers, or a chord that changes? */
export function hasLineClip(m: Material, line: number): boolean {
  const shown = shownOf(m, line, {});
  if (!shown) return false;
  if (shown.every((x) => x.hold.chord) && shown.every((x) => x.step.chord)) return new Set(shown.map((x) => x.hold.chord!.id)).size > 1;
  return shown.some((x) => x.hold.notes.some((n) => n.fg));
}

/* ------------------------------------------------------------------ the hand through the line */
/** no slow pass is longer than this, in seconds: of a longer line the first bars are shown */
const MOST = 13;
const LONG = 12.2;
/** a note that is easy to follow takes this long */
const EASY = 0.62;

/** Which fingers are down at each step, beyond the one that plays: those that are needed again, or that lie under it. */
function holdOn(shown: Shown[], secs: number[]): Map<Finger, Spot>[] {
  const own = shown.map((x) => {
    const m = new Map<Finger, Spot>();
    for (const n of [...(x.hold.grip ?? x.hold.notes)].sort((a, b) => a.s - b.s)) if (n.fg) { const had = m.get(n.fg); if (had) had.strings.push(n.s); else m.set(n.fg, { strings: [n.s], fret: n.f }); }
    return m;
  });
  const downs = own.map((x) => new Map(x));
  const at = secs.reduce<number[]>((a, d) => [...a, a[a.length - 1] + d], [0]);
  /** may a finger lie there while step j is played? */
  const free = (sp: Spot, j: number): boolean => shown[j].hold.notes.every((n) => !(n.s >= sp.strings[0] && n.s <= sp.strings[sp.strings.length - 1] && n.f < sp.fret));
  /** no finger stays behind one with a higher number, or before one with a lower */
  const fits = (f: Finger, sp: Spot, j: number): boolean => [...own[j]].every(([g, q]) => g === f || (g > f ? q.fret >= sp.fret : q.fret <= sp.fret)) && !(own[j].size && [...own[j].values()].some((q) => q.fret === sp.fret && q.strings.some((s) => sp.strings.includes(s)))) && fretX(Math.max(sp.fret, ...[...own[j].values()].map((q) => q.fret))) - fretX(Math.min(sp.fret, ...[...own[j].values()].map((q) => q.fret))) < 105;
  shown.forEach((x, i) => {
    if (x.hold.chord) return;
    for (const [f, sp] of own[i]) {
      // the next time this finger is needed
      let k = i + 1;
      while (k < shown.length && !shown[k].hold.chord && !own[k].has(f)) k++;
      const again = k < shown.length && !shown[k].hold.chord ? own[k].get(f)! : null;
      const reach = (j: number): boolean => shown[j].hold.pos === x.hold.pos && free(sp, j) && fits(f, sp, j);
      // one finger for two strings beside each other, one right after the other: it lies flat over both
      if (again && again.fret === sp.fret && again.strings.join() !== sp.strings.join()) {
        const both: Spot = { strings: [...new Set([...sp.strings, ...again.strings])].sort((a, b) => a - b), fret: sp.fret };
        const all = Array.from({ length: k - i + 1 }, (_, j) => i + j);
        if (at[k] - at[i] < 2.2 && all.every((j) => shown[j].hold.pos === x.hold.pos && free(both, j) && fits(f, both, j))) for (const j of all) downs[j].set(f, both);
        continue;
      }
      if (again && again.strings.join() === sp.strings.join() && again.fret === sp.fret && at[k] - at[i] < 3.4) {
        const between = Array.from({ length: k - i - 1 }, (_, j) => i + 1 + j);
        if (between.every(reach)) { for (const j of between) downs[j].set(f, downs[i].get(f)!); continue; }
      }
      // up a string the fingers stay behind the one that sounds
      const s = sp.strings[0];
      for (let j = i + 1; j < Math.min(k, shown.length) && !shown[j].hold.chord && shown[j].hold.notes.some((n) => n.s === s && n.f > sp.fret) && reach(j); j++) downs[j].set(f, downs[i].get(f)!);
    }
  });
  // a finger that lies over two strings does so from its first note to its last
  for (let i = 1; i < downs.length; i++) for (const [f, sp] of downs[i]) { const was = downs[i - 1].get(f); if (was && was.fret === sp.fret && was.strings.length > sp.strings.length && was.strings.includes(sp.strings[0]) && free(was, i)) downs[i].set(f, was); }
  return downs;
}

/** Whoever waits stays within easy reach of the finger that is down beside it: nobody holds one finger far from the others. */
function near(st: Stand, down: Beat['down']): Stand {
  const wait = { ...st.wait };
  const EASY_GAP = 33;
  const x = (f: Finger): number => down[f]?.x ?? wait[f].x;
  const soft = (d: number): number => (d > EASY_GAP ? EASY_GAP + (d - EASY_GAP) * 0.2 : d);
  const used = FINGERS.filter((f) => down[f]);
  if (!used.length) return st;
  for (const f of [2, 3, 4] as const) if (!down[f] && f > used[0]) wait[f] = { ...wait[f], x: x((f - 1) as Finger) + soft(wait[f].x - x((f - 1) as Finger)) };
  for (const f of [3, 2, 1] as const) if (!down[f] && f < used[used.length - 1]) wait[f] = { ...wait[f], x: x((f + 1) as Finger) - soft(x((f + 1) as Finger) - wait[f].x) };
  // and in the picture none lies over the one that plays
  const clear = standAside(st.hand, each((f) => down[f] ?? wait[f]), used);
  for (const f of FINGERS) if (!down[f]) wait[f] = clear[f];
  return { ...st, wait };
}

/** The hand and the fingers for every step. */
function takes(shown: Shown[], secs: number[]): Pick<Beat, 'stand' | 'down' | 'pos' | 'chord'>[] {
  const downs = holdOn(shown, secs);
  // fingers in one fret stand side by side, the highest number nearest the wire; also one that comes right after, with room for the ones between
  const beside = shown.map(() => new Map<Finger, number>());
  for (const f of [3, 2, 1] as const) { downs.forEach((d, i) => {
    const sp = d.get(f);
    if (!sp) return;
    let n = 0;
    for (const j of [i - 1, i, i + 1]) if (downs[j] && !shown[j].hold.chord) for (const [g, q] of downs[j]) if (g > f && q.fret === sp.fret && Math.abs(q.strings[0] - sp.strings[0]) <= 2) n = Math.max(n, g - f + (beside[j].get(g) ?? 0));
    beside[i].set(f, n);
  });
  // and where it once lies it stays: no creeping along the string while it presses
  const run = (i: number, j: number): boolean => { const [a, b] = [downs[i]?.get(f), downs[j]?.get(f)]; return !!a && !!b && a.fret === b.fret && a.strings.join() === b.strings.join(); };
  for (let i = 1; i < downs.length; i++) if (run(i, i - 1)) beside[i].set(f, Math.max(beside[i].get(f)!, beside[i - 1].get(f)!));
  for (let i = downs.length - 2; i >= 0; i--) if (run(i, i + 1)) beside[i].set(f, beside[i + 1].get(f)!);
  }
  const strings = shown.map((x) => { const h = x.hold.notes.filter((n) => n.fg); return h.length ? h.reduce((a, n) => a + n.s, 0) / h.length : null; });
  const nearest = (i: number, by: 1 | -1): number | null => { for (let j = i + by; j >= 0 && j < shown.length; j += by) { if (shown[j].hold.chord) return null; if (strings[j] !== null) return strings[j]; } return null; };
  /** the fingers of a step as a shape to fit, where one of them lies flat or several are held for one chord */
  const shapes = shown.map((x, i): Shape | null => {
    const spots = Object.fromEntries(downs[i]) as Partial<Record<Finger, Spot>>;
    const flat = [...downs[i].values()].some((s) => s.strings.length > 1);
    return !x.hold.chord && (flat || (x.hold.grip && downs[i].size > 1)) ? { frets: [0, 1, 2, 3, 4, 5].map((s) => { const on = [...downs[i].values()].filter((q) => q.strings.includes(s)); return on.length ? Math.max(...on.map((q) => q.fret)) : x.hold.notes.some((n) => n.s === s) ? 0 : -1; }), fingers: [], spots } : null;
  });
  /** how far the fingers of a step stand beside their own frets, in frets */
  const off = (j: number): number => { const n = shown[j]?.hold.chord ? [] : (shown[j]?.hold.notes ?? []).filter((q) => q.fg); return n.length ? n.reduce((a, q) => a + q.f - (shown[j].hold.pos + q.fg - 1), 0) / n.length : 0; };
  let before: Pose | null = null;
  let beforeChord: Chord | null = null;
  return shown.map((x, i) => {
    if (x.hold.chord) {
      const c = x.hold.chord;
      let pose: Pose;
      if (before && beforeChord?.id === c.id) pose = before;
      else {
        pose = fit(c);
        if (before && beforeChord) {
          // a finger that stays must not creep, unless its new neighbours need the place it has
          const was = before;
          const keep = planChange(beforeChord, c).moves.filter((q) => (q.way === 'stays' || q.way === 'lies' || q.way === 'stands') && q.from && q.to && hinge({ ...was.tips[q.finger] }, { ...pose.tips[q.finger] }));
          if (keep.length) { const tied = fit(c, Object.fromEntries(keep.map((q) => [q.finger, was.tips[q.finger].d!]))); if (tied.cost < pose.cost + 14) pose = tied; }
        }
      }
      before = pose;
      beforeChord = c;
      return { stand: standOf(pose), down: Object.fromEntries(pose.used.map((f) => [f, pose.tips[f]])), pos: 1, chord: c };
    }
    before = beforeChord = null;
    const { pos } = x.hold;
    if (shapes[i]) {
      const pose = fit(shapes[i]!);
      return { stand: standOf(pose), down: Object.fromEntries(pose.used.map((f) => [f, pose.tips[f]])), pos };
    }
    // half of the way to the string is the hand's, the rest the finger's: it already looks to the next one
    const own = strings[i];
    const [a, b] = [nearest(i, -1), nearest(i, 1)];
    const around = [a, b].filter((v): v is number => v !== null);
    const mean = around.length ? around.reduce((p, v) => p + v, 0) / around.length : own ?? 2.5;
    const s = own === null ? mean : clamp(lerp(own, mean, 0.5), own - 1.3, own + 1.3);
    // a finger beside its own fret takes the hand with it, and so does the one before and the one after
    const lean = clamp([i - 1, i, i + 1].reduce((a, j) => a + off(j) * (j === i ? 0.5 : 0.25), 0), -0.9, 0.5);
    const base = over(pos, s);
    const stand = lean > 0 ? mixStand(base, over(pos + 1, s), lean) : lean < 0 && pos > 1 ? mixStand(base, over(pos - 1, s), -lean) : base;
    const down: Beat['down'] = {};
    for (const [f, sp] of downs[i]) {
      const side = beside[i].get(f) ?? 0;
      const wide = fretX(sp.fret) - fretX(sp.fret - 1);
      down[f] = { x: fretX(sp.fret) - Math.min(4.2 + side * 9.6, wide - 6), y: stringY(sp.strings[0]), z: pressZ(f), flat: 0, k: 0.55, roll: 0, on: 1, d: 4.2 + side * 9.6, strings: sp.strings, fret: sp.fret };
    }
    return { stand: near(stand, down), down, pos };
  });
}

function build(m: Material, all: Shown[]): Film {
  /* how slow: so that the notes of the line can be followed, but in its own rhythm */
  const lens = all.map((x) => x.len).sort((a, b) => a - b);
  const common = lens[Math.floor(lens.length * 0.3)];
  const strums = all.every((x) => x.step.chord);
  const unit = Math.max(m.noteDur, Math.min((strums ? 0.4 : EASY) / common, m.noteDur * 3.6));
  const changes = (i: number): boolean => i > 0 && !!all[i].hold.chord && !!all[i - 1].hold.chord && all[i].hold.chord!.id !== all[i - 1].hold.chord!.id;
  // a fret to the side goes along with the fingers; only from two on, or over an open string, is it a move of its own
  const shifts = (i: number): boolean => {
    if (i < 1 || all[i].hold.chord || all[i - 1].hold.chord) return false;
    const by = Math.abs(all[i].hold.pos - all[i - 1].hold.pos);
    return by > 1 || (by === 1 && all[i - 1].hold.notes.every((n) => n.f === 0));
  };
  const seen = new Set<string>();
  const slowOf = all.map((x, i) => {
    const d = clamp(x.len * unit, 0.42, 1.9);
    if (i + 1 >= all.length) return Math.max(d, 1);
    if (changes(i + 1)) { const key = `${x.hold.chord!.id}>${all[i + 1].hold.chord!.id}`; const again = seen.has(key); seen.add(key); return Math.max(d, 0.5) + (again ? 0.75 : 1.35); }
    return shifts(i + 1) ? Math.max(d, 1.0) : d;
  });
  /* of a long line the first bars, whole ones */
  let n = all.length;
  let sum = 0;
  let cut = all.length;
  all.forEach((x, i) => { if (i && x.step.bar !== all[i - 1].step.bar && !x.beyond && sum <= MOST) cut = i; sum += slowOf[i]; });
  if (sum > MOST + 1.2 && cut < all.length) n = cut;
  // a line that is only a little too long goes a little quicker instead
  else if (sum > LONG) slowOf.forEach((d, i) => { slowOf[i] = (d * LONG) / sum; });
  const shown = all.slice(0, n);
  const secs = slowOf.slice(0, n);
  const take = takes(shown, secs);

  /* the beats: slowly, back to the first note, at full speed, back again */
  const beats: Beat[] = [];
  const cols: Col[] = shown.map((x, i) => {
    const c = x.hold.chord;
    const fresh = !!c && (i === 0 || shown[i - 1].hold.chord?.id !== c.id);
    const strum = !!x.step.chord;
    return {
      len: x.len, bar: i > 0 && x.step.bar !== shown[i - 1].step.bar, beyond: x.beyond, stroke: strum ? (x.step.tab?.up ? 'up' : 'down') : undefined, chord: fresh ? short(c!) : undefined,
      ...(strum ? { over: [c!.frets.findIndex((f) => f >= 0), 5 - [...c!.frets].reverse().findIndex((f) => f >= 0)] as [number, number] } : {}),
      notes: strum ? (fresh && isPower(c!) ? c!.frets.flatMap((f, s): Held[] => (f >= 0 ? [{ s, f, fg: c!.fingers[s] as Finger | 0 }] : [])) : []) : x.hold.notes,
    };
  });
  const beat = (i: number, t: number, d: number): void => {
    const x = shown[i];
    const chord = x.hold.chord;
    const hits = x.step.chord ? chord!.frets.flatMap((f, s) => (f >= 0 ? [{ s, f }] : [])) : x.hold.notes.map(({ s, f }) => ({ s, f }));
    beats.push({ t, d, col: i, hits, stroke: cols[i].stroke, ...take[i], move: changes(i) ? 'chord' : shifts(i) ? 'neck' : 'no' });
  };
  const home = (t: number, d: number): void => {
    const last = beats[beats.length - 1];
    beats.push({ t, d, col: -1, hits: [], ...take[0], move: !last || last.stand === take[0].stand ? 'no' : take[0].chord ? 'chord' : last.pos !== take[0].pos ? 'neck' : 'no' });
  };
  home(-9, 9.9);
  let t = 0.9;
  shown.forEach((_, i) => { beat(i, t, secs[i]); t += secs[i]; });
  const end = t;
  const slow = end + 1.0;
  home(end + 0.8, 0.8);
  // the line at its own tempo, unless that is how slow it was shown already
  let fast: Film['fast'];
  if (unit > m.noteDur * 1.2 || shown.some((_, i) => changes(i))) {
    let f = slow + 0.6;
    shown.forEach((x, i) => { const d = i === n - 1 ? Math.max(0.7, Math.min(1.6, x.len * m.noteDur)) : x.len * m.noteDur; beat(i, f, d); f += d; });
    home(f + 0.7, 60);
    fast = { from: slow + 0.02, to: f + 0.95, rate: 1 };
  }

  /* when the hand sets out: late enough to be seen leaving a note that has sounded */
  const turns = beats.map((b, i) => {
    const d = i ? beats[i - 1].d : 1;
    const long = b.move === 'chord' ? Math.min(0.95, d * 0.72) : b.move === 'neck' ? Math.min(0.85, d * 0.8) : Math.min(0.6, d * 0.75);
    return { t0: b.t - long, t1: b.t - (b.move === 'neck' ? Math.min(0.06, d * 0.1) : 0), to: b.stand };
  });

  /* every finger: on the strings from its first note there until it has to go */
  const stays = each((f): Stay[] => {
    const out: Stay[] = [];
    let open: Stay | null = null;
    beats.forEach((b, i) => {
      const tip = b.down[f];
      const prev = i ? beats[i - 1].down[f] : undefined;
      if (open && tip && (sameSpot(prev, tip) || hinge(prev, tip))) {
        const moved = !sameSpot(prev, tip) || Math.hypot(prev!.x - tip.x, prev!.y - tip.y) > 0.05 || Math.abs(prev!.z - tip.z) > 0.05;
        if (moved) open.keys.push({ t0: turns[i].t0, t1: b.t, tip });
        return;
      }
      if (open) {
        const d = beats[i - 1].d;
        // its string has to sound lower or open: it is gone when that note comes
        const here = open.keys[open.keys.length - 1].tip;
        const under = b.hits.some((h) => here.strings!.includes(h.s) && h.f < (here.fret ?? 0));
        open.off = b.move !== 'no' || b.col < 0 ? turns[i].t0 : tip ? b.t - clamp(d * 0.5, 0.09, 0.42) : under ? b.t - (b.hits.some((h) => here.strings!.includes(h.s) && h.f === 0) ? Math.min(0.09, d * 0.2) : 0) : b.t + Math.min(0.05, b.d * 0.15);
        open = null;
      }
      if (tip) { open = { on: b.t, off: 1e9, slid: slidesTo(prev, tip), keys: [{ t0: b.t, t1: b.t, tip }] }; out.push(open); }
    });
    return out;
  });

  const film: Film = { beats, stays, turns, rung: [], rings: [], ways: [], tags: [], picks: [], sounds: [], stops: [], cols, span: [0, 0], pan: null, slow: end, length: slow, fast, pace: (q) => (q < slow ? 1 : clamp(m.noteDur * common / 0.45, 0.32, 1)) };

  /* what is heard and seen to swing */
  const plucked = !strums && !shown.some((x) => x.hold.chord || x.hold.grip);
  beats.forEach((b, i) => {
    if (!b.hits.length) return;
    /** until when a string sounds: struck again, let go, or changed */
    const until = (s: number, f: number): number => {
      let e = b.t + (plucked ? Math.min(2.2, b.d + (f ? 0.02 : 0.12)) : 2.2);
      for (const x of beats.slice(i + 1)) { if (x.t >= e) break; if (x.hits.some((h) => h.s === s)) { e = x.t; break; } if (x.move !== 'no' || x.col < 0) { if (!x.chord || x.chord.frets[s] !== f) { e = turns[beats.indexOf(x)].t0 + 0.04; break; } } }
      if (f) for (const g of FINGERS) for (const q of stays[g]) { const tip = q.keys[q.keys.length - 1].tip; if (q.on <= b.t + 1e-6 && q.off > b.t && tip.fret === f && tip.strings!.includes(s)) e = Math.min(e, q.off); }
      return Math.max(b.t + 0.12, e);
    };
    const from = b.stroke === 'up' ? [...b.hits].reverse().slice(0, 4) : b.hits;
    const ends = from.map((h) => until(h.s, h.f));
    const dur = (e: number): number => Math.round((e - b.t) * 20) / 20;
    if (b.stroke) film.sounds.push({ t: b.t, midis: from.map((h) => OPEN_STRINGS[h.s] + h.f), kind: 'strum', dur: Math.max(0.15, dur(Math.max(...ends))) });
    else from.forEach((h, k) => film.sounds.push({ t: b.t, midis: [OPEN_STRINGS[h.s] + h.f], kind: 'pluck', dur: Math.max(0.15, dur(ends[k])) }));
    from.forEach((h, k) => {
      const at = b.t + (b.stroke ? k * 0.015 : 0);
      film.rung.push({ t: at, s: h.s, fret: h.f, a: 1, tau: Math.max(0.25, (ends[k] - b.t) * 0.8) }, { t: Math.max(at + 0.05, ends[k]), s: h.s, fret: 0, a: 0, tau: 1 });
    });
    if (b.stroke || plucked) film.picks.push({ t: b.t, a: stringY(from[0].s) + (b.stroke === 'up' ? 6 : -6), b: stringY(from[from.length - 1].s) + (b.stroke === 'up' ? -6 : 6) });
  });
  film.rung.sort((a, b) => a.t - b.t || a.a - b.a);
  film.sounds.sort((a, b) => a.t - b.t);

  /* where the next finger goes, shown before it goes there: only while there is time to look */
  beats.forEach((b, i) => {
    if (b.t > end || b.col < 1) return;
    const was = beats[i - 1];
    const d = was.d;
    const chord = b.move === 'chord';
    const t0 = chord ? b.t - Math.min(1.5, d * 0.8) : b.t - Math.min(d * 0.62, 0.8);
    for (const f of FINGERS) {
      const tip = b.down[f];
      if (!tip) continue;
      if (stays[f].some((q) => q.on < b.t - 1e-6 && q.off > b.t + 1e-6)) {
        if (chord) film.tags.push({ f, text: sameSpot(was.down[f], tip) ? L('stays', 'bleibt') : was.down[f]!.strings!.length < tip.strings!.length ? L('lies down', 'legt sich hin') : L('stands up', 'richtet sich auf'), t0, t1: b.t - 0.1 });
        continue;
      }
      const from = was.down[f];
      const slides = slidesTo(from, tip);
      tip.strings!.forEach((s) => film.rings.push({ f, s, x: tip.x, t0, t1: b.t - 0.1 }));
      if (from && (chord || b.move === 'neck' || slides)) film.ways.push({ pts: Array.from({ length: 17 }, (_, k): P3 => [lerp(from.x, tip.x, k / 16), lerp(from.y, tip.y, k / 16), 1.6 + (slides ? 0 : 10 * Math.sin((k / 16) * Math.PI))]), solid: slides, t0, t1: b.t - 0.1 });
      if (slides && (chord || b.move === 'neck')) film.tags.push({ f, text: L('slides', 'rutscht'), t0, t1: b.t - 0.1 });
    }
  });

  /* which part of the neck: from the nut if it can, and as far as the last finger reaches */
  const used = take.flatMap((x) => Object.values(x.down).map((q) => q!.fret!));
  const lo = used.length ? Math.min(...used) : 1;
  const hi = Math.max(3, ...used);
  const right = Math.max(fretX(hi) + 24, ...take.map((x) => x.stand.wait[4].x + 34), 150);
  const nut = lo <= 3 || (right < 235 && shown.some((x) => x.hold.notes.some((q) => q.f === 0)));
  // (the index finger may wait further back than any that plays)
  const left = nut ? nutEdge(take.map((x) => x.stand)) : Math.max(6, Math.min(fretX(lo - 1) - 17, ...take.map((x) => x.stand.wait[1].x - 26)));
  film.span = [left, Math.max(right, left + 150)];
  if (right - left > 250) {
    // too long a way for one picture: it goes along with the hand, and only as often as it has to
    const wide = 205;
    let x0 = -13.5;
    film.pan = beats.map((b) => {
      const w = b.stand.wait;
      const [a, z] = [Math.min(w[1].x, ...Object.values(b.down).map((q) => q!.x)) - 24, Math.max(w[4].x, ...Object.values(b.down).map((q) => q!.x)) + 26];
      if (a < x0 || z > x0 + wide) x0 = a < 45 ? -13.5 : clamp((a + z - wide) / 2, 6, SCALE_END - wide);
      return x0;
    });
    film.span = [-13.5, -13.5 + wide];
  }
  say(film, shown, all.length - n);
  return film;
}
const SCALE_END = 400;

/* ------------------------------------------------------------------ what is said */
const many = (n: number): string => L(['no', 'one', 'two', 'three', 'four', 'five', 'six'][n] ?? String(n), ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][n] ?? String(n));
function say(film: Film, shown: Shown[], left: number): void {
  const beats = film.beats.filter((b) => b.col >= 0 && b.t < film.slow);
  const chords = [...new Set(shown.flatMap((x) => (x.hold.chord ? [short(x.hold.chord)] : [])))];
  const tell = (t: number, text: string): void => { film.stops.push({ t, say: text }); };
  const picked = shown.every((x) => x.hold.chord) && !shown[0].step.chord;
  if (shown[0].hold.chord) {
    const first = beats[0].chord!;
    const name = short(first);
    if (picked) tell(0.35, L('Hold the whole chord: every note lies under a finger or is an open string.', 'Greif den ganzen Akkord: Jeder Ton liegt unter einem Finger oder ist eine leere Saite.'));
    else if (shown[shown.length - 1].beyond) tell(0.35, L(`The line stays on ${name}. Watch the change to ${chords[1]} that follows.`, `Die Zeile bleibt auf ${name}. Achte auf den Wechsel zu ${chords[1]} danach.`));
    else tell(0.35, chords.length > 1 ? L(`First ${name}. Then watch the change to ${chords[1]}.`, `Zuerst ${name}. Achte dann auf den Wechsel zu ${chords[1]}.`) : L(`${name}, the whole line through.`, `${name}, die ganze Zeile lang.`));
  } else {
    // who takes which fret, as far as every note is played by the finger over it
    const { pos } = shown.find((x) => x.hold.notes.some((n) => n.fg))?.hold ?? shown[0].hold;
    const here = shown.filter((x) => !x.hold.chord && x.hold.pos === pos).flatMap((x) => x.hold.notes).filter((n) => n.fg && n.f === pos + n.fg - 1);
    const who = [...new Set(here.map((n) => n.fg))].sort() as Finger[];
    if (who.length > 1) tell(0.35, pos === 1 || pos === 2 ? L(`One finger to a fret: ${listed(who.map((f) => `${nameOf(f)} ${pos + f - 1}`))}.`, `Ein Finger pro Bund: ${listed(who.map((f) => `${nameOf(f)} ${pos + f - 1}`))}.`) : L(`The hand sits at fret ${pos}, one finger to a fret: ${listed(who.map((f) => `${nameOf(f)} ${pos + f - 1}`))}.`, `Die Hand sitzt am ${pos}. Bund, ein Finger pro Bund: ${listed(who.map((f) => `${nameOf(f)} ${pos + f - 1}`))}.`));
    else {
      // one finger, or none in the fret it stands over: the first one that is needed
      const one = shown.flatMap((x) => (x.hold.chord ? [] : x.hold.notes)).find((n) => n.fg);
      const alone = !!one && shown.every((x) => x.hold.notes.every((n) => !n.fg || n.fg === one.fg));
      if (!one) tell(0.35, L('Open strings only: no finger is needed.', 'Nur leere Saiten: Es braucht keinen Finger.'));
      else if (alone) tell(0.35, L(`Only ${the(one.fg)} is needed here: fret ${one.f}.`, `Hier braucht es nur ${one.fg === 4 ? 'den kleinen Finger' : `den ${nameOf(one.fg)}`}: ${one.f}. Bund.`));
      else tell(0.35, L(`${The(one.fg)} begins: ${stringName(one.s)}, fret ${one.f}.`, `${The(one.fg)} beginnt: ${stringName(one.s)}, ${one.f}. Bund.`));
    }
  }

  /* what is worth a look on the way: never the same thing twice, and never two sentences on top of each other */
  const told = new Set<string>();
  const found: { t: number; text: string; rank: number }[] = [];
  const once = (key: string, t: number, rank: number, text: string): void => { if (!told.has(key)) { told.add(key); found.push({ t, text, rank }); } };
  beats.forEach((b, i) => {
    if (!i) return;
    const was = beats[i - 1];
    const { hold } = shown[b.col];
    const before = shown[was.col].hold;
    if (b.move === 'chord') { once(`${was.chord!.id}>${b.chord!.id}`, b.t - Math.min(1.2, was.d * 0.62), 0, changeTip(was.chord!, b.chord!)); return; }
    if (hold.chord || before.chord) return;
    const mine = hold.notes.find((n) => n.fg);
    if (b.move === 'neck') {
      const f = (mine?.fg || 1) as Finger;
      const fret = mine?.f ?? hold.pos;
      const open = was.hits.every((h) => h.f === 0);
      const up = hold.pos > before.pos;
      once(`shift${hold.pos}`, b.t - Math.min(0.9, was.d * 0.85), 0, open ? L(`While the open string rings the hand moves ${up ? 'up' : 'back'}: ${nameOf(f)} to fret ${fret}.`, `Während die leere Saite klingt, geht die Hand ${up ? 'höher' : 'zurück'}: ${nameOf(f)} in den ${fret}. Bund.`)
        : L(`Now the whole hand moves ${up ? 'up' : 'back'}, the thumb with it: ${nameOf(f)} to fret ${fret}.`, `Jetzt geht die ganze Hand ${up ? 'höher' : 'zurück'}, der Daumen mit: ${nameOf(f)} in den ${fret}. Bund.`));
      return;
    }
    if (!mine) return;
    const prev = before.notes.find((n) => n.fg);
    const tip = b.down[mine.fg as Finger];
    if (tip && tip.strings!.length > 1) {
      const [low, high] = [tip.strings![0], tip.strings![tip.strings!.length - 1]];
      const pair = high === low + 1;
      once('flat', b.t + 0.05, 1, L(`${The(mine.fg)} lies flat ${pair ? 'over both strings' : `from the ${stringName(low)} to the ${stringName(high)}`}: the same fret, no hopping.`, `${The(mine.fg)} liegt flach ${pair ? 'über beiden Saiten' : `von der ${stringName(low, true)} bis zur ${stringName(high, true)}`}: derselbe Bund, kein Hüpfen.`));
    }
    else if (prev && prev.f === mine.f && prev.s !== mine.s && prev.fg !== mine.fg) once('two', b.t - was.d * 0.3, 1, L(`Fret ${mine.f} once more, one string on: another finger, so that none has to hop.`, `Noch einmal der ${mine.f}. Bund, andere Saite: ein anderer Finger, damit keiner hüpfen muss.`));
    else if (prev && prev.s !== mine.s && prev.fg !== mine.fg && b.down[prev.fg as Finger] && beats[i + 1]?.hits.some((h) => h.s === prev.s && h.f === prev.f)) once('again', b.t + 0.05, 2, L(`${The(prev.fg)} stays where it is: it is needed again right away.`, `${The(prev.fg)} bleibt liegen: Er wird gleich wieder gebraucht.`));
    else if (prev && prev.s === mine.s && mine.f > prev.f && b.down[prev.fg as Finger]) once('up', b.t + 0.05, 3, L(`Up the string the ${nameOf(prev.fg)} may stay down behind the ${nameOf(mine.fg)}.`, `Aufwärts auf einer Saite darf ${the(prev.fg)} hinter dem ${mine.fg === 4 ? 'kleinen Finger' : nameOf(mine.fg)} liegen bleiben.`));
    if (mine.fg === 4) once('little', b.t - was.d * 0.35, 2, L(`Fret ${mine.f}: that is the little finger’s.`, `${mine.f}. Bund: Den nimmt der kleine Finger.`));
    if (!prev && before.notes.every((n) => n.f === 0) && was.col > 0) once('open', was.t + 0.1, 4, L('An open string: the fingers wait close above the strings.', 'Eine leere Saite: Die Finger warten dicht über den Saiten.'));
  });
  const picks: typeof found = [];
  for (const x of [...found].sort((a, b) => a.rank - b.rank || a.t - b.t)) if (picks.length < 3 && x.t > 1.2 && picks.every((y) => Math.abs(y.t - x.t) > 1.1)) picks.push(x);
  picks.sort((a, b) => a.t - b.t).forEach((x) => tell(x.t, x.text));

  const bars = new Set(shown.filter((x) => !x.beyond).map((x) => x.step.bar)).size;
  if (left > 0) tell(film.slow + 0.02, bars === 1 ? L('That was the first bar. The line goes on after that.', 'Das war der erste Takt. Danach geht die Zeile weiter.') : L(`Those were the first ${many(bars)} bars. The line goes on after that.`, `Das waren die ersten ${many(bars)} Takte. Danach geht die Zeile weiter.`));
  else if (shown[shown.length - 1].beyond) tell(film.slow + 0.02, L(`With ${short(beats[beats.length - 1].chord!)} the next line begins.`, `Mit ${short(beats[beats.length - 1].chord!)} beginnt die nächste Zeile.`));
  film.stops.sort((a, b) => a.t - b.t);
}

/* ------------------------------------------------------------------ a moment of it */
/** a finger that goes from one place on the strings to another: up, over, down; along its string it only lightens */
function travel(a: Tip, b: Tip, u: number, light: boolean): Tip {
  if (light) { const e = ease(u); return { ...mixTip(a, b, e), z: lerp(a.z, b.z, e) + 1.6 * Math.sin(Math.PI * u) }; }
  const e = ease((u - 0.1) / 0.74);
  const far = Math.hypot(a.x - b.x, a.y - b.y);
  const top = ease(u / 0.34) * (1 - Math.pow(clamp((u - 0.62) / 0.38), 1.7));
  return { ...mixTip(a, b, e), z: lerp(a.z, b.z, u > 0.62 ? 1 : ease(u / 0.62)) + Math.min(12, 6 + far * 0.12) * top };
}
/** A quick finger sets out before the hand and arrives after it: on the way it is never further off than it is long. */
function inReach(hand: Hand, tips: Record<Finger, Tip>, state: Now['state']): Record<Finger, Tip> {
  for (const f of FINGERS) {
    if (state[f] === 'down') continue;
    const k = knuckle(hand, f);
    for (let n = 0; n < 4; n++) {
      const q = tips[f];
      const { bad } = solveFinger(f, k, q, q.flat, q.k, q.roll);
      if (bad < 0.1) break;
      const [dx, dy] = [k[0] - q.x, k[1] - q.y];
      const by = (bad * 1.2) / (Math.hypot(dx, dy) || 1);
      tips[f] = { ...q, x: q.x + dx * by, y: q.y + dy * by };
    }
  }
  return tips;
}
interface Now { hand: Hand; tips: Record<Finger, Tip>; thumb: { x: number; y: number }; state: Record<Finger, 'idle' | 'moving' | 'down'>; i: number; pan: number }
function nowOf(film: Film, t: number): Now {
  const { beats, turns } = film;
  let stand = turns[0].to;
  let i = 0;
  let pan = film.pan?.[0] ?? 0;
  turns.forEach((q, k) => {
    if (t > q.t0) { const e = ease((t - q.t0) / (q.t1 - q.t0 || 1e-6)); if (q.to !== stand) stand = mixStand(stand, q.to, e); if (film.pan) pan = lerp(pan, film.pan[k], e); }
    if (t >= beats[k].t - 1e-6) i = k;
  });
  const state: Now['state'] = { 1: 'idle', 2: 'idle', 3: 'idle', 4: 'idle' };
  const p = film.pace(t);
  const tips = each((f): Tip => {
    const wait = stand.wait[f];
    let last: Stay | undefined;
    let next: Stay | undefined;
    for (const q of film.stays[f]) {
      if (t >= q.on - 1e-9 && t < q.off) {
        state[f] = 'down';
        let tip = q.keys[0].tip;
        for (const key of q.keys.slice(1)) if (t > key.t0) { const u = (t - key.t0) / (key.t1 - key.t0 || 1e-6); const e = ease(u); tip = { ...mixTip(tip, key.tip, e), on: 1, strings: u < 0.6 ? tip.strings : key.tip.strings, fret: key.tip.fret, d: key.tip.d }; }
        return tip;
      }
      if (q.off <= t) last = q;
      else if (q.on > t && !next) next = q;
    }
    const up = 0.3 * p;
    const dn = 0.36 * p;
    const end = last?.keys[last.keys.length - 1].tip;
    const goal = next?.keys[0].tip;
    // along its own string it never leaves it, however long the way takes
    const slides = !!last && !!next?.slid;
    if (last && next && next.on - last.off < (slides ? 1.3 : up + dn + 0.06)) {
      const u = (t - last.off) / (next.on - last.off);
      if (u > 0.05) state[f] = 'moving';
      return travel(end!, goal!, u, slides);
    }
    // off the string first and then away; over the spot first and then down
    if (last && t < last.off + up) { const u = (t - last.off) / up; return { ...mixTip(end!, wait, ease(u)), z: lerp(end!.z, wait.z, ease(u * 1.35)) }; }
    if (next && t > next.on - dn) { const u = 1 - (next.on - t) / dn; if (u > 0.12) state[f] = 'moving'; return { ...mixTip(wait, goal!, ease(u * 1.3)), z: lerp(wait.z, goal!.z, ease((u - 0.14) / 0.86)) }; }
    return wait;
  });
  return { hand: stand.hand, tips: inReach(stand.hand, giveWay(stand.hand, tips), state), thumb: stand.thumb, state, i, pan };
}

function momentOf(film: Film, t: number, still: boolean): { m: Moment; now: Now; col: number; lit: number } {
  const now = nowOf(film, t);
  const { hand, tips, state } = now;
  const b = film.beats[now.i];
  const seen = (t0: number, t1: number, d = 0.22): number => (still ? (t > t0 - 0.6 && t < t1 ? 1 : 0) : ease((t - t0) / d) * (1 - ease((t - t1) / 0.12)));
  const vib: (Swing | null)[] = [null, null, null, null, null, null];
  for (const e of film.rung) { if (e.t > t + 1e-6) break; vib[e.s] = { fret: e.fret, a: e.a * Math.exp(-(t - e.t) / e.tau), ph: still ? 1.2 + e.s : t * 31 + e.s * 1.7 }; }
  const next = film.beats[now.i + 1];
  // a change of chord: from the middle of the way on the strings belong to the new one
  const chord = next?.move === 'chord' && t > (film.turns[now.i + 1].t0 + next.t) / 2 ? next.chord : b.chord;
  const press = [0, 0, 0, 0, 0, 0];
  for (const f of FINGERS) if (state[f] === 'down') for (const s of tips[f].strings ?? []) press[s] = Math.max(press[s], tips[f].fret ?? 0);
  // before the first note and after the last every waiting finger wears its number
  const waits = b.col < 0 && (!next || next.t - t > 0.05);
  const dots = FINGERS.flatMap((f): Dot[] => {
    if (state[f] === 'idle') return waits ? [{ f, state: 'air', strings: [], fret: 0, own: [] }] : [];
    const goal = state[f] === 'down' ? tips[f] : film.stays[f].find((q) => q.on > t)?.keys[0].tip;
    if (!goal?.strings) return [];
    const across = goal.strings.length > 1 ? [0, 1, 2, 3, 4, 5].filter((s) => s >= goal.strings![0] && s <= goal.strings![goal.strings!.length - 1]) : goal.strings;
    return [{ f, state: state[f] === 'down' ? 'down' : 'moving', strings: across, fret: goal.fret!, own: across.filter((s) => press[s] <= goal.fret! && (!chord || chord.frets[s] >= 0)) }];
  });
  const open = [0, 1, 2, 3, 4, 5].map((s) => (chord ? chord.frets[s] === 0 : b.hits.some((h) => h.s === s && h.f === 0) || (!!next && next.t - t < next.t - b.t && next.t - t < 0.5 && next.hits.some((h) => h.s === s && h.f === 0))));
  let pick: Moment['pick'] = null;
  if (film.picks.length) {
    const k = film.picks.findIndex((q) => q.t > t - 0.12);
    const q = film.picks[k < 0 ? film.picks.length - 1 : k];
    const before = k > 0 ? film.picks[k - 1] : null;
    const stroke = 0.1 + 0.012 * Math.abs(q.b - q.a);
    const u = clamp((t - q.t + 0.05) / stroke);
    const lead = before ? Math.min(0.4, (q.t - before.t) * 0.55) : 0.4;
    const away = before ? ease((t - (q.t - 0.05 - lead)) / lead) : 1;
    const near = Math.max(1 - ease((q.t - t - 0.5) / 0.3), before ? 1 - ease((t - before.t - 0.5) / 0.3) : 0) * (k < 0 ? 1 - ease((t - q.t - 0.5) / 0.3) : 1);
    pick = { y: u > 0 ? lerp(q.a, q.b, u) : lerp(before ? before.b : q.a, q.a, away), a: near, tilt: u > 0 ? u * 2 - 1 : -away };
  }
  const m: Moment = {
    hand, sol: solveHand(hand, tips), fade: 1, thumb: { ...now.thumb, a: 0 }, vib, muted: [0, 1, 2, 3, 4, 5].map((s) => !!chord && chord.frets[s] < 0), open, dead: [], bend: null, dots,
    rings: film.rings.map((r): Ring => ({ f: r.f, s: r.s, x: r.x, kind: 'new', a: seen(r.t0, r.t1) })).filter((r) => r.a > 0.01),
    ways: film.ways.map((r): Way => ({ pts: r.pts, solid: r.solid, a: seen(r.t0, r.t1) })).filter((r) => r.a > 0.01),
    tags: film.tags.map((r): Tag => ({ f: r.f, text: r.text, a: seen(r.t0, r.t1) })).filter((r) => r.a > 0.01),
    tie: [], pick, cutAt: 0, cutA: 0,
  };
  return { m, now, col: b.col, lit: b.col < 0 ? 0 : Math.max(0.35, Math.exp(-(t - b.t) / 1.1)) };
}

/* ------------------------------------------------------------------ the tab beside the neck */
interface Box { x: number; y: number; w: number; h: number }
function tab(g: G, film: Film, at: number, b: Box): void {
  const { cols } = film;
  const named = cols.some((c) => c.chord);
  const digits = cols.some((c) => c.notes.length);
  const plain = (s: string, x: number, y: number, size: number, color: string, weight = 600, align: CanvasTextAlign = 'center'): void => write(g, false, s, x, y, size, color, weight, align);
  // the room a note gets grows with its length, but not as fast
  const room = cols.map((c) => Math.max(1, Math.pow(c.len / Math.min(...cols.map((q) => q.len)), 0.45)) * (c.notes.length || c.stroke ? 1 : 0.8) + (c.notes.length > 1 && c.stroke ? 0.5 : 0));
  const pad = 0.55;
  const need = (from: number, to: number): number => room.slice(from, to).reduce((a, v) => a + v, 0) + cols.slice(from + 1, to).filter((c) => c.bar).length * pad + pad;
  const lead = digits ? 42 : 24;
  let rows: [number, number][] = [[0, cols.length]];
  if ((b.w - lead) / need(0, cols.length) < 20 && cols.length > 7) {
    // two rows, cut where a bar begins, as near the middle as there is one
    const cuts = cols.map((c, i) => (c.bar ? i : -1)).filter((i) => i > 1 && i < cols.length - 1);
    const mid = need(0, cols.length) / 2;
    const fair = cuts.filter((i) => need(0, i) > mid * 0.6 && need(i, cols.length) > mid * 0.6);
    const cut = (fair.length ? fair : [Math.round(cols.length / 2)]).reduce((a, i) => (Math.abs(need(0, i) - mid) < Math.abs(need(0, a) - mid) ? i : a));
    rows = [[0, cut], [cut, cols.length]];
  }
  const scale = Math.min(62, ...rows.map(([p, q]) => (b.w - lead - 8) / need(p, q)));
  const tall = b.h / rows.length;
  const top = named ? 27 : 10;
  const foot = !digits ? 8 : rows.length > 1 ? 28 : 40;
  const gap = clamp((tall - top - foot - (rows.length > 1 ? 4 : 14)) / 5, 8, rows.length > 1 ? 19 : 28);
  const fs = Math.min(gap * 1.12, scale * 0.86, 28);
  const small = clamp(fs * 0.86, 12, 22);
  /** the fingers stand clear of a number on the lowest string */
  const under0 = fs * 0.5 + small * 0.5 + (rows.length > 1 ? 4 : 6);
  rows.forEach(([p, q], r) => {
    const high = top + 5 * gap + foot;
    const y0 = b.y + r * tall + (tall - high) / 2 + top;
    const yOf = (s: number): number => y0 + (5 - s) * gap;
    let x = b.x + lead;
    const xs: number[] = [];
    const bars: number[] = [x];
    for (let i = p; i < q; i++) {
      if (i > p && cols[i].bar) { bars.push(x + pad * scale * 0.5); x += pad * scale; }
      xs.push(x + scale * (0.52 + (cols[i].notes.length > 1 && cols[i].stroke ? 0.25 : 0)));
      x += room[i] * scale;
    }
    const right = x + pad * scale * 0.4;
    // the strings, with a gap where a number stands
    g.lineCap = 'butt';
    for (let s = 0; s < 6; s++) {
      let from = b.x + lead;
      g.strokeStyle = '#a89a8c';
      g.lineWidth = 1.3;
      g.beginPath();
      for (let i = p; i < q; i++) for (const n of cols[i].notes) if (n.s === s) { const half = fs * 0.36 * String(n.f).length + 3; g.moveTo(from, yOf(s)); g.lineTo(xs[i - p] - half, yOf(s)); from = xs[i - p] + half; }
      g.moveTo(from, yOf(s));
      g.lineTo(right, yOf(s));
      g.stroke();
      plain(STRING_NAMES[s], b.x + 10, yOf(s) + 0.5, Math.min(14, gap * 0.92), PAL.faint);
    }
    g.strokeStyle = PAL.faint;
    g.lineWidth = 1.6;
    g.beginPath();
    for (const v of [...bars, right]) { g.moveTo(v, yOf(5)); g.lineTo(v, yOf(0)); }
    g.stroke();
    for (let i = p; i < q; i++) {
      const c = cols[i];
      const cx = xs[i - p];
      const cur = i === at;
      const near = Math.min(...[xs[i - p - 1], xs[i - p + 1]].map((v) => (v === undefined ? 99 : Math.abs(v - cx))));
      const ink = cur ? PAL.now : at >= 0 && i < at ? '#8b7f80' : PAL.text;
      if (c.chord) plain(c.beyond ? `→ ${c.chord}` : c.chord, cx, y0 - 17, 19, cur || (cols[at] && !cols.slice(i + 1, at + 1).some((v) => v.chord) && i < at) ? PAL.now : PAL.text, 700);
      if (c.stroke && !c.notes.length) {
        const up = c.stroke === 'up';
        const [lo, hi] = c.over!;
        const [a, z] = up ? [yOf(Math.max(lo - 0.25, hi - 2.6)), yOf(hi - 0.2)] : [yOf(lo - 0.25), yOf(hi + 0.1)];
        g.strokeStyle = ink;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.lineWidth = cur ? 4.6 : 3.2;
        g.beginPath(); g.moveTo(cx - 5, a); g.lineTo(cx + 5, z); g.stroke();
        if (up) { g.lineWidth = cur ? 3.4 : 2.4; g.beginPath(); g.moveTo(cx - 3, z + 1.5); g.lineTo(cx + 5, z); g.lineTo(cx + 7.5, z + 8); g.stroke(); }
      }
      for (const n of c.notes) {
        const y = yOf(n.s);
        if (cur) { g.fillStyle = PAL.now; g.beginPath(); g.arc(cx, y, Math.min(Math.max(gap * (c.notes.length > 1 ? 0.48 : 0.66), fs * 0.36 * String(n.f).length + 3), near - fs * 0.34), 0, 7); g.fill(); }
        plain(String(n.f), cx, y + 0.8, c.notes.length > 1 ? Math.min(fs, gap * 1.02) : fs, cur ? '#fff' : ink, 700);
      }
      // the finger under its note; an open string has none
      const under = c.notes.filter((n) => n.fg);
      if (under.length) plain(under.map((n) => n.fg).join(' '), cx, yOf(0) + under0, under.length > 1 ? small * 0.86 : small, cur ? PAL.now : at >= 0 && i < at ? '#8b7f80' : PAL.muted, cur ? 700 : 600);
    }
  });
  if (digits) {
    const y = b.y + (tall - (top + 5 * gap + foot)) / 2 + top + 5 * gap + under0;
    plain(L('finger', 'Finger'), b.x, y, 12.5, PAL.faint, 500, 'left');
  }
}

/* ------------------------------------------------------------------ the whole sheet */
/** the room above the neck, in millimetres: as much as the hand needs at its highest in the whole line, and at least 53 */
function roomFor(film: Film): number {
  return (film.room ??= Math.max(53, ...film.beats.flatMap((b, i) => (b.t < 0 ? [0] : [b.t, b.t + Math.min(b.d, (film.beats[i + 1]?.t ?? b.t) - b.t) / 2])).map((t) => { const { hand, tips } = nowOf(film, t); return roomOf(solveHand(hand, tips)); })));
}
function paint(film: Film, g: G, t: number, look: Look): void {
  const { w, h, lefty } = look;
  if (w < 40 || h < 40) return;
  const { m, now, col, lit } = momentOf(film, t, look.still);
  const wide = w >= 560 && w > h * 1.5;
  const long = film.span[1] - film.span[0];
  const room = roomFor(film);
  const across = room + NECK_H + FOOT;
  // the neck as large as the sheet is high; the tab has what is left, but never less than it needs
  const least = Math.min(w * 0.56, 90 + film.cols.length * 34);
  const mm = wide ? Math.min(h / across, (w - least - 14) / long) : Math.min(w / long, (h * 0.62) / across);
  const neck: Box = wide ? { x: 0, y: 0, w: Math.min(w - least - 14, Math.max(long * mm, w * 0.42)), h } : { x: 0, y: 0, w, h: across * mm };
  const s = mm / K;
  const up = clamp(neck.h / mm - NECK_H - FOOT, room, room + 14);
  const H = up + NECK_H + FOOT;
  const W = neck.w / s;
  aim({ W, H: H * K, x0: film.pan ? now.pan : film.span[0], cy: (up + NECK_H / 2) * K, px: look.dpr * s, end: W, big: clamp(4.4 / mm, 1, 1.45) });
  g.save();
  // for the left-handed the neck lies mirrored on the other side; tab is read from the left by everybody
  if (lefty) { g.translate(w, 0); g.scale(-1, 1); }
  g.translate(neck.x, neck.y + (wide ? (h - H * mm) / 2 : 0));
  g.scale(s, s);
  paintTop(g, m, lefty, look.hand);
  halo(g, film, m, now, lit);
  g.restore();
  const low = wide ? 0 : H * mm + 4;
  tab(g, film, col, wide ? { x: lefty ? 10 : neck.w + 16, y: 0, w: w - neck.w - 26, h: Math.min(h, 330) + Math.max(0, (h - 330) * 0.6) } : { x: 8, y: low, w: w - 14, h: h - low });
}
/** a ring of light round the note that sounds, on its string: the other fingers that lie there keep still */
function halo(g: G, film: Film, m: Moment, now: Now, lit: number): void {
  if (lit <= 0) return;
  const b = film.beats[now.i];
  if (b.stroke) return;
  g.save();
  g.strokeStyle = PAL.now;
  g.globalAlpha *= lit;
  for (const n of b.hits) {
    if (!m.vib[n.s] || m.vib[n.s]!.a < 0.04) continue;
    const f = FINGERS.find((q) => now.state[q] === 'down' && now.tips[q].fret === n.f && now.tips[q].strings?.includes(n.s));
    const own = f ? (now.tips[f].strings!.length < 2 ? now.tips[f].x : alongAt(m.sol[f], stringY(n.s))) : null;
    if (n.f === 0) {
      const p = pj([0, stringY(n.s), 1.6]);
      g.lineWidth = 4;
      g.beginPath(); g.arc(Math.max(52, p[0] - 27), p[1], 11, 0, 7); g.stroke();
    } else if (own !== null) {
      const p = pj([own, stringY(n.s), 1.6]);
      g.lineWidth = 7;
      g.beginPath(); g.arc(p[0], p[1], 29, 0, 7); g.stroke();
    }
  }
  g.restore();
}

/* ------------------------------------------------------------------ the clip */
const cache = new WeakMap<Material, Map<string, Clip>>();
const films = new WeakMap<Clip, Film>();
/**
 * The fretting hand plays this line. from, to: the steps of the line to show, both included; without them the whole line,
 * or its first bars where it is long. Ask hasLineClip first: a line no hand can hold as it is written has no picture.
 */
export function lineClip(m: Material, line: number, o: { from?: number; to?: number } = {}): Clip {
  const key = `${lang()}|${line}|${o.from ?? ''}|${o.to ?? ''}`;
  let own = cache.get(m);
  if (!own) cache.set(m, (own = new Map()));
  const known = own.get(key);
  if (known) return known;
  const title = L(`${m.title}, line ${line + 1}: which finger goes where`, `${m.title}, Zeile ${line + 1}: welcher Finger wohin`);
  const shown = shownOf(m, line, o);
  // nothing to show: the neck stands still and says so
  if (!shown) return { title, alt: title, length: 1, stops: [], sounds: [], rest: 0, draw: () => undefined };
  const film = build(m, shown);
  const words = film.cols.map((c) => (c.stroke ? (c.chord ?? '') : c.notes.map((n) => L(`${STRING_NAMES[n.s]} string ${n.f ? `fret ${n.f}, ${nameOf(n.fg)}` : 'open'}`, `${stringName(n.s)} ${n.f ? `${n.f}. Bund, ${nameOf(n.fg)}` : 'leer'}`)).join(' + '))).filter(Boolean);
  const clip: Clip = {
    title, alt: L(`A hand on the neck plays the line, beside it the line as tab: ${words.join('; ')}.`, `Eine Hand auf dem Hals spielt die Zeile, daneben die Zeile als Tabulatur: ${words.join('; ')}.`),
    length: film.length, stops: film.stops, sounds: film.sounds, rest: (film.fast?.to ?? film.length) + 60, ...(film.fast ? { fast: film.fast } : {}),
    draw: (g, t, look) => paint(film, g, t, look),
  };
  own.set(key, clip);
  films.set(clip, film);
  return clip;
}
/** What a clip shows at a moment, in numbers: for the tests, which measure fingers and not pixels. */
export function insideLine(clip: Clip, t: number): { sol: Record<Finger, Bent>; tips: Record<Finger, Tip>; state: Now['state']; moment: Moment; beats: Beat[]; stays: Film['stays']; cols: Col[] } {
  const film = films.get(clip)!;
  const { m, now } = momentOf(film, t, false);
  return { sol: m.sol, tips: now.tips, state: now.state, moment: m, beats: film.beats, stays: film.stays, cols: film.cols };
}
