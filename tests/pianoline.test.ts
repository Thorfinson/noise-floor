/**
 * The hands play music: every phrase of the piano book as a clip, with the fingers the piece has, and the four movements
 * beside the pieces. Checked is what an eye would object to: a finger with two keys at once, a finger that is not on
 * the key that goes down, a hand pulled further than a hand goes, a sentence at the wrong moment. Drawn on a page that
 * only notes what it is told, without the painted hand.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/core/i18n';
import { judge } from '../src/hand/piano/motion';
import { phrase, type Phrase } from '../src/hand/piano/phrase';
import { LEAD, scoreOf } from '../src/hand/piano/score';
import { keyX, KEY } from '../src/hand/piano/skeleton';
import { blackClip, brokenClip, hasPhraseClip, moveClip, phraseClip, togetherClip } from '../src/hand/pianoline';
import { allPieces, findPiece } from '../src/music/content';
import { pieceMaterial, type Material } from '../src/music/material';
import type { Clip } from '../src/ui/handstage';
import { drawn, paper } from './paper';

/** every phrase of the piano book once: many pieces share their chord patterns */
const BOOK: { id: string; m: Material; line: number }[] = [];
{
  const known = new Set<string>();
  for (const p of allPieces()) {
    const m = pieceMaterial(p);
    p.phrases.forEach((ph, line) => {
      const same = JSON.stringify([ph, p.noteDur, p.bar]);
      if (known.has(same)) return;
      known.add(same);
      BOOK.push({ id: `${p.id}, phrase ${line + 1}`, m, line });
    });
  }
}
const piece = (id: string): Material => {
  const p = findPiece(id);
  expect(p.id).toBe(id);
  return pieceMaterial(p);
};
const handsOf = (m: Material, line: number): Phrase[] => {
  const s = scoreOf(m, line)!;
  return [...(s.right.length ? [phrase(s.right)] : []), ...(s.left.length ? [phrase(s.left, { left: true })] : [])];
};
const FOUR: Record<string, () => Clip> = { broken: brokenClip, together: togetherClip, black: blackClip, move: moveClip };

