import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { DAY_MS, dayOf } from '../src/core/days';
import { setLang } from '../src/core/i18n';
import { runHolds, Take, type TakeResult, type TakeStep } from '../src/core/playalong';
import { store } from '../src/core/store';
import { allPieces, allSongs, findSong } from '../src/music/content';
import { finished } from '../src/music/difficulty';
import { afterTake, afterWait, begunAt, clickedLine, DAYS_TO_WHOLE, lineStates, nextOn, playedLine, playedThrough, playedWhole, startWork, wholeRuns, wholeTempo, type Next, type Say } from '../src/music/lines';
import { pieceMaterial, songMaterial, type Line, type Material } from '../src/music/material';
import { repertoire, reviewed, shelve, visitWhole } from '../src/music/review';
import { arcOf, comesNext, nextLabel, offersNext, partsOfMaterial } from '../src/music/week';
import { pathState, wholeSaid, workSaid } from '../src/screens/learn';
import { weekPlan } from '../src/screens/session';
import { arcSentence, formStrip } from '../src/screens/today';

const NOW = new Date(2026, 0, 5, 19).getTime();
const id = 'tom-dooley';
const m = songMaterial(findSong(id));
const n = m.lines.length;
const bars = (x: Material, ks = x.lines.map((_, k) => k)): number[] => ks.flatMap((k) => x.lines[k].bars);
const steps = (x: Material, ks = x.lines.map((_, k) => k)): number => ks.reduce((t, k) => t + x.lines[k].steps.length, 0);
/** A take of some lines, every step right unless told otherwise. */
const result = (x: Material, ks = x.lines.map((_, k) => k), over: Partial<TakeResult> = {}): TakeResult => ({ hits: steps(x, ks), total: steps(x, ks), strays: 0, extra: 0, offset: 0, bars: bars(x, ks), cleanBars: bars(x, ks), ...over });
const none = (x: Material): number[] => x.lines.map(() => 0);
/** A run through the whole song in which some lines went wrong all through. */
const broken = (x: Material, bad: number[]): { result: TakeResult; wrong: number[] } => {
  const wrong = x.lines.map((l, k) => (bad.includes(k) ? l.steps.length : 0));
  return { result: result(x, undefined, { hits: steps(x) - wrong.reduce((a, b) => a + b, 0), cleanBars: bars(x, x.lines.map((_, k) => k).filter((k) => !bad.includes(k))) }), wrong };
};
const allInTime = (x: Material, now = NOW, tempo = 100): void => x.lines.forEach((_, k) => clickedLine(x, k, true, tempo, now));
const next = (x: Material, now = NOW): Next => nextOn(x, partsOfMaterial(x), now);
const kind = (x: Next): string => x.kind + ('part' in x ? x.part : '');

beforeEach(() => {
  setLang('en');
  store.settings.instrument = 'guitar';
  store.skills.data = {};
  store.reviews = {};
  store.takes = {};
  store.progress = {};
  store.weeks = {};
  store.current = {};
  store.lines = {};
});
afterEach(() => {
  store.skills.data = {};
  store.reviews = {};
  store.takes = {};
  store.progress = {};
  store.weeks = {};
  store.lines = {};
  store.settings.instrument = 'guitar';
});

