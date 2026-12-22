import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLang } from '../src/core/i18n';
import { pickClip, strumClip } from '../src/hand/body';
import { stringV } from '../src/hand/bodymodel';
import { alternateClip, chuckClip, fingersClip, palmMuteClip, pegAt, pegClip, pegParts, pluckClip } from '../src/hand/pluck';
import { FORE, HEIGHT, OWN, strains, V, type Vec } from '../src/hand/pluckhand';
import type { Sheet, Shown } from '../src/hand/pluckview';
import type { Clip } from '../src/ui/handstage';

/** What the clips hand to the painter: the test looks at the same hands and strings the player sees. */
const seen = vi.hoisted(() => ({ sheets: [] as unknown[], hands: [] as unknown[] }));
vi.mock('../src/hand/pluckview', async (load) => {
  const real = await load<typeof import('../src/hand/pluckview')>();
  return {
    ...real,
    paintSheet: (g: never, look: never, s: Sheet) => { seen.sheets.push(s); seen.hands.push(...s.hands); real.paintSheet(g, look, s); },
    paintHands: (g: never, look: never, v: never, all: Shown[], ...more: [never]) => { seen.hands.push(...all); real.paintHands(g, look, v, all, ...more); },
  };
});

const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const CLIPS: [string, () => Clip][] = [
  ['pluck', pluckClip], ['alternate', alternateClip], ['fingers', () => fingersClip()], ['fingers pimami', () => fingersClip('pimami')], ['fingers ima', () => fingersClip('ima')],
  ['fingers of nonsense', () => fingersClip('xyz')], ['palm mute', palmMuteClip], ['chuck', chuckClip], ['peg', pegClip],
];
/** The two older clips with the same hand (body.ts). */
const HANDS: typeof CLIPS = [...CLIPS, ['strum', () => strumClip([...'D.DU.UDU'])], ['holding the pick', pickClip]];

