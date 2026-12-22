import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/core/i18n';
import { bendClip, boxClip, dampClip, powerMoveClip, shiftClip, slideClip, spiderClip, vibratoClip } from '../src/hand/frettech';
import { FINGERS, crossing, fretX, stringY } from '../src/hand/model';
import { WHOLE, semisOf, travelOf } from '../src/hand/travel';
import type { Clip } from '../src/ui/handstage';
import { drawn, paper } from './paper';

const ALL: [string, () => Clip][] = [
  ['slide', slideClip], ['bend', bendClip], ['vibrato', vibratoClip], ['power', powerMoveClip], ['box', boxClip],
  ['spider', () => spiderClip()], ['spider back', () => spiderClip([8, 7, 6, 5])], ['spider mixed', () => spiderClip([5, 7, 6, 8])], ['spider steps', () => spiderClip([0, 1, 2, 3])],
  ['shift', shiftClip], ['damp', dampClip],
];
const end = (c: Clip): number => c.fast?.to ?? c.length;
/** the two stretches a player sees moving: between them the stage dissolves */
const stretches = (c: Clip): [number, number][] => [[0, c.length], [c.fast!.from + 0.01, c.fast!.to]];

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paper({ texts: [], discs: [] }) }), documentElement: {} };
  g.Path2D = class { constructor() { return new Proxy(this, { get: (o, k) => (k in o ? Reflect.get(o, k) : () => undefined) }); } };
});
afterEach(() => setLang('en'));

describe('the clips of the travelling hand', () => {
  it.each(ALL)('%s: opens quickly, ends in time, and stops while it still runs', (_n, make) => {
    setLang('de');
    const t0 = performance.now();
    const c = make();
    // a tenth of a second at most in the app; here other tests run at the same time
    expect(performance.now() - t0).toBeLessThan(300);
    expect(end(c)).toBeLessThan(26);
    expect(c.length).toBeLessThan(14.5);
    expect(c.stops.length).toBeGreaterThan(2);
    for (const s of c.stops) expect(s.t).toBeLessThan(c.length);
    expect(make()).toBe(c);
  });

  it.each(ALL)('%s: says it in both languages, short enough to be read while the hand stands still', (_n, make) => {
    const en = make();
    setLang('de');
    const de = make();
    expect(de.stops.length).toBe(en.stops.length);
    for (const c of [en, de]) for (const s of c.stops) expect(s.say.length, s.say).toBeLessThan(118);
    de.stops.forEach((s, i) => expect(s.say).not.toBe(en.stops[i].say));
    expect(de.alt).not.toBe(en.alt);
  });

  it.each(ALL)('%s: draws at every size without a number that is none', (_n, make) => {
    const c = make();
    const times = [...Array.from({ length: 24 }, (_, i) => (end(c) * i) / 23), ...c.stops.map((s) => s.t), c.rest!];
    for (const [w, h] of [[1178, 330], [1178, 600], [366, 420], [560, 200], [10, 10]]) for (const t of times) for (const s of drawn(c, t, w, h).texts) expect(s.s).not.toBe('undefined');
    for (const t of times) c.draw(paper({ texts: [], discs: [] }), t, { w: 560, h: 300, dpr: 2, lefty: true, hand: true, still: true });
  });

  it.each(ALL)('%s: nothing jumps and no finger crosses another', (_n, make) => {
    const sc = travelOf(make());
    const faults: string[] = [];
    for (const [a, b] of stretches(make())) {
      let last = sc.at(a);
      for (let t = a + 0.02; t < b; t += 0.02) {
        const now = sc.at(t);
        for (const f of FINGERS) {
          const p = now.tips[f];
          const q = last.tips[f];
          // four frets in a quarter of a second, the quickest way in here, is 17 mm in a fiftieth of one
          const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
          if (d > 18) faults.push(`finger ${f} jumps ${d.toFixed(1)} mm at ${t.toFixed(2)}`);
        }
        if (Math.abs(now.m.hand[0] - last.m.hand[0]) > 18) faults.push(`the hand jumps at ${t.toFixed(2)}`);
        for (const [i, j] of [[1, 2], [2, 3], [3, 4]] as const) { const x = crossing(now.m.sol[i], now.m.sol[j]); if (x > 1.5) faults.push(`${i} and ${j} cross by ${x.toFixed(1)} mm at ${t.toFixed(2)}`); }
        last = now;
      }
    }
    expect(faults.slice(0, 6)).toEqual([]);
  });

  it.each(ALL)('%s: whoever presses stands on its string, in its fret and behind the wire', (_n, make) => {
    const sc = travelOf(make());
    const faults: string[] = [];
    for (const [a, b] of stretches(make())) for (let t = a; t < b; t += 0.05) {
      const { tips, state, m } = sc.at(t);
      for (const f of FINGERS) {
        const p = tips[f];
        if (state[f] !== 'down' || !p.on || p.on < 0.99) continue;
        if (!p.fret || !p.strings) { faults.push(`finger ${f} presses nowhere at ${t.toFixed(2)}`); continue; }
        if (p.x > fretX(p.fret) || p.x < fretX(p.fret - 1)) faults.push(`finger ${f} is not in fret ${p.fret} at ${t.toFixed(2)}`);
        const off = Math.abs(p.y - stringY(p.strings[0]));
        if (!m.bend && !sc.lies && off > 2.6) faults.push(`finger ${f} is ${off.toFixed(1)} mm beside its string at ${t.toFixed(2)}`);
      }
    }
    expect(faults.slice(0, 6)).toEqual([]);
  });
});