describe('every line on its own record', () => {
  it('one line in time ticks that line only, whatever chords it holds, and puts nothing on the shelf', () => {
    // the line with every chord of the song at full speed: what ticked the whole song before
    for (const b of m.lines[0].bars) store.skills.record(m.skill(b), 100, NOW);
    clickedLine(m, 0, true, 100, NOW);
    expect(lineStates(m).map((s) => s.clicked)).toEqual(m.lines.map((_, k) => k === 0));
    expect(finished('guitar', id)).toBe(false);
    expect(repertoire('guitar', NOW)).toEqual([]);
  });

  it('with every line in time the whole song comes at full speed, and it is still not on the shelf', () => {
    allInTime(m);
    expect(next(m)).toEqual({ kind: 'whole', tempo: 100 });
    expect(finished('guitar', id)).toBe(false);
  });

  it('identical lines share "learned", never "in time", and only the one that was played says so of itself', () => {
    const asked = (l: Line): string => JSON.stringify(l.steps.map((s) => [s.chord, s.at]));
    const twin = m.lines.findIndex((l, k) => k > 0 && asked(l) === asked(m.lines[0]));
    expect(twin).toBeGreaterThan(0);
    playedLine(m, 0, true, 80, NOW);
    clickedLine(m, 0, true, 100, NOW);
    expect(lineStates(m)[twin]).toMatchObject({ learned: true, clicked: false, own: false });
    expect(lineStates(m)[0]).toMatchObject({ learned: true, clicked: true, own: true });
  });

  it('a line with a bar of one note is learned like any other', () => {
    const ag = songMaterial(findSong('amazing-grace'));
    expect(playedLine(ag, 0, true, 80, NOW)).toBe(true);
    expect(pathState(ag).lines[0].learned).toBe(true);
    // halting is asked for once more; clean twice is learned, however slow (a slip between does not undo it)
    expect(playedLine(ag, 1, true, 40, NOW)).toBe(false);
    expect(pathState(ag).lines[1].learned).toBe(false);
    expect(playedLine(ag, 1, false, 90, NOW)).toBe(false);
    expect(playedLine(ag, 1, true, 40, NOW)).toBe(true);
    expect(pathState(ag).lines[1].learned).toBe(true);
  });

  it('a song with another number of lines starts its lines anew; the whole run stays', () => {
    store.lines = { [`guitar:${id}`]: { n: 3, l: [{ best: 100 }, {}, {}], whole: 5 } };
    expect(lineStates(m).some((s) => s.learned)).toBe(false);
    expect(playedWhole('guitar', id)).toBe(5);
    clickedLine(m, 1, true, 100, NOW);
    expect(store.lines[`guitar:${id}`]).toMatchObject({ n, whole: 5 });
  });

  it('a song practised without a clean line yet has begun: it is not opened as a new one', () => {
    expect(begunAt('guitar', id)).toBe(false);
    playedLine(m, 0, false, 80, NOW);
    expect(begunAt('guitar', id)).toBe(true);
  });

  it('a record with a gap in it is read as none, not as an error', () => {
    store.lines = { [`guitar:${id}`]: { n, l: [{ best: 100 }] } };
    expect(lineStates(m).some((s) => s.clicked)).toBe(false);
    expect(next(m).kind).toBe('learn');
    store.lines = { [`guitar:${id}`]: { n } as never };
    expect(lineStates(m).length).toBe(n);
  });

  it('the piano goes the same way', () => {
    const p = pieceMaterial(allPieces().find((x) => x.phrases.length >= 4)!);
    expect(next(p)).toMatchObject({ kind: 'learn', line: 0, part: 0 });
    allInTime(p);
    expect(next(p)).toEqual({ kind: 'whole', tempo: 100 });
    expect(playedThrough(p, { from: 0, tempo: 100, result: result(p), wrong: none(p) }, NOW).shelf).toBe(true);
    expect(shelve('piano', p.id, NOW)).toBe(true);
    expect(next(p).kind).toBe('done');
  });
});

