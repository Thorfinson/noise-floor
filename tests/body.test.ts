import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/core/i18n';
import { letGoClip, letGoPose, neckAngleClip, neckAt, pickClip, sittingClip, strumClip, strumPose, strumTime, thumbClip, thumbWay } from '../src/hand/body';
import { clearance, FORE, fretAt, grip, JOIN, neckBack, OUTLINE, passes, player, SCALE, STRING_W, stringV, STRAIGHT, touched, UPPER, local } from '../src/hand/bodymodel';
import { dot, len, sub, type P3 } from '../src/hand/wash';
import { STRUM_PATTERNS } from '../src/music/strums';
import { STRUMS } from '../src/music/songwriting';
import type { Clip } from '../src/ui/handstage';

/** Every strumming pattern of the app: the trainer's and the songbook's. */
const PATTERNS = [...new Set([...STRUM_PATTERNS().map((p) => p.slots), ...Object.values(STRUMS).map((s) => s.slots as string)])];
const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const far = (a: P3, b: P3): number => len(sub(a, b));

describe('the guitar and the arms', () => {
  it('is a 648 mm dreadnought with the neck joint at the 14th fret', () => {
    expect(SCALE).toBe(648);
    expect(SCALE - JOIN).toBeCloseTo(SCALE - SCALE / 2 ** (14 / 12), 6);
    expect(fretAt(12)).toBeCloseTo(324, 6);
    const us = OUTLINE.map(([u]) => u);
    expect(us[us.length - 1] - us[0]).toBeGreaterThan(495); // about 508 mm of body
    expect(us[us.length - 1] - us[0]).toBeLessThan(520);
    expect(2 * Math.max(...OUTLINE.map(([, h]) => h))).toBe(396);
  });

  it('keeps the bones as long as they are, in every pose of every clip', () => {
    const poses = [...range(0, 28, 14).map((neck) => ({ neck })), ...range(0, 10.4, 52).map(letGoPose), ...range(0, 1, 10).map((leg) => ({ neck: 18 + 20 * leg, leg }))];
    for (const p of poses) {
      const { left, right } = player(p);
      for (const a of [left, right]) {
        expect(far(a.shoulder, a.elbow), JSON.stringify(p)).toBeCloseTo(UPPER, 0);
        expect(Math.abs(far(a.elbow, a.wrist) - FORE), JSON.stringify(p)).toBeLessThan(1);
        for (const j of a.hand.joints) expect(j.flat().every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('puts the strumming forearm on the body, not into it', () => {
    for (const neck of range(-10, 38, 24)) {
      for (const leg of [0, 1]) {
        const p = player({ neck, leg });
        expect(clearance(p.g, p.right.elbow, p.right.wrist, 0, 0.9), `neck ${neck}, leg ${leg}`).toBeGreaterThanOrEqual(36);
      }
    }
  });

  it('puts the fretting fingertips on their strings, right behind the wire', () => {
    for (const neck of [0, 14, 28]) {
      const { g, left } = player({ neck });
      for (const [f, s, fret] of [[0, 4, 1], [1, 2, 2], [2, 1, 3]]) {
        const d = sub(left.hand.joints[f][3], g.o);
        const u = dot(d, g.u);
        expect(Math.abs(dot(d, g.v) - stringV(s, u))).toBeLessThan(1);
        expect(u).toBeGreaterThan(fretAt(fret));
        expect(u).toBeLessThan(fretAt(fret) + 12);
      }
    }
  });
});

describe('the neck goes up, the wrist unfolds', () => {
  it('straightens the wrist by nothing but the neck', () => {
    const bends = range(0, neckAngleClip().length, 60).map((t) => player({ neck: neckAt(t) }).bend);
    for (let i = 1; i < bends.length; i++) expect(bends[i]).toBeLessThanOrEqual(bends[i - 1] + 0.01);
    expect(bends[0]).toBeGreaterThan(50);
    expect(bends[bends.length - 1]).toBeLessThan(22);
  });
});

describe('letting go', () => {
  it('leaves the guitar where it is as long as the forearm lies on it', () => {
    for (const t of range(0, letGoClip().length, 208)) {
      const p = letGoPose(t);
      if (t < 4.4) expect(p.neck).toBe(20);
      if (p.neck < 19.5) expect(p.lift, `t ${t}`).toBeGreaterThan(0.02);
    }
    expect(letGoPose(7.2).neck).toBeLessThan(-5);
    expect(letGoPose(letGoClip().rest)).toEqual({ neck: 20, fret: 0, lift: 0 });
  });
});

describe('the strumming hand', () => {
  it('swings down and up in turn, and sounds exactly where the pattern says so', () => {
    for (const slots of PATTERNS) {
      const list = passes([...slots]);
      const n = slots.length;
      list.forEach((p, i) => {
        const next = list[(i + 1) % list.length];
        expect(next.dir, `${slots} at ${p.at}`).not.toBe(p.dir);
        expect(i + 1 < list.length ? next.at : next.at + n).toBeGreaterThan(p.at);
      });
      expect(list.filter((p) => p.sounds).map((p) => [p.at, p.dir])).toEqual([...slots].map((c, i) => [i, c]).filter((x) => x[1] !== '.'));
    }
  });

  it('touches the strings on its strokes and never on a silent beat', () => {
    for (const slots of PATTERNS) {
      const n = slots.length;
      const time = strumTime([...slots]);
      const met = new Map<number, Set<number>>();
      let last: number | null = null;
      for (const x of range(time.from, time.to, n * 60)) {
        const { v, w, pass, strum, arm } = strumPose(time.list, n, x);
        const g = player({ neck: 10 }).g;
        const d = sub(strum.tip, g.o);
        expect(Math.abs(dot(d, g.v) - v), `${slots} at ${x}`).toBeLessThan(0.5);
        expect(Math.abs(dot(d, g.w) - w), `${slots} at ${x}`).toBeLessThan(0.5);
        expect(Math.abs(far(arm.elbow, arm.wrist) - FORE)).toBeLessThan(1);
        if (last !== null) expect(Math.abs(v - last)).toBeLessThan(8); // no jumps
        last = v;
        for (let s = 0; s < 6; s++) {
          if (Math.abs(v - stringV(s, 118)) > 2.4) continue;
          if (!pass.sounds) expect(w, `${slots} at ${x}, string ${s}`).toBeGreaterThan(STRING_W + 8);
          else if (w < STRING_W) met.set(pass.at, (met.get(pass.at) ?? new Set()).add(s));
        }
      }
      for (const p of time.list.filter((q) => q.sounds)) expect([...(met.get(p.at) ?? [])].sort(), `${slots}, stroke at ${p.at}`).toEqual([...touched(p)].sort());
    }
  });

  it('sounds as the pick meets the first string, once for every stroke', () => {
    for (const slots of PATTERNS) {
      const clip = strumClip([...slots]);
      const time = strumTime([...slots]);
      const hits = time.list.filter((p) => p.sounds);
      expect(clip.sounds.length).toBe(hits.length);
      clip.sounds.forEach((s, i) => {
        const { v, w } = strumPose(time.list, slots.length, time.at(s.t));
        const first = touched(hits[i])[0];
        expect(Math.abs(v - stringV(first, 118)), `${slots}, stroke ${i}`).toBeLessThan(1.5);
        expect(w).toBeLessThan(STRING_W);
        expect(s.midis[0] < s.midis[s.midis.length - 1]).toBe(hits[i].dir === 'D');
      });
    }
  });
});

describe('the thumb', () => {
  it('stays on the skin of the neck, lower for a barre, over the edge at the end', () => {
    for (const t of range(0, thumbClip().length, 104)) {
      const { barre, over } = thumbWay(t);
      const p = grip(barre, over);
      expect(Math.abs(far(p.touch, p.hand.tj[3]) - 8.2), `t ${t}`).toBeLessThan(1.2);
      expect(Math.min(barre, over), `t ${t}`).toBeLessThan(0.35); // one thing at a time
    }
    const at = (b: number, o: number): number => grip(b, o).touch[1];
    expect(at(1, 0)).toBeLessThan(at(0, 0) - 8);
    expect(at(0, 1)).toBeGreaterThan(at(0, 0) + 15);
    expect(neckBack(0.5).w).toBeLessThan(-14);
  });
  it('lays the index finger flat across the strings for the barre', () => {
    const j = grip(1, 0).hand.joints[0];
    for (let s = 0; s < 6; s++) {
      const v = stringV(s, 620);
      const i = [0, 1, 2].find((k) => (j[k][1] - v) * (j[k + 1][1] - v) <= 0);
      expect(i, `string ${s}`).toBeDefined();
      const q = (v - j[i!][1]) / (j[i! + 1][1] - j[i!][1]);
      // the skin of the finger is at most three millimetres from a string it lies on
      expect(j[i!][2] + (j[i! + 1][2] - j[i!][2]) * q - 9).toBeLessThan(9 + 3.5);
    }
  });
  it('knows where the axes of a straight guitar are', () => expect(local(STRAIGHT, 1, 2, 3)).toEqual([1, 2, 3]));
});

/** A canvas that only checks: every number that reaches it is a number. */
function fakePage(): () => void {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { document: g.document, Path2D: g.Path2D };
  const check = (name: string, a: unknown[]): void => a.forEach((v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${name}(${a.join(', ')})`); });
  const colour = /^(#[0-9a-f]{6}|#000|rgba?\([\d., -]+\))$/i;
  class Path { constructor() { return new Proxy(this, { get: (_, k) => (k === 'then' ? undefined : (...a: unknown[]) => check(String(k), a)) }); } }
  const context = (canvas: unknown): unknown => {
    const own: Record<string, unknown> = { canvas };
    return new Proxy(own, {
      get: (_, k: string) => k in own ? own[k] : (...a: unknown[]) => {
        check(k, a);
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return { addColorStop: (at: number, c: string) => { check('addColorStop', [at]); if (at < 0 || at > 1 || !colour.test(c)) throw new Error(`addColorStop(${at}, ${c})`); } };
        if (k === 'createImageData') return { data: new Uint8ClampedArray((a[0] as number) * (a[1] as number) * 4) };
        if (k === 'measureText') return { width: String(a[0]).length * 9 };
        if (k === 'arc' && (a[2] as number) < 0) throw new Error(`arc(${a.join(', ')})`);
        return k === 'getTransform' || k === 'createPattern' ? {} : undefined;
      },
      set: (_, k: string, v) => {
        check(k, [v]);
        if (k === 'fillStyle' && typeof v === 'string' && !colour.test(v)) throw new Error(`fillStyle ${v}`);
        own[k] = v;
        return true;
      },
    });
  };
  g.Path2D = Path;
  g.document = { documentElement: {}, createElement: () => { const c: Record<string, unknown> = { width: 1, height: 1 }; const x = context(c); c.getContext = () => x; return c; } };
  return () => Object.assign(g, before);
}

describe('the clips', () => {
  let restore = (): void => {};
  beforeAll(() => { restore = fakePage(); });
  afterAll(() => { setLang('en'); restore(); });
  const all = (): [string, Clip][] => [
    ['neck', neckAngleClip()], ['let go', letGoClip()], ['sitting', sittingClip()], ['thumb', thumbClip()], ['pick', pickClip()],
    ...PATTERNS.map((p): [string, Clip] => [`strum ${p}`, strumClip([...p])]),
  ];

  it('have a title, an alternative text, and sentences in order that are short enough to read at a glance', () => {
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      for (const [name, c] of all()) {
        expect(c.title.length && c.alt.length, name).toBeTruthy();
        expect(c.rest).toBeGreaterThanOrEqual(0);
        expect(c.rest).toBeLessThanOrEqual(c.length);
        c.stops.forEach((s, i) => {
          expect(s.t, name).toBeLessThanOrEqual(c.length);
          if (i) expect(s.t, `${name}: ${s.say}`).toBeGreaterThan(c.stops[i - 1].t);
          expect(s.say.length, s.say).toBeLessThanOrEqual(105);
          // a left-handed player reads the same words
          expect(s.say).not.toMatch(/\b(left|right) (hand|thigh|arm|leg)|\b(link|recht)(e|en|er|es)\b(?! *(ist|sind))/i);
        });
        for (const s of c.sounds) expect(s.t > 0 && s.t < c.length, name).toBe(true);
        if (c.fast) expect(c.fast.from >= 0 && c.fast.to > c.fast.from && c.fast.to <= c.length, name).toBe(true);
      }
    }
  });

  it('can be drawn at every moment, on a wide page and on a phone, for both hands', () => {
    for (const [name, c] of all()) {
      const canvas = document.createElement('canvas') as HTMLCanvasElement;
      for (const [w, h] of [[1280, 600], [390, 844], [320, 200]]) {
        canvas.width = w * 2;
        canvas.height = h * 2;
        const g = canvas.getContext('2d')!;
        for (const t of [...range(0, c.length, name.startsWith('strum') ? 3 : 10), c.rest]) {
          for (const lefty of [false, true]) {
            expect(() => c.draw(g, t, { w, h, dpr: 2, lefty, hand: true, still: false }), `${name} at ${t}, ${w}x${h}`).not.toThrow();
          }
        }
      }
    }
  });

  it('turns the player round for the left hand, and never a letter', () => {
    /** the dots on forearm, wrist and knuckles, and the words, as they come to lie on the page */
    const look = (lefty: boolean, t: number): { dots: number[]; words: { s: string; x: number; upright: boolean }[] } => {
      const g = document.createElement('canvas').getContext('2d') as unknown as Record<string, unknown>;
      let m = [1, 0];
      const kept: number[][] = [];
      const dots: number[] = [];
      const words: { s: string; x: number; upright: boolean }[] = [];
      const own: Record<string, unknown> = {
        save: () => void kept.push(m), restore: () => { m = kept.pop() ?? m; }, setTransform: (a: number, _b: number, _c: number, _d: number, e: number) => { m = [a, e]; },
        translate: (x: number) => { m = [m[0], m[0] * x + m[1]]; }, scale: (x: number) => { m = [m[0] * x, m[1]]; },
        arc: (x: number, _y: number, r: number) => void (r === 5.5 && dots.push(m[0] * x + m[1])),
        fillText: (s: string, x: number) => void words.push({ s, x: m[0] * x + m[1], upright: m[0] > 0 }),
      };
      const seen = new Proxy(g, { get: (o, k: string) => own[k] ?? o[k], set: (o, k: string, v) => { o[k] = v; return true; } });
      neckAngleClip().draw(seen as unknown as CanvasRenderingContext2D, t, { w: 1200, h: 300, dpr: 1, lefty, hand: true, still: false });
      return { dots, words };
    };
    setLang('en');
    for (const t of [0, neckAngleClip().length]) {
      const [right, left] = [look(false, t), look(true, t)];
      expect(right.dots.length).toBe(3);
      // as in a mirror the fretting hand is on the player's own side
      right.dots.forEach((x, i) => { expect(x).toBeLessThan(600); expect(left.dots[i]).toBeCloseTo(1200 - x, 3); });
      for (const one of [right, left]) {
        expect(one.words.every((w) => w.upright)).toBe(true);
        const word = one.words.filter((w) => /bent|straight/.test(w.s)).at(-1)!;
        expect(Math.abs(word.x - one.dots[1]), word.s).toBeLessThan(60);
      }
    }
  });
});
