/**
 * The partner: the other part of a song (music/duet.ts), played by the app on the other instrument while the player
 * plays theirs. A melody is played as written, in an octave that keeps clear of the player's chords. Chords are
 * strummed on the guitar as the chart has them, or played on the piano as an accompaniment: the bass on the heavy
 * beats, the chord on the light ones.
 *
 * What there is to play is worked out as single events (partnerEvents), so that a partner who follows the player's
 * tempo can play them one by one; a partner in a steady tempo is mixed into one sound (partnerSound).
 */
import type { Duet } from '../music/duet';
import { CHORDS, chordNotes, pianoChord, transposed } from '../music/theory';
import { bassOf } from './backing';
import { mixInto, strum, tone } from './synth';

export interface PartnerEvent {
  /** when, in note units of the version the player is on */
  u: number;
  /** how long, in note units */
  len: number;
  midis: number[];
  /** how loud, 1 is a plain note */
  force: number;
  /** a stroke over the strings of the guitar */
  strum?: boolean;
  piano: boolean;
}

const wrap = (n: number): number => ((((n + 5) % 12) + 12) % 12) - 5;

/** The notes of a chord on the guitar in the key of the version: a shape of its own where there is one, otherwise the chart's shape moved. */
function guitarChord(id: string, shift: number): number[] {
  const by = wrap(shift);
  if (!by) return chordNotes(CHORDS[id]);
  const own = CHORDS[transposed(id, by)];
  if (own) return chordNotes(own);
  return chordNotes(CHORDS[id]).map((m) => m + by).filter((m) => m >= 40);
}

/** How the melody is moved so that it sings above the player's chords. */
export function above(tune: { midi: number }[]): number {
  const mean = tune.reduce((s, n) => s + n.midi, 0) / Math.max(1, tune.length);
  return mean < 69 ? 12 : 0;
}

/**
 * What the partner plays between two moments of the version (note units). `beat` is the version's note units to a
 * click. `rests` are stretches in which the partner says nothing.
 */
export function partnerEvents(d: Duet, o: { from: number; to: number; beat: number; rests?: [number, number][] }): PartnerEvent[] {
  const { from, to, beat } = o;
  const inside = (u: number): boolean => u >= from - 1e-6 && u < to - 1e-6 && !(o.rests ?? []).some(([a, b]) => u >= a - 1e-6 && u < b - 1e-6);
  const piano = d.partner.inst === 'piano';
  const until = (u: number, len: number): number => Math.min(len, to - u, ...(o.rests ?? []).filter(([a]) => a > u).map(([a]) => a - u));
  if (d.partner.part === 'melody') {
    const up = above(d.tune);
    return d.tune.filter((n) => inside(n.u)).map((n) => ({ u: n.u, len: until(n.u, n.len), midis: [n.midi + up], force: d.bars.some((b) => Math.abs(b - n.u) < 0.02) ? 1.08 : 0.95, piano }));
  }
  if (!piano) return d.chords.filter((c) => inside(c.u)).map((c) => ({ u: c.u, len: until(c.u, c.len), midis: c.up ? guitarChord(c.id, d.shift).slice(-4).reverse() : guitarChord(c.id, d.shift), force: c.up ? 0.6 : d.bars.some((b) => Math.abs(b - c.u) < 0.02) ? 1 : 0.82, strum: true, piano }));
  // the piano accompanies: bass and chord in turn, beat by beat
  const out: PartnerEvent[] = [];
  d.bars.forEach((b, k) => {
    const next = d.bars[k + 1] ?? b + (d.bars.length > 1 ? d.bars[1] - d.bars[0] : 4 * beat);
    const beats = Math.max(1, Math.round((next - b) / beat));
    const chordAt = (u: number): string => (d.chords.filter((c) => c.u <= u + 0.02).pop() ?? d.chords[0]).id;
    const low = (id: string, fifth: boolean): number => {
      const root = bassOf(id) + wrap(d.shift);
      const bass = root < 34 ? root + 12 : root > 46 ? root - 12 : root;
      return fifth ? bass + (bass > 40 ? -5 : 7) : bass;
    };
    const high = (id: string): number[] => {
      const midis = pianoChord(id).midis.map((m) => m - 12 + wrap(d.shift));
      return midis[0] < 48 ? midis.map((m) => m + 12) : midis[0] > 58 ? midis.map((m) => m - 12) : midis;
    };
    const say = (u: number, len: number, midis: number[], force: number): void => void (inside(u) && out.push({ u, len: until(u, len), midis, force, piano: true }));
    // two slow beats of three: the bass on the beat, the chord twice after it
    const slow = beats === 2 && Math.abs(beat - 3) < 1e-6;
    let was = '';
    for (let i = 0; i < beats; i++) {
      const u = b + i * beat;
      const id = chordAt(u);
      const fresh = id !== was;
      was = id;
      if (slow) {
        say(u, beat, [low(id, i > 0 && !fresh)], i ? 0.85 : 1);
        for (const j of [1, 2]) say(u + j, 1, high(id), 0.5);
      } else if (i === 0 || (beats === 4 && i === 2)) say(u, beats === 4 ? 2 * beat : beats * beat, [low(id, i > 0 && !fresh)], i ? 0.85 : 1);
      else say(u, beat * 0.9, high(id), 0.55);
    }
  });
  return out.sort((a, b) => a.u - b.u);
}