describe('a run through the whole song', () => {
  it('holds with nine of ten steps right and two sounds too many, and is what shelves a song', () => {
    allInTime(m);
    const total = steps(m);
    const run = playedThrough(m, { from: 0, tempo: 100, result: result(m, undefined, { hits: Math.ceil(0.9 * total), extra: 2 }), wrong: none(m) }, NOW);
    expect(run).toMatchObject({ held: true, shelf: true });
    expect(shelve('guitar', id, NOW)).toBe(true);
    expect(finished('guitar', id)).toBe(true);
    expect(playedWhole('guitar', id)).toBe(NOW);
  });

  it('one step fewer does not hold, and the line that broke most is named', () => {
    const total = steps(m);
    const wrong = none(m).map((_, k) => (k === 3 ? 5 : 0));
    const run = playedThrough(m, { from: 0, tempo: 100, result: result(m, undefined, { hits: Math.ceil(0.9 * total) - 1 }), wrong }, NOW);
    expect(run).toMatchObject({ held: false, shelf: false, weakest: 3, next: 100 });
  });

  it('from a later line, or below full speed, it holds without the shelf', () => {
    expect(playedThrough(m, { from: 2, tempo: 100, result: result(m, [2, 3, 4, 5, 6, 7]), wrong: none(m) }, NOW)).toMatchObject({ held: true, shelf: false });
    expect(wholeRuns('guitar', id).days).toBe(0);
    expect(playedThrough(m, { from: 0, tempo: 70, result: result(m), wrong: none(m) }, NOW)).toMatchObject({ held: true, shelf: false, next: 85 });
    expect(wholeRuns('guitar', id)).toMatchObject({ held: 70, days: 1, last: 70, broke: false });
  });

  it('goes a step down when it fell apart or did not hold four times in a row, never under half speed', () => {
    const total = steps(m);
    const go = (tempo: number, hits: number): number => playedThrough(m, { from: 0, tempo, result: result(m, undefined, { hits, cleanBars: [] }), wrong: none(m) }, NOW).next;
    expect([go(85, 10), go(70, 0.8 * total), go(70, 0.8 * total), go(70, 0.8 * total), go(70, 0.8 * total), go(50, 0)]).toEqual([70, 70, 70, 70, 60, 50]);
  });

  it('counts a wrong chord on a step once, and a strum between two steps as a sound too many', () => {
    const step = (t: number, chord: string): TakeStep => ({ midis: [], chord, t, bar: 0 });
    let take = new Take([step(1, 'G'), step(2, 'G'), step(3, 'C')]);
    take.chord('G', 1);
    take.chord('D', 2.05);
    take.chord('C', 3);
    take.advance(9);
    expect(take.result()).toMatchObject({ hits: 2, strays: 1, extra: 0 });
    take = new Take([step(1, 'G'), step(2, 'G')]);
    take.chord('G', 1);
    take.chord('G', 1.5);
    take.chord('G', 2);
    take.advance(9);
    expect(take.result()).toMatchObject({ hits: 2, strays: 1, extra: 1 });
    expect([runHolds({ hits: 58, total: 64, extra: 2 }), runHolds({ hits: 57, total: 64, extra: 0 }), runHolds({ hits: 64, total: 64, extra: 3 }), runHolds({ hits: 0, total: 0, extra: 0 })]).toEqual([true, false, false, false]);
  });

  it('says how far it came: the lines before the first one that broke', () => {
    const run = playedThrough(m, { from: 0, tempo: 85, ...broken(m, [5, 6, 7]) }, NOW);
    expect(run.held).toBe(false);
    expect(run.far).toBe(5);
  });

  it('starts at what every line goes at; a line not played yet goes at its twin’s tempo, or at its chords’', () => {
    expect(wholeTempo(m)).toBe(50);
    m.lines.forEach((_, k) => clickedLine(m, k, true, k === 2 ? 70 : 85, NOW));
    expect(wholeTempo(m)).toBe(70);
    store.lines = {};
    for (const b of m.lines.flatMap((l) => l.bars)) store.skills.record(m.skill(b), 86, NOW);
    expect(wholeTempo(m)).toBe(85);
  });
});

