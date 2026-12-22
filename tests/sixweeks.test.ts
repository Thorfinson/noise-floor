/**
 * Six weeks of evenings with the app's own planner, for three assumed players: one who plays everything clean, one
 * who mostly does and is misheard now and then, and a slow one who needs several goes and plays every second day.
 * What the players do is an assumption, written down below; what they are offered is the app's. The steps are not
 * played on their screens but by the same rules the screens use (music/lines.ts for the lesson).
 *
 * What it guards: rules that each hold by themselves and still made a bad six weeks together (songs put on the shelf
 * that were never played whole, the same game every night, the same warm-up for days). And that the songs on the
 * shelf grow (music/forms.ts) without anything of it reaching the records of the song as it was learned.
 *
 * SIX_WEEKS=1 npm test -- sixweeks prints every evening.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { DAY_MS, dayOf } from '../src/core/days';
import { runHolds, type TakeResult } from '../src/core/playalong';
import { store, type FormId } from '../src/core/store';
import { baseId, findSong, grownId, nextPattern } from '../src/music/content';
import { songProfile } from '../src/music/difficulty';
import { afterClimb, formHeld, formSung, playedId, practised, startClimb, SUNG_BARS } from '../src/music/forms';
import { afterTake, afterWait, clickedLine, playedLine, playedThrough, startWork, wholeTempo, type Work } from '../src/music/lines';
import { songMaterial, type Material } from '../src/music/material';
import { repertoire, reviewed, shelve } from '../src/music/review';
import { strumKey } from '../src/music/strums';
import { arcOf, chooseWeek, needsChoice, partsOfMaterial, weekOf } from '../src/music/week';
import { noteTurn, plan, songChoices, type Step } from '../src/screens/session';

interface Player {
  name: string;
  /** days from one evening to the next */
  every: number;
  /** a strum that is right and heard right */
  right: number;
  /** goes at a line until it is clean, without the clock and at each tempo */
  goes: number;
}
const PLAYERS: Player[] = [
  { name: 'clean', every: 1, right: 1, goes: 1 },
  { name: 'mostly clean', every: 1, right: 0.96, goes: 1 },
  { name: 'slow', every: 2, right: 0.9, goes: 3 },
];

interface Evening {
  song: string;
  level: number;
  /** the hardest of the three cards this song was chosen from */
  offered: number;
  /** what step 3 was, and whether a run through the whole song held at its tempo */
  kind: 'learn' | 'click' | 'whole';
  held: boolean;
  warm: string;
  focus: string;
  encore: string;
  shelf: number;
  /** the song and the form the focus worked on, and whether it was reached that evening */
  grows?: { id: string; form: FormId; reached: boolean };
  /** forms that a visit opened */
  opened: string[];
}

/** Random-looking numbers, the same every time. */
const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
};

