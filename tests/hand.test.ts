import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/core/i18n';
import { barreClip, boxToNeckClip, changeClip, chordClip, deadStringClip, hammerInChordClip, insideOf, slurClip, slurFaultClip, wireClip, type Slur } from '../src/hand/clips';
import { FINGERS, RAD, air, alongAt, bake, bodyOf, checkShape, crossing, fit, flesh, fretX, neckBack, seenTurn, solveHand, stringY, thumbFor, type Bent, type Finger, type P3 } from '../src/hand/model';
import { roomOf } from '../src/hand/paint';
import { BAKED } from '../src/hand/poses';
import { NOTHING, closeSlits, relief, skinAt, type Limb } from '../src/hand/relief';
import { sayChange } from '../src/music/moves';
import { CHORDS, OPEN_STRINGS } from '../src/music/theory';
import type { Clip, Look } from '../src/ui/handstage';

const IDS = Object.keys(CHORDS);
/** the chords most songs of the app are made of */
const COMMON = ['Em', 'E', 'Am', 'A', 'D', 'G', 'C', 'Dm', 'F', 'Bm', 'F#m', 'B7', 'A7', 'E7'];
const SLURS: Slur[] = [
  { s: 3, frets: [5, 7], hows: ['h'] },
  { s: 3, frets: [7, 5], hows: ['p'] },
  { s: 4, frets: [5, 8], hows: ['h'] },
  { s: 4, frets: [8, 5], hows: ['p'] },
  { s: 2, frets: [0, 2], hows: ['h'] },
  { s: 0, frets: [3, 0], hows: ['p'] },
  { s: 3, frets: [5, 7, 5, 7, 5], hows: ['h', 'p', 'h', 'p'] },
];

/** A canvas that accepts everything and paints nothing; what is written on it is kept. */
const written: string[] = [];
function fakeCanvas(): HTMLCanvasElement {
  const g: Record<string | symbol, unknown> = {
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    measureText: (s: string) => ({ width: s.length * 8 }),
    fillText: (s: string, x: number, y: number) => { if (!Number.isFinite(x + y)) throw new Error(`"${s}" is written nowhere`); written.push(s); },
  };
  const ctx = new Proxy(g, {
    get: (o, k) => (k in o ? o[k] : k === 'globalAlpha' ? 1 : (...a: unknown[]) => { if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(k)} got a number that is none`); }),
    set: (o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)} set to a number that is none`); o[k] = v; return true; },
  });
  return { width: 1, height: 1, style: {}, getContext: () => ctx } as unknown as HTMLCanvasElement;
}
/** What is written in a picture and where, with the page's own coordinates: a canvas that keeps count of its turns and scales. */
interface Word { s: string; x: number; y: number; size: number; upright: boolean }
function seen(c: Clip, t: number, look: Look): Word[] {
  const out: Word[] = [];
  let m = [1, 0, 0, 1, 0, 0];
  const kept: number[][] = [];
  const by = (n: number[]): void => { const [a, b, d, e, x, y] = m; m = [a * n[0] + d * n[1], b * n[0] + e * n[1], a * n[2] + d * n[3], b * n[2] + e * n[3], a * n[4] + d * n[5] + x, b * n[4] + e * n[5] + y]; };
  const own: Record<string, unknown> = {
    save: () => kept.push(m), restore: () => { m = kept.pop() ?? m; }, setTransform: (...n: number[]) => { m = n; },
    translate: (x: number, y: number) => by([1, 0, 0, 1, x, y]), scale: (x: number, y: number) => by([x, 0, 0, y, 0, 0]), rotate: (a: number) => by([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), transform: (...n: number[]) => by(n),
    fillText: (s: string, x: number, y: number) => void out.push({ s, x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], size: parseFloat(/([\d.]+)px/.exec(String(g.font))?.[1] ?? '0'), upright: m[0] > 0 && m[3] > 0 }),
  };
  const g = new Proxy(fakeCanvas().getContext('2d') as unknown as Record<string, unknown>, { get: (o, k) => own[k as string] ?? o[k as string], set: (o, k, v) => { o[k as string] = v; return true; } });
  c.draw(g as unknown as CanvasRenderingContext2D, t, look);
  return out;
}
beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.document = { createElement: fakeCanvas, documentElement: {} };
  g.Path2D = class { constructor() { return new Proxy(this, { get: (o, k) => (k in o ? Reflect.get(o, k) : () => undefined) }); } };
});
afterEach(() => setLang('en'));

