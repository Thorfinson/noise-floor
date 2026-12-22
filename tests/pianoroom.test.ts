/**
 * The hand comes into a picture that already stands: what stands there must not move. Looked at with a painter that
 * paints nothing, so that every number and every name is written with the hand as it is without it. And what is
 * written is what the sentence beside it speaks of.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLang } from '../src/core/i18n';
import type { Clip } from '../src/ui/handstage';
import { drawn, paper, type Page } from './paper';

const now = vi.hoisted(() => ({ expected: true, alpha: null as number | null }));
vi.mock('../src/hand/piano/ready', () => ({
  handReady: async () => true,
  bodyReady: () => undefined,
  handExpected: () => now.expected,
  remember: () => undefined,
  forget: () => undefined,
  handsNow: () => (now.alpha === null ? null : { painter: { draw: () => undefined }, hand: {}, body: {}, alpha: now.alpha, bodyAlpha: now.alpha }),
}));
const clips = await import('../src/hand/pianoclips');

const COMMON = ['C', 'G', 'D', 'A', 'E', 'F', 'Am', 'Em', 'Dm', 'Bm', 'F#m', 'C#m', 'Gm', 'Cm', 'Bb', 'Eb', 'Ab', 'B', 'E7', 'A7', 'D7', 'G7', 'C7', 'B7'];
const SIDES = ['right', 'left'] as const;
const ALL: Record<string, () => Clip> = {
  'chord C': () => clips.keyChordClip('C'),
  'chord Eb, left': () => clips.keyChordClip('Eb', 'left'),
  'chord B7': () => clips.keyChordClip('B7'),
  'C to G': () => clips.keyChangeClip('C', 'G'),
  'thumb under': () => clips.thumbUnderClip(),
  'thumb under, left': () => clips.thumbUnderClip('left'),
  'third over': () => clips.thirdOverClip(),
  'third over, left': () => clips.thirdOverClip('left'),
  joined: () => clips.joinedClip(),
  'joined, smeared': () => clips.joinedClip('smear'),
  curve: () => clips.curveClip(),
  bench: () => clips.benchClip(),
};
const SIZES = [[1252, 324], [362, 468], [740, 553]];
const at = (alpha: number | null, c: Clip, t: number, w: number, h: number): Page => {
  now.alpha = alpha;
  return drawn(c, t, w, h, true);
};
/** the names on the keys that matter: written larger than the others */
const names = (p: Page): Page['texts'] => p.texts.filter((q) => /^[A-H][♯♭]?$/.test(q.s) && q.size > 15.4 && q.size !== 16);