describe('no trap', () => {
  /** What a player who never gets anything clean has as the plan of each day, playing it every day. */
  const course = (x: Material, days: number, bad = [n - 1]): string[] =>
    Array.from({ length: days }, (_, d) => {
      const t = NOW + d * DAY_MS;
      const plan = next(x, t);
      if (plan.kind === 'whole') playedThrough(x, { from: 0, tempo: plan.tempo, ...broken(x, bad) }, t);
      else if (plan.kind === 'learn') playedLine(x, plan.line, false, 80, t);
      else if (plan.kind === 'click') clickedLine(x, plan.line, false, 50, t);
      // playing does not change the plan of the same day
      expect(next(x, t + 3600000)).toEqual(plan);
      return kind(plan);
    });

  it('whoever never gets a line clean plays the whole song on the fifth day at the latest, then a part, then the whole song again', () => {
    const c = course(m, 11);
    expect(c.indexOf('whole')).toBeLessThanOrEqual(4);
    // the broken line is in the second half: the evening in between is for that half, never a second whole song at once
    const w = c.indexOf('whole');
    expect(c.slice(w, w + 6)).toEqual(['whole', 'click1', 'whole', 'click1', 'whole', 'click1']);
    expect(wholeRuns('guitar', id).days).toBeGreaterThanOrEqual(3);
  });

  it('a run that held at its tempo is followed by the whole song, a step faster', () => {
    allInTime(m, NOW, 70);
    const t = NOW + 6 * DAY_MS;
    playedThrough(m, { from: 0, tempo: 60, ...broken(m, [1]) }, t);
    playedThrough(m, { from: 0, tempo: 60, result: result(m), wrong: none(m) }, t);
    // the days of the parts are over: only the whole song and what it broke at decide
    store.lines![`guitar:${id}`].days = 9;
    expect(next(m, t + DAY_MS)).toEqual({ kind: 'whole', tempo: 70 });
  });

  it('the evening in between plays the lines that broke although they were in time before, then the whole song again', () => {
    allInTime(m);
    playedThrough(m, { from: 0, tempo: 100, ...broken(m, [5, 6]) }, NOW);
    const day2 = NOW + DAY_MS;
    const plan = next(m, day2);
    expect(plan).toEqual({ kind: 'click', line: 5, part: 1, again: [5, 6] });
    const part = partsOfMaterial(m)[1].lines;
    const w = startWork(m, part, 5, 1, false, [5, 6]);
    expect(afterTake(w, m, result(m, [5], { hits: 6, cleanBars: [] }), day2)).toMatchObject({ leave: false, say: 'again' });
    expect(afterTake(w, m, result(m, [5]), day2)).toEqual({ leave: false, say: 'next', of: 5 });
    expect(w.line).toBe(6);
    // the lines of the part that held in the whole song are not asked for again; then the part once in one go
    expect(afterTake(w, m, result(m, [6]), day2)).toEqual({ leave: false, say: 'join', of: 6 });
    expect(next(m, day2)).toEqual(plan);
    expect(next(m, day2 + DAY_MS)).toEqual({ kind: 'whole', tempo: 100 });
  });

  it('a day on which nothing of it was played does not count as that evening', () => {
    allInTime(m);
    playedThrough(m, { from: 0, tempo: 100, ...broken(m, [0]) }, NOW);
    expect(kind(next(m, NOW + DAY_MS))).toBe('click0');
    expect(kind(next(m, NOW + 5 * DAY_MS))).toBe('click0');
  });

  it('comes to the whole song after six practice days however long the song is, and counts a repeated line once', () => {
    for (const s of allSongs()) {
      const x = songMaterial(s);
      store.lines = {};
      store.skills.data = {};
      let day = 0;
      for (; day < 30; day++) {
        const plan = next(x, NOW + day * DAY_MS);
        if (plan.kind === 'whole') break;
        if (plan.kind === 'learn') playedLine(x, plan.line, false, 80, NOW + day * DAY_MS);
      }
      const asked = (l: Line): string => JSON.stringify(l.steps.map((y) => [y.chord ?? y.midis, y.at]));
      const own = new Set(x.lines.map(asked)).size;
      expect(day, 'days before the first whole run').toBeLessThanOrEqual(Math.min(DAYS_TO_WHOLE, own / 2 + partsOfMaterial(x).length));
    }
  });

  it('offers the next song after the third evening of the whole song, not before', () => {
    const offers: boolean[] = [];
    store.lines![`guitar:${id}`] = { n, l: m.lines.map(() => ({})), days: 9 };
    for (let d = 0; d < 3; d++) {
      playedThrough(m, { from: 0, tempo: 50, ...broken(m, [0]) }, NOW + 2 * d * DAY_MS);
      offers.push(offersNext(arcOf('guitar', id, NOW + 2 * d * DAY_MS)!));
    }
    expect(offers).toEqual([false, false, true]);
    shelve('guitar', id, NOW + 9 * DAY_MS);
    expect(offersNext(arcOf('guitar', id, NOW + 9 * DAY_MS)!)).toBe(false);
  });
});

