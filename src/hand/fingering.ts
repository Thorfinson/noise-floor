/**
 * Which finger plays which note of a song on the guitar.
 *
 * Where the material names a finger it is taken as it stands; where a chord is held (a picking pattern, a strum) the
 * fingers are those of the chord. For everything else a fingering is worked out as a teacher would write it: the hand
 * has a position, one finger to a fret from there, and it stays in it as long as it can. What costs something: the
 * little finger, a finger beside its own fret, the same finger on another string for the very next note, and moving
 * the hand, which is cheap only while an open string or a long note gives it the time. The cheapest way through the
 * whole song wins (the usual search from note to note), so that a line does not begin in a place the line before it
 * could not have left.
 *
 * It is one good way to play the line, not the only one. What no hand can hold at once is said to be so (null): there
 * is then nothing to show.
 */
import { shapeOf, type TabNote } from '../music/content';
import type { Material, Step } from '../music/material';
import { CHORDS, type Chord } from '../music/theory';
import { fretX, type Finger } from './model';

/** One note as it is held: string, fret and finger, 0 for an open string. */
export interface Held { s: number; f: number; fg: Finger | 0 }
export interface Fingered {
  /** the notes struck at this step; empty for a strum */
  notes: Held[];
  /** the fret of the index finger; while an open string sounds, that of the note before */
  pos: number;
  /** the chord the hand holds here, if it holds one */
  chord?: Chord;
  /** what the hand holds down while a chord is played one note after another: these notes, and those around them */
  grip?: Held[];
}

/** From the index to the little finger as far as an adult hand opens, in millimetres along the neck: five frets near the nut are too many. */
const REACH = 112;
/** The highest fret a picture of the neck can show. */
export const LAST_FRET = 15;

/* ------------------------------------------------------------------ chords */
/** the shape of a chord that has all these notes in it: the one the app shows, or its other size */
function holds(id: string | undefined, notes: readonly TabNote[]): Chord | null {
  if (!id || !CHORDS[id]) return null;
  const base = id.replace(/-easy$/, '');
  const shapes = [shapeOf(id), CHORDS[id], CHORDS[`${base}-easy`], CHORDS[base]];
  return shapes.find((c) => c && notes.every((n) => c.frets[n.s] === n.f)) ?? null;
}
const together = (n: TabNote): TabNote[] => [n, ...(n.more ?? [])];

/* ------------------------------------------------------------------ one step: every way to hold it */
interface Way { pos: number; notes: Held[]; c: number }

/** what a finger costs so many frets beside the one it stands over */
function beside(fg: number, off: number): number | null {
  if (off === 0) return 0;
  if (off === -1) return [0, 0.9, 0.5, 0.3, 0.35][fg];
  // three fingers in one fret, as in an open A chord
  if (off === -2 && fg === 3) return 0.7;
  // the little finger reaches a fret further than its own
  return off === 1 && fg === 4 ? 0.9 : null;
}
function waysOf(notes: readonly TabNote[]): Way[] {
  const held = notes.filter((n) => n.f > 0);
  const out: Way[] = [];
  const lo = Math.min(...held.map((n) => n.f));
  const hi = Math.max(...held.map((n) => n.f));
  for (let pos = Math.max(1, hi - 4); pos <= lo + 1; pos++) {
    const take = (i: number, got: Held[], c: number): void => {
      if (i === held.length) { const w = sound(got, notes); if (w !== null) out.push({ pos, notes: got, c: c + w + (hi <= 4 ? 0.03 * (pos - 1) : 0) }); return; }
      const n = held[i];
      for (const fg of [1, 2, 3, 4] as Finger[]) {
        if (n.fg && n.fg !== fg) continue;
        const b = beside(fg, n.f - (pos + fg - 1));
        // a finger the material names stands where it is told to
        if (b === null || (n.fg && b > 0)) continue;
        take(i + 1, [...got, { s: n.s, f: n.f, fg }], c + b + (fg === 4 && !n.fg ? 0.3 : 0));
      }
    };
    take(0, [], 0);
  }
  return out;
}
/** Can these notes be held at once, and how awkward is it? Null when they cannot. */
function sound(h: Held[], struck: readonly TabNote[]): number | null {
  if (h.length && fretX(Math.max(...h.map((n) => n.f))) - fretX(Math.min(...h.map((n) => n.f))) > REACH) return null;
  // one finger for two notes: it lies flat, which is the index finger's business
  let c = [1, 2, 3, 4].reduce((a, fg) => a + (h.filter((n) => n.fg === fg).length > 1 ? (fg > 1 ? 1 : 0.35) : 0), 0);
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
    const [a, b] = h[i].fg < h[j].fg ? [h[i], h[j]] : [h[j], h[i]];
    if (a.fg === b.fg) {
      // nothing under a lying finger may have to ring open
      if (a.f !== b.f) return null;
      const [p, q] = [Math.min(a.s, b.s), Math.max(a.s, b.s)];
      if (struck.some((n) => n.s > p && n.s < q && n.f < a.f)) return null;
    } else if (a.f > b.f) return null;
    else if (a.f === b.f && a.s > b.s) c += 0.8;
  }
  return c;
}

