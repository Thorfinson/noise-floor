/**
 * A song grows: the version of a song in its next strumming pattern, which forms a song has, when they open, what
 * reaches them, whose turn it is, and that nothing of it touches the song's own records.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { DAY_MS, dayOf } from '../src/core/days';
import { setLang } from '../src/core/i18n';
import type { TakeResult } from '../src/core/playalong';
import { store, type FormId } from '../src/core/store';
import { tuneOf } from '../src/music/accompany';
import { allSongs, barKey, baseId, findSong, grownId, grownVersion, nextPattern, noteTimes, songLines, SONGS, type Song } from '../src/music/content';
import { afterClimb, firstTempo, formHeld, formNews, formsOf, formSung, formViews, growing, openNext, playedId, playedTitle, practised, REST_AFTER, skipForm, startClimb, takeUp } from '../src/music/forms';
import { clickedLine, lineStates, playedLine, playedThrough, playedWhole } from '../src/music/lines';
import { songMaterial } from '../src/music/material';
import { reviewed, reviewKey, shelve, songSkills, visitWhole } from '../src/music/review';
import { strumKey, strumPatternOf } from '../src/music/strums';
import { focusStep, growStep, shortPlan, weekPlan } from '../src/screens/session';
import { arcOf } from '../src/music/week';

const NOW = new Date(2026, 5, 10, 19).getTime();
const at = (days: number): number => NOW + days * DAY_MS;
const song = (id: string): Song => SONGS.find((s) => s.id === id)!;
/** On the shelf, played whole; its next visit so many days away. */
const kept = (id: string, due = 5): void => {
  shelve('guitar', id, at(-10));
  store.reviews[reviewKey('guitar', id)].due = at(due);
};
const forms = (id: string): Record<string, unknown> => store.reviews[`guitar:${id}`].forms ?? {};

beforeEach(() => {
  setLang('en');
  Object.assign(store, { reviews: {}, progress: {}, weeks: {}, current: {}, planOff: {}, lines: {}, favs: [], sessions: [], takes: {}, songs: [], barre: null });
  store.skills.data = {};
  store.settings.instrument = 'guitar';
});

