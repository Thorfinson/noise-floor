import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/core/i18n';
import { fingersOf } from '../src/hand/fingering';
import { hasLineClip, insideLine, lineClip } from '../src/hand/line';
import { FINGERS, RAD, air, crossing, fretX, flesh, type P3 } from '../src/hand/model';
import { SONGS, findSong } from '../src/music/content';
import { songMaterial, type Material } from '../src/music/material';
import type { Clip } from '../src/ui/handstage';

/* Every line of every song, whatever the songbook holds. */
const ALL: Material[] = SONGS.map((s) => songMaterial(s)).filter((m) => !m.piano);
const LINES = ALL.flatMap((m) => m.lines.map((_, i) => ({ m, i, name: `${m.id} line ${i + 1}` }))).filter((x) => hasLineClip(x.m, x.i));
/** one of each kind, looked at closely: tunes, a riff, power chords, a picked line, a strummed one, a scale up the neck */
const CLOSE: [string, number][] = [['the-entertainer', 0], ['bourree-in-e-minor', 0], ['greensleeves', 2], ['silent-night', 0], ['riff-blues', 0], ['joshua-power', 1], ['water-is-wide', 0], ['sloop-john-b', 3], ['can-can', 1], ['pent-lick-2', 0]];
const near = (): { name: string; c: Clip }[] => CLOSE.map(([id, i]) => ({ name: `${id} line ${i + 1}`, c: lineClip(songMaterial(findSong(id)!), i) }));

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  const paper = (): unknown => {
    const own: Record<string | symbol, unknown> = {
      createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }), createPattern: () => ({ setTransform: () => undefined }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), measureText: (s: string) => ({ width: s.length * 8 }),
    };
    const ctx = new Proxy(own, {
      get: (o, k) => (k in o ? o[k] : k === 'globalAlpha' ? 1 : (...a: unknown[]) => { if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(k)} got a number that is none`); }),
      set: (o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)} set to a number that is none`); o[k] = v; return true; },
    });
    return { width: 1, height: 1, style: {}, getContext: () => ctx };
  };
  g.document = { createElement: paper, documentElement: {} };
  g.Path2D = class { constructor() { return new Proxy(this, { get: (o, k) => (k in o ? Reflect.get(o, k) : () => undefined) }); } };
});
afterEach(() => setLang('en'));

describe('which finger takes which note', () => {
  it('never asks one finger for two places at once, and never for more than a hand can span', () => {
    const bad: string[] = [];
    for (const m of ALL) fingersOf(m).forEach((l, i) => l.forEach((x, k) => {
      if (!x) return;
      const at = `${m.id} ${i + 1}.${k}`;
      const held = x.notes.filter((n) => n.fg);
      for (const a of held) for (const b of held) {
        if (a.fg === b.fg && a.f !== b.f) bad.push(`${at}: finger ${a.fg} in frets ${a.f} and ${b.f}`);
        // the same finger on two strings lies flat: nothing between them may need a lower fret
        if (a.fg === b.fg && a.s < b.s && x.notes.some((n) => n.s > a.s && n.s < b.s && n.f < a.f)) bad.push(`${at}: finger ${a.fg} lies on a string that sounds lower`);
        if (a.fg && a.fg < b.fg && a.f > b.f) bad.push(`${at}: finger ${a.fg} beyond finger ${b.fg}`);
        if (Math.abs(fretX(a.f) - fretX(b.f)) > 112) bad.push(`${at}: from fret ${a.f} to ${b.f}`);
      }
      if (x.notes.some((n) => (n.f === 0) !== (n.fg === 0))) bad.push(`${at}: a fretted note without a finger`);
    }));
    expect(bad).toEqual([]);
  });

  it('never lets a finger hop from string to string between two notes', () => {
    const bad: string[] = [];
    for (const m of ALL) fingersOf(m).forEach((l, i) => l.forEach((x, k) => {
      const was = l[k - 1];
      if (!x || !was || x.chord || was.chord) return;
      for (const a of was.notes) for (const b of x.notes) if (a.fg && a.fg === b.fg && a.s !== b.s && !(a.f === b.f && Math.abs(a.s - b.s) === 1)) bad.push(`${m.id} ${i + 1}.${k}: finger ${a.fg}`);
    }));
    expect(bad).toEqual([]);
  });

  it('takes the fingers of the chord where a chord is picked or strummed, and one finger per fret in a tune', () => {
    const wide = fingersOf(songMaterial(findSong('water-is-wide')!))[0];
    for (const x of wide) for (const n of x!.notes) expect(n.fg).toBe(n.f ? x!.chord!.fingers[n.s] : 0);
    const rag = fingersOf(songMaterial(findSong('the-entertainer')!))[0];
    for (const x of rag) for (const n of x!.notes) expect(n.fg).toBe(n.f);
  });
});