/* ------------------------------------------------------------------ from one step to the next */
/** what lies between two notes that are held: seconds, and whether an open string sounds in between */
interface Gap { sec: number; open: boolean }
function wayTo(a: Way, b: Way, gap: Gap): number {
  const by = Math.abs(a.pos - b.pos);
  const shift = by ? (1 + 0.3 * by) * (gap.open ? 0.35 : Math.min(1.6, Math.max(0.9, 0.6 / gap.sec))) : 0;
  const hurry = gap.open ? 0.25 : Math.min(1.5, Math.max(0.5, 0.5 / gap.sec));
  // struck once more: the fingers are there
  if (b.notes.every((y) => a.notes.some((x) => x.fg === y.fg && x.s === y.s && x.f === y.f))) return shift - 0.8 * b.c;
  let c = 0;
  for (const y of b.notes) for (const x of a.notes) {
    const same = x.s === y.s && x.f === y.f;
    if (x.fg === y.fg) {
      if (same) continue;
      if (x.s === y.s) c += (1.1 + 0.25 * Math.abs(x.f - y.f)) * hurry;
      else if (x.f === y.f && Math.abs(x.s - y.s) === 1) c += (x.fg > 1 ? (gap.open ? 1.1 : 2.1) : x.f < 5 ? 1.3 : 0.7) * hurry;
      else c += 1.9 * hurry;
    } else if (same) c += 1.4;
    // against the order of the fingers: only where the whole hand moves, and not a little
    else if (x.fg < y.fg ? x.f > y.f : x.f < y.f) c += (by > 1 ? 0.4 : 2.5) * hurry;
    else if (x.f === y.f && (x.fg < y.fg ? x.s > y.s : x.s < y.s)) c += gap.open ? 0.4 : 1.6;
  }
  return c + shift;
}

/* ------------------------------------------------------------------ the whole song */
/**
 * Where a tune goes over a bass, what is played one after another within a click is one chord to the hand, held as long
 * as it lasts. Only as many of the notes as lie on strings of their own and as a hand can hold.
 */