describe('the song in its next pattern', () => {
  it('goes from downstrokes to upstrokes, from folk to pop, and no further', () => {
    const next = (id: string): string | null => nextPattern(song(id));
    expect(['tom-dooley', 'skip-to-my-lou', 'four-chords'].map(next)).toEqual(['folk', 'folk', 'folk']);
    expect(['amazing-grace-chords', 'clementine'].map(next)).toEqual(['lilt', 'lilt']);
    expect(['go-tell-it', 'whiskey-in-the-jar', 'oh-susanna-chords', 'jacobs-ladder'].map(next)).toEqual(['pop', 'pop', 'pop', 'pop']);
    expect(['home-on-the-range', 'drunken-sailor-chords', 'when-johnny', 'scarborough-fair', 'ode-guitar'].map(next)).toEqual([null, null, null, null, null]);
    expect(nextPattern(findSong('scarborough-fair~basic'))).toBeNull();
    for (const s of SONGS.filter((x) => x.exercise || x.id.endsWith('-power'))) expect(nextPattern(s), s.id).toBeNull();
  });

  it('keeps every bar, chord, word, part and length, and has a pattern the trainer knows', () => {
    const grown = SONGS.flatMap((s) => (grownVersion(s) ? [[s, grownVersion(s)!] as const] : []));
    expect(grown.length).toBeGreaterThanOrEqual(30);
    for (const [s, g] of grown) {
      expect(g.bars.length, s.id).toBe(s.bars.length);
      expect(strumPatternOf(g), s.id).toBe(nextPattern(s));
      s.bars.forEach((b, k) => {
        const h = g.bars[k];
        expect([...new Set(h.notes.map((n) => n.strum))], `${s.id} bar ${k + 1}`).toEqual([...new Set(b.notes.map((n) => n.strum))]);
        expect([h.words, h.part, h.chord]).toEqual([b.words, b.part, b.chord]);
        expect(noteTimes(h.notes).total * g.noteDur, `${s.id} bar ${k + 1}`).toBeCloseTo(noteTimes(b.notes).total * s.noteDur, 6);
      });
      // two strums are never closer than a take can tell apart
      expect(Math.min(...g.bars.flatMap((b) => b.notes.map((n) => (n.len ?? 1) * g.noteDur))), s.id).toBeGreaterThan(0.17);
      // the tune lies over it as over the song
      const a = tuneOf(s)?.melody;
      const b = tuneOf(g)?.melody;
      expect(b?.length, s.id).toBe(a?.length);
      if (a?.length) expect(b![a.length - 1].u * g.noteDur, s.id).toBeCloseTo(a[a.length - 1].u * s.noteDur, 6);
    }
  });

  it('changes the chord of a bar that two share at the same moment, and leaves a short bar short', () => {
    const strum = (c: string, len = 2) => ({ s: 0, f: 0, strum: c, len });
    const s: Song = { id: 'my-two', title: 'Two', noteDur: 0.3, beat: 2, bars: [{ chord: 'G', notes: [strum('G'), strum('G'), strum('D'), strum('D')] }, { chord: 'C', notes: [strum('C'), strum('C'), strum('C'), strum('C')] }, { chord: 'G', notes: [strum('G'), strum('G')] }] };
    const g = grownVersion(s)!;
    const { at: times } = noteTimes(g.bars[0].notes);
    expect(times[g.bars[0].notes.findIndex((n) => n.strum === 'D')]).toBe(4);
    expect(noteTimes(g.bars[2].notes).total).toBe(4);
  });

  it('is found by its id, is in no list, and measures the chords of the song', () => {
    const g = findSong('tom-dooley~strum');
    expect([g.id, g.of]).toEqual(['tom-dooley~strum', 'tom-dooley']);
    expect(g.title).toBe('Tom Dooley · with upstrokes');
    setLang('de');
    expect(g.title).toBe('Tom Dooley · mit Aufschlägen');
    expect(allSongs().filter((s) => s.id !== baseId(s.id))).toEqual([]);
    expect(barKey(g, 0)).toBe(barKey(song('tom-dooley'), 0));
    expect(songSkills('guitar', g.id)).toEqual(songSkills('guitar', 'tom-dooley'));
    // no next pattern: the song itself
    expect(findSong('scarborough-fair~strum').id).toBe('scarborough-fair');
    expect(findSong('not-there~strum').id).toBe(SONGS[0].id);
  });
});

describe('the records of the song stay as they are', () => {
  it('nothing played in the next pattern writes to its lines; a whole run counts as the song played whole', () => {
    const m = songMaterial(song('amazing-grace-chords'));
    const g = songMaterial(findSong(grownId('amazing-grace-chords')));
    // three-four with upstrokes has fewer bars in a line, so its lines are others
    expect(g.lines.length).not.toBe(m.lines.length);
    playedLine(m, 0, true, 100, NOW);
    clickedLine(m, 0, true, 70, NOW, 85);
    store.reviews['guitar:amazing-grace-chords'] = { since: NOW, step: 0, due: at(3), at: 0 };
    const before = JSON.stringify(store.lines);
    playedLine(g, 1, true, 100, NOW);
    clickedLine(g, 5, true, 100, NOW);
    const whole = (hits: number, total: number): TakeResult => ({ hits, total, strays: 0, extra: 0, offset: 0, bars: [], cleanBars: [] });
    playedThrough(g, { from: 0, tempo: 85, result: whole(48, 48), wrong: g.lines.map(() => 0) }, NOW);
    playedThrough(g, { from: 0, tempo: 100, result: whole(10, 48), wrong: g.lines.map(() => 1) }, NOW);
    expect(JSON.stringify(store.lines)).toBe(before);
    playedThrough(g, { from: 0, tempo: 100, result: whole(48, 48), wrong: g.lines.map(() => 0) }, NOW);
    const r = store.lines!['guitar:amazing-grace-chords'];
    expect(r.whole).toBe(NOW);
    delete r.whole;
    expect(JSON.stringify(store.lines)).toBe(before);
    expect(Object.keys(store.lines!)).toEqual(['guitar:amazing-grace-chords']);
    expect(lineStates(m)[0].tempo).toBe(85);
  });

  it('the version has the shelf place, the visits and the whole run of its song', () => {
    expect(shelve('guitar', 'tom-dooley~strum', NOW)).toBe(true);
    expect(Object.keys(store.reviews)).toEqual(['guitar:tom-dooley']);
    expect(store.lines!['guitar:tom-dooley'].n).toBe(songLines(song('tom-dooley')).length);
    expect(playedWhole('guitar', 'tom-dooley~strum')).toBe(NOW);
    expect(visitWhole('guitar', 'tom-dooley~strum')).toBe(false);
  });
});