describe('the hand plays the line', () => {
  it('has every note of every line under its finger when it sounds, and nothing in its way', () => {
    const bad: string[] = [];
    for (const { m, i, name } of LINES) {
      const c = lineClip(m, i);
      for (const b of insideLine(c, 0).beats) {
        if (b.col < 0) continue;
        const { tips, state } = insideLine(c, b.t + 0.005);
        for (const h of b.hits) {
          const on = FINGERS.filter((f) => state[f] === 'down' && tips[f].strings!.includes(h.s)).map((f) => tips[f].fret!);
          if (Math.max(0, ...on) !== h.f) bad.push(`${name} at ${b.t.toFixed(2)}: string ${h.s} fret ${h.f}, held at ${on}`);
        }
        if (!c.sounds.some((s) => Math.abs(s.t - b.t) <= 0.02)) bad.push(`${name} at ${b.t.toFixed(2)}: silent`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps waiting fingers off the strings, crosses none, and bends every joint like a joint', () => {
    const bad = new Set<string>();
    for (const { m, i, name } of LINES) {
      const c = lineClip(m, i);
      const end = c.fast?.to ?? c.length;
      for (let k = 0; k <= 30; k++) {
        const t = (end * k) / 30;
        const { sol, state, stays } = insideLine(c, t);
        for (const f of FINGERS) {
          const s = sol[f];
          if (s.bad > 0.3) bad.add(`${name}: finger ${f} is ${s.bad.toFixed(1)} mm too short at ${t.toFixed(2)}`);
          if (state[f] === 'down' && (s.flexP < 0 || s.flexP > 110 * RAD || s.flexD < -30 * RAD || s.flexD > 75 * RAD)) bad.add(`${name}: finger ${f} bends ${Math.round(s.flexP / RAD)}, ${Math.round(s.flexD / RAD)} at ${t.toFixed(2)}`);
          // whoever has just left a string or is about to land is near it: the others are not
          if (state[f] !== 'moving' && !stays[f].some((q) => t > q.on - 0.42 && t < q.off + 0.34)) { const body = flesh(s, 16, 2); for (let q = 0; q < 6; q++) if (air(body, q) < 4) bad.add(`${name}: waiting finger ${f} on string ${q} at ${t.toFixed(2)}`); }
          if (f < 4 && crossing(s, sol[(f + 1) as 2]) > 1.5) bad.add(`${name}: fingers ${f} and ${f + 1} cross at ${t.toFixed(2)}`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  });

  it('moves, and never jumps: from picture to picture, and where a pass begins and ends', () => {
    const bad: string[] = [];
    const joints = (c: Clip, t: number): P3[] => { const { sol } = insideLine(c, t); return FINGERS.flatMap((f) => [sol[f].tip, sol[f].pip, sol[f].mcp]); };
    const gap = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const { name, c } of near()) {
      const steps: number[][] = [];
      let was = joints(c, 0);
      for (let t = 1 / 60; t <= (c.fast?.to ?? c.length); t += 1 / 60) { const now = joints(c, t); steps.push(now.map((p, k) => gap(p, was[k]))); was = now; }
      steps.forEach((s, n) => s.forEach((v, k) => { if (v > 3 && v > 2.2 * Math.max(steps[n - 1]?.[k] ?? 0, steps[n + 1]?.[k] ?? 0) + 0.6) bad.push(`${name} at ${((n + 1) / 60).toFixed(2)}: joint ${k} by ${v.toFixed(1)} mm`); }));
      for (const [a, b] of [[c.rest, 0], [c.length, c.fast?.from ?? c.length], [c.fast?.to ?? c.length, c.rest]]) { const q = joints(c, b); joints(c, a).forEach((p, k) => { if (gap(p, q[k]) > 0.5) bad.push(`${name}: joint ${k} from ${a.toFixed(2)} to ${b.toFixed(2)}`); }); }
    }
    expect(bad).toEqual([]);
  });

  it('is short, says little, and speaks both languages', () => {
    for (const { m, i, name } of LINES) for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      const c = lineClip(m, i);
      expect(c.length, name).toBeLessThan(14.6);
      expect(c.stops.length, name).toBeGreaterThan(0);
      expect(c.stops.length, name).toBeLessThan(9);
      for (const s of c.stops) { expect(s.say, name).toMatch(/^[A-ZÄÖÜ0-9].*[.!?]$/); expect(s.say, name).not.toMatch(/undefined|NaN|null/); if (lang === 'de') expect(s.say, name).not.toMatch(/\b(the|finger stays|string)\b/); }
    }
  });

  it('can be drawn on a wide sheet and on a phone, for both hands, moving and as still pictures', () => {
    for (const { c } of near()) for (const [w, h] of [[1178, 330], [366, 420]]) for (const lefty of [false, true]) for (const still of [false, true]) for (const t of [0, ...c.stops.map((s) => s.t), c.rest]) {
      const g = document.createElement('canvas').getContext('2d')!;
      c.draw(g, t, { w, h, dpr: 1, lefty, hand: true, still });
    }
  });

  it('shows a part of a line on request, and has nothing for the piano or a line without notes', () => {
    const m = songMaterial(findSong('the-entertainer')!);
    const part = lineClip(m, 0, { from: 2, to: 5 });
    expect(insideLine(part, 0).cols.length).toBe(4);
    expect(hasLineClip(m, 99)).toBe(false);
    const keys = SONGS.map((s) => songMaterial(s)).find((x) => x.piano);
    if (keys) expect(hasLineClip(keys, 0)).toBe(false);
  });
});