describe('the work of a session on a part', () => {
  const part = partsOfMaterial(m)[0].lines;

  it('a line rests after four unclean goes without the clock, eight with it', () => {
    const w = startWork(m, part, 0, 0, false);
    const says: Say[] = [0, 1, 2, 3].map(() => {
      playedLine(m, w.line, false, 80, NOW);
      return afterWait(w, m, false, false).say;
    });
    expect(says).toEqual(['again', 'again', 'again', 'rests']);
    const c = startWork(m, part, 0, 1, false);
    const more: Say[] = Array.from({ length: 8 }, () => afterTake(c, m, result(m, [0], { hits: 6, cleanBars: [] }), NOW).say);
    expect(more.slice(0, 7).every((s) => s === 'again')).toBe(true);
    expect(more[7]).toBe('rests');
  });

  it('a line that rested and is taken up again rests no longer once it sits, and is named once when it does not', () => {
    const w = startWork(m, part, 1, 0, false);
    const miss = (): Say => afterWait(w, m, false, false).say;
    [0, 1, 2].forEach(miss);
    expect(miss()).toBe('rests');
    expect(w.rested).toEqual([1]);
    // the player goes back to it: it breaks again, then it sits
    Object.assign(w, { line: 1, misses: 3 });
    miss();
    expect(w.rested).toEqual([1]);
    Object.assign(w, { line: 1, misses: 0 });
    playedLine(m, 1, true, 80, NOW);
    afterWait(w, m, true, true);
    expect(w.rested).toEqual([]);
    const c = startWork(m, part, 1, 1, false);
    c.rested = [1];
    c.tempo = 100;
    afterTake(c, m, result(m, [1]), NOW);
    expect(c.rested).toEqual([]);
  });

  it('ends by eighteen lines and takes, ten in the five-minute session', () => {
    for (const [short, most] of [[false, 18], [true, 10]] as const) {
      store.lines = {};
      const w = startWork(m, part, 0, 1, short);
      let k = 0;
      for (; k < 40; k++) if (afterTake(w, m, result(m, [w.line], { hits: 6, cleanBars: [] }), NOW).leave) break;
      expect(k + 1).toBeLessThanOrEqual(most);
    }
  });

  it('goes on to the click when the part was learned early, and ends with the part in one go', () => {
    const w = startWork(m, part, 0, 0, false);
    let says: Say[] = [];
    for (let k = 0; k < 10; k++) {
      playedLine(m, w.line, true, 80, NOW);
      const mv = afterWait(w, m, true, true);
      says.push(mv.say);
      if (mv.say === 'to-click') break;
    }
    expect(says[says.length - 1]).toBe('to-click');
    says = [];
    for (let k = 0; k < 18; k++) {
      for (const b of m.lines[w.line].bars) store.skills.record(m.skill(b), w.tempo, NOW);
      const mv = afterTake(w, m, result(m, [w.line]), NOW);
      says.push(mv.say);
      if (mv.say === 'join' || mv.leave) break;
    }
    expect(says[says.length - 1]).toBe('join');
    expect(part.every((k) => lineStates(m)[k].clicked)).toBe(true);
    // one go only, and never when the time is used up
    expect(afterTake(w, m, result(m, [w.line]), NOW)).toMatchObject({ leave: true, say: 'in-time' });
  });
});

describe('what comes next is said in one place', () => {
  it('the lesson’s last line and the end of the session agree for every way out of the step', () => {
    const w = startWork(m, partsOfMaterial(m)[0].lines, 0, 1, false);
    w.rested = [1];
    const ways: [string, () => void][] = [
      ['nothing yet', () => undefined],
      ['a part learned', () => partsOfMaterial(m)[0].lines.forEach((k) => playedLine(m, k, true, 80, NOW))],
      ['a part in time', () => partsOfMaterial(m)[0].lines.forEach((k) => clickedLine(m, k, true, 100, NOW))],
      ['all in time', () => allInTime(m)],
      ['the whole song held at 70', () => void playedThrough(m, { from: 0, tempo: 70, result: result(m), wrong: none(m) }, NOW)],
      ['the whole song broke', () => void playedThrough(m, { from: 0, tempo: 85, ...broken(m, [6]) }, NOW)],
    ];
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      store.lines = {};
      const seen = new Set<string>();
      for (const [what, play] of ways) {
        play();
        const said = comesNext('guitar', id, NOW);
        seen.add(said);
        const line = lang === 'en' ? `Next time: ${said}.` : `Beim nächsten Mal: ${said}.`;
        for (const say of ['part', 'part-rested', 'needs-time', 'enough', 'in-time'] as Say[]) expect(workSaid(m, { leave: true, say, of: 0 }, w, NOW), `${what}, ${say}`).toContain(line);
        for (const held of [true, false]) expect(wholeSaid(m, { held, shelf: false, next: 85, weakest: held ? -1 : 2, far: 2 }, { played: 70, from: 0, session: true, leave: true, isNew: false }, NOW)).toContain(line);
      }
      expect(seen.size).toBeGreaterThanOrEqual(5);
    }
    // while the step goes on nothing is said about another day
    setLang('en');
    for (const say of ['again', 'next', 'rests', 'to-click', 'faster', 'join'] as Say[]) expect(workSaid(m, { leave: false, say, of: 0 }, w, NOW)).not.toMatch(/Next time|tomorrow/i);
  });

  it('names the part, the tempo and what is done with it', () => {
    expect(comesNext('guitar', id, NOW)).toBe('the first half, line by line');
    allInTime(m, NOW, 85);
    store.lines![`guitar:${id}`].days = 9;
    expect(comesNext('guitar', id, NOW)).toBe('the whole song at 85%, recorded');
    playedThrough(m, { from: 0, tempo: 85, ...broken(m, [6]) }, NOW);
    expect(comesNext('guitar', id, NOW)).toBe('the second half once more, line by line with the click');
    setLang('de');
    expect(comesNext('guitar', id, NOW)).toBe('noch einmal die zweite Hälfte, Zeile für Zeile mit Klick');
    setLang('en');
    shelve('guitar', id, NOW);
    expect(comesNext('guitar', id, NOW)).toBe('choose the next song');
  });
});