const end = (c: Clip): number => c.fast?.to ?? c.length;
const over = (c: Clip, n: number): number[] => Array.from({ length: n }, (_, i) => (end(c) * i) / (n - 1));

/** What must never be seen at any moment: a waiting finger near a string, two fingers crossed. */
function faults(name: string, c: Clip, times: number[]): string[] {
  const out: string[] = [];
  for (const t of times) {
    const { sol, state } = insideOf(c, t);
    for (const f of FINGERS) if (state[f] === 'idle') {
      const body = flesh(sol[f], 24, 2);
      for (let s = 0; s < 6; s++) { const v = air(body, s); if (v < 4) out.push(`${name} at ${t.toFixed(2)}: waiting finger ${f} is ${v.toFixed(1)} mm from string ${s}`); }
    }
    // a millimetre and a half is two fingers side by side that brush
    for (const [i, j] of [[1, 2], [2, 3], [3, 4]] as const) { const x = crossing(sol[i], sol[j]); if (x > 1.5) out.push(`${name} at ${t.toFixed(2)}: fingers ${i} and ${j} cross by ${x.toFixed(1)} mm`); }
  }
  return out;
}
/** Every landing is heard: a sound that begins within 20 ms of it. */
function silentLandings(name: string, c: Clip): string[] {
  const { landings } = insideOf(c, 0);
  return landings.filter((l) => !c.sounds.some((s) => Math.abs(s.t - l.t) <= 0.02)).map((l) => `${name}: finger ${l.f} lands silently at ${l.t.toFixed(2)}`);
}

const gap = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Every joint of every finger, one after the other. */
const joints = (c: Clip, t: number): P3[] => { const { sol } = insideOf(c, t); return FINGERS.flatMap((f) => [sol[f].tip, sol[f].dip, sol[f].pip, sol[f].mcp]); };
/** Places where a finger is suddenly somewhere else: from picture to picture, and where a pass begins, repeats and ends. */
function jumps(name: string, c: Clip): string[] {
  const out: string[] = [];
  const steps: number[][] = [];
  let before = joints(c, 0);
  for (let t = 1 / 60; t <= end(c); t += 1 / 60) { const now = joints(c, t); steps.push(now.map((p, i) => gap(p, before[i]))); before = now; }
  steps.forEach((step, i) => step.forEach((v, k) => { if (v > 3 && v > 2.2 * Math.max(steps[i - 1]?.[k] ?? 0, steps[i + 1]?.[k] ?? 0) + 0.6) out.push(`${name} at ${((i + 1) / 60).toFixed(2)}: finger ${(k >> 2) + 1} jumps ${v.toFixed(1)} mm`); }));
  for (const [a, b] of [[c.rest, 0], [c.length, c.fast?.from ?? c.length], [end(c), c.rest]]) { const q = joints(c, b); joints(c, a).forEach((p, k) => { if (gap(p, q[k]) > 0.5) out.push(`${name}: finger ${(k >> 2) + 1} jumps from ${a.toFixed(2)} to ${b.toFixed(2)}`); }); }
  return out;
}
/** At a landing the finger has been on its way, is there, and stays: it neither arrives later than its sound nor earlier. */
function lateLandings(name: string, c: Clip): string[] {
  return insideOf(c, 0).landings.flatMap(({ t, f }) => {
    const [b, a, z] = [t - 0.12, t, t + 0.03].map((x) => insideOf(c, x).sol[f].tip);
    return [...(gap(a, z) > 0.4 ? [`${name}: finger ${f} is still ${gap(a, z).toFixed(1)} mm on its way at ${t.toFixed(2)}`] : []), ...(gap(b, a) < 0.08 ? [`${name}: finger ${f} was there before ${t.toFixed(2)}`] : [])];
  });
}

