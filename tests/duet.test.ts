/** The two parts of a song (src/music/duet.ts): they belong together, bar for bar and in one key, on both instruments. */
import { describe, expect, it } from 'vitest';
import { allPieces, allSongs, findPiece, findSong, noteTimes, stepKeys, stepMidis } from '../src/music/content';
import { duetOf, duetSongs, isMade, tuneSong, type Duet } from '../src/music/duet';
import { pieceMaterial, songMaterial, type Material } from '../src/music/material';
import { pianoChord } from '../src/music/theory';

const matOf = (inst: 'guitar' | 'piano', id: string): Material => (inst === 'guitar' ? songMaterial(findSong(id)) : pieceMaterial(findPiece(id)));
/** the steps of a material in note units from its first line */
const flat = (m: Material): { u: number; midis: number[]; chord?: string }[] => {
  let u0 = 0;
  return m.lines.flatMap((l) => {
    const at = u0;
    u0 += l.units;
    return l.steps.map((s) => ({ u: at + s.at, midis: s.key ? stepKeys(s.key) : s.midis, chord: s.chord }));
  });
};
const pcs = (id: string, shift: number): number[] => pianoChord(id).midis.map((m) => (((m + shift) % 12) + 12) % 12);
/** the share of the notes on a bar line that belong to the chord sounding there */
function fits(d: Duet): number {
  const on = d.tune.filter((n) => d.bars.some((b) => Math.abs(b - n.u) < 0.02));
  const right = on.filter((n) => {
    const c = d.chords.filter((x) => x.u <= n.u + 0.02).pop();
    return c && pcs(c.id, d.shift).includes(((n.midi % 12) + 12) % 12);
  });
  return right.length / Math.max(1, on.length);
}

for (const inst of ['guitar', 'piano'] as const)
  describe(`the two parts on the ${inst}`, () => {
    const songs = duetSongs(inst);
    it('there are more than seventy songs, each with both parts to choose', () => {
      expect(songs.length).toBeGreaterThan(70);
      for (const s of songs) for (const id of Object.values(s.ways)) expect((inst === 'guitar' ? findSong(id) : findPiece(id)).id, id).toBe(id);
    });
    it('from every version the same song and the same choice', () => {
      for (const s of songs)
        for (const [role, id] of Object.entries(s.ways)) {
          const d = duetOf(inst, id!)!;
          expect(d, id).toBeTruthy();
          expect(d.role, id).toBe(role);
          expect(d.chart.id, id).toBe(s.chart.id);
          expect(d.ways, id).toEqual(s.ways);
          expect(d.partner, id).toEqual({ part: role === 'chords' ? 'melody' : 'chords', inst: inst === 'guitar' ? 'piano' : 'guitar' });
        }
    });
    it('what the player plays is one of the two parts, note for note and at the same moments', () => {
      for (const s of songs) {
        const m = flat(matOf(inst, s.ways.melody!));
        const d = duetOf(inst, s.ways.melody!)!;
        const sung = d.tune.filter((n) => n.u > -0.01 && n.u < d.to - 0.01).slice(0, m.length);
        expect(sung.length, s.ways.melody).toBe(m.length);
        const octave = m[0].midis[0] - sung[0].midi;
        expect(((octave % 12) + 12) % 12, s.ways.melody).toBe(0);
        m.forEach((x, i) => {
          expect(Math.abs(x.u - sung[i].u), `${s.ways.melody} ${i}`).toBeLessThan(0.05);
          expect(x.midis[0] - octave, `${s.ways.melody} ${i}`).toBe(sung[i].midi);
        });
        const c = duetOf(inst, s.ways.chords!)!;
        if (inst === 'guitar') flat(matOf(inst, s.ways.chords!)).forEach((x, i) => expect([x.u, x.chord], `${s.chart.id} ${i}`).toEqual([c.chords[i].u, c.chords[i].id]));
        else
          for (const x of flat(matOf(inst, s.ways.chords!))) {
            // struck or broken: every key belongs to a chord the guitar strums in that bar
            const b = c.bars.filter((y) => y <= x.u + 0.02).pop()!;
            const end = c.bars.find((y) => y > b + 0.02) ?? Infinity;
            const here = c.chords.filter((y) => y.u >= b - 0.02 && y.u < end - 0.02).flatMap((y) => pcs(y.id, c.shift));
            for (const k of x.midis) expect(here, `${s.ways.chords} at ${x.u}`).toContain(k % 12);
          }
      }
    });
    it('the tune fits its chords on the bar lines', () => {
      // power chords have no third, so a tune that begins its bars on thirds fits them less
      const shares = songs.filter((s) => !s.chart.id.endsWith('-power')).flatMap((s) => [s.ways.chords!, s.ways.melody!].map((id) => ({ id, share: fits(duetOf(inst, id)!) })));
      expect(shares.filter((x) => x.share < 0.65)).toEqual([]);
      expect(shares.reduce((a, x) => a + x.share, 0) / shares.length).toBeGreaterThan(0.85);
    });
  });

describe('the melodies made from the tune over the chords', () => {
  it('stand in no list, and lie where the hand is', () => {
    expect(allSongs().some((s) => isMade(s.id))).toBe(false);
    expect(allPieces().some((p) => isMade(p.id))).toBe(false);
    for (const s of duetSongs('guitar')) {
      const t = tuneSong(s.ways.melody!);
      if (!t) continue;
      for (const b of t.bars) for (const n of b.notes) expect(n.f, `${t.id}`).toBeLessThanOrEqual(5);
      const midis = t.bars.flatMap((b) => b.notes.flatMap(stepMidis));
      expect(Math.min(...midis), t.id).toBeGreaterThanOrEqual(40);
    }
    for (const s of duetSongs('piano')) {
      const p = findPiece(s.ways.melody);
      if (!isMade(p.id)) continue;
      const midis = p.phrases.flat().map((n) => n.midi);
      expect(Math.min(...midis), p.id).toBeGreaterThanOrEqual(53);
      expect(Math.max(...midis), p.id).toBeLessThanOrEqual(84);
      for (const ph of p.phrases) expect(ph.length, p.id).toBeLessThanOrEqual(16);
    }
  });
  it('a note held over the bar line is no step, and every bar is as long as the chart’s', () => {
    const t = tuneSong('tom-dooley~tune')!;
    expect(t.bars.some((b) => b.notes[0].hold)).toBe(true);
    const m = songMaterial(t);
    expect(m.lines.flatMap((l) => l.steps).length).toBe(27);
    expect(new Set(t.bars.map((b) => noteTimes(b.notes).total))).toEqual(new Set([8]));
  });
  it('a song in its next pattern and its basic version have the same partner', () => {
    expect(duetOf('guitar', 'clementine~strum')?.chart.id).toBe('clementine');
    expect(duetOf('guitar', 'four-chords')).toBeNull();
    expect(duetOf('voice', 'clementine')).toBeNull();
  });
});