describe('what is heard is what is seen', () => {
  it('every note of the box and the spider sounds when its finger lands, on the fret that the tab shows', () => {
    for (const make of [boxClip, () => spiderClip(), () => spiderClip([8, 7, 6, 5]), shiftClip]) {
      const c = make();
      const sc = travelOf(c);
      const open = [40, 45, 50, 55, 59, 64];
      const cols = sc.pages.filter((p) => p.from < end(c)).flatMap((p) => p.cols);
      for (const col of cols) {
        const n = col.notes[0];
        const sound = c.sounds.find((s) => Math.abs(s.t - col.t) < 0.02);
        expect(sound?.midis, `t ${col.t.toFixed(2)}`).toEqual([open[n.s] + n.fret]);
        const { tips } = sc.at(col.t + 0.03);
        expect(FINGERS.some((f) => tips[f].on && tips[f].fret === n.fret && tips[f].strings?.[0] === n.s), `a finger on fret ${n.fret} at ${col.t.toFixed(2)}`).toBe(true);
      }
      expect(cols.length).toBe(c.sounds.length);
    }
  });

  it('the pitch of a bend follows the string: a whole tone at its height, back to the note at the end', () => {
    expect(semisOf(-WHOLE)).toBeCloseTo(2);
    const c = bendClip();
    const sc = travelOf(c);
    const pulled = c.sounds.filter((s) => s.glide);
    expect(pulled.length).toBe(4);
    for (const s of pulled) {
      expect(Math.max(...s.glide!.map((q) => q[1]))).toBeCloseTo(2, 1);
      for (const [dt, v] of s.glide!) expect(v).toBeCloseTo(semisOf(sc.aside(s.t + dt)), 3);
    }
    // up, and after the stop back again
    expect(pulled[0].glide![0][1]).toBe(0);
    expect(pulled[1].glide!.at(-1)![1]).toBeCloseTo(0, 1);
    // the string is really aside in the picture, and the one next to it has given way
    const m = sc.moment(7.1, false);
    expect(m.bend!.dy).toBeLessThan(-8);
    expect(m.pushed![0].dy).toBeLessThan(-1);
  });

  it('vibrato always comes back to the note', () => {
    const c = vibratoClip();
    for (const s of c.sounds) { const v = s.glide!.map((q) => q[1]); expect(Math.min(...v)).toBeGreaterThanOrEqual(0); expect(Math.max(...v)).toBeLessThan(0.6); expect(Math.max(...v)).toBeGreaterThan(0.2); expect(v.at(-1)).toBeCloseTo(0, 2); }
  });

  it('no sound that glides or is cut off runs over a stop: the picture stands still there and the sound does not', () => {
    for (const [name, make] of ALL) {
      const c = make();
      for (const s of c.sounds) if (s.glide && s.glide.some((q) => q[1] !== s.glide![0][1])) {
        const moving = s.glide.filter((q, i) => i && Math.abs(q[1] - s.glide![i - 1][1]) > 1e-3).map((q) => s.t + q[0]);
        const until = Math.max(...moving);
        for (const p of c.stops) expect(p.t > s.t && p.t < until, `${name}: stop at ${p.t.toFixed(2)} inside the sound from ${s.t.toFixed(2)}`).toBe(false);
      }
    }
  });
});

describe('the ways of the fingers', () => {
  it('the spider: all four stay down on a string until each has to go', () => {
    const c = spiderClip();
    const sc = travelOf(c);
    const t = sc.pages[0].cols.map((q) => q.t);
    const on = (at: number): (number | null)[] => { const { tips } = sc.at(at); return FINGERS.map((f) => (tips[f].on ? tips[f].strings![0] : null)); };
    expect(on(t[3] + 0.1)).toEqual([0, 0, 0, 0]);
    expect(on(t[4] + 0.1)).toEqual([1, 0, 0, 0]);
    expect(on(t[5] + 0.1)).toEqual([1, 1, 0, 0]);
    expect(on(t[7] + 0.1)).toEqual([1, 1, 1, 1]);
  });

  it('the box: the index finger stays while the little finger plays', () => {
    const sc = travelOf(boxClip());
    const { tips } = sc.at(sc.pages[0].cols[1].t + 0.1);
    expect(tips[1].on && tips[4].on).toBeTruthy();
  });

  it('a power chord keeps its form: ring and little finger stay the same way apart', () => {
    const sc = travelOf(powerMoveClip());
    for (const t of [2.8, 3.1, 3.4, 5.7, 6.0]) { const { tips } = sc.at(t); expect(tips[4].y - tips[3].y).toBeGreaterThan(5); expect(Math.abs(tips[4].x - tips[3].x)).toBeLessThan(12); }
  });

  it('a change of position takes the thumb along, and the index finger never leaves its string', () => {
    const sc = travelOf(shiftClip());
    const [a, b] = [sc.at(2.7), sc.at(4.0)];
    const way = b.tips[1].x - a.tips[1].x;
    expect(way).toBeGreaterThan(80);
    expect(Math.abs(b.m.thumb.x - a.m.thumb.x - way)).toBeLessThan(25);
    for (let t = 2.8; t < 3.9; t += 0.1) expect(Math.abs(sc.at(t).tips[1].y - stringY(1))).toBeLessThan(2.6);
  });

  it('letting go lifts the strings off the wires and moves no finger away', () => {
    const sc = travelOf(dampClip());
    const [a, b] = [sc.at(1.8), sc.at(3.0)];
    for (const f of [1, 3, 4] as const) { expect(b.tips[f].on).toBeFalsy(); expect(b.tips[f].z).toBeGreaterThan(a.tips[f].z + 2); expect(Math.hypot(b.tips[f].x - a.tips[f].x, b.tips[f].y - a.tips[f].y)).toBeLessThan(1); }
  });
});