describe('the hand comes into a picture that stands', () => {
  beforeAll(() => {
    (globalThis as { document?: unknown }).document = { documentElement: {}, createElement: () => ({ width: 0, height: 0, getContext: () => paper({ texts: [], discs: [] }) }) };
  });
  afterAll(() => {
    setLang('en');
    delete (globalThis as { document?: unknown }).document;
  });

  for (const [w, h] of SIZES)
    it(`leaves everything where it was at ${w} x ${h}`, () => {
      const bad = new Set<string>();
      for (const [name, make] of Object.entries(ALL)) {
        const c = make();
        for (const t of [c.rest, ...c.stops.map((s) => s.t)]) {
          const before = at(null, c, t, w, h);
          for (const [page, when] of [[at(0.001, c, t, w, h), 'as the hand comes'], [at(1, c, t, w, h), 'with the hand']] as const) {
            for (const d of before.discs) {
              const same = page.discs.filter((q) => q.f === d.f).map((q) => Math.hypot(q.x - d.x, q.y - d.y));
              // from the side a finger may lie behind another: its number goes away then
              if (same.length && Math.min(...same) > 0.5) bad.add(`${name} at ${t.toFixed(2)}, ${when}: number ${d.f} jumps by ${Math.min(...same).toFixed()}`);
            }
            for (const q of before.texts.filter((x) => !/^[1-5]$/.test(x.s))) if (!page.texts.some((x) => x.s === q.s && Math.hypot(x.x - q.x, x.y - q.y) < 0.5)) bad.add(`${name} at ${t.toFixed(2)}, ${when}: "${q.s}" is elsewhere`);
          }
        }
      }
      expect([...bad]).toEqual([]);
    });

  it('uses the whole picture where it is known that no hand will come, and keeps numbers inside where one does', () => {
    const middle = (c: Clip): number => {
      const d = at(null, c, c.rest, 1252, 324).discs;
      return (Math.min(...d.map((q) => q.x)) + Math.max(...d.map((q) => q.x))) / 2;
    };
    now.expected = false;
    expect(Math.abs(middle(clips.keyChordClip('C')) - 626)).toBeLessThan(30);
    now.expected = true;
    // the place for the look from the side begins at 0.62 of the width
    expect(middle(clips.keyChordClip('C'))).toBeLessThan(1252 * 0.45);
    for (const [w, h] of SIZES) for (const [name, make] of Object.entries(ALL)) {
      const c = make();
      for (let i = 0; i <= 24; i++) for (const d of at(1, c, (c.length * i) / 24, w, h).discs)
        if (d.x < d.r || d.x > w - d.r || d.y < d.r || d.y > h - d.r || d.r < 12) expect.fail(`${name}, ${w} x ${h}: a number at ${d.x.toFixed()}, ${d.y.toFixed()}, radius ${d.r.toFixed(1)}`);
    }
  });

  it('has a number on every finger the sentence speaks of', () => {
    setLang('en');
    const bad: string[] = [];
    const WORD: Record<string, number> = { thumb: 1, 'index finger': 2, 'middle finger': 3, 'third finger': 3, 'ring finger': 4, 'little finger': 5 };
    const spoken = (s: string): number[] => [...new Set([...Object.keys(WORD).filter((k) => s.toLowerCase().includes(k)).map((k) => WORD[k]), ...[...s.matchAll(/(?<![A-H♯♭\d])[1-5](?![\d])/g)].map((m) => Number(m[0]))])];
    const look = (name: string, c: Clip): void => {
      for (const s of c.stops) {
        // "2, 1, and you are on C" sums up what was played
        if (/^2, 1/.test(s.say) || /^Five fingers/.test(s.say)) continue;
        const has = new Set(at(1, c, s.t, 1252, 324).discs.map((d) => d.f));
        for (const f of spoken(s.say)) if (!has.has(f)) bad.push(`${name}: "${s.say}" and no ${f}`);
      }
    };
    for (const fault of [undefined, 'gap', 'smear'] as const) look(`joined, ${fault}`, clips.joinedClip(fault));
    for (const side of SIDES) {
      look(`under, ${side}`, clips.thumbUnderClip(side));
      look(`over, ${side}`, clips.thirdOverClip(side));
      for (const a of COMMON.slice(0, 14)) {
        look(`${a}, ${side}`, clips.keyChordClip(a, side));
        for (const b of COMMON.slice(0, 14)) if (a !== b) look(`${a} to ${b}, ${side}`, clips.keyChangeClip(a, b, side));
      }
    }
    expect(bad).toEqual([]);
  });

  it('never covers the name of a key that matters, neither by a number nor by another name', () => {
    const bad = new Set<string>();
    for (const [w, h] of [[362, 468], [1252, 324]]) for (const a of COMMON) for (const b of COMMON) {
      if (a === b) continue;
      const c = clips.keyChangeClip(a, b);
      for (const t of [c.stops[1].t, c.rest]) {
        const p = at(1, c, t, w, h), n = names(p), big = Math.max(...n.map((q) => q.size));
        // a black key's name is a little smaller and stands on a tag; half as wide as it takes up on the page
        const half = (q: { size: number }): number => (q.size < big * 0.95 ? 0.73 : 0.36) * big;
        n.forEach((q, i) => {
          for (const d of p.discs) if (Math.hypot(d.x - q.x, d.y - q.y) < d.r + q.size * 0.3) bad.add(`${a} to ${b} at ${w}: ${d.f} on ${q.s}`);
          for (const o of n.slice(i + 1)) if (Math.abs(o.x - q.x) < half(o) + half(q)) bad.add(`${a} to ${b} at ${w}: ${o.s} on ${q.s}, ${Math.abs(o.x - q.x).toFixed()} px`);
        });
      }
    }
    expect([...bad]).toEqual([]);
  });

  it('calls a key by the name it has in the chord of the moment', () => {
    setLang('en');
    // the same key: C♯ in F♯, D♭ in D♭
    const c = clips.keyChangeClip('F#', 'Db'), said = (t: number): string[] => names(at(1, c, t, 1252, 324)).map((q) => q.s);
    expect(said(c.stops[0].t)).toContain('C♯');
    expect(said(c.stops[0].t)).not.toContain('D♭');
    expect(said(c.stops[1].t)).toContain('D♭');
    expect(c.stops[1].say).toContain('The thumb stays on C♯ (D♭).');
  });
});