describe('the hand on the fretboard', () => {
  it('holds every chord: each tip on its string, in its fret, behind the wire, nothing touched that must ring', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(52);
    expect(IDS.flatMap((id) => checkShape(CHORDS[id]).notes.map((n) => `${id}: ${n}`))).toEqual([]);
    for (const id of IDS) {
      const c = CHORDS[id];
      const pose = fit(c);
      const sol = solveHand(pose.hand, pose.tips);
      c.fingers.forEach((f, s) => {
        if (!f || pose.spots[f as 1]!.strings.length > 1) return;
        expect(Math.abs(sol[f as 1].tip[1] - stringY(s)), `${id}, finger ${f}`).toBeLessThan(0.3);
        expect(sol[f as 1].tip[0]).toBeGreaterThan(fretX(c.frets[s] - 1));
        expect(sol[f as 1].tip[0]).toBeLessThan(fretX(c.frets[s]) - 1.5);
      });
    }
  });

  it('turns every barre finger towards the nut, never the other way', () => {
    let n = 0;
    for (const id of IDS) {
      const pose = fit(CHORDS[id]);
      if (!pose.bar) continue;
      n++;
      const s = solveHand(pose.hand, pose.tips)[pose.bar];
      expect(s.roll, id).toBeLessThan(-0.2);
      // and really so in the flesh that is painted: its back, where the nail is, leans to the nut
      for (const b of flesh(s, 12, 2)) expect(b.n[0], id).toBeLessThan(-0.15);
    }
    expect(n).toBeGreaterThan(10);
  });

  it('has the hands of all chords worked out in advance, and they are what the search finds', () => {
    for (const id of IDS) expect(BAKED[`${CHORDS[id].frets.join()}|${CHORDS[id].fingers.join()}`], id).toBeDefined();
    // one of them searched for again: were the search or the shape changed, scripts/hand-poses.ts has to run
    for (const id of ['C', 'F']) {
      const key = `${CHORDS[id].frets.join()}|${CHORDS[id].fingers.join()}`;
      const kept = BAKED[key];
      delete BAKED[key];
      // fit() remembers a shape it has seen: a copy with a mark of its own is a new one to it
      const again = bake({ ...CHORDS[id], frets: [...CHORDS[id].frets], spots: fit(CHORDS[id]).spots });
      BAKED[key] = kept;
      again.forEach((v, i) => expect(Math.abs(v - kept[i]), `${id}, number ${i}`).toBeLessThan(0.01));
    }
  });
});