describe('which forms a song has, and when they open', () => {
  it('the songs of the book with words can be sung', () => {
    const sung = SONGS.filter((s) => formsOf(s).includes('sung')).map((s) => s.id);
    for (const id of ['amazing-grace-chords', 'skip-to-my-lou', 'whole-world', 'down-in-the-valley', 'clementine', 'camptown-races', 'sweet-betsy', 'home-on-the-range', 'red-river-valley', 'my-bonnie', 'down-by-the-riverside', 'auld-lang-syne-chords', 'jingle-bells-chords', 'whiskey-in-the-jar', 'wild-rover', 'loch-lomond', 'wayfaring-stranger', 'battle-hymn', 'oh-susanna-chords', 'la-cucaracha-chords', 'drunken-sailor-chords']) expect(sung, id).toContain(id);
    expect(formsOf(song('tom-dooley'))).toEqual(['strum', 'memory']);
    expect(formsOf(song('drunken-sailor-chords'))).toEqual(['memory', 'sung']);
    expect(formsOf(song('ode-guitar'))).toEqual(['memory']);
    for (const s of SONGS.filter((x) => x.exercise)) expect(formsOf(s), s.id).toEqual([]);
    for (const s of SONGS.filter((x) => x.id.endsWith('-power'))) expect(formsOf(s), s.id).toEqual(s.exercise ? [] : ['memory']);
  });

  it('a visit that held opens the next one, one at a time, and says so', () => {
    kept('skip-to-my-lou');
    expect(reviewed('guitar', 'skip-to-my-lou', true, NOW)).toContain('Still there, from cold. It comes back in 10 days. One of the next evenings it gets upstrokes.');
    expect(forms('skip-to-my-lou')).toEqual({ strum: { opened: NOW } });
    expect(reviewed('guitar', 'skip-to-my-lou', true, at(10))).not.toContain('evenings');
    expect(Object.keys(forms('skip-to-my-lou'))).toEqual(['strum']);
    formHeld('skip-to-my-lou~strum', { tempo: 100, stage: 0 }, at(11));
    expect(reviewed('guitar', 'skip-to-my-lou~strum', true, at(20))).toContain('from memory');
    formHeld('skip-to-my-lou~strum', { tempo: 90, stage: 3 }, at(21));
    expect(reviewed('guitar', 'skip-to-my-lou~strum', true, at(50))).toContain('you sing along');
    expect(formSung('skip-to-my-lou', at(51))).toBe(true);
    expect(formViews('skip-to-my-lou').map((v) => v.state)).toEqual(['reached', 'reached', 'reached']);
    expect(formNews(song('go-tell-it'), 'strum')).toContain('new strumming pattern');
  });

  it('none opens when it slipped, on the visit after that, before the song was played whole, or on another instrument', () => {
    kept('tom-dooley');
    reviewed('guitar', 'tom-dooley', false, NOW);
    expect(store.reviews['guitar:tom-dooley'].forms).toBeUndefined();
    // the visit after it is played with the click, slower: back in the hands, not from cold
    reviewed('guitar', 'tom-dooley', true, at(1));
    expect(store.reviews['guitar:tom-dooley'].forms).toBeUndefined();
    reviewed('guitar', 'tom-dooley', true, at(4));
    expect(Object.keys(forms('tom-dooley'))).toEqual(['strum']);
    store.reviews['guitar:go-tell-it'] = { since: NOW, step: 1, due: NOW, at: 0 };
    reviewed('guitar', 'go-tell-it', true, NOW);
    expect(store.reviews['guitar:go-tell-it'].forms).toBeUndefined();
    for (const inst of ['piano', 'voice'] as const) {
      const id = inst === 'piano' ? 'piano-ode' : 'amazing-grace~voice';
      reviewed(inst, id, true, NOW);
      expect(store.reviews[`${inst}:${id}`].forms, inst).toBeUndefined();
    }
  });

  it('left out, the next one opens at once; taken up again it has what it had got to; reached stays reached', () => {
    kept('skip-to-my-lou');
    reviewed('guitar', 'skip-to-my-lou', true, NOW);
    formHeld('skip-to-my-lou~strum', { tempo: 80, stage: 0 }, NOW);
    expect(skipForm('skip-to-my-lou', 'strum', NOW)).toBe('memory');
    expect(formViews('skip-to-my-lou').map((v) => v.state)).toEqual(['skipped', 'open', 'later']);
    takeUp('skip-to-my-lou', 'strum', at(1));
    expect(formViews('skip-to-my-lou')[0]).toMatchObject({ state: 'open', at: 80 });
    formHeld('skip-to-my-lou~strum', { tempo: 100, stage: 0 }, at(2));
    skipForm('skip-to-my-lou', 'strum', at(3));
    reviewed('guitar', 'skip-to-my-lou~strum', false, at(4));
    formHeld('skip-to-my-lou~strum', { tempo: 60, stage: 0 }, at(5));
    expect(forms('skip-to-my-lou').strum).toMatchObject({ reached: at(2), at: 100 });
    expect(formViews('skip-to-my-lou')[0].state).toBe('reached');
  });
});