function live(who: Player, evenings: number): { log: Evening[]; whole: Set<string>; touched: string[] } {
  const rnd = seeded(11);
  const log: Evening[] = [];
  const whole = new Set<string>();
  /** what playing a song in its next pattern left in the records of its lines: nothing, one hopes */
  const touched: string[] = [];
  Object.assign(store, { reviews: {}, progress: {}, weeks: {}, current: {}, planOff: {}, lines: {}, favs: [], sessions: [], takes: {}, barre: null });
  store.skills.data = {};
  store.settings.instrument = 'guitar';
  const start = new Date(2026, 0, 5, 19).getTime();
  // somebody who comes back to the guitar: the open chords ring
  for (const c of ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm']) store.skills.record('chord:' + c, 20, start - DAY_MS);

  /** some lines at a tempo: every strum by chance, or clean when it is the go for it */
  const take = (m: Material, lines: number[], tempo: number, clean = false): { result: TakeResult; wrong: number[] } => {
    const wrong = m.lines.map(() => 0);
    const spoiled = new Set<number>();
    let total = 0;
    for (const k of lines)
      for (const s of m.lines[k].steps) {
        total++;
        if (!clean && rnd() >= who.right) {
          wrong[k]++;
          spoiled.add(s.bar);
        }
      }
    const bars = lines.flatMap((k) => m.lines[k].bars);
    const cleanBars = bars.filter((b) => !spoiled.has(b));
    for (const b of cleanBars) store.skills.record(m.skill(b), tempo, Date.now());
    const misses = wrong.reduce((a, b) => a + b, 0);
    return { result: { hits: total - misses, total, strays: 0, extra: 0, offset: 0, bars, cleanBars }, wrong };
  };

  /** Something done with a song in its next pattern: its lines' record is the same after it, but for the day it was played whole. */
  const leavesLines = (id: string, what: () => void): void => {
    const record = (): string => {
      const { whole: _, ...rest } = store.lines?.['guitar:' + id] ?? {};
      return JSON.stringify([rest, store.progress[id]]);
    };
    const was = record();
    what();
    if (record() !== was) touched.push(`${id}: ${was} became ${record()}`);
  };

  /** the focus on a song that grows, by the rules of its screen (screens/grow.ts): the pattern alone first, then rounds of the whole song */
  const grows = (id: string, form: FormId, evening: Evening): void => {
    const now = Date.now();
    evening.grows = { id, form, reached: false };
    practised(id, form, now);
    const song = findSong(id);
    if (form === 'sung') {
      const there = song.bars.filter(() => rnd() < who.right).length;
      if (there >= SUNG_BARS * song.bars.length) evening.grows.reached = formSung(id, now);
      return;
    }
    const pattern = strumKey(nextPattern(song) ?? '');
    if (form === 'strum' && store.skills.level(pattern) < 2) return void store.skills.record(pattern, who.goes > 1 ? 60 : 100, now);
    const version = form === 'strum' ? grownId(id) : playedId(id);
    const m = songMaterial(findSong(version));
    const strums = m.lines.reduce((s, l) => s + l.steps.length, 0);
    let c = startClimb(id, form);
    while (!c.over) {
      const hits = Array.from({ length: strums }, rnd).filter((x) => x < who.right).length;
      const held = runHolds({ hits, total: strums, extra: 0 });
      if (held && formHeld(version, { tempo: c.tempo, stage: c.stage }, now).includes(form)) evening.grows.reached = true;
      c = afterClimb(c, held, (m.lines.reduce((s, l) => s + l.units, 0) * m.noteDur * 100) / c.tempo);
    }
  };

  /** a visit from cold, of the song as it is played now; every line of it is a line played clean with the click (screens/learn.ts) */
  const visit = (id: string, evening: Evening): void => {
    const now = Date.now();
    const played = playedId(id);
    const held = rnd() < 1 - (1 - who.right) * 3;
    const before = Object.keys(store.reviews['guitar:' + id]?.forms ?? {});
    const go = (): void => {
      if (held && played !== id) songMaterial(findSong(played)).lines.forEach((_, k) => clickedLine(songMaterial(findSong(played)), k, true, 100, now));
      reviewed('guitar', played, held, now);
    };
    if (played === id) go();
    else leavesLines(id, go);
    evening.opened = Object.keys(store.reviews['guitar:' + id]?.forms ?? {}).filter((f) => !before.includes(f)).map((f) => `${id}: ${f}`);
  };

  /** step 3: the lesson, until its own rules end it */
  const lesson = (st: Step, evening: Evening): void => {
    const now = Date.now();
    const id = st.params[0];
    const m = songMaterial(findSong(id));
    if (st.params[1] === '3') {
      evening.kind = 'whole';
      for (let go = 0, tempo = wholeTempo(m); go < 2; go++) {
        const t = take(m, m.lines.map((_, k) => k), tempo);
        const run = playedThrough(m, { from: 0, tempo, result: t.result, wrong: t.wrong }, now);
        evening.held = run.held;
        if (run.shelf) {
          whole.add(id);
          shelve('guitar', id, now);
          return;
        }
        tempo = run.next;
      }
      return;
    }
    const line = Number(st.params[2]) - 1;
    const part = partsOfMaterial(m).find((p) => p.lines.includes(line))!.lines;
    evening.kind = st.params[1] === '1' ? 'learn' : 'click';
    const w: Work = startWork(m, part, line, evening.kind === 'learn' ? 0 : 1, false);
    const goes = new Map<string, number>();
    for (let guard = 0; guard < 200; guard++) {
      const key = `${w.line}:${w.rung ? w.tempo : 0}`;
      const n = (goes.get(key) ?? 0) + 1;
      goes.set(key, n);
      const clean = n >= who.goes && (who.goes > 1 || rnd() < who.right);
      if (w.rung === 0) {
        if (clean) m.lines[w.line].bars.forEach((b) => store.skills.record(m.skill(b), 60, now));
        if (afterWait(w, m, playedLine(m, w.line, clean, 60, now), clean).leave) return;
      } else if (afterTake(w, m, take(m, [w.line], w.tempo, clean).result, now).leave) return;
    }
    throw new Error(`${id}: the step does not end`);
  };

  const focus = (st: Step, evening: Evening): void => {
    const now = Date.now();
    if (st.variant === 'grow') return leavesLines(st.params[0], () => grows(st.params[0], st.params[1] as FormId, evening));
    if (st.variant === 'chord') st.params.forEach((c) => store.skills.record('chord:' + c, 20, now, rnd() < who.right / who.goes ? 6 : 4));
    else if (st.variant === 'strum') store.skills.record(strumKey(st.params[0]), who.goes > 1 ? 60 : 100, now);
    else if (st.variant === 'change') {
      const key = `pair:${st.params[0]}>${st.params[1]}`;
      store.skills.record(key, (store.skills.get(key)?.best ?? 12) + 6 / who.goes, now);
    }
  };

  let offered = 0;
  for (let d = 0; d < evenings; d++) {
    vi.setSystemTime(start + d * who.every * DAY_MS);
    const now = Date.now();
    // the first of the cards, as Space takes it
    if (needsChoice('guitar')) {
      const cards = songChoices('guitar', 3);
      offered = Math.max(...cards.map((c) => songProfile(findSong(c.id)).level));
      chooseWeek('guitar', cards[0].id, now);
    }
    const song = findSong(weekOf('guitar')!.id);
    const steps = plan();
    const at = (kind: string): Step => steps.find((s) => s.kind === kind)!;
    const evening: Evening = { song: song.id, level: songProfile(song).level, offered, kind: 'learn', held: false, warm: at('warm').params[1], focus: at('focus').variant!, encore: at('encore').variant!, shelf: repertoire('guitar').length, opened: [] };
    noteTurn(at('encore'));
    steps.forEach((st, i) => {
      Object.assign(store.progress, { 'session:guitar:day': dayOf(now), 'session:guitar:step': i });
      noteTurn(st);
      if (st.kind === 'warm' && st.variant === 'visit') visit(baseId(st.params[1]), evening);
      if (st.kind === 'focus') focus(st, evening);
      if (st.kind === 'new') lesson(st, evening);
    });
    Object.assign(store.progress, { 'session:guitar:step': 0, 'session:guitar:done': dayOf(now) });
    store.sessions.push(now);
    // the next song is asked for from tomorrow on
    if (arcOf('guitar')?.whole) store.current.guitar = song.id;
    log.push(evening);
  }
  return { log, whole, touched };
}

/** The longest stretch of evenings on which the same was offered. */
const longest = (xs: string[]): number => {
  let run = 0;
  return xs.reduce((best, x, i) => Math.max(best, (run = i && x === xs[i - 1] ? run + 1 : 1)), 0);
};

describe.each(PLAYERS)('six weeks of a player who is $name', (who) => {
  let six: ReturnType<typeof live>;
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    six = live(who, 42 / who.every);
    if (process.env.SIX_WEEKS) console.log([`${who.name}: ${six.whole.size} songs played whole`, ...six.log.map((e, i) => [i + 1, `${e.song} (level ${e.level})`, e.kind + (e.held ? ', held' : ''), e.warm, e.focus + (e.grows ? ` ${e.grows.id}: ${e.grows.form}${e.grows.reached ? ', reached' : ''}` : ''), e.encore, `shelf ${e.shelf}`, e.opened.length ? `opens ${e.opened}` : ''].join(' | '))].join('\n'));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('puts songs on the shelf, and only songs that were played whole', () => {
    const shelf = repertoire('guitar').map((r) => r.id);
    expect(shelf.length).toBeGreaterThanOrEqual(who.goes > 1 ? 1 : 4);
    for (const id of shelf) expect(six.whole, id).toContain(id);
  });

  it('does not play the whole song on two evenings running without a part between, unless the run held', () => {
    const bad = six.log.flatMap((e, i) => (i && e.kind === 'whole' && six.log[i - 1].kind === 'whole' && e.song === six.log[i - 1].song && !six.log[i - 1].held ? [`evening ${i + 1}: ${e.song}`] : []));
    expect(bad).toEqual([]);
  });

  it('lets the songs on the shelf grow: a visit that holds opens a form, a later evening practises it, and one is reached', () => {
    const opened = six.log.flatMap((e, i) => e.opened.map((what) => ({ what, i })));
    const at = six.log.flatMap((e, i) => (e.grows ? [{ what: `${e.grows.id}: ${e.grows.form}`, i, reached: e.grows.reached }] : []));
    expect(opened.length).toBeGreaterThan(0);
    expect(at.length).toBeGreaterThan(0);
    // nothing is practised that no visit opened, and never on the evening of that visit
    for (const p of at) expect(opened.some((o) => o.what === p.what && o.i < p.i), `${p.what} on evening ${p.i + 1}`).toBe(true);
    if (who.goes === 1) expect(at.filter((p) => p.reached).length).toBeGreaterThan(0);
  });

  it('keeps what is played in the next pattern out of the records of the song as it was learned', () => {
    expect(six.touched).toEqual([]);
    for (const box of [store.lines ?? {}, store.reviews, store.skills.data, store.progress]) expect(Object.keys(box).filter((k) => k.includes('~strum'))).toEqual([]);
  });

  it('ends no two evenings running with the same game, and with Dares once there is something to dare', () => {
    expect(longest(six.log.map((e) => e.encore))).toBe(1);
    expect(new Set(six.log.map((e) => e.encore))).toEqual(new Set(['night', 'free', 'dares']));
  });

  it('warms up on no song twice running', () => {
    expect(longest(six.log.map((e) => e.warm))).toBe(1);
  });

  it('has no kind of focus three evenings running, new chords excepted', () => {
    expect(longest(six.log.map((e, i) => (e.focus === 'chord' ? `chord ${i}` : e.focus)))).toBeLessThanOrEqual(2);
  });

  it('offers harder songs as the shelf grows', () => {
    const first = six.log[0].level;
    const most = Math.max(...six.log.map((e) => e.shelf));
    const later = six.log.filter((e) => e.shelf >= 4);
    if (most < 4) return;
    expect(Math.max(...later.map((e) => e.offered))).toBeGreaterThan(first);
    // the first card is the harder one once its chords ring and its pattern is known; six weeks are too short for that when every step takes three goes
    if (who.goes === 1) expect(Math.max(...later.map((e) => e.level))).toBeGreaterThan(first);
  });
});