/** A canvas that only checks: every number that reaches it is a number. */
function fakePage(): () => void {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { document: g.document, Path2D: g.Path2D };
  const check = (name: string, a: unknown[]): void => a.forEach((v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${name}(${a.join(', ')})`); });
  class Path { constructor() { return new Proxy(this, { get: (_, k) => (k === 'then' ? undefined : (...a: unknown[]) => check(String(k), a)) }); } }
  const context = (canvas: unknown): unknown => {
    const own: Record<string, unknown> = { canvas };
    return new Proxy(own, {
      get: (_, k: string) => k in own ? own[k] : (...a: unknown[]) => {
        check(k, a);
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return { addColorStop: (at: number) => { if (!(at >= 0 && at <= 1)) throw new Error(`addColorStop(${at})`); } };
        if (k === 'createImageData') return { data: new Uint8ClampedArray((a[0] as number) * (a[1] as number) * 4) };
        if (k === 'measureText') return { width: String(a[0]).length * 9 };
        if (k === 'arc' && (a[2] as number) < 0) throw new Error(`arc(${a.join(', ')})`);
        return k === 'getTransform' || k === 'createPattern' ? {} : undefined;
      },
      set: (_, k: string, v) => { check(k, [v]); own[k] = v; return true; },
    });
  };
  g.Path2D = Path;
  g.document = { documentElement: {}, createElement: () => { const c: Record<string, unknown> = { width: 1, height: 1 }; const x = context(c); c.getContext = () => x; return c; } };
  return () => Object.assign(g, before);
}
let restore = (): void => {};
beforeAll(() => { restore = fakePage(); });
afterAll(() => { setLang('en'); restore(); });

/** The sheets of a clip at a moment. */
function at(c: Clip, t: number, w = 1178, h = 330, lefty = false): { sheets: Sheet[]; hands: Shown[] } {
  seen.sheets = [];
  seen.hands = [];
  c.draw(document.createElement('canvas').getContext('2d')!, t, { w, h, dpr: 1, lefty, hand: true, still: false });
  return { sheets: seen.sheets as Sheet[], hands: seen.hands as Shown[] };
}
const last = (c: Clip, t: number): Sheet => at(c, t).sheets.at(-1)!;

describe('what is said', () => {
  it('is there in both languages, in order and short, and never speaks of a left or right hand', () => {
    for (const [name, make] of CLIPS) {
      const said = (['en', 'de'] as const).map((l) => { setLang(l); return make(); });
      expect(said[0].title, name).not.toBe(said[1].title);
      expect(said[0].alt, name).not.toBe(said[1].alt);
      expect(said[0].stops.length).toBe(said[1].stops.length);
      for (const c of said) {
        expect(c.rest >= 0 && c.rest <= c.length, name).toBe(true);
        expect(c.fast!.from >= 0 && c.fast!.to > c.fast!.from && c.fast!.to <= c.length, name).toBe(true);
        c.stops.forEach((s, i) => {
          expect(s.t, name).toBeLessThanOrEqual(c.length);
          if (i) expect(s.t, s.say).toBeGreaterThan(c.stops[i - 1].t);
          expect(s.say.length, s.say).toBeLessThanOrEqual(105);
          expect(s.say).not.toMatch(/\b(left|right) hand|\b(linke|rechte)r? Hand/i);
        });
        for (const s of c.sounds) expect(s.t > 0 && s.t < c.length && s.dur > 0 && s.midis.length > 0, name).toBe(true);
      }
      said[0].stops.forEach((s, i) => { if (!/^[pima ]+:/.test(s.say)) expect(s.say).not.toBe(said[1].stops[i].say); });
    }
  });
});

describe('the pictures', () => {
  it('can be drawn at every moment, on a wide page and on a phone, for both hands', () => {
    for (const [name, make] of CLIPS) {
      const c = make();
      for (const [w, h] of [[1178, 330], [366, 420], [1280, 600], [390, 844]]) {
        for (const t of [...range(0, c.length, 8), c.rest]) for (const lefty of [false, true]) expect(() => at(c, t, w, h, lefty), `${name} at ${t}, ${w}x${h}`).not.toThrow();
      }
    }
  });
  it('ask nothing of a hand that a hand cannot do', () => {
    for (const [name, make] of HANDS) {
      const c = make();
      for (const t of range(0, c.length, 90)) {
        for (const { hand } of at(c, t).hands) {
          expect(strains(hand), `${name} at ${t.toFixed(2)}`).toEqual([]);
          expect(Math.abs(V.len(V.sub(hand.o, hand.elbow)) - FORE), name).toBeLessThan(0.5);
        }
      }
    }
  });
});

describe('the pick', () => {
  it('sounds as it slips off its string, never before it has touched it', () => {
    for (const make of [pluckClip, alternateClip, palmMuteClip, pegClip]) {
      const c = make();
      for (const s of c.sounds) {
        const i = [40, 45, 50, 55, 59, 64].indexOf(s.midis[0]);
        const tip = last(c, s.t).hands[0].pick!.tip;
        expect(Math.abs(tip[1] - stringV(i, tip[0])), `${c.title} ${s.t}`).toBeLessThan(1.6);
        expect(tip[2], c.title).toBeLessThan(HEIGHT);
        expect(last(c, s.t - 0.004).strings.pull?.s, `${c.title} ${s.t}: drawn along just before`).toBe(i);
        expect(last(c, s.t + 0.01).strings.pull ?? null).toBeNull();
        expect(last(c, s.t + 0.01).strings.swing![i]).toBeGreaterThan(1);
      }
    }
  });
  it('goes down and up in turn, and only just past the string', () => {
    const c = alternateClip();
    const v = (t: number): number => last(c, t).hands[0].pick!.tip[1];
    c.sounds.forEach((s, i) => expect(v(s.t + 0.02) - v(s.t - 0.02) > 0, `eighth ${i + 1}`).toBe(i % 2 === 1));
  });
});

describe('thumb and fingers', () => {
  const touching = (h: Shown['hand'], f: number, s: number): boolean => { const p = h.tips[f]; return Math.hypot(p[1] - stringV(s, p[0]), p[2] - HEIGHT) < 9; };
  it('pluck their own strings, one at a time, and the hand stays where it is', () => {
    for (const order of ['pima', 'pimami', 'pimaimi']) {
      const c = fingersClip(order);
      const rest = last(c, 0).hands[0].hand;
      for (const s of c.sounds) {
        const i = [40, 47, 52, 55, 59, 64].indexOf(s.midis[0]);
        const f = i < 3 ? 0 : OWN.indexOf(i);
        expect(touching(last(c, s.t - 0.12).hands[0].hand, f, i), `${order}: finger ${f + 1} on string ${i} at ${s.t}`).toBe(true);
      }
      for (const t of range(0, c.length, 60)) expect(V.len(V.sub(last(c, t).hands[0].hand.o, rest.o))).toBe(0);
      // the slow part: whoever is not named waits
      const firsts = c.stops.slice(0, new Set(order).size);
      firsts.forEach((stop, f) => {
        for (const t of range(stop.t + 0.05, stop.t + 1.4, 20)) {
          const h = last(c, t).hands[0].hand;
          [0, 1, 2, 3, 4].filter((x) => x !== f).forEach((x) => expect(V.len(V.sub(h.tips[x], rest.tips[x])), `${order} ${t.toFixed(2)}: finger ${x + 1} waits`).toBeLessThan(0.1));
        }
      });
    }
  });
  it('go into the hand, up and off the strings, and come back over them', () => {
    const c = fingersClip();
    [1, 2, 3].forEach((f) => {
      const t0 = c.sounds[f].t;
      const p = (t: number): Vec => last(c, t).hands[0].hand.tips[f];
      expect(p(t0 + 0.3)[1] - p(t0 - 0.12)[1]).toBeGreaterThan(12);
      for (const t of range(t0 + 0.25, t0 + 0.8, 12)) if (Math.abs(p(t)[1] - stringV(OWN[f], p(t)[0])) < 2) expect(p(t)[2], `finger ${f + 1} at ${t.toFixed(2)}`).toBeGreaterThan(HEIGHT + 5);
    });
  });
});

describe('muting', () => {
  /** how low the edge of the hand is over the strings: the wrist's bone on the little finger's side */
  const edge = (c: Clip, t: number): Vec => { const h = last(c, t).hands[0].hand; return V.add(h.o, V.mul(h.R.x, 20)); };
  it('has the edge of the hand on the strings when it sounds short, off them when it rings, too far along when it is dead', () => {
    const c = palmMuteClip();
    const by = (dead: boolean, short: boolean): number[] => c.sounds.filter((s) => (s.kind === 'pluck') === (!dead && !short) && (!!s.ring === short)).map((s) => s.t);
    const [open, short, dead] = [by(false, false), by(false, true), by(true, false)];
    expect([open.length, short.length, dead.length]).toEqual([2, 3, 2]);
    const low = Math.max(...[...short, ...dead].map((t) => edge(c, t)[2]));
    for (const t of open) expect(edge(c, t)[2] - low, `at ${t}`).toBeGreaterThan(6);
    for (const t of dead) expect(edge(c, t)[0] - edge(c, short[0])[0]).toBeGreaterThan(12);
  });
  it('has the flat hand across all six strings while the strum is dry, and off all of them when it rings', () => {
    const c = chuckClip();
    for (const s of c.sounds) {
      const flat = last(c, s.t).hands.find((h) => h.other)!.hand;
      const ends = [1, 2, 3].map((f) => flat.tips[f]);
      if (s.kind === 'thud') {
        expect(Math.max(...ends.map((p) => p[1]))).toBeGreaterThan(stringV(0, 380));
        for (const p of ends) expect(p[2]).toBeLessThan(24);
        expect(V.add(flat.o, V.mul(flat.R.y, 60))[1]).toBeLessThan(stringV(5, 380) + 25);
      } else for (const p of ends) expect(p[2], 'off the strings').toBeGreaterThan(28);
    }
    expect(c.sounds.at(-1)!.kind).toBe('strum');
    expect(c.sounds.slice(0, -1).every((s) => s.kind === 'thud')).toBe(true);
  });
});

describe('the peg', () => {
  it('brings the string up to its note from below and never past it', () => {
    const c = pegClip();
    const way = range(0, c.length, 200).map((t) => pegAt(t).away);
    way.forEach((a, i) => { expect(a).toBeLessThanOrEqual(0); if (i) expect(a).toBeGreaterThanOrEqual(way[i - 1]); });
    expect(way[0]).toBeLessThan(-1);
    expect(way.at(-1)).toBe(0);
    // what is heard is what is shown
    for (const s of c.sounds) for (const [at0, semi] of s.glide ?? [[0, 0]]) expect(semi).toBeCloseTo(pegAt(s.t + at0).away, 6);
    expect(c.sounds.at(-1)!.glide).toBeUndefined();
  });
  it('has thumb and index finger on the two sides of the button while it turns', () => {
    for (const t of range(1.2, 9, 30)) {
      const { hand, button } = pegParts(t);
      const b: Vec = [-button[0], button[1], button[2]];
      const [a, z] = [V.sub(hand.tips[0], b), V.sub(hand.tips[1], b)];
      for (const d of [a, z]) expect(V.len(d), `t ${t}`).toBeLessThan(12.5);
      expect(V.dot(a, z), `t ${t}`).toBeLessThan(0);
    }
  });
});