/**
 * What the partner plays in a take of the lesson: its lines one after the other, each with its place in the version
 * and its length, of which the take plays the stretch from `from` to `to` (note units from the start of the first
 * line). The events count from `from`; where the take begins with the song, its upbeat or the chord under it may
 * come up to `lead` units before that, in the count-in.
 */
export function takeEvents(d: Duet, lines: { u: number; units: number }[], o: { from: number; to: number; beat: number; lead: number }): PartnerEvent[] {
  // lines that follow each other in the song are one stretch: a note held over their border is not cut there
  const runs: { u: number; units: number; start: number }[] = [];
  let start = 0;
  for (const l of lines) {
    const last = runs[runs.length - 1];
    if (last && Math.abs(last.u + last.units - l.u) < 1e-6) last.units += l.units;
    else runs.push({ ...l, start });
    start += l.units;
  }
  return runs.flatMap((r) => {
    const a = Math.max(o.from, r.start);
    const b = Math.min(o.to, r.start + r.units);
    if (b < a + 1e-6) return [];
    const off = r.start - r.u;
    const before = a < 1e-6 && r.u < 1e-6 ? o.lead : 0;
    return partnerEvents(d, { from: a - off - before, to: b - off, beat: o.beat }).map((e) => ({ ...e, u: e.u + off - o.from }));
  });
}

/** One event as it sounds, at `unit` seconds a note unit. */
export function eventSound(e: PartnerEvent, o: { unit: number; sr: number; a4: number }): Float32Array {
  const secs = e.len * o.unit;
  if (e.strum) return strum(e.midis, o.sr, Math.min(2.2, secs + 0.25), { a4: o.a4, amp: 0.17 * e.force }, e.force < 0.7 ? 7 : 12);
  // a piano key is let go when its note is over; a string rings on a little
  const dur = Math.max(0.16, e.piano ? secs * 0.98 : secs + 0.12);
  if (e.midis.length === 1) return tone({ sr: o.sr, midi: e.midis[0], dur, piano: e.piano, amp: 0.3 * e.force, a4: o.a4, seed: 3 });
  return strum(e.midis, o.sr, dur, { a4: o.a4, piano: e.piano, amp: 0.2 * e.force }, 3);
}

/** The partner in a steady tempo as one sound; its first sample is the moment `from`. */
export function partnerSound(events: PartnerEvent[], o: { from: number; to: number; unit: number; sr: number; a4: number }): Float32Array {
  const out = new Float32Array(Math.ceil(((o.to - o.from) * o.unit + 2.4) * o.sr));
  // the same few chords and notes come again and again: each is made once
  const made = new Map<string, Float32Array>();
  for (const e of events) {
    const key = `${e.midis.join()}|${e.len.toFixed(3)}|${e.force}|${e.strum ? 's' : ''}`;
    let x = made.get(key);
    if (!x) made.set(key, (x = eventSound(e, o)));
    mixInto(out, x, (e.u - o.from) * o.unit * o.sr);
  }
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.85) for (let i = 0; i < out.length; i++) out[i] *= 0.85 / peak;
  return out;
}
