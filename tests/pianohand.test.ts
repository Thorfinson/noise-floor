/**
 * The moving hand at the piano, checked as numbers: every chord the app has a name for and every change between the
 * commonest ones, for both hands. What an eye would object to is `judge` in src/hand/piano/motion.ts.
 */
import { describe, expect, it } from 'vitest';
import { nearWay, rootShape, type Side } from '../src/music/keyway';
import { CHORDS, pianoChord } from '../src/music/theory';
import { change, judge, strike, type Movement } from '../src/hand/piano/motion';
import { grip, type Grip } from '../src/hand/piano/skeleton';

const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
const ENDS = ['', 'm', '7', 'm7', 'maj7', 'm7b5', 'add9', 'sus4', 'sus2', '7sus4', '69', '5'];
const NAMES = [...new Set([...Object.keys(CHORDS).filter((k) => /^[A-G]/.test(k)), ...ROOTS.flatMap((r) => ENDS.map((e) => r + e))])];
/** the chords the piano pieces and the songbook use most */
const COMMON = ['C', 'G', 'D', 'A', 'E', 'F', 'Am', 'Em', 'Dm', 'Bm', 'F#m', 'C#m', 'Gm', 'Cm', 'Bb', 'Eb', 'Ab', 'B', 'E7', 'A7', 'D7', 'G7', 'C7', 'B7'];
const SIDES: Side[] = ['right', 'left'];

const gripOf = (c: { midis: number[]; fingers: number[] }, side: Side): Grip => grip(c.midis.map((key, i) => ({ key, fg: c.fingers[i] })), side === 'left');
/** what is wrong with a movement, looked at so many times a second; each fault once, with the moment it was first seen */
function faultsOf(mv: Movement, fps: number, order = true): string[] {
  const seen = new Map<string, string>();
  for (let t = 0; t <= mv.dur; t += 1 / fps) for (const f of judge(mv, mv.at(t), order)) {
    const kind = f.replace(/-?\d+(\.\d+)?/g, '#');
    if (!seen.has(kind)) seen.set(kind, `${t.toFixed(2)} s: ${f}`);
  }
  return [...seen.values()];
}
const held = (mv: Movement, t: number): number[] => [...mv.at(t).down].filter(([, d]) => d > 0.95).map(([k]) => k).sort((a, b) => a - b);

describe('the hand at the piano', () => {
  for (const side of SIDES)
    it(`takes every chord there is a name for: ${side} hand`, () => {
      const bad: string[] = [];
      const done = new Set<string>();
      for (const id of NAMES) {
        const c = rootShape(id, side), key = c.midis.join();
        if (done.has(key)) continue;
        done.add(key);
        const mv = strike(gripOf(c, side));
        const f = faultsOf(mv, 6);
        if (held(mv, mv.T.float).join() !== key) f.push(`keys down ${held(mv, mv.T.float)}`);
        if (f.length) bad.push(`${id}: ${f.join('; ')}`);
      }
      expect(bad).toEqual([]);
      expect(NAMES.length).toBeGreaterThanOrEqual(200);
    });

  for (const side of SIDES)
    it(`changes between the commonest chords: ${side} hand`, () => {
      const bad: string[] = [];
      for (const a of COMMON) for (const b of COMMON) {
        if (a === b) continue;
        const [x, y] = nearWay(a, b, side), mv = change(gripOf(x, side), gripOf(y, side));
        const f = faultsOf(mv, 4.3);
        if (held(mv, 1).join() !== x.midis.join() || held(mv, mv.dur - 0.1).join() !== y.midis.join()) f.push('the wrong keys are down');
        if (f.length) bad.push(`${a} to ${b} (${x.midis.map((m, i) => `${m}/${x.fingers[i]}`)} > ${y.midis.map((m, i) => `${m}/${y.fingers[i]}`)}): ${f.join('; ')}`);
      }
      expect(bad).toEqual([]);
    });

  it('has the same fingers as the keyboard pictures of the app', () => {
    for (const id of NAMES) expect(rootShape(id).fingers, id).toEqual(pianoChord(id).fingers);
  });
});