describe('the hands play a phrase', () => {
  beforeAll(() => {
    (globalThis as { document?: unknown }).document = { documentElement: {}, createElement: () => ({ width: 0, height: 0, getContext: () => paper({ texts: [], discs: [] }) }) };
  });
  afterAll(() => {
    setLang('en');
    delete (globalThis as { document?: unknown }).document;
  });

  it('makes a clip of every phrase of the piano book, quickly, and none of a guitar piece', () => {
    expect(BOOK.length).toBeGreaterThan(500);
    const slow: string[] = [];
    // the first one also warms up the program
    phraseClip(BOOK[0].m, BOOK[0].line);
    for (const { id, m, line } of BOOK) {
      expect(hasPhraseClip(m, line), id).toBe(true);
      const t = performance.now(), c = phraseClip(m, line), ms = performance.now() - t;
      if (ms > 250) slow.push(`${id}: ${ms.toFixed(0)} ms`);
      expect(phraseClip(m, line)).toBe(c);
      expect(c.length, id).toBeLessThan(LEAD + 15);
      expect(c.stops.map((s) => s.t), id).toEqual([...c.stops.map((s) => s.t)].sort((a, b) => a - b));
      expect(c.stops[0].t, id).toBeLessThan(LEAD);
      expect(c.fast!.rate, id).toBeGreaterThan(1);
    }
    // a computer that has other things to do now and then takes longer over one of them
    expect(slow.length, slow.join('; ')).toBeLessThanOrEqual(3);
    expect(hasPhraseClip(BOOK[0].m, 999)).toBe(false);
    expect(hasPhraseClip({ ...BOOK[0].m, piano: false }, 0)).toBe(false);
  }, 60000);

  it('strikes what the piece has, with its fingers, and never two keys at once with one of them', () => {
    for (const { id, m, line } of BOOK) {
      const s = scoreOf(m, line)!, steps = m.lines[line].steps;
      for (const b of s.beats) {
        const n = steps[b.step].key!;
        if (!n.chord) expect((n.left ? b.left : b.right).map((q) => [q.key, q.fg]), id).toEqual([[n.midi, n.fg]]);
        for (const side of [b.left, b.right]) {
          expect(new Set(side.map((q) => q.fg)).size, id).toBe(side.length);
          expect(new Set(side.map((q) => q.key)).size, id).toBe(side.length);
        }
      }
      if (!s.cut) expect(s.beats.length, id).toBe(steps.filter((q) => q.key).length);
      for (const h of handsOf(m, line)) {
        const last = new Map<number, { key: number; off: number }>();
        for (const q of h.strokes) for (const n of q.notes) {
          const was = last.get(n.fg);
          if (was) expect(was.off, `${id}: finger ${n.fg} still holds ${was.key} when it is to strike ${n.key}`).toBeLessThan(q.on);
          expect(q.off, id).toBeGreaterThan(q.on);
          last.set(n.fg, { key: n.key, off: q.off });
        }
      }
    }
  });

  it('has each finger on its key when it goes down, and no hand further open than a hand goes', () => {
    const wrong: string[] = [];
    let moments = 0;
    for (const { id, m, line } of BOOK)
      for (const h of handsOf(m, line))
        h.strokes.forEach((q, i) => {
          const at = h.at(q.on + 0.01), P = h.pose(at);
          moments++;
          for (const n of q.notes) {
            const tip = at.tips[n.fg - 1], j = P.fingers[n.fg - 1];
            if (tip.on !== n.key || tip.p < 0.95) wrong.push(`${id}, stroke ${i + 1}: finger ${n.fg} is not down on ${n.key}`);
            if (Math.abs(tip.x - keyX(n.key) * h.sx) > KEY.W / 2) wrong.push(`${id}, stroke ${i + 1}: finger ${n.fg} beside ${n.key}`);
            if (j.miss > 4) wrong.push(`${id}, stroke ${i + 1}: finger ${n.fg} ends ${j.miss.toFixed(1)} mm before ${n.key}`);
          }
          const held = at.tips.filter((t) => t.on !== null && t.p > 0.5).map((t) => t.on);
          if (new Set(held).size < held.length && !['swaps', 'again'].includes(h.ways[i])) wrong.push(`${id}, stroke ${i + 1}: two fingers on one key`);
        });
    expect(moments).toBeGreaterThan(5000);
    expect(wrong).toEqual([]);
  }, 60000);

  it('looks like a hand in the pieces everybody knows, at every moment', () => {
    // five degrees or three millimetres for a moment are more than a joint likes and less than an eye sees
    const seen = (f: string): boolean => {
      const lim = /(-?\d+) outside (-?\d+)\.\.(-?\d+)/.exec(f), short = /, ([\d.]+) mm short/.exec(f);
      return lim ? Math.max(+lim[2] - +lim[1], +lim[1] - +lim[3]) > 5 : short ? +short[1] > 3 : true;
    };
    for (const [id, line] of [['ode-to-joy', 0], ['ode-to-joy', 1], ['fur-elise', 0], ['joy-to-the-world', 0], ['joy-to-the-world~together', 2], ['twinkle', 0], ['danny-boy~keys', 0], ['battle-hymn~keys~hands', 0], ['bach-invention-1', 0], ['rondo-alla-turca', 1]] as const)
      for (const h of handsOf(piece(id), line))
        for (let t = 0; t < h.dur; t += 0.08) expect(judge(h, h.at(t), false).filter(seen), `${id}, phrase ${line + 1}, at ${t.toFixed(2)}`).toEqual([]);
  }, 30000);

  it('sounds when a key is down, in either hand, and lets a bass go on under a melody', () => {
    const m = piece('joy-to-the-world~together'), c = phraseClip(m, 2), s = scoreOf(m, 2)!;
    expect(c.sounds.map((q) => q.midis).flat().sort()).toEqual([...s.left, ...s.right].flatMap((q) => q.notes.map((n) => n.key)).sort());
    const bass = c.sounds.find((q) => q.hand === 'left')!, over = c.sounds.filter((q) => q.hand === 'right' && q.t > bass.t && q.t < bass.t + bass.dur!);
    expect(over.length).toBeGreaterThan(0);
    for (const q of c.sounds) expect(q.t + q.dur!).toBeLessThan(c.length);
  });

  it('says in the right place what the fingers do', () => {
    setLang('en');
    const joy = phraseClip(piece('joy-to-the-world'), 0), h = handsOf(piece('joy-to-the-world'), 0)[0], i = h.ways.indexOf('over');
    const stop = joy.stops.find((q) => /crosses over/.test(q.say))!;
    expect(stop.say).toBe('The thumb holds F, and finger 3 crosses over it to E.');
    // after the thumb is down, before the hand sets out
    expect(stop.t).toBeGreaterThan(h.strokes[i - 1].on);
    expect(stop.t).toBeLessThan(h.strokes[i].on - 0.5);
    expect(phraseClip(piece('fur-elise'), 0).stops[1].say).toBe('Finger 4 has two keys here: from D♯ it moves over to D.');
    expect(phraseClip(piece('danny-boy~keys'), 0).stops[1].say).toMatch(/^Next comes C7: the hand opens up, thumb on C/);
    setLang('de');
    expect(phraseClip(piece('joy-to-the-world'), 0).stops.some((q) => q.say === 'Der Daumen hält F, und Finger 3 setzt über ihn hinweg auf E.')).toBe(true);
    // a phrase too long for a picture says that it goes on
    for (const { id, m, line } of BOOK) {
      const s = scoreOf(m, line)!, last = phraseClip(m, line).stops.at(-1)!.say;
      expect(/Anfang|ersten/.test(last), `${id}: ${last}`).toBe(s.cut);
      for (const q of phraseClip(m, line).stops) {
        expect(q.say.length, `${id}: ${q.say}`).toBeLessThanOrEqual(150);
        expect(q.say, id).not.toMatch(/undefined|NaN|null|\bB\b(?!♭)/);
      }
    }
  }, 60000);

  it('shows only a part of a phrase where that is asked for', () => {
    setLang('en');
    const m = piece('ode-to-joy'), c = phraseClip(m, 0, { from: 2, to: 4 });
    expect(c.sounds.map((q) => q.midis)).toEqual(m.lines[0].steps.slice(2, 5).map((s) => [s.key!.midi]));
    expect(c.stops.at(-1)!.say).toBe('Now the same at full speed.');
  });

  for (const lang of ['en', 'de'] as const)
    it(`has the four movements beside the pieces, each with its sentences: ${lang}`, () => {
      setLang(lang);
      for (const [name, make] of Object.entries(FOUR)) {
        const c = make();
        expect(c.stops.length, name).toBeGreaterThanOrEqual(5);
        c.stops.forEach((s, i) => i && expect(s.t, `${name}: ${s.say}`).toBeGreaterThan(c.stops[i - 1].t));
        for (const s of c.stops) expect(s.say.length, `${name}: ${s.say}`).toBeLessThanOrEqual(150);
        expect(c.stops.at(-1)!.t, name).toBeLessThan(c.length);
        expect(c.alt.length, name).toBeGreaterThan(80);
      }
    });

  it('slides in for black keys and comes out again, and carries the hand to the new place', () => {
    const chord = (on: number, keys: [number, number][]) => ({ on, off: on + 1.8, notes: keys.map(([key, fg]) => ({ key, fg })) });
    const white: [number, number][] = [[60, 1], [64, 3], [67, 5]];
    const h = phrase([chord(1, white), chord(3.4, [[61, 1], [65, 3], [68, 5]]), chord(5.8, white)]), y = [1.5, 4, 6.5].map((t) => h.at(t).hand.o[1]);
    expect(y[1] - y[0]).toBeGreaterThan(20);
    expect(Math.abs(y[2] - y[0])).toBeLessThan(1);
    expect(moveClip().sounds.map((s) => s.midis[0])).toEqual([60, 62, 64, 62, 60, 67, 69, 71, 69, 67]);
    expect(blackClip().sounds.map((s) => s.midis)).toEqual([[60, 64, 67], [61, 65, 68], [60, 64, 67]]);
  });

  it('draws the fingers of the whole phrase beside the hand, on a wide page and a narrow one', () => {
    setLang('en');
    const c = phraseClip(piece('ode-to-joy'), 0);
    for (const [w, h] of [[1178, 330], [366, 420]] as const) {
      const said = drawn(c, 1.5, w, h).texts.map((t) => t.s);
      for (const f of ['2', '3', '4', '5']) expect(said, `${w}x${h}`).toContain(f);
      expect(said.filter((s) => s === '5').length, `${w}x${h}`).toBeGreaterThanOrEqual(2);
      for (const k of ['D', 'E', 'F', 'G']) expect(said, `${w}x${h}`).toContain(k);
    }
  });
});