describe('what Today says of the song', () => {
  const said = (day = 0): string => arcSentence(arcOf('guitar', id, NOW + day * DAY_MS)!);
  const [one, two] = partsOfMaterial(m).map((p) => p.lines);

  it('"runs with the band" only when every line of the part is in time', () => {
    const lou = songMaterial(findSong('skip-to-my-lou'));
    const says = (): string => arcSentence(arcOf('guitar', lou.id, NOW + DAY_MS)!);
    partsOfMaterial(lou)[0].lines.forEach((k) => clickedLine(lou, k, true, 100, NOW));
    expect(says()).toBe('The first half runs with the band. Today: the second half.');
    // its day is used up without it
    store.lines = { [`guitar:${lou.id}`]: { n: lou.lines.length, l: lou.lines.map(() => ({})), days: 1, day: dayOf(NOW) } };
    expect(kind(next(lou, NOW + DAY_MS))).toBe('learn1');
    expect(says()).toBe('On to the second half. The first comes back in the whole song.');
    setLang('de');
    expect(says()).toBe('Heute: die zweite Hälfte. Die erste kommt im ganzen Song wieder.');
  });

  it('once the evening is over the strip shows the next one, as the sentence over it does', () => {
    allInTime(m, NOW, 85);
    store.lines![`guitar:${id}`].days = 9;
    playedThrough(m, { from: 0, tempo: 85, ...broken(m, [6]) }, NOW);
    expect(comesNext('guitar', id, NOW)).toContain('the second half once more');
    const strip = formStrip(arcOf('guitar', id, NOW + DAY_MS)!, true);
    expect(strip).toContain('tomorrow, once more');
    expect(strip).not.toMatch(/<span>today/);
    setLang('de');
    expect(formStrip(arcOf('guitar', id, NOW + DAY_MS)!, true)).toContain('morgen noch einmal');
  });

  it('counts for the end of the evening the lines that equal one that sits, but none as played', () => {
    const [p] = arcOf('guitar', id, NOW)!.parts;
    expect([p.learned, p.sits]).toEqual([0, 0]);
    playedLine(m, 0, true, 80, NOW);
    playedLine(m, 3, true, 80, NOW);
    const [q] = arcOf('guitar', id, NOW)!.parts;
    expect([q.learned, q.sits]).toEqual([2, 4]);
  });

  it('a part known only by its chords or by equal lines is not called learned', () => {
    one.forEach((k) => clickedLine(m, k, true, 100, NOW));
    for (const b of m.lines.flatMap((l) => l.bars)) for (let k = 0; k < 3; k++) store.skills.record(m.skill(b), 100, NOW + k);
    const a = arcOf('guitar', id, NOW + DAY_MS)!;
    expect(a.next).toMatchObject({ kind: 'click', part: 1 });
    expect(a.parts[1].learned).toBe(0);
    expect(arcSentence(a)).toBe('Second half: the same chords as the first. Today straight in time, with the band.');
    expect(formStrip(a)).not.toMatch(/learned/);
    two.forEach((k) => playedLine(m, k, true, 80, NOW));
    expect(said(1)).toBe('Second half: learned. Today in time, with the band.');
  });

  it('after a tempo that broke: at which, and where it goes on', () => {
    allInTime(m, NOW, 70);
    const r = store.lines![`guitar:${id}`];
    r.days = 9;
    const run = playedThrough(m, { from: 0, tempo: 70, ...broken(m, [4, 5, 6, 7]) }, NOW);
    // fell apart: a step slower next time, after an evening on the half that broke
    if (run.next === 70) r.go = 60;
    expect(said(1)).toBe('At 70% the whole song did not hold. Today: the second half, line by line with the click. Next time all of it again.');
    expect(nextLabel(arcOf('guitar', id, NOW + DAY_MS)!)).toBe('Second half: line by line with the click, where the whole song broke');
    clickedLine(m, 5, false, 60, NOW + DAY_MS);
    expect(said(2)).toBe('At 70% it broke. Today once more at 60%, then 70%.');
    setLang('de');
    expect(said(2)).toBe('Bei 70 % ging es schief. Heute noch einmal bei 60 %, dann 70 %.');
  });
});