describe('the moving pictures of the hand', () => {
  it('builds every chord without a finger in the way, and every landing is heard', () => {
    const bad = IDS.flatMap((id) => { const c = chordClip(id); return [...faults(id, c, over(c, 24)), ...silentLandings(id, c)]; });
    expect(bad).toEqual([]);
  });

  it('gets from each of the common chords to each other, watched all the way', () => {
    const bad = COMMON.flatMap((a) => COMMON.filter((b) => b !== a).flatMap((b) => { const c = changeClip(a, b); return [...faults(`${a} to ${b}`, c, over(c, 22)), ...silentLandings(`${a} to ${b}`, c)]; }));
    expect(bad).toEqual([]);
  }, 30000);

  it('gets from any chord to any other: at the start, in the middle, at the end', () => {
    const bad = IDS.flatMap((a) => IDS.filter((b) => b !== a).flatMap((b) => {
      const c = changeClip(a, b);
      const last = insideOf(c, c.rest);
      const held = FINGERS.filter((f) => last.state[f] === 'down').join();
      const asked = FINGERS.filter((f) => CHORDS[b].fingers.includes(f)).join();
      return [...faults(`${a} to ${b}`, c, [0, c.length / 2, c.length]), ...silentLandings(`${a} to ${b}`, c), ...(held === asked ? [] : [`${a} to ${b} ends with fingers ${held}`])];
    }));
    expect(bad).toEqual([]);
  }, 60000);

  it('keeps the waiting fingers out of the way in every repair too', () => {
    const bad = IDS.flatMap((id) => [
      ...faults(`${id}, barre`, barreClip(id), over(barreClip(id), 24)), ...faults(`${id}, box`, boxToNeckClip(id), [1, 5]),
      ...[0, 1, 2, 3, 4, 5].flatMap((s) => [...faults(`${id}, silent string ${s}`, deadStringClip(id, s), over(deadStringClip(id, s), 8)), ...faults(`${id}, wire on string ${s}`, wireClip(id, s), over(wireClip(id, s), 8))]),
      ...FINGERS.filter((f) => CHORDS[id].fingers.includes(f)).flatMap((f) => { const c = hammerInChordClip(id, CHORDS[id].fingers.indexOf(f), f); return [...faults(`${id}, hammer with ${f}`, c, over(c, 12)), ...silentLandings(`${id}, hammer with ${f}`, c)]; }),
    ]);
    expect(bad).toEqual([]);
  }, 30000);

  it('hammers and pulls exactly when it sounds, and the finger that stays never moves', () => {
    for (const p of SLURS) {
      const c = slurClip(p);
      const name = `${p.frets.join()} on ${p.s}`;
      expect(faults(name, c, over(c, 40)), name).toEqual([]);
      expect(silentLandings(name, c).length, name).toBe(0);
      const slow = c.sounds.filter((s) => s.t <= c.length);
      expect(slow.map((s) => s.kind)).toEqual(['pluck', ...p.hows.map((h) => (h === 'h' ? 'hammer' : 'pull'))]);
      expect(slow.map((s) => s.midis[0])).toEqual(p.frets.map((f) => OPEN_STRINGS[p.s] + f));
      const f = c.fast!;
      expect(f.from).toBeGreaterThan(c.length);
    }
    const c = slurClip(SLURS[1]);
    const xs = over(c, 30).map((t) => insideOf(c, t).tips[1]);
    expect(Math.max(...xs.map((q) => Math.hypot(q.x - xs[0].x, q.y - xs[0].y, q.z - xs[0].z)))).toBeLessThan(0.01);
  });

  it('moves without a jump and is there when it sounds, neither later nor before', () => {
    // each of the common chords goes to three others here; mockup runs over all pairs have found nothing more
    const list: [string, Clip][] = [
      ...COMMON.flatMap((a, i) => [1, 4, 9].map((k): [string, Clip] => { const b = COMMON[(i + k) % COMMON.length]; return [`${a} to ${b}`, changeClip(a, b)]; })),
      ...COMMON.flatMap((id): [string, Clip][] => [[id, chordClip(id)], [`${id}, barre`, barreClip(id)], [`${id}, silent string`, deadStringClip(id, 4)], [`${id}, wire`, wireClip(id, 3)]]),
      ...SLURS.flatMap((p): [string, Clip][] => [[`slur ${p.frets.join()}`, slurClip(p)], [`fault ${p.frets.join()}`, slurFaultClip(p)]]),
      ['hammer in Em', hammerInChordClip('Em', 2, 3)], ['box', boxToNeckClip('G')],
    ];
    expect(list.flatMap(([n, c]) => jumps(n, c))).toEqual([]);
    expect(list.flatMap(([n, c]) => lateLandings(n, c))).toEqual([]);
  }, 60000);

  it('pulls the string towards the thin ones, in the hand and in the arrow, and strikes from above', () => {
    for (const p of SLURS) for (const c of [slurClip(p), slurFaultClip(p)]) {
      const name = `${p.frets.join()} on ${p.s}`;
      const y = stringY(p.s);
      const { arrows } = insideOf(c, 0);
      expect(arrows.length, name).toBeGreaterThan(0);
      for (const a of arrows) {
        const [first, last] = [a.pts[0], a.pts[a.pts.length - 1]];
        const mid = (a.t0 + a.t1) / 2;
        // whose arrow it is: the finger whose stroke or pull falls into its time
        const heard = c.sounds.find((s) => (s.kind === 'pull' || s.kind === 'hammer') && s.t > a.t0 && s.t < a.t1 + 0.2)!;
        expect(heard, `${name}, arrow at ${mid.toFixed(1)}`).toBeDefined();
        if (heard.kind === 'pull') {
          expect(last[0] - first[0], name).toBeGreaterThan(8);
          expect(first[0]).toBeGreaterThan(y - 3);
        } else expect(last[1], name).toBeLessThan(first[1] - 10);
      }
      for (const s of c.sounds.filter((q) => q.kind === 'pull')) {
        const at = (t: number): number => insideOf(c, t).sol[f].tip[1];
        const f = FINGERS.find((q) => insideOf(c, s.t - 0.03).state[q] === 'move')!;
        expect(f, `${name}, pull at ${s.t.toFixed(2)}`).toBeDefined();
        // it takes the string along before the tone, and is past it afterwards
        expect(at(s.t - 0.02) - y, `${name}, pull at ${s.t.toFixed(2)}`).toBeGreaterThan(2);
        expect(at(s.t + 0.06) - y, `${name}, pull at ${s.t.toFixed(2)}`).toBeGreaterThan(4);
      }
    }
  });

  it('lands on the strings and frets of the chord that is named', () => {
    const bad = COMMON.flatMap((a) => COMMON.filter((b) => b !== a).flatMap((b) => {
      const c = changeClip(a, b);
      return insideOf(c, 0).landings.filter((l) => l.t > 1 && l.t < c.length).flatMap(({ t, f }) => {
        const s = CHORDS[b].fingers.indexOf(f);
        const tip = insideOf(c, t).tips[f];
        const [lo, hi] = [fretX(CHORDS[b].frets[s] - 1), fretX(CHORDS[b].frets[s])];
        // a lying finger reaches from its lowest string up; its tip may stand out over that one
        const off = tip.strings!.length > 1 ? 0 : Math.abs(tip.y - stringY(s));
        return tip.strings![0] === s && off < 0.5 && tip.x > lo && tip.x < hi ? [] : [`${a} to ${b}: finger ${f} is not on string ${s}, fret ${CHORDS[b].frets[s]}`];
      });
    }));
    expect(bad).toEqual([]);
  }, 30000);

  it('says what the picture shows', () => {
    const said = (c: Clip): string => c.stops.map((s) => s.say).join(' ');
    // the side of the thumb near the floor is up in this picture: "low" would send the eye the wrong way
    for (const id of IDS) for (const c of [chordClip(id), barreClip(id)]) expect(said(c)).not.toMatch(/\b(lower?|down behind)\b(?! E)/);
    for (const a of COMMON) for (const b of COMMON) if (a !== b) {
      const c = changeClip(a, b);
      if (/No finger stays/.test(said(c))) expect(said(c).replace('No finger stays', ''), `${a} to ${b}`).not.toMatch(/stays|slides|keeps its string/);
    }
    expect(said(changeClip('F', 'C'))).toMatch(/^The index finger stays on the B string\./);
    // the tip above the picture is a sentence of its own: the two never contradict each other about who stays
    for (const a of COMMON) for (const b of COMMON) if (a !== b) {
      const first = changeClip(a, b).stops[0].say;
      const tip = sayChange(CHORDS[a], CHORDS[b]);
      const stays = (s: string): boolean => /\bstays?\b(?! first)|\bslides?\b/.test(s.replace('No finger stays', ''));
      if (/No finger stays/.test(tip)) expect(stays(first), `${a} to ${b}: "${first}" against "${tip}"`).toBe(false);
      if (/No finger stays/.test(first)) expect(stays(tip), `${a} to ${b}: "${first}" against "${tip}"`).toBe(false);
      const spot = /(?:Look first at where|Look at the spot for) .*?: ([^.]*)/;
      const [there, here] = [tip, first].map((s) => spot.exec(s)?.[1]);
      if (there && here) expect(here, `${a} to ${b}`).toBe(there);
    }
    expect(said(changeClip('Bm', 'F#m'))).toContain('The index finger stays flat and reaches on to the low E string.');
    expect(said(changeClip('D', 'A'))).toMatch(/^The ring finger stays on its string\./);
    // one finger beside a barre stands, two stand
    expect(said(barreClip('F#m-easy'))).toContain('The ring finger stands on its tip beside it.');
    expect(said(barreClip('F'))).toContain('Middle and ring finger stand on their tips beside it.');
    // a string that does not belong to the chord: where the strum begins and ends is a string that is played
    expect(said(deadStringClip('D', 0))).toContain('Start the strum on the D string.');
    expect(said(deadStringClip('C', 0))).toContain('Start the strum on the A string.');
    expect(said(deadStringClip('E5', 5))).toContain('End the strum on the D string.');
    setLang('de');
    expect(said(barreClip('F#m-easy'))).toContain('Der Ringfinger steht daneben auf der Kuppe.');
    expect(said(deadStringClip('D', 0))).toContain('Fang den Schlag erst bei der D-Saite an.');
  });

  it('every sentence comes in time, in both languages, and none calls anything wrong', () => {
    for (const l of ['en', 'de'] as const) {
      setLang(l);
      const clips = [...IDS.map((id) => chordClip(id)), ...COMMON.flatMap((a) => COMMON.filter((b) => b !== a).map((b) => changeClip(a, b))), ...SLURS.flatMap((p) => [slurClip(p), slurFaultClip(p)]), barreClip('F#m'), barreClip('F'), boxToNeckClip('G'), hammerInChordClip('Em', 2, 3),
        ...IDS.flatMap((id) => [0, 1, 2, 3, 4, 5].flatMap((s) => [deadStringClip(id, s), wireClip(id, s)]))];
      for (const c of clips) {
        expect(c.title && c.alt && c.length > 0 && c.stops.length > 0).toBeTruthy();
        for (const s of c.stops) {
          expect(s.t).toBeGreaterThanOrEqual(0);
          expect(s.t).toBeLessThanOrEqual(c.length);
          expect(s.say).not.toMatch(/undefined|NaN|null|\u0000| {2}|wrong|falsch|good posture|too lightly/);
          expect(s.say).toMatch(/[.:]$/);
        }
        expect([...c.sounds].every((s, i) => !i || s.t >= c.sounds[i - 1].t)).toBe(true);
      }
      const all = clips.flatMap((c) => c.stops.map((s) => s.say)).join(' ');
      if (l === 'de') expect(all).not.toMatch(/\bB-Saite|\bthe\b|\bfinger:/);
      else expect(all).not.toMatch(/\bdie\b|Saite|Bund\b/);
    }
  });

  it('paints every kind of clip on a phone and on a wide window, either way round, with and without the hand', () => {
    // every third chord is enough to paint: where the fingers of all of them stand is checked above
    const clips = [...IDS.filter((id, k) => k % 3 === 0 || id === 'G').map((id) => chordClip(id)), changeClip('Am', 'F'), changeClip('F#m', 'Bm'), changeClip('G', 'D'), changeClip('E', 'Am'), ...SLURS.slice(0, 6).flatMap((p) => [slurClip(p), slurFaultClip(p)]), hammerInChordClip('Em', 2, 3), deadStringClip('C', 3), deadStringClip('F#m', 4), wireClip('C', 1), wireClip('F#m', 0), barreClip('Bm'), boxToNeckClip('C')];
    const looks: Look[] = [
      { w: 390, h: 844, dpr: 3, lefty: false, hand: true, still: false }, { w: 1280, h: 600, dpr: 1, lefty: true, hand: true, still: true },
      { w: 358, h: 300, dpr: 2, lefty: false, hand: false, still: false }, { w: 0, h: 0, dpr: 1, lefty: false, hand: true, still: false },
    ];
    const g = fakeCanvas().getContext('2d')!;
    for (const c of clips) for (const look of looks) for (const t of [0, c.length * 0.35, c.length * 0.7, end(c)]) expect(() => c.draw(g, t, look), `${c.title} at ${t}`).not.toThrow();
    expect(written).toContain('G');
  }, 60000);

  it('puts the numbers on the right strings and frets, thin strings on top, and turns only the neck round for the left hand', () => {
    for (const lefty of [false, true]) for (const id of ['G', 'C', 'D', 'Am']) {
      const words = seen(chordClip(id), chordClip(id).rest, { w: 1200, h: 300, dpr: 1, lefty, hand: true, still: false });
      const one = (s: string): { x: number; y: number } => { const all = words.filter((q) => q.s === s && q.size > 20); expect(all.length, `${id}: "${s}"`).toBeGreaterThan(0); return all[all.length - 1]; };
      expect(words.every((q) => q.upright), 'no letter is mirrored').toBe(true);
      const names = ['E', 'A', 'D', 'G', 'B', 'e'].map(one);
      names.forEach((q, i) => i && expect(q.y).toBeLessThan(names[i - 1].y - 8));
      const nut = names[0].x;
      expect(nut < 600).toBe(!lefty);
      CHORDS[id].fingers.forEach((f, s) => {
        if (!f) return;
        const dot = words.filter((q) => q.s === String(f) && Math.abs(q.y - names[s].y) < 5);
        expect(dot.length, `${id}, finger ${f} on string ${s}`).toBe(1);
        // the fret numbers stand below the neck, in the middle of their frets
        const under = words.filter((q) => /^\d+$/.test(q.s) && q.y > names[0].y + 15);
        const nearest = under.sort((a, b) => Math.abs(a.x - dot[0].x) - Math.abs(b.x - dot[0].x))[0];
        expect(nearest.s, `${id}, finger ${f}`).toBe(String(CHORDS[id].frets[s]));
      });
    }
  });
});

