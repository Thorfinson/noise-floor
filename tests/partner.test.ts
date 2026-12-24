/** The partner's part as single notes, and the clock and the counting of a run played by two. */
import { describe, expect, it } from 'vitest';
import { partnerEvents, partnerSound, takeEvents } from '../src/audio/partner';
import { led, returns, SharedClock, silences, together, type Met } from '../src/core/together';
import { findPiece, findSong } from '../src/music/content';
import { duetOf, duetSongs } from '../src/music/duet';
import { pieceMaterial, songMaterial } from '../src/music/material';

const guitar = duetOf('guitar', 'clementine')!;
const m = songMaterial(findSong('clementine'));
const lines = (): { u: number; units: number }[] => {
  let u = 0;
  return m.lines.map((l) => ({ u: (u += l.units) - l.units, units: l.units }));
};

describe('what the partner plays', () => {
  it('is the whole tune over the chords, in one octave that keeps clear of them', () => {
    const e = partnerEvents(guitar, { from: -10, to: 1e4, beat: m.beat });
    expect(e.length).toBe(guitar.tune.length);
    expect(new Set(e.map((x, i) => x.midis[0] - guitar.tune[i].midi)).size).toBe(1);
    expect(e.every((x) => x.piano)).toBe(true);
  });
  it('says nothing in its rests, and lets no note ring into them', () => {
    const rests: [number, number][] = [[6, 12]];
    const e = partnerEvents(guitar, { from: 0, to: 24, beat: m.beat, rests });
    expect(e.some((x) => x.u < 6) && e.some((x) => x.u >= 12)).toBe(true);
    for (const x of e) expect(x.u + x.len <= 6 + 1e-6 || x.u >= 12 - 1e-6).toBe(true);
  });
  it('is there for every song, in every bar both have', () => {
    for (const inst of ['guitar', 'piano'] as const)
      for (const s of duetSongs(inst))
        for (const id of [s.ways.chords!, s.ways.melody!]) {
          const d = duetOf(inst, id)!;
          const mat = inst === 'guitar' ? songMaterial(findSong(id)) : pieceMaterial(findPiece(id));
          const e = partnerEvents(d, { from: d.from, to: d.to, beat: mat.beat });
          expect(e.length, `${inst} ${id}`).toBeGreaterThan(4);
          for (const x of e) expect(x.midis.length > 0 && x.len > 0 && x.midis.every((n) => n >= 28 && n <= 96), `${inst} ${id} at ${x.u}: ${x.midis.join(' ')}`).toBe(true);
        }
  });
  it('fits a take of the lesson: one line, some bars of it, and lines out of order', () => {
    const all = lines();
    const second = takeEvents(guitar, [all[1]], { from: 0, to: all[1].units, beat: m.beat, lead: 3 });
    const same = partnerEvents(guitar, { from: all[1].u, to: all[1].u + all[1].units, beat: m.beat });
    expect(second.map((x) => +(x.u + all[1].u).toFixed(4))).toEqual(same.map((x) => +x.u.toFixed(4)));
    // from the middle of the line the events count from there
    const half = takeEvents(guitar, [all[1]], { from: 3, to: all[1].units, beat: m.beat, lead: 3 });
    expect(Math.min(...half.map((x) => x.u))).toBeGreaterThanOrEqual(0);
    expect(half.length).toBeLessThan(second.length);
    // a visit that goes round from the last line to the first
    const round = takeEvents(guitar, [all[all.length - 1], all[0]], { from: 0, to: all[all.length - 1].units + all[0].units, beat: m.beat, lead: 3 });
    expect(round.every((x) => x.u >= 0)).toBe(true);
    expect(round.some((x) => x.u >= all[all.length - 1].units)).toBe(true);
  });
  it('begins with the upbeat in the count-in, and only there', () => {
    const d = duetOf('guitar', 'clementine~tune')!;
    const mat = songMaterial(findSong('clementine~tune'));
    const e = takeEvents(d, [{ u: 0, units: mat.lines[0].units }], { from: 0, to: mat.lines[0].units, beat: mat.beat, lead: 2 });
    expect(Math.min(...e.map((x) => x.u))).toBeGreaterThanOrEqual(-2);
  });
  it('sounds from its first moment to its last', () => {
    const e = partnerEvents(guitar, { from: 0, to: 12, beat: m.beat });
    const x = partnerSound(e, { from: 0, to: 12, unit: 0.3, sr: 22050, a4: 440 });
    expect(x.length).toBeGreaterThan(12 * 0.3 * 22050);
    expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.86)).toBe(true);
  });
});