function broken(m: Material, line: number, from: number): number[] {
  const { steps } = m.lines[line];
  const click = (i: number): number => Math.floor(steps[i].at / m.beat + 1e-6);
  const got = [from];
  for (let i = from + 1; i < steps.length && steps[i].tab && steps[i].bar === steps[from].bar && click(i) === click(from); i++) {
    const strings = got.flatMap((k) => together(steps[k].tab!).map((n) => n.s));
    if (together(steps[i].tab!).some((n) => strings.includes(n.s)) || !waysOf(union(steps, [...got, i])).length) break;
    got.push(i);
  }
  return got;
}
const union = (steps: readonly Step[], which: readonly number[]): TabNote[] => which.flatMap((i) => together(steps[i].tab!));
const known = new WeakMap<Material, (Fingered | null)[][]>();
/** Every step of every line with its fingers; null for a step no hand can play as it is written. */
export function fingersOf(m: Material): (Fingered | null)[][] {
  const had = known.get(m);
  if (had) return had;
  const out: (Fingered | null)[][] = m.lines.map((l) => l.steps.map(() => null));
  // the notes that have to be worked out, with the time between them
  const row: { line: number; steps: number[]; ways: Way[]; gap: Gap }[] = [];
  const opens: [number, number][] = [];
  let since = 0;
  let open = false;
  m.lines.forEach((l, line) => l.steps.forEach((s: Step, i) => {
    const prev = row[row.length - 1];
    // held together with the notes before it: nothing new for the hand
    if (prev?.line === line && prev.steps.includes(i)) { since += ((l.steps[i + 1]?.at ?? l.units) - s.at) * m.noteDur; return; }
    const dur = ((l.steps[i + 1]?.at ?? l.units) - s.at) * m.noteDur;
    const step = (): void => { since += dur; };
    if (s.chord) {
      const c = CHORDS[s.chord] && shapeOf(s.chord);
      if (c) out[line][i] = { notes: [], pos: 1, chord: c };
      return step();
    }
    if (!s.tab) return step();
    const notes = together(s.tab);
    const chord = holds(m.chordOf(s.bar), notes);
    if (chord) { out[line][i] = { notes: notes.map((n): Held => ({ s: n.s, f: n.f, fg: chord.fingers[n.s] as Finger | 0 })), pos: 1, chord }; return step(); }
    if (notes.every((n) => n.f === 0)) { out[line][i] = { notes: notes.map((n): Held => ({ s: n.s, f: 0, fg: 0 })), pos: 1 }; opens.push([line, i]); open = true; return step(); }
    if (notes.some((n) => n.f > LAST_FRET)) return step();
    const steps = m.lines[line].steps.some((x) => x.bar === s.bar && x.tab?.more?.length) ? broken(m, line, i) : [i];
    const ways = steps.length > 1 ? waysOf(union(l.steps, steps)) : waysOf(notes);
    if (ways.length) { row.push({ line, steps, ways, gap: { sec: Math.max(0.05, since), open } }); since = 0; open = false; }
    step();
  }));

  let best: { c: number; from: number }[][] = [];
  row.forEach((r, k) => {
    const last = best[k - 1];
    best.push(r.ways.map((w) => {
      if (!last) return { c: w.c, from: -1 };
      let c = Infinity;
      let from = 0;
      last.forEach((p, j) => { const q = p.c + wayTo(row[k - 1].ways[j], w, r.gap); if (q < c - 1e-9) { c = q; from = j; } });
      return { c: c + w.c, from };
    }));
  });
  if (row.length) {
    let at = best[best.length - 1].reduce((a, x, j, all) => (x.c < all[a].c - 1e-9 ? j : a), 0);
    for (let k = row.length - 1; k >= 0; k--) {
      const { line, steps, ways } = row[k];
      const way = ways[at];
      for (const i of steps) out[line][i] = { pos: way.pos, notes: together(m.lines[line].steps[i].tab!).map((n) => way.notes.find((h) => h.s === n.s && h.f === n.f) ?? { s: n.s, f: 0, fg: 0 }), ...(steps.length > 1 ? { grip: way.notes } : {}) };
      at = best[k][at].from;
    }
  }
  best = [];
  // an open string leaves the hand where it is; before the first note it waits where that will be
  let pos = row.length ? out[row[0].line][row[0].steps[0]]!.pos : 1;
  for (const l of out) for (const f of l) if (f && !f.chord) { if (f.notes.some((n) => n.fg)) pos = f.pos; else f.pos = pos; }
  known.set(m, out);
  return out;
}
