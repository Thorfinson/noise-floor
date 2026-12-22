import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { setLang } from '../src/core/i18n';
import { store, type Instrument } from '../src/core/store';
import { dayOf, dayStart } from '../src/core/days';
import { FEW_LINES, MANY_LINES, playerLevel, roleSaid, songChoices, standOf, underWay, type Choice } from '../src/music/choices';
import { allPieces, allSongs, findSong, songLines } from '../src/music/content';
import { readiness, songProfile, songsByDifficulty } from '../src/music/difficulty';
import { byLine } from '../src/music/labels';
import { clickedLine, playedLine } from '../src/music/lines';
import { songMaterial } from '../src/music/material';
import { OPEN_CHORDS } from '../src/music/path';
import { KNOWN_FROM, PRIVATE_SONGS, PUBLIC_SONGBOOK, taste } from '../src/music/songbook';
import { strumSlots } from '../src/music/strums';
import { arcOf, beginWeek, chooseWeek, fromTomorrow, needsChoice } from '../src/music/week';
import { currentId, doneToday, plan, resumeAt } from '../src/screens/session';
import { chooseView } from '../src/screens/today';

// on a day in June: what the winter changes about the choice is in winter.test.ts
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 10, 18) }));

afterEach(() => {
  vi.useRealTimers();
  setLang('en');
  store.reviews = {};
  store.skills.data = {};
  store.current = {};
  store.weeks = {};
  store.favs = [];
  store.songs = [];
  store.lines = null;
  store.progress = {};
});

const ring = (ids: string[], best = 25): void => ids.forEach((c) => store.skills.record(`chord:${c}`, best, Date.now()));
const shelve = (inst: Instrument, id: string): void => void (store.reviews[`${inst}:${id}`] = { since: 1, step: 0, due: 9e15, at: 0 });
/** So many public songs of a level, strummed, that are on every computer. */
const ofLevel = (l: number, n: number): string[] =>
  songsByDifficulty().filter((s) => !s.of && !s.exercise && !s.id.endsWith('-power') && taste(s, false) > 0 && songProfile(s).level === l && songProfile(s).kind !== 'melody').slice(0, n).map((s) => s.id);
const lv = (c: Choice): number => songProfile(findSong(c.id)).level;
const kind = (c: Choice): string => songProfile(findSong(c.id)).kind;
/** Does the song ask the strumming hand for upstrokes? */
const ups = (c: Choice): boolean => (strumSlots(findSong(c.id)) ?? '').includes('U');
/** Plays the first lines of a song clean without the clock: work on it has begun. */
const begin = (id: string, lines: number): void => {
  const m = songMaterial(findSong(id));
  for (let k = 0; k < Math.min(lines, m.lines.length); k++) playedLine(m, k, true, 100);
};
const rings = (c: Choice): boolean => songProfile(findSong(c.id)).chords.every((x) => store.skills.level(`chord:${x}`) >= 1);

