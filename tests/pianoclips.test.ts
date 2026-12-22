/**
 * The clips of the hand at the piano: when it sounds, what is said and when, and what stands in the picture. Drawn on
 * a page that only notes what it is told, without the painted hand (as in a browser that cannot paint it).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLang } from '../src/core/i18n';
import * as clips from '../src/hand/pianoclips';
import { nearWay, sayMoves } from '../src/music/keyway';
import type { Clip } from '../src/ui/handstage';
import { drawn, paper } from './paper';
import { fiveFrom, judge, run, type Movement, type Played } from '../src/hand/piano/motion';

/** the movement a clip has just drawn, and at which of its moments */
const seen = vi.hoisted(() => ({ mv: null as unknown, t: 0 }));
vi.mock('../src/hand/piano/view', async (load) => {
  const real = await load<typeof import('../src/hand/piano/view')>();
  const drawTop: typeof real.drawTop = (g, plan, sc, t, ...rest) => (Object.assign(seen, { mv: sc.mv, t }), real.drawTop(g, plan, sc, t, ...rest));
  const drawSide: typeof real.drawSide = (g, room, mv, t, ...rest) => (Object.assign(seen, { mv, t }), real.drawSide(g, room, mv, t, ...rest));
  return { ...real, drawTop, drawSide };
});
/** how far a key is down in the picture a clip shows at a moment */
const depth = (c: Clip, t: number, key: number): number => {
  drawn(c, t, 1252, 324);
  return (seen.mv as Movement).at(seen.t).down.get(key) ?? 0;
};

const COMMON = ['C', 'G', 'D', 'A', 'E', 'F', 'Am', 'Em', 'Dm', 'Bm', 'F#m', 'C#m', 'Gm', 'Cm', 'Bb', 'Eb', 'Ab', 'B', 'E7', 'A7', 'D7', 'G7', 'C7', 'B7'];
const ALL: Record<string, () => Clip> = {
  'chord C': () => clips.keyChordClip('C'),
  'chord Eb, left': () => clips.keyChordClip('Eb', 'left'),
  'chord F#m': () => clips.keyChordClip('F#m'),
  'chord G7': () => clips.keyChordClip('G7'),
  'C to G': () => clips.keyChangeClip('C', 'G'),
  'F to G, left': () => clips.keyChangeClip('F', 'G', 'left'),
  'D to A': () => clips.keyChangeClip('D', 'A'),
  'C to C': () => clips.keyChangeClip('C', 'C'),
  'thumb under': () => clips.thumbUnderClip(),
  'thumb under, left': () => clips.thumbUnderClip('left'),
  'third over': () => clips.thirdOverClip(),
  'third over, left': () => clips.thirdOverClip('left'),
  joined: () => clips.joinedClip(),
  'joined, with a gap': () => clips.joinedClip('gap'),
  'joined, smeared': () => clips.joinedClip('smear'),
  curve: () => clips.curveClip(),
  bench: () => clips.benchClip(),
};