describe('what reaches a form', () => {
  it('the pattern at full speed, the dark at 90%, and nothing for a song that is not on the shelf', () => {
    kept('tom-dooley');
    expect(formHeld('tom-dooley~strum', { tempo: 95, stage: 0 }, NOW)).toEqual([]);
    expect(formViews('tom-dooley')[0]).toMatchObject({ state: 'open', at: 95 });
    expect(playedId('tom-dooley')).toBe('tom-dooley');
    expect(formHeld('tom-dooley~strum', { tempo: 100, stage: 0 }, NOW)).toEqual(['strum']);
    expect(formHeld('tom-dooley~strum', { tempo: 100, stage: 0 }, at(1))).toEqual([]);
    expect([playedId('tom-dooley'), playedTitle('tom-dooley')]).toEqual(['tom-dooley~strum', 'Tom Dooley, with upstrokes']);
    expect(formHeld('tom-dooley', { tempo: 85, stage: 3 }, NOW)).toEqual([]);
    // two layers dark in Dares do not take a form up by themselves
    formHeld('tom-dooley', { tempo: 90, stage: 2 }, NOW);
    expect(Object.keys(forms('tom-dooley'))).toEqual(['strum']);
    expect(formHeld('tom-dooley', { tempo: 90, stage: 3 }, NOW)).toEqual(['memory']);
    expect(formHeld('go-tell-it~strum', { tempo: 100, stage: 0 }, NOW)).toEqual([]);
    expect(Object.keys(store.reviews)).toEqual(['guitar:tom-dooley']);
  });

  it('a round that holds goes a step on, one that breaks is played again, then a step back; an evening ends', () => {
    kept('tom-dooley');
    let c = startClimb('tom-dooley', 'strum');
    expect([c.tempo, c.stage]).toEqual([60, 0]);
    const tempos: number[] = [];
    while (!c.over) {
      tempos.push(c.tempo);
      c = afterClimb(c, true, 38);
    }
    expect([tempos, c.over, c.at]).toEqual([[60, 70, 80, 90, 100], 'held', 100]);
    c = startClimb('tom-dooley', 'strum');
    c = afterClimb(c, true, 38);
    c = afterClimb(c, false, 38);
    expect([c.tempo, c.over]).toEqual([70, undefined]);
    c = afterClimb(c, false, 38);
    expect([c.tempo, c.over]).toEqual([60, undefined]);
    expect(afterClimb(c, false, 38).over).toBe('fails');
    // a long song, and the five-minute session: fewer rounds
    let l = startClimb('tom-dooley', 'memory');
    l = afterClimb(afterClimb(l, true, 140), false, 140);
    expect([l.over, l.stage]).toEqual(['enough', 2]);
    let s = startClimb('tom-dooley', 'strum', true);
    for (let i = 0; i < 3; i++) s = afterClimb(s, true, 30);
    expect([s.over, s.rounds]).toEqual(['enough', 3]);
    // the next evening goes on where this one stopped
    formHeld('tom-dooley~strum', { tempo: 80, stage: 0 }, NOW);
    expect(startClimb('tom-dooley', 'strum').tempo).toBe(90);
    // the first tempo follows the pattern alone
    expect([firstTempo(60, 100), firstTempo(80, 100), firstTempo(120, 100)]).toEqual([60, 80, 90]);
    store.skills.record(strumKey('folk'), 110, NOW);
    store.reviews['guitar:tom-dooley'].forms = {};
    expect(startClimb('tom-dooley', 'strum').tempo).toBeGreaterThan(60);
  });
});