describe('the hand the fingers grow out of', () => {
  it('has its knuckles in a row, its wrist behind them and its thumb on the back of the neck, for every chord', () => {
    for (const id of IDS) {
      const pose = fit(CHORDS[id]);
      const th = thumbFor(pose);
      const b = bodyOf(pose.hand, th);
      expect([...b.wrist, ...b.thumb.flat(), ...b.n].every(Number.isFinite), id).toBe(true);
      for (const f of [1, 2, 3] as const) expect(b.knuckles[f + 1 as 2 | 3 | 4][0], `${id}, knuckle ${f + 1}`).toBeGreaterThan(b.knuckles[f][0]);
      for (const f of FINGERS) expect(b.wrist[1], `${id}, wrist`).toBeGreaterThan(b.knuckles[f][1] + 40);
      const tip = b.thumb[3];
      expect(tip[2], `${id}, thumb`).toBeLessThan(-neckBack(th.y));
      // no bone of it is torn apart
      for (let i = 1; i < 4; i++) expect(Math.hypot(...b.thumb[i].map((v, k) => v - b.thumb[i - 1][k])), `${id}, bone ${i} of the thumb`).toBeLessThan(60);
    }
  });
  it('holds a barre finger nearly straight, bent no way a joint cannot bend', () => {
    for (const id of ['F', 'F#m', 'Bm']) {
      const pose = fit(CHORDS[id]);
      const s = solveHand(pose.hand, pose.tips)[1];
      expect(s.flexD, id).toBeGreaterThan(-22 * RAD);
      expect(s.flexP, id).toBeGreaterThan(8 * RAD);
      expect(s.flexP, id).toBeLessThan((id === 'F' ? 78 : 40) * RAD);
    }
  });
  it('lets ring and little finger stand side by side in a barre chord, and its index finger is no stick', () => {
    for (const id of ['F#m', 'Bm', 'F#', 'Gm', 'Cm']) {
      const pose = fit(CHORDS[id]);
      expect(pose.tips[4].x - pose.tips[3].x, id).toBeGreaterThan(8);
      // the middle joint stands out towards the nut, and the dots lie on the finger as it lies
      const s = solveHand(pose.hand, pose.tips)[1];
      const straight = s.tip[0] + (s.mcp[0] - s.tip[0]) * ((s.pip[1] - s.tip[1]) / (s.mcp[1] - s.tip[1]));
      expect(straight - s.pip[0], id).toBeGreaterThan(3);
      expect(alongAt(s, s.pip[1]), id).toBeCloseTo(s.pip[0], 1);
    }
  });
  it('never melts two fingers into one', () => {
    const finger = (id: number, x: number): Limb => ({ id, pieces: [{ a: [x, 40, 10], b: [x, 0, 10], ra: 9, rb: 8, soft: 0.05 }], melt: 7 });
    const rl = relief([finger(3, 20), finger(4, 34)], { r: [1, 0, 0], u: [0, 1, 0], e: [0, 0, 1], x: 0, y: 60, q: 2, w: 120, h: 140 });
    expect(skinAt(rl, 20, 20).id).toBe(3);
    expect(skinAt(rl, 34, 20).id).toBe(4);
    // between them the skin lies deeper than on either
    expect(skinAt(rl, 27, 20).z).toBeLessThan(skinAt(rl, 20, 20).z - 2);
    expect(skinAt(rl, 5, 20).id).toBe(NOTHING);
  });
});

