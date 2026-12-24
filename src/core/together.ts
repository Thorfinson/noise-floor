/**
 * Playing with a partner, without drawing and without audio: a clock both play by, which can follow the player, and
 * what a run says about how well the two were together.
 *
 * People who have practised a piece together play about 30 to 50 thousandths of a second apart (Ragert, Schroeder
 * and Keller 2013); that is the yardstick here. How much of a constant distance is the computer's own delay cannot
 * be told, so the run is judged by how far the player's notes stray from their own usual place beside the partner's,
 * and the usual place itself is only reported when it is far off.
 */

/** The clock of a duet: which moment a note unit falls on. It runs steady, or gives way to the player. */
export class SharedClock {
  private t: number;
  private u: number;
  /** seconds a note unit now */
  unit: number;
  private readonly first: number;
  /** how far from the clock the player's first notes came: their usual place, and whatever delay of the computer's is left in it */
  private readonly begun: number[] = [];
  /** what the player's own tempo was at each note it was taken from: the note unit and the speed against the start (1 = as begun) */
  readonly pace: { u: number; speed: number }[] = [];

  constructor(t0: number, unit: number) {
    this.t = t0;
    this.u = 0;
    this.unit = this.first = unit;
  }

  /** The moment of a note unit, as the clock runs now. */
  at(u: number): number {
    return this.t + (u - this.u) * this.unit;
  }
  /** Where the music stands at a moment, in note units. */
  place(t: number): number {
    return this.u + (t - this.t) / this.unit;
  }

  /**
   * The player struck the note of moment `u` at `t` (their own delay already taken off): the partner takes up most
   * of the distance at once and a part of it into its tempo, as players of an ensemble do for each other. `beat` is
   * a click in note units. One note far off (a slip, a wrong match) moves it no further than a small step. Somebody
   * who always comes a little after the clock keeps its tempo: their usual distance, taken from their first notes,
   * is not followed, or the two would drag each other slower and slower.
   */
  follow(u: number, t: number, beat: number): void {
    if (this.begun.length < 4) this.begun.push(t - this.at(u));
    const off = t - this.at(u) - Math.max(-0.1, Math.min(0.1, median(this.begun)));
    const click = beat * this.unit;
    const e = Math.max(-0.3 * click, Math.min(0.3 * click, off));
    // the distance grew over the way since the last note taken: that much slower or faster is the player
    const way = Math.max(1, (u - this.u) / beat);
    const next = this.unit * (1 + (0.45 * e) / (click * way));
    this.t = this.at(u) + 0.7 * e;
    this.u = u;
    this.unit = Math.max(this.first / 1.7, Math.min(this.first * 1.7, next));
    this.pace.push({ u, speed: this.first / this.unit });
  }
}

/** One note or strum of the player's in a run: where it lay and how far from its moment it came; null when it did not come. */
export interface Met {
  u: number;
  off: number | null;
}

const median = (v: number[]): number => {
  const s = v.slice().sort((a, b) => a - b);
  return !s.length ? 0 : s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export type Closeness = 'tight' | 'close' | 'loose';

export interface TogetherResult {
  met: number;
  total: number;
  /** the player's usual place beside the partner, seconds; positive behind */
  lean: number;
  /** how far from that place the notes typically came, seconds */
  apart: number;
  /** how close that is; null with too few notes to say */
  close: Closeness | null;
}

/** Up to this far from the partner two players sound as one; up to the second they are together, if loosely. Seconds. */
export const TIGHT = 0.03;
export const CLOSE = 0.05;
/** Fewer notes than this say nothing about how close a run was. */
export const ENOUGH = 8;

export function together(notes: Met[]): TogetherResult {
  const offs = notes.map((n) => n.off).filter((o): o is number => o !== null);
  const lean = median(offs);
  const apart = median(offs.map((o) => Math.abs(o - lean)));
  const close = offs.length < ENOUGH || offs.length < 0.5 * notes.length ? null : apart <= TIGHT ? 'tight' : apart <= CLOSE ? 'close' : 'loose';
  return { met: offs.length, total: notes.length, lean, apart, close };
}

/**
 * The stretches in which the partner falls silent and the player carries on alone: two bars after every four, while
 * at least one bar is left to meet again in. `bars` are the bar lines of the run in note units, `end` its end.
 */
export function silences(bars: number[], end: number): [number, number][] {
  const out: [number, number][] = [];
  const all = [...bars.filter((b) => b < end - 1e-6), end];
  for (let k = 4; k + 3 < all.length; k += 6) out.push([all[k], all[k + 2]]);
  return out;
}

/** How the player came out of each silence: how far the first notes after it (up to three) lay from their usual place; null when none came. */
export function returns(notes: Met[], rests: [number, number][], bar: number): { u: number; off: number | null }[] {
  const outside = notes.filter((n) => !rests.some(([a, b]) => n.u >= a - 1e-6 && n.u < b + bar - 1e-6));
  const lean = median(outside.map((n) => n.off).filter((o): o is number => o !== null));
  return rests.map(([, b]) => {
    const first = notes.filter((n) => n.u >= b - 1e-6 && n.u < b + bar - 1e-6 && n.off !== null).slice(0, 3).map((n) => n.off! - lean);
    return { u: b, off: first.length ? median(first) : null };
  });
}
/** Out of a silence this close to the partner counts as having kept the time, seconds: a tenth, about what a listener forgives. */
export const RETURNED = 0.1;

/** How evenly a player led: the slowest and fastest stretch against the start, and how much the tempo swayed from note to note. */
export function led(pace: { u: number; speed: number }[]): { slow: number; fast: number; end: number } | null {
  if (pace.length < ENOUGH) return null;
  const smooth = pace.map((_, i) => median(pace.slice(Math.max(0, i - 2), i + 3).map((p) => p.speed)));
  return { slow: Math.min(...smooth), fast: Math.max(...smooth), end: smooth[smooth.length - 1] };
}