describe('the three songs to choose from', () => {
  it('are one that fits, one that stretches and one of another kind', () => {
    ring(OPEN_CHORDS);
    const c = songChoices('guitar');
    expect(c.map((x) => x.role)).toEqual(['fits', 'stretch', 'other']);
    expect(rings(c[0]) && lv(c[0]) <= playerLevel('guitar')).toBe(true);
    expect(rings(c[1]) && lv(c[1]) <= 1 && !/new/.test(c[1].why)).toBe(false);
    expect(kind(c[2])).toBe('melody');
    expect(new Set(c.map((x) => x.id)).size).toBe(3);
    // the same page shown again shows the same three
    expect(songChoices('guitar')).toEqual(c);
  });

  it('begin with what asks for least while no chord rings yet', () => {
    const c = songChoices('guitar');
    expect(c[0].role).toBe('begin');
    expect(roleSaid(c[0], 0)).toBe('Easiest from here');
    expect(songProfile(findSong(c[0].id)).chords.length).toBe(2);
    expect(kind(c[0])).toBe('strummed');
  });

  it('get harder with what is on the shelf, never easier, and hard only after two hard songs', () => {
    expect(playerLevel('guitar')).toBe(1);
    ofLevel(1, 3).forEach((id) => shelve('guitar', id));
    expect(playerLevel('guitar')).toBe(1);
    ofLevel(1, 4).forEach((id) => shelve('guitar', id));
    expect(playerLevel('guitar')).toBe(2);
    ofLevel(2, 4).forEach((id) => shelve('guitar', id));
    expect(playerLevel('guitar')).toBe(3);
    ofLevel(3, 9).forEach((id) => shelve('guitar', id));
    expect(playerLevel('guitar')).toBe(3);
    // the basic version and the song as written are one song
    shelve('guitar', 'danny-boy');
    shelve('guitar', 'danny-boy~basic');
    expect(playerLevel('guitar')).toBe(3);
    shelve('guitar', 'shenandoah');
    expect(playerLevel('guitar')).toBe(4);
  });

  it('skip the easy level for whoever changes chords quickly already', () => {
    ring(OPEN_CHORDS);
    for (const [a, b] of [['Em', 'Am'], ['Am', 'C'], ['C', 'G']]) store.skills.record(`pair:${a}>${b}`, 34, Date.now());
    expect(playerLevel('guitar')).toBe(1);
    store.skills.record('pair:G>D', 34, Date.now());
    expect(playerLevel('guitar')).toBe(2);
  });

  it('rise over 30 weeks of taking the first one, now and then the second, and never offer one again that was played', () => {
    ring(OPEN_CHORDS);
    const taken: string[] = [];
    let before = 0;
    for (let w = 1; w <= 30; w++) {
      const c = songChoices('guitar');
      const level = playerLevel('guitar');
      expect(level, `week ${w}`).toBeGreaterThanOrEqual(before);
      before = level;
      if (w === 16) expect(level).toBeGreaterThanOrEqual(3);
      expect(c.length, `week ${w}`).toBe(3);
      if (c[0].role === 'fits') expect(rings(c[0]) && lv(c[0]) <= level && !/pattern/.test(c[0].why), `week ${w}: ${c[0].id}`).toBe(true);
      expect(c.some((x) => taken.includes(x.id)), `week ${w}`).toBe(false);
      const pick = c[w % 4 ? 0 : 1];
      taken.push(pick.id);
      shelve('guitar', pick.id);
      ring(songProfile(findSong(pick.id)).chords);
    }
  });

  it('grow also for whoever only ever takes the first one', () => {
    ring(OPEN_CHORDS);
    const first: { level: number; song: number; role: string }[] = [];
    for (let w = 1; w <= 16; w++) {
      const c = songChoices('guitar')[0];
      first.push({ level: playerLevel('guitar'), song: lv(c), role: c.role });
      shelve('guitar', c.id);
      ring(songProfile(findSong(c.id)).chords);
    }
    // the easy level is left once it is played through, one step at a time: never two steps up running
    // (the public book alone has fewer moderate songs with nothing new in them, so there it takes two weeks longer)
    expect(Math.max(...first.slice(0, PRIVATE_SONGS.length ? 8 : 10).map((x) => x.song))).toBeGreaterThanOrEqual(2);
    expect(first.at(-1)!.level).toBeGreaterThanOrEqual(3);
    expect(first.some((x, i) => i && x.role === 'stretch' && first[i - 1].role === 'stretch')).toBe(false);
    expect(first.every((x) => x.song <= x.level + 1)).toBe(true);
  });

  it('take a starred song in: first when it fits, otherwise in the third place', () => {
    ring(OPEN_CHORDS);
    store.toggleFav('guitar', 'danny-boy');
    let c = songChoices('guitar');
    // four levels up at once would be no help: strummed first
    expect(c[2]).toMatchObject({ id: 'danny-boy~basic', role: 'star', star: true });
    expect(c[0].star).toBe(false);
    store.toggleFav('guitar', 'scarborough-fair');
    c = songChoices('guitar');
    expect(c[0]).toMatchObject({ id: 'scarborough-fair~basic', role: 'fits', star: true });
    expect(roleSaid(c[0], 0)).toBe('Comfortable · your star');
    expect(c[2].id).toBe('danny-boy~basic');
    store.toggleFav('guitar', 'danny-boy');
    store.toggleFav('guitar', 'scarborough-fair');
    expect(songChoices('guitar').some((x) => x.star)).toBe(false);
  });

  it('go on to others until the book is through, and never bring a riff or a children\'s song before that', () => {
    ring(OPEN_CHORDS);
    const seen: string[] = [];
    for (let c = songChoices('guitar'); c.length; c = songChoices('guitar', 3, seen)) {
      expect(c.some((x) => seen.includes(x.id))).toBe(false);
      seen.push(...c.map((x) => x.id));
      expect(seen.length).toBeLessThan(600);
    }
    expect(seen.some((id) => findSong(id).exercise || findSong(id).of || id.endsWith('-power'))).toBe(false);
    const last = seen.findIndex((id) => taste(findSong(id), false) === 3);
    expect(last).toBeGreaterThanOrEqual(seen.length - 6);
  });

  it('show others the next time, also while nothing reaches the shelf', () => {
    ring(OPEN_CHORDS);
    const first = new Set<string>();
    let page: string[] = [];
    for (let w = 0; w < 8; w++) {
      const c = songChoices('guitar');
      const ids = c.map((x) => x.id);
      // neither the song just played nor the same three
      expect(ids).not.toContain(page[0]);
      expect(ids).not.toEqual(page);
      page = ids;
      first.add(c[0].id);
      // begun, a line or two, and left: the shelf stays empty and the level with it
      chooseWeek('guitar', c[0].id);
      begin(c[0].id, 1);
      expect(playerLevel('guitar')).toBe(1);
    }
    expect(first.size).toBeGreaterThanOrEqual(4);
  });

  it('do not stand still for a player who takes up songs again that were begun', () => {
    // no chord rings at first, nothing reaches the shelf, and what is taken was often begun before
    const seen = new Set<string>();
    let last = '';
    for (let w = 0; w < 12; w++) {
      const c = songChoices('guitar');
      const page = c.map((x) => x.id).join();
      expect(page, `week ${w}`).not.toBe(last);
      last = page;
      c.forEach((x) => seen.add(x.id));
      const way = underWay('guitar');
      const pick = way && w % 2 ? way.id : c[0].id;
      chooseWeek('guitar', pick);
      begin(pick, 1);
      ring(songProfile(findSong(pick)).chords.slice(0, 1));
    }
    expect(seen.size).toBeGreaterThanOrEqual(12);
    // a song that was under way and reaches the shelf moves the turn on as well: the two cards beside it are others
    store.weeks = {};
    const before = songChoices('guitar').map((x) => x.id);
    const way = underWay('guitar')!.id;
    chooseWeek('guitar', way);
    shelve('guitar', way);
    expect(songChoices('guitar').map((x) => x.id)).not.toEqual(before);
  });

  it('call a song with a new pattern comfortable never, and offer it first only when nothing else fits', () => {
    // in December: without songs of one's own the easy ones with upstrokes are winter songs
    vi.setSystemTime(new Date(2026, 11, 10, 18));
    ring(OPEN_CHORDS);
    // everything that rings, on level 1, without upstrokes is on the shelf: what is left asks for something new
    songsByDifficulty().filter((s) => !s.of && songProfile(s).level === 1 && songProfile(s).kind !== 'melody' && songProfile(s).chords.every((x) => OPEN_CHORDS.includes(x)) && !(strumSlots(s) ?? '').includes('U')).slice(0, 3).forEach((s) => shelve('guitar', s.id));
    for (const shown of [[], songChoices('guitar').map((x) => x.id)]) {
      const c = songChoices('guitar', 3, shown);
      if (c[0].role === 'fits') expect(ups(c[0])).toBe(false);
    }
    const plain = songsByDifficulty().filter((s) => !s.of && !(strumSlots(s) ?? '').includes('U')).map((s) => s.id);
    const c = songChoices('guitar', 3, plain);
    expect(c[0].role).toBe('begin');
    expect(ups(c[0]) && rings(c[0])).toBe(true);
    expect(c[0].why).toMatch(/pattern/);
    expect(roleSaid(c[0], 0)).toMatch(/^Easiest from here/);
  });

  it('call a song the easiest only when none asks for less', () => {
    /** the new things in a song for a player of level 1 whose shelf has no pattern: chords, upstrokes or picking, levels */
    const asks = (id: string): number => {
      const p = songProfile(findSong(id));
      const slots = strumSlots(findSong(id)) ?? '';
      return readiness(p).fresh.length + (p.kind === 'picked' || slots.includes('U') ? 1 : 0) + p.level - 1;
    };
    const book = songsByDifficulty().filter((s) => !s.of && !s.exercise && !s.id.endsWith('-power') && songProfile(s).kind !== 'melody' && taste(s, false) < 3);
    let begins = 0;
    for (const known of [[], ['D'], ['A7'], ['C'], ['Em'], ['G', 'Am'], ['D', 'E'], ['Dm', 'A'], ['C', 'F'], ['A', 'E', 'G']])
      for (let n = 0; n < 5; n++) {
        store.skills.data = {};
        store.lines = {};
        ring(known);
        // songs begun and left move the turn on
        for (const s of book.slice(-n || book.length)) store.lines[`guitar:${s.id}`] = { n: 1, l: [{}] };
        const c = songChoices('guitar');
        if (c[0].role !== 'begin') continue;
        begins++;
        // a song of many lines is not easy, whatever it asks of the hands
        const least = Math.min(...book.filter((s) => songLines(s).length >= FEW_LINES && songLines(s).length <= MANY_LINES).map((s) => asks(s.id)));
        expect(asks(c[0].id), `${known.join()} ${n}: ${c[0].id}`).toBe(least);
        if (c[1].role === 'begin') expect(asks(c[1].id)).toBe(least);
      }
    expect(begins).toBeGreaterThan(20);
  });

  it('say how long a long song is, and let those of a few evenings go first', () => {
    const long = PUBLIC_SONGBOOK.find((s) => songLines(s).length > MANY_LINES && !s.exercise)!;
    store.toggleFav('guitar', long.id);
    const c = songChoices('guitar').find((x) => findSong(x.id).id.startsWith(long.id))!;
    expect(c.why).toContain(`long: ${songLines(long).length} lines`);
    store.favs = [];
    const lines = songChoices('guitar').map((x) => songLines(findSong(x.id)).length);
    expect(lines.every((n) => n <= MANY_LINES)).toBe(true);
  });

  it('say of a song that was begun how far it is, and name the one that has come furthest', () => {
    ring(OPEN_CHORDS);
    begin('tom-dooley', 2);
    begin('amazing-grace-chords', 3);
    const m = songMaterial(findSong('amazing-grace-chords'));
    expect(standOf('guitar', 'tom-dooley')).toMatchObject({ learned: 2, clicked: 0, held: 0 });
    expect(underWay('guitar')).toEqual({ id: 'amazing-grace-chords', title: findSong('amazing-grace-chords').title, said: `3 of ${m.lines.length} lines` });
    m.lines.forEach((_, k) => clickedLine(m, k, true, 100));
    expect(underWay('guitar')!.said).toBe('every line in time');
    setLang('de');
    expect(underWay('guitar')!.said).toBe('jede Zeile im Takt');
    setLang('en');
    store.toggleFav('guitar', 'tom-dooley');
    expect(songChoices('guitar').find((x) => x.id === 'tom-dooley')!.why).toMatch(/^Begun, 2 of \d+ lines · Easy/);
    // taken up again it goes on where it stands: the whole song
    chooseWeek('guitar', 'amazing-grace-chords');
    expect(arcOf('guitar')!.next.kind).toBe('whole');
    expect(underWay('guitar')!.id).toBe('tom-dooley');
    // on the shelf it is under way no more
    shelve('guitar', 'tom-dooley');
    expect(underWay('guitar')).toBeNull();
  });

  it('say nothing of a song\'s lines once it has another number of them, as the way through it does', () => {
    store.lines = { 'guitar:tom-dooley': { n: 2, l: [{ learned: 1, best: 100 }, { learned: 1, best: 100 }] } };
    expect(standOf('guitar', 'tom-dooley')).toBeNull();
    expect(underWay('guitar')).toBeNull();
  });

  it('do not say the book is through while a song of it is under way', () => {
    begin('tom-dooley', 2);
    for (const s of allSongs()) if (s.id !== 'tom-dooley') shelve('guitar', s.id);
    const page = chooseView('guitar');
    expect(page).toContain('Which song next?');
    expect(page.match(/data-week="[^"]+"/g)).toEqual(['data-week="tom-dooley"']);
    expect(page).toContain('Begun, 2 of 8 lines');
    // and the last one offers itself once, not as the one under way as well
    expect(page).not.toContain('data-goon');
    shelve('guitar', 'tom-dooley');
    expect(chooseView('guitar')).toContain('Every song of the book is on your shelf.');
  });

  it('tell how a star gets a song there only while there is none, the one under way counted', () => {
    expect(chooseView('guitar')).toContain('puts a song here');
    begin('tom-dooley', 2);
    store.toggleFav('guitar', 'tom-dooley');
    expect(chooseView('guitar')).toContain('Under way:');
    expect(chooseView('guitar')).not.toContain('puts a song here');
  });

  it('leave out the song of the week', () => {
    ring(OPEN_CHORDS);
    const id = songChoices('guitar')[0].id;
    store.weeks.guitar = { id, start: 1 };
    expect(songChoices('guitar').some((x) => x.id === id)).toBe(false);
  });

  it('are the piano\'s and the voice\'s too, beginning with the one the app would take', () => {
    for (const inst of ['piano', 'voice'] as const) {
      const c = songChoices(inst);
      expect(c.length).toBe(3);
      expect(c[0].id).toBe(currentId(inst));
      expect(c.map((x) => x.role)).toEqual(['fits', 'stretch', 'other']);
      store.toggleFav(inst, c[1].id);
      expect(songChoices(inst).find((x) => x.id === c[1].id)?.star).toBe(true);
    }
  });

  it('say in both languages what they ask', () => {
    ring(OPEN_CHORDS);
    setLang('de');
    const c = songChoices('guitar');
    expect(roleSaid(c[0], 0)).toBe('Liegt dir');
    expect(c[0].why).toContain('alle Akkorde klingen schon');
    expect(c.map((x) => x.why).join()).not.toMatch(/chord|tune|new/);
    // a pattern named by a noun keeps its capital, one named by its strokes goes on in small letters
    store.toggleFav('guitar', 'when-johnny');
    expect(songChoices('guitar').find((x) => x.id === 'when-johnny')!.why).toContain('neues Muster: Sechsachteltakt');
    store.toggleFav('guitar', 'when-johnny');
    store.toggleFav('guitar', 'whiskey-in-the-jar');
    expect(songChoices('guitar').find((x) => x.id === 'whiskey-in-the-jar')!.why).toContain('neues Muster: ab, ab-auf');
  });
});

describe('when the next song is chosen', () => {
  const now = dayStart(dayOf(Date.now())) + 18 * 3600000;

  it('waits while the session in which the song reached the shelf is still open', () => {
    chooseWeek('guitar', 'tom-dooley', now);
    expect(needsChoice('guitar', now)).toBe(false);
    store.reviews['guitar:tom-dooley'] = { since: now, step: 0, due: 9e15, at: 0 };
    store.progress['session:guitar:day'] = dayOf(now);
    store.progress['session:guitar:step'] = 3;
    expect(needsChoice('guitar', now)).toBe(false);
    // the summary closes the session, and so does the next day
    expect(needsChoice('guitar', now + 86400000)).toBe(true);
    store.progress['session:guitar:step'] = 0;
    expect(needsChoice('guitar', now)).toBe(true);
  });

  it('begins the session anew with another song', () => {
    chooseWeek('guitar', 'tom-dooley', now);
    store.progress['session:guitar:day'] = dayOf(now);
    store.progress['session:guitar:step'] = 2;
    chooseWeek('guitar', 'amazing-grace-chords', now);
    expect(resumeAt('guitar', now)).toBe(0);
    expect(fromTomorrow('guitar', now)).toBe(false);
  });

  it('is for tomorrow on a day that is done, and for today when the player starts it now', () => {
    store.settings.instrument = 'guitar';
    store.progress['session:guitar:done'] = dayOf(now);
    chooseWeek('guitar', 'tom-dooley', now);
    expect(fromTomorrow('guitar', now)).toBe(true);
    expect(needsChoice('guitar', now)).toBe(false);
    expect(arcOf('guitar', undefined, now)!.day).toBe(1);
    expect(plan(now + 86400000).some((st) => st.kind === 'new' && st.params[0] === 'tom-dooley')).toBe(true);
    // the next day it is simply today's
    expect(fromTomorrow('guitar', now + 86400000)).toBe(false);
    beginWeek('guitar', now);
    expect(fromTomorrow('guitar', now)).toBe(false);
    expect(doneToday('guitar', now)).toBe(false);
    // the day of a week that has begun is left alone
    store.progress['session:guitar:done'] = dayOf(now);
    beginWeek('guitar', now);
    expect(doneToday('guitar', now)).toBe(true);
  });
});

describe('a song chosen for tomorrow', () => {
  const now = dayStart(dayOf(Date.now())) + 18 * 3600000;

  it('is so only on a day that is done: a clock that ran ahead does not call an open day done', () => {
    store.weeks.guitar = { id: 'tom-dooley', start: dayOf(now) + 40 };
    expect(fromTomorrow('guitar', now)).toBe(false);
    expect(arcOf('guitar', undefined, now)!.day).toBe(1);
    // a session that begins puts it right
    beginWeek('guitar', now);
    expect(store.weeks.guitar!.start).toBe(dayOf(now));
  });
});

describe('who a song is known from', () => {
  it('names songs of the public book only', () => {
    const ids = new Set([...allSongs(), ...allPieces()].map((s) => s.id));
    for (const id of Object.keys(KNOWN_FROM)) expect(ids.has(id), id).toBe(true);
    expect(taste({ id: 'tom-dooley~keys', by: 'Traditional' }, false)).toBe(1);
    expect(taste({ id: 'my-1', custom: true }, false)).toBe(0);
    expect(taste({ id: 'twinkle~voice' }, true)).toBe(3);
  });

  it('stands behind its author, and no author of the book stays English in German', () => {
    expect(byLine('Traditional', 'whiskey-in-the-jar')).toBe('Traditional · recorded by Thin Lizzy');
    expect(byLine('Traditional', 'korobeiniki-chords')).toBe('Traditional · heard in Tetris');
    expect(byLine('Traditional')).toBe('Traditional');
    setLang('de');
    expect(byLine('Traditional', 'whiskey-in-the-jar~basic')).toBe('Traditionell · bekannt von Thin Lizzy');
    const pieces = allPieces().filter((p) => PUBLIC_SONGBOOK.some((s) => p.id.startsWith(s.id)) || !p.id.includes('~'));
    for (const by of new Set([...PUBLIC_SONGBOOK, ...pieces].map((s) => s.by ?? ''))) expect(byLine(by), by).not.toMatch(/folk song|carol\b|melody|attributed|after |Traditional$/);
  });
});