describe('the hand as the player sees it', () => {
  /** how deep two fingers cover each other in the picture, in millimetres */
  const covers = (a: Bent, b: Bent): number => {
    const see = (s: Bent): { x: number; y: number; r: number }[] => flesh(s, 24, 2.2).map(({ p, r }) => ({ x: p[0], y: p[1] * Math.cos(35 * RAD) + p[2] * Math.sin(35 * RAD), r }));
    return Math.max(0, ...see(a).flatMap((p) => see(b).map((q) => p.r + q.r - Math.hypot(p.x - q.x, p.y - q.y))));
  };
  const POWER = [1, 3, 5].flatMap((fr) => [[fr, fr + 2, fr + 2, -1, -1, -1], [-1, fr, fr + 2, fr + 2, -1, -1]].map((frets) => ({ id: `power ${frets}`, frets, fingers: frets.map((q, s) => (q < 0 ? 0 : q === fr ? 1 : frets.indexOf(fr + 2) === s ? 3 : 4)) })));
  it('hangs a waiting finger between those that press: beside them, the way they point', () => {
    let seen = 0;
    for (const c of [...Object.values(CHORDS), ...POWER]) {
      const p = fit(c);
      const sol = solveHand(p.hand, p.tips);
      for (const f of [2, 3] as const) {
        const [a, b] = [(f - 1) as Finger, (f + 1) as Finger];
        if (p.spots[f] || !p.spots[a] || !p.spots[b]) continue;
        seen++;
        for (const g of [a, b]) {
          expect(covers(sol[f], sol[g]), `${c.id}: ${f} over ${g}`).toBeLessThan(2.5);
          expect(Math.abs(seenTurn(sol[f]) - seenTurn(sol[g])) / RAD, `${c.id}: ${f} across ${g}`).toBeLessThan(15);
        }
      }
    }
    expect(seen).toBeGreaterThan(8);
  });
  it('asks for more room above the neck the higher the hand stands', () => {
    const at = (frets: number[], fingers: number[]): number => { const p = fit({ frets, fingers }); return roomOf(solveHand(p.hand, p.tips)); };
    const [low, high] = [at([3, -1, -1, -1, -1, -1], [3, 0, 0, 0, 0, 0]), at([-1, -1, -1, -1, -1, 3], [0, 0, 0, 0, 0, 3])];
    expect(high).toBeGreaterThan(low + 10);
    expect(high).toBeLessThan(95);
  });
  it('closes slivers of paper between hand and finger, and leaves real gaps open', () => {
    const limb = (id: number, x: number, r: number): Limb => ({ id, pieces: [{ a: [x, 60, 0], b: [x, 0, 0], ra: r, rb: r, soft: 0.05 }], melt: 0 });
    const eye = { r: [1, 0, 0] as P3, u: [0, 1, 0] as P3, e: [0, 0, 1] as P3, x: 0, y: 55, q: 2, w: 160, h: 100 };
    const rl = relief([limb(0, 12, 8), limb(1, 29.5, 8), limb(2, 60, 8)], eye);
    expect(skinAt(rl, 20.75, 30).id).toBe(NOTHING);
    closeSlits(rl, 2.6, 14);
    expect(skinAt(rl, 20.75, 30).id).toBe(0);
    expect(skinAt(rl, 45, 30).id).toBe(NOTHING);
  });
});