describe('whose turn it is', () => {
  const open = (id: string, opened: number, due = 9): void => {
    kept(id, due);
    store.reviews[`guitar:${id}`].forms = { strum: { opened } };
  };
  const turn = (d: number, done = false, visit?: string): string | null => growing(at(d), { done, visit })?.id ?? null;

  it('two songs take turns, the third waits, and the same evening keeps its song', () => {
    open('tom-dooley', at(-3), 30);
    open('skip-to-my-lou', at(-2), 30);
    open('clementine', at(-1), 30);
    const had: (string | null)[] = [];
    for (let d = 0; d < 4; d++) {
      const id = turn(d)!;
      had.push(id);
      practised(id, 'strum', at(d));
      expect(turn(d)).toBe(id);
      expect(turn(d, true)).not.toBe(id);
    }
    expect(had).toEqual(['tom-dooley', 'skip-to-my-lou', 'tom-dooley', 'skip-to-my-lou']);
  });

  it('never the song of tonight\'s visit, one whose visit is near, or one that slipped', () => {
    open('tom-dooley', at(-3));
    expect(turn(0)).toBe('tom-dooley');
    expect(turn(0, false, 'tom-dooley')).toBeNull();
    expect(turn(8)).toBeNull();
    store.reviews['guitar:tom-dooley'].relearn = true;
    expect(turn(0)).toBeNull();
    store.reviews['guitar:tom-dooley'].relearn = false;
    store.reviews['guitar:tom-dooley'].last = at(0);
    expect(turn(0)).toBeNull();
    expect(turn(1)).toBe('tom-dooley');
  });

  it('a form that does not get there rests after eight evenings, and a visit that holds wakes it', () => {
    open('tom-dooley', at(-3), 60);
    for (let d = 0; d < REST_AFTER; d++) practised('tom-dooley', 'strum', at(2 * d));
    expect(turn(20)).toBeNull();
    openNext(store.reviews['guitar:tom-dooley'], 'tom-dooley', at(20));
    expect(turn(21)).toBe('tom-dooley');
  });
});