describe('the clock of two', () => {
  /** a player who holds a tempo of their own, whatever the partner does; `late` is the computer's delay left in what is heard */
  const play = (unit: (k: number) => number, late = 0): SharedClock => {
    const c = new SharedClock(0, 0.5);
    let t = 0;
    for (let k = 0; k < 40; k++) {
      c.follow(k, t + late, 1);
      t += unit(k);
    }
    return c;
  };
  it('goes with a faster and with a slower player', () => {
    expect(play(() => 0.45).unit).toBeCloseTo(0.45, 2);
    expect(play(() => 0.56).unit).toBeCloseTo(0.56, 2);
  });
  it('keeps the tempo of somebody who is only heard late', () => {
    expect(play(() => 0.5, 0.06).unit).toBeCloseTo(0.5, 3);
    // and of somebody who plays by the partner, always a little behind it
    const c = new SharedClock(0, 0.5);
    for (let k = 0; k < 60; k++) c.follow(k, c.at(k) + 0.05, 1);
    expect(c.unit).toBeCloseTo(0.5, 3);
  });
  it('slows down with the end, and one slip does not throw it', () => {
    expect(play((k) => (k < 30 ? 0.5 : 0.5 + 0.02 * (k - 29))).unit).toBeGreaterThan(0.6);
    const c = play(() => 0.5);
    c.follow(40, c.at(40) + 0.4, 1);
    expect(c.unit).toBeLessThan(0.58);
  });
});

describe('what a run of two says', () => {
  const run = (off: (i: number) => number | null, n = 24): Met[] => Array.from({ length: n }, (_, i) => ({ u: i, off: off(i) }));
  it('measures how close they were, not how late the computer hears', () => {
    const r = together(run((i) => 0.06 + (i % 2 ? 0.01 : -0.01)));
    expect(r.close).toBe('tight');
    expect(r.lean).toBeCloseTo(0.06, 2);
    expect(together(run((i) => (i % 2 ? 0.09 : -0.09))).close).toBe('loose');
  });
  it('says nothing about a run with too few notes', () => {
    expect(together(run((i) => (i < 5 ? 0 : null))).close).toBe(null);
  });
  it('is silent two bars after every four, never at the end', () => {
    const bars = Array.from({ length: 16 }, (_, i) => i * 4);
    expect(silences(bars, 64)).toEqual([[16, 24], [40, 48]]);
    expect(silences(bars.slice(0, 6), 24)).toEqual([]);
  });
  it('tells how the player came back', () => {
    const [back] = returns(run((i) => (i >= 24 ? 0.12 : 0.02), 32), [[16, 24]], 4);
    expect(back.off).toBeCloseTo(0.1, 2);
    expect(returns(run((i) => (i >= 16 ? null : 0), 32), [[16, 24]], 4)[0].off).toBe(null);
  });
  it('knows a steady leader from one who changes the tempo', () => {
    const steady = led(Array.from({ length: 12 }, (_, u) => ({ u, speed: 1 })))!;
    expect(steady.fast - steady.slow).toBe(0);
    expect(led(Array.from({ length: 12 }, (_, u) => ({ u, speed: 1 - u * 0.02 })))!.end).toBeLessThan(0.85);
  });
});