describe('a save from before the lines had a record', () => {
  const take = (ks: number[], tempo = 100, clean = true) => ({ t: NOW - DAY_MS, secs: 5, tempo, bars: bars(m, ks).map((bar) => ({ bar, from: 0, to: 5, clean })) });
  const old = (): void => void (store.lines = null);

  it('in progress: learned as the old records say, in time only where a kept take of that line proves it', () => {
    old();
    for (const b of bars(m)) store.skills.record(m.skill(b), 60, NOW);
    store.takes[`guitar:${id}~l2`] = { first: take([2]) };
    store.takes[`guitar:${id}~l3`] = { last: take([3], 100, false) };
    expect(lineStates(m).map((s) => [s.learned, s.clicked])).toEqual(m.lines.map((_, k) => [true, k === 2]));
  });

  it('on the shelf: every line in time, and the whole song still to be played, unless a kept recording proves it', () => {
    old();
    for (const b of bars(m)) store.skills.record(m.skill(b), 60, NOW);
    store.reviews[`guitar:${id}`] = { since: NOW, step: 1, due: NOW, at: 2 };
    expect(lineStates(m).every((s) => s.clicked)).toBe(true);
    expect(finished('guitar', id)).toBe(true);
    expect(visitWhole('guitar', id)).toBe(true);
    // its visit is the warm-up of the day, and says what it is
    store.weeks.guitar = { id: 'skip-to-my-lou', start: dayOf(NOW) };
    const [warm] = weekPlan(NOW);
    expect(warm.params.slice(0, 2)).toEqual(['visit', id]);
    expect(warm.detail).toContain('never played whole');
    old();
    store.takes[`guitar:${id}`] = { last: { ...take(m.lines.map((_, k) => k)), bars: bars(m).map((bar, i) => ({ bar, from: i, to: i + 1, clean: i > 0 })) } };
    expect(playedWhole('guitar', id)).toBe(NOW - DAY_MS);
    expect(visitWhole('guitar', id)).toBe(false);
  });

  it('finished by the old rule but listed nowhere yet: it joins the shelf then', () => {
    old();
    const ode = songMaterial(findSong('ode-guitar'));
    for (const b of bars(ode)) for (let k = 0; k < 3; k++) store.skills.record(ode.skill(b), 100, NOW + k);
    expect(lineStates(ode).every((s) => s.clicked)).toBe(true);
    expect(finished('guitar', 'ode-guitar')).toBe(true);
  });

  it('a visit to it that did not hold asks for the whole song again, one that held for two lines from then on', () => {
    old();
    store.reviews[`guitar:${id}`] = { since: NOW, step: 1, due: NOW, at: 0 };
    reviewed('guitar', id, false, NOW, true);
    expect(visitWhole('guitar', id)).toBe(true);
    shelve('guitar', id, NOW);
    expect(visitWhole('guitar', id)).toBe(false);
  });
});

describe('the plan of the day the song goes on the shelf', () => {
  it('keeps its steps while the session is open; afterwards the song is the encore', () => {
    store.weeks.guitar = { id, start: dayOf(NOW) - 2 };
    allInTime(m, NOW - DAY_MS);
    const before = weekPlan(NOW).map((s) => s.kind);
    expect(before).toContain('new');
    store.progress['session:guitar:day'] = dayOf(NOW);
    store.progress['session:guitar:step'] = before.indexOf('new') + 1;
    playedThrough(m, { from: 0, tempo: 100, result: result(m), wrong: none(m) }, NOW);
    shelve('guitar', id, NOW);
    expect(weekPlan(NOW).map((s) => s.kind)).toEqual(before);
    store.progress['session:guitar:step'] = 0;
    store.progress['session:guitar:done'] = dayOf(NOW);
    expect(weekPlan(NOW).map((s) => s.kind)).not.toContain('new');
  });
});