describe('what is saved', () => {
  it('the forms are in the backup and come back; a save without them loads, a broken entry costs the forms and not the visit', () => {
    kept('tom-dooley');
    takeUp('tom-dooley', 'strum', NOW);
    formHeld('tom-dooley~strum', { tempo: 80, stage: 0 }, NOW);
    const was = structuredClone(forms('tom-dooley'));
    expect(was).toMatchObject({ strum: { opened: NOW, at: 80 } });
    const text = store.backup();
    /** the backup with the forms of the song replaced */
    const withForms = (f: unknown): string => {
      const raw = JSON.parse(text);
      if (f === undefined) delete raw.reviews['guitar:tom-dooley'].forms;
      else raw.reviews['guitar:tom-dooley'].forms = f;
      return JSON.stringify(raw);
    };
    store.reviews = {};
    expect(store.restore(text)).toBe(true);
    expect(forms('tom-dooley')).toEqual(was);
    const due = store.reviews['guitar:tom-dooley'].due;
    for (const f of [undefined, 'x', 7]) {
      expect(store.restore(withForms(f))).toBe(true);
      expect(store.reviews['guitar:tom-dooley'], String(f)).toMatchObject({ due });
      expect(store.reviews['guitar:tom-dooley'].forms, String(f)).toBeUndefined();
    }
    // one broken form costs that form only
    expect(store.restore(withForms({ strum: was.strum, memory: { opened: 'soon' } }))).toBe(true);
    expect(forms('tom-dooley')).toEqual(was);
  });
});

describe('in the session', () => {
  const ring = (): void => ['Em', 'Am', 'E', 'A', 'A7', 'D', 'C', 'G', 'Dm'].forEach((c) => store.skills.record('chord:' + c, 20, NOW - DAY_MS));
  const week = (id = 'skip-to-my-lou'): void => {
    store.weeks.guitar = { id, start: dayOf(NOW) - 1 };
    store.current.guitar = id;
  };
  const opened = (f: FormId = 'strum'): void => {
    kept('tom-dooley', 9);
    store.reviews['guitar:tom-dooley'].forms = { ...(f === 'memory' ? { strum: { opened: at(-5), reached: at(-4), at: 100 } } : {}), [f]: { opened: at(-1) } };
  };

  it('is a focus among the others: after a new chord, before the drill, and never two evenings running', () => {
    ring();
    week();
    store.skills.record(strumKey('beat'), 80, NOW);
    opened();
    const focus = (now = NOW) => focusStep(findSong('skip-to-my-lou'), arcOf('guitar', 'skip-to-my-lou', now)!, now);
    expect([focus().variant, focus().params, focus().title]).toEqual(['grow', ['tom-dooley', 'strum'], 'Tom Dooley grows: with upstrokes']);
    setLang('de');
    expect(focus().title).toBe('Tom Dooley wächst: mit Aufschlägen');
    setLang('en');
    store.progress[`focus:${dayOf(NOW) - 1}`] = 3;
    expect(focus().variant).not.toBe('grow');
    delete store.progress[`focus:${dayOf(NOW) - 1}`];
    delete store.skills.data['chord:A7'];
    expect(focus().variant).toBe('chord');
  });

  it('is not the song that is visited tonight', () => {
    ring();
    week();
    store.skills.record(strumKey('beat'), 80, NOW);
    opened();
    store.reviews['guitar:tom-dooley'].due = at(-9);
    const plan = weekPlan(NOW);
    expect(plan[0].params.slice(0, 2)).toEqual(['visit', 'tom-dooley']);
    expect(plan[1].variant).not.toBe('grow');
  });

  it('a visit names the form it is played in', () => {
    ring();
    week();
    opened('memory');
    store.reviews['guitar:tom-dooley'].due = NOW;
    expect(weekPlan(NOW)[0].title).toBe('Warm up: Tom Dooley, with upstrokes, from cold');
  });

  it('warms up the five-minute session every second evening', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    try {
      ring();
      week();
      opened();
      expect(shortPlan().map((s) => s.variant ?? s.kind)).toEqual(['grow', 'new']);
      store.progress[`focus:${dayOf(NOW) - 2}`] = 3;
      store.sessions = [at(-2)];
      expect(shortPlan()[0].kind).toBe('warm');
      store.sessions = [at(-2), at(-1)];
      expect(shortPlan()[0].variant).toBe('grow');
    } finally {
      vi.useRealTimers();
    }
  });

  it('there is none on the piano, and none while nothing is open', () => {
    kept('tom-dooley', 9);
    expect(growStep(NOW)).toBeNull();
    opened();
    store.settings.instrument = 'piano';
    expect(growStep(NOW)).toBeNull();
  });
});
