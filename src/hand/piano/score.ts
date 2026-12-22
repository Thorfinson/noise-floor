/**
 * From a phrase of a piece to what each hand has to strike, and when: the bridge between a lesson's lines
 * (music/material.ts) and the moving hand (phrase.ts). No drawing, no words.
 *
 * The fingers are the ones the piece has: what the picture shows is what the keyboard and the falling notes say. A key
 * without a finger (a piece somebody brought along) gets one the way the piano book finds them.
 */
import { fingering } from '../../music/pianobook';
import { pianoChord } from '../../music/theory';
import type { PianoNote } from '../../music/content';
import type { Line, Material } from '../../music/material';
import type { Note } from './skeleton';
import type { Stroke } from './phrase';

/** One step of the phrase as the picture plays it. */
export interface Beat {
  /** seconds of the slow pass */
  t: number;
  dur: number;
  right: Note[];
  left: Note[];
  chord?: string;
  /** the chord its keys belong to, where they come one after the other */
  over?: string;
  /** the first of a bar */
  bar: boolean;
  /** which step of the line it is */
  step: number;
}
export interface Score {
  beats: Beat[];
  right: Stroke[];
  left: Stroke[];
  /** how many times longer everything takes than at the tempo of the piece */
  slow: number;
  /** when the last sound is over */
  end: number;
  /** the line goes on after the last beat shown; bars: how many whole bars are shown, 0 where the piece has none */
  cut: boolean;
  bars: number;
}

/** seconds a single key lasts at least in the slow pass, and a whole chord */
const NOTE = 0.8, CHORD = 1.5;
/** longer than this nobody follows a picture in one go */
const LONGEST = 14;
/** what comes before the first key: the hand lies ready */
export const LEAD = 1.1;

const handsOf = (n: PianoNote, fg: number): { right: Note[]; left: Note[] } => {
  if (n.chord) {
    const c = pianoChord(n.chord);
    // two keys far apart that are no chord: one for each hand
    if (n.chord.startsWith('keys:') && c.midis.length === 2 && c.midis[1] - c.midis[0] > 12) return { left: [{ key: c.midis[0], fg: 5 }], right: [{ key: c.midis[1], fg: 1 }] };
    return { left: [], right: c.midis.map((key, i) => ({ key, fg: c.fingers[i] })) };
  }
  if (n.left) return { left: [{ key: n.midi, fg: n.fg ?? 5 }], right: [] };
  return { left: n.bass ? [{ key: n.bass, fg: 5 }] : [], right: [{ key: n.midi, fg }] };
};

/** The steps of a line that are shown, with the hands and the clock. */
export function scoreOf(m: Material, line: number, o: { from?: number; to?: number } = {}): Score | null {
  const l: Line | undefined = m.lines[line];
  if (!m.piano || !l) return null;
  const from = Math.max(0, o.from ?? 0), until = Math.min(l.steps.length - 1, o.to ?? l.steps.length - 1);
  const steps = l.steps.slice(from, until + 1).filter((s) => s.key);
  if (!steps.length) return null;
  const own = fingering([l.steps.map((s) => s.key?.midi ?? 60)])[0];
  const lens = steps.map((s) => (l.steps[l.steps.indexOf(s) + 1]?.at ?? l.units) - s.at);
  const chords = steps.some((s) => s.key!.chord);
  // the pace of the quick notes decides, but not one single grace note among long ones
  const short = [...lens].sort((a, b) => a - b)[Math.floor(lens.length / 5)] * m.noteDur;
  let slow = Math.min(5.5, Math.max(chords ? 1.15 : 1.6, (chords ? CHORD : NOTE) / short));
  const u0 = steps[0].at, total = l.units - u0 - (o.to === undefined ? 0 : l.units - (steps[steps.length - 1].at + lens[lens.length - 1]));
  // a line that is a little too long goes a little quicker; one that is much too long is shown from its beginning
  if (total * m.noteDur * slow > LONGEST) slow = Math.max(slow * 0.72, LONGEST / (total * m.noteDur));
  const unit = m.noteDur * slow, heavy = l.clicks.filter((c) => c.accent && c.u >= u0 - 1e-6).map((c) => c.u);
  let end = u0 + total;
  if (total * unit > LONGEST + 0.2) {
    const fits = (u: number): boolean => (u - u0) * unit <= LONGEST && u > u0 + 1e-6;
    end = heavy.filter(fits).pop() ?? steps.map((s) => s.at).filter(fits).pop() ?? end;
  }
  const shown = steps.filter((s) => s.at < end - 1e-6);
  const beats = shown.map((s, i): Beat => {
    const n = s.key!, k = l.steps.indexOf(s), len = Math.min(lens[i], end - s.at);
    return { t: LEAD + (s.at - u0) * unit, dur: len * unit, ...handsOf(n, n.fg || own[k]), ...(n.chord ? { chord: n.chord } : {}), ...(s.over ? { over: s.over } : {}), bar: heavy.some((u) => Math.abs(u - s.at) < 1e-6), step: k };
  });
  const close = (b: Beat): number => b.t + b.dur;
  const right = beats.filter((b) => b.right.length).map((b, i, all): Stroke => {
    // a chord broken into its keys: from its first key on the hand lies over all of them, if one hand can have them so
    let fresh: Note[] | undefined;
    if (b.over && b.over !== all[i - 1]?.over) {
      fresh = [];
      for (let j = i; j < all.length && all[j].over === b.over; j++) for (const n of all[j].right) if (!fresh.some((q) => q.key === n.key && q.fg === n.fg)) fresh.push(n);
      if (new Set(fresh.map((n) => n.fg)).size < fresh.length || new Set(fresh.map((n) => n.key)).size < fresh.length) fresh = undefined;
    }
    return { on: b.t, off: close(b), notes: b.right, ...(fresh && fresh.length > 1 ? { fresh } : {}) };
  });
  const left = beats.filter((b) => b.left.length).map((b): Stroke => {
    // a bass under a melody lies there until the bar is over or the next one comes; one that comes before its chord is as long as it is written
    const i = beats.indexOf(b), next = beats.findIndex((q, j) => j > i && (q.left.length > 0 || q.bar));
    return { on: b.t, off: b.right.length ? (next < 0 ? close(beats[beats.length - 1]) : beats[next].t) - Math.min(0.12, b.dur * 0.2) : close(b), notes: b.left };
  });
  const last = beats[beats.length - 1], cut = end < u0 + total - 1e-6;
  return { beats, right, left, slow, end: close(last), cut, bars: heavy.filter((u) => u < end - 1e-6).length };
}