describe('the clips of the hand at the piano', () => {
  beforeAll(() => {
    (globalThis as { document?: unknown }).document = { documentElement: {}, createElement: () => ({ width: 0, height: 0, getContext: () => paper({ texts: [], discs: [] }) }) };
  });
  afterAll(() => {
    setLang('en');
    delete (globalThis as { document?: unknown }).document;
  });

  for (const lang of ['en', 'de'] as const)
    it(`says something at every stop, in order, short enough to read: ${lang}`, () => {
      setLang(lang);
      for (const [name, make] of Object.entries(ALL)) {
        const c = make();
        expect(c.title && c.alt, name).toBeTruthy();
        expect(c.stops.length, name).toBeGreaterThan(1);
        c.stops.forEach((s, i) => {
          expect(s.t, `${name}: ${s.say}`).toBeGreaterThan(i ? c.stops[i - 1].t : 0);
          expect(s.t, `${name}: ${s.say}`).toBeLessThanOrEqual(c.length);
          expect(s.say.length, `${name}: ${s.say}`).toBeLessThan(115);
          expect(s.say, name).not.toMatch(/undefined|NaN|you (don't|are not)|du (machst|hast) .*falsch/i);
          if (lang === 'de') expect(s.say, name).not.toMatch(/\bB\b(?!♭)/);
        });
        expect(c.rest, name).toBeGreaterThanOrEqual(0);
        expect(c.rest, name).toBeLessThanOrEqual(c.length);
      }
    });

  it('has a sentence of two lines at most for every change between the commonest chords', () => {
    const long: string[] = [];
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      for (const a of COMMON) for (const b of COMMON) if (a !== b) for (const side of ['right', 'left'] as const) {
        const s = sayMoves(...nearWay(a, b, side));
        if (s.length > 112 || /undefined|NaN/.test(s)) long.push(`${a} to ${b}, ${side}: ${s}`);
      }
    }
    expect(long).toEqual([]);
  });

  for (const [w, h] of [[1252, 324], [362, 468], [1252, 240], [740, 553]])
    it(`draws every clip at ${w} x ${h}, numbers large and inside the picture`, () => {
      setLang('de');
      const bad = new Set<string>();
      for (const [name, make] of Object.entries(ALL)) {
        const c = make();
        for (let i = 0; i <= 24; i++) {
          const page = drawn(c, (c.length * i) / 24, w, h);
          for (const d of page.discs) {
            if (d.x < d.r || d.x > w - d.r || d.y < d.r || d.y > h - d.r) bad.add(`${name}: a number at ${d.x.toFixed()}, ${d.y.toFixed()}`);
            if (d.r < 12) bad.add(`${name}: a number only ${d.r.toFixed(1)} large`);
          }
          for (const q of page.texts) if (q.x < 0 || q.x > w || q.y < 0 || q.y > h) bad.add(`${name}: "${q.s}" at ${q.x.toFixed()}, ${q.y.toFixed()}`);
        }
      }
      expect([...bad]).toEqual([]);
    });

  it('shows the finger numbers of a chord in the resting picture, one for each key', () => {
    expect(drawn(clips.keyChordClip('C'), clips.keyChordClip('C').rest, 1252, 324).discs.length).toBe(3);
    expect(drawn(clips.keyChordClip('G7'), clips.keyChordClip('G7').rest, 362, 468).discs.length).toBe(4);
  });

  it('lets each key sound when it reaches the bottom in the picture, and as long as it is down', () => {
    const more: Record<string, () => Clip> = { ...ALL, 'Am to F, left': () => clips.keyChangeClip('Am', 'F', 'left'), 'G to Em': () => clips.keyChangeClip('G', 'Em') };
    for (const [name, make] of Object.entries(more)) {
      const c = make();
      if (name === 'bench') continue;
      expect(c.sounds.length, name).toBeGreaterThan(0);
      for (const s of c.sounds) for (const m of s.midis) {
        const what = `${name}: key ${m} at ${s.t.toFixed(2)}`;
        expect(depth(c, s.t + 0.005, m), what).toBeGreaterThan(0.98);
        expect(depth(c, s.t - 0.03, m), `${what}, before`).toBeLessThan(0.98);
        expect(depth(c, s.t + s.dur - 0.15, m), `${what}, held`).toBeGreaterThan(0.9);
        const again = c.sounds.some((q) => q !== s && q.midis.includes(m) && q.t > s.t && q.t - s.t - s.dur < 0.6);
        if (!again && s.t + s.dur + 0.3 < c.length) expect(depth(c, s.t + s.dur + 0.3, m), `${what}, let go`).toBeLessThan(0.1);
      }
    }
  });

  it('shows the hand it was asked for, on the keys of that hand', () => {
    const notes = (c: Clip): number[] => c.sounds.flatMap((s) => s.midis);
    for (const side of ['right', 'left'] as const) for (const make of [() => clips.keyChordClip('D', side), () => clips.keyChangeClip('C', 'F', side), () => clips.thumbUnderClip(side), () => clips.thirdOverClip(side)]) {
      drawn(make(), 0.5, 1252, 324);
      expect((seen.mv as Movement).left).toBe(side === 'left');
    }
    expect(notes(clips.keyChordClip('D', 'left'))).toEqual([50, 54, 57]);
    expect(notes(clips.keyChangeClip('C', 'F'))).toEqual([60, 64, 67, 60, 65, 69]);
    const scale = [60, 62, 64, 65, 67, 69, 71, 72];
    expect(notes(clips.thumbUnderClip())).toEqual(scale);
    expect(notes(clips.thirdOverClip())).toEqual([...scale].reverse());
    // the left hand passes the thumb under on the way down
    expect(notes(clips.thumbUnderClip('left'))).toEqual([60, 59, 57, 55, 53, 52, 50, 48]);
  });

  it('writes "stays" at the fingers that stay, and only there', () => {
    setLang('en');
    const stays = (a: string, b: string, side: 'left' | 'right' = 'right'): number => {
      const c = clips.keyChangeClip(a, b, side);
      return drawn(c, c.stops[1].t, 1252, 324).texts.filter((q) => q.s === 'stays').length;
    };
    expect([stays('C', 'G'), stays('C', 'Am'), stays('C', 'F'), stays('F', 'G'), stays('Am', 'F', 'left')]).toEqual([1, 2, 1, 0, 2]);
  });

  it('moves a key to the bottom within 20 ms of its time', () => {
    for (const [name, notes] of [['joined', [[62, 2, 0.6, 2.02], [64, 3, 1.95, 3.3]]], ['scale', [[60, 1, 1, 2], [62, 2, 2, 3], [64, 3, 3, 4], [65, 1, 4, 5]]]] as const) {
      const mv = run(notes.map(([key, fg, on, off]): Played => ({ key, fg, on, off })), { hold: fiveFrom(60, false) });
      for (const [key, , on] of notes) {
        expect(mv.at(on + 0.001).down.get(key), name).toBeGreaterThan(0.98);
        expect(mv.at(on - 0.02).down.get(key) ?? 0, name).toBeLessThan(0.98);
      }
    }
  });

  it('joins: the new key has sounded before the old one begins to rise, and a gap or a smear is one', () => {
    const [d, e] = clips.joinedClip().sounds;
    const over = d.t + d.dur! - e.t;
    expect(over).toBeGreaterThan(0);
    expect(over).toBeLessThan(0.25);
    const gap = clips.joinedClip('gap').sounds.slice(3), smear = clips.joinedClip('smear').sounds.slice(3);
    expect(gap[1].t - (gap[0].t + gap[0].dur!)).toBeGreaterThan(0.3);
    expect(smear[0].t + smear[0].dur! - smear[1].t).toBeGreaterThan(0.5);
  });

  it('never stands still where one note is to be heard going into the next, or leaving a hole', () => {
    setLang('en');
    // the picture stands for seconds at a stop: between two notes that would be a hole nobody meant
    const between = (c: Clip, i: number): string[] => c.stops.filter((s) => s.t > c.sounds[i].t && s.t < c.sounds[i + 1].t).map((s) => s.say);
    for (const fault of [undefined, 'gap', 'smear'] as const) expect(between(clips.joinedClip(fault), 0), fault).toEqual([]);
    expect(between(clips.joinedClip('gap'), 3)).toEqual([]);
    expect(between(clips.joinedClip('smear'), 3)).toEqual([]);
    for (const id of ['C', 'B7', 'F#m']) {
      const c = clips.keyChordClip(id), [s] = c.sounds, when = (word: RegExp): number => c.stops.find((q) => word.test(q.say))!.t;
      // what is about to happen is said before it does; what is said to sound, sounds
      expect(when(/sink/), id).toBeLessThan(s.t);
      expect(when(/It sounds/), id).toBeGreaterThan(s.t);
      expect(when(/It sounds/), id).toBeLessThan(s.t + s.dur - 1);
      expect(when(/Let go/), id).toBeGreaterThan(s.t + s.dur);
    }
  });

  it('crosses without a fault of the hand', () => {
    for (const left of [false, true]) {
      const out = [1, 2, 3, 1, 2, 3, 4, 5], keys = left ? [60, 59, 57, 55, 53, 52, 50, 48] : [60, 62, 64, 65, 67, 69, 71, 72];
      for (const over of [false, true]) {
        const seq = out.map((fg, i) => ({ fg, key: keys[i] }));
        if (over) seq.reverse();
        const mv = run(seq.map((n, i) => ({ ...n, on: 1 + i, off: 2 + i })), { left, beat: 1, tail: 0.9 });
        const bad = new Set<string>();
        for (let t = 0; t <= mv.dur; t += 1 / 15) judge(mv, mv.at(t), false).forEach((f) => bad.add(`${t.toFixed(2)} s: ${f}`));
        expect([...bad], `${left ? 'left' : 'right'}, ${over ? 'over' : 'under'}`).toEqual([]);
      }
    }
  });
});
