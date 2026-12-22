import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { Store, store, type Instrument } from '../src/core/store';
import { setLang, type Lang } from '../src/core/i18n';
import { barSaid } from '../src/music/accompany';
import { playerLevel, roleSaid, songChoices, winterSongs } from '../src/music/choices';
import { allPieces, allSongs, findSong, grownId } from '../src/music/content';
import { currentPiece, currentSong, currentSongToSing, pieceProfile, songProfile } from '../src/music/difficulty';
import { LYRICS, syllables } from '../src/music/lyrics';
import { inSeason, inTimeFirst, isWinter } from '../src/music/season';
import { strummed, withBothWords, withWords } from '../src/music/songwriting';
import { songsToSing, voiceBook, voiceProfile } from '../src/music/voicebook';
import { isGerman, WINTER_IDS, WINTER_KEYS, WINTER_SONGS, WINTER_SUNG, WINTER_WORDS } from '../src/music/winter';
import { otherName } from '../src/music/titles';
import { inBothLangs, setWordsLang, wordsLang } from '../src/music/wordlang';
import { winterShelf } from '../src/screens/winter';
import { wordSwitch } from '../src/screens/wordswitch';

const at = (y: number, m: number, d: number, h = 18): number => new Date(y, m - 1, d, h).getTime();
const DECEMBER = at(2026, 12, 10);
const SUMMER = at(2027, 6, 10);
const ALL: Instrument[] = ['guitar', 'piano', 'voice'];

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: DECEMBER }));
afterEach(() => {
  vi.useRealTimers();
  setLang('en');
  store.settings.wordsIn = {};
  store.reviews = {};
  store.skills.data = {};
  store.current = {};
  store.weeks = {};
  store.favs = [];
  store.lines = null;
  store.progress = {};
});

describe('the words of a song in German and in English', () => {
  it('are the ones of the language the app speaks, and the others at the switch, kept for that song', () => {
    const song = findSong('silent-night-chords');
    const said = (): string => song.bars.map((b) => b.words).join(' ');
    const verse = (): string => song.verses!.All[0].join(' ');
    expect(said()).toMatch(/^Silent night! Holy night!/);
    setLang('de');
    expect(said()).toMatch(/^Stille Nacht, heilige Nacht!/);
    expect(verse()).toContain('Hirten erst kundge- macht');
    expect(syllables('silent-night~voice', 1).join(' ')).toMatch(/^Al- les schläft;/);
    setWordsLang('silent-night-chords', 'en');
    expect(said()).toMatch(/^Silent night!/);
    expect(verse()).toContain('Shepherds quake at the sight!');
    // one answer for every version of the song, and for this song alone
    expect(syllables('silent-night~voice', 1).join(' ')).toBe('All is calm, all is bright');
    for (const id of ['silent-night', 'silent-night~keys', 'stille-nacht-picked']) expect(wordsLang(id), id).toBe('en');
    expect(wordsLang('o-tannenbaum-chords')).toBe('de');
    expect(barSaid(song).flat().join(' ')).toContain('all is bright');
  });

  it('change with the language in the next strumming pattern too', () => {
    const grown = (): string | undefined => findSong(grownId('silent-night-chords')).bars[0].words;
    setWordsLang('silent-night-chords', 'de');
    expect(grown()).toBe('Stille');
    setWordsLang('silent-night-chords', 'en');
    expect(grown()).toBe('Silent');
  });

  it('come with its name in the other language, which the lists show and the search finds', () => {
    const two = [...allSongs(), ...voiceBook()].filter((s) => inBothLangs(s.id));
    expect(two.length).toBeGreaterThan(20);
    for (const s of two) expect(otherName(s.id), s.id).toMatch(/^in (German|English): \S/);
    expect(otherName('jingle-bells-chords')).toBe('');
    expect(otherName('o-come-all-ye-faithful~voice')).toBe("in German: Herbei, o ihr Gläub'gen");
  });

  it('have their titles in the language of the app, and no two songs the same', () => {
    const titles = (): string[] => allSongs().map((s) => s.title);
    const english = titles();
    const chords = allSongs().find((s) => s.id === 'silent-night-chords')!;
    expect(chords.title).toBe('Silent Night (chords)');
    setLang('de');
    try {
      expect(chords.title).toBe('Stille Nacht, heilige Nacht (Akkorde)');
      expect(otherName(chords.id)).toBe('auf Englisch: Silent Night');
      for (const s of [...allSongs(), ...allPieces(), ...voiceBook()]) expect(s.title, s.id).not.toMatch(/\((chords|tune|melody|picked|power chords)\)/);
      expect(new Set(titles()).size).toBe(titles().length);
    } finally {
      setLang('en');
    }
    expect(titles()).toEqual(english);
  });

  it('have a switch on the screens, and a song in one language has none', () => {
    expect(inBothLangs('silent-night-chords')).toBe(true);
    expect(inBothLangs('silent-night~voice')).toBe(true);
    expect(wordSwitch('silent-night~voice')).toMatch(/data-words="de"[^>]*aria-pressed="false".*data-words="en"[^>]*aria-pressed="true"/);
    for (const id of ['drunken-sailor-chords', 'amazing-grace~voice', 'habanera~voice']) expect(wordSwitch(id), id).toBe('');
  });

  it('leave the words of a song in one language as they were, whatever the app speaks', () => {
    const one = Object.keys(LYRICS).filter((id) => !WINTER_SUNG[id]);
    const now = (): string => JSON.stringify([one.map((id) => LYRICS[id].map((_, k) => syllables(id, k))), allSongs().filter((s) => !inBothLangs(s.id)).map((s) => [s.bars.map((b) => b.words), s.verses])]);
    const en = now();
    setLang('de');
    expect(now()).toBe(en);
  });

  it('have the same parts in the same order in both languages, or the song does not load', () => {
    const song = strummed('zz', 'Probe', 'Nobody', 90, 'folk', '[Verse] C G [Chorus] G C');
    const en = '[Verse]\na | b |\n[Chorus]\nc | d |\n[Verse]\ne | f |';
    expect(() => withBothWords(song, { en, de: '[Verse]\na | b |\n[Verse]\ne | f |\n[Chorus]\nc | d |' }, () => 'en')).toThrow(/same parts/);
    expect(() => withBothWords(song, { en, de: '[Verse]\na | b |\n[Chorus]\nc | d |' }, () => 'en')).toThrow(/same parts/);
    let l: Lang = 'de';
    const both = withBothWords(song, { en, de: en.replace(/\b[a-f]\b/g, 'x$&') }, () => l);
    expect(both.form).toEqual(withWords(song, en).form);
    expect(both.bars[0].words).toBe('xa');
    l = 'en';
    expect(both.bars[0].words).toBe('a');
  });

  it('are kept with the settings, and nothing else gets in there', () => {
    const read = (wordsIn: unknown): unknown => {
      const kept = new Map([['noise-floor/v1', JSON.stringify({ settings: { wordsIn } })]]);
      return new Store({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as Storage).settings.wordsIn;
    };
    expect(read({ 'silent-night': 'de' })).toEqual({ 'silent-night': 'de' });
    expect(read({ 'silent-night': 'fr', 'jingle-bells': 'en' })).toEqual({ 'jingle-bells': 'en' });
    expect(read(7)).toEqual({});
    expect(read(undefined)).toEqual({});
  });
});

describe('the winter songs in the books', () => {
  it('have a syllable for every note, in each of their languages, for as many phrases as the tune has', () => {
    for (const [id, by] of Object.entries(WINTER_SUNG)) {
      const v = voiceBook().find((x) => x.id === id);
      expect(v, `${id} is no song to sing`).toBeDefined();
      for (const l of ['en', 'de'] as const) {
        if (!by[l]) continue;
        setWordsLang(id, l);
        expect(by[l]!.length, `${id} in ${l}: phrases`).toBe(v!.phrases.length);
        v!.phrases.forEach((ph, k) => expect(syllables(id, k).length, `${id} in ${l}, phrase ${k + 1}`).toBe(ph.length));
      }
    }
  });

  it('have the verses over the chords in every language the tune has its words in', () => {
    for (const [id, by] of Object.entries(WINTER_WORDS)) {
      const song = allSongs().find((s) => s.id === id);
      expect(song, `${id} is no song of chords`).toBeDefined();
      const sung = Object.entries(WINTER_SUNG).find(([v]) => v === `${id.replace(/-chords$/, '')}~voice`)?.[1];
      for (const l of Object.keys(sung ?? {}) as Lang[]) expect(by[l], `${id}: verses in ${l}`).toBeDefined();
    }
  });

  it('are all known as winter songs, in every version, and are all there', () => {
    const ids = new Set([...allSongs(), ...allPieces(), ...voiceBook()].map((x) => x.id));
    for (const s of WINTER_SONGS) expect(isWinter(s.id), s.id).toBe(true);
    for (const [id] of WINTER_KEYS) expect(isWinter(`${id}~voice`) && isWinter(id), id).toBe(true);
    for (const id of WINTER_IDS) expect(ids.has(id), `${id} is in no book`).toBe(true);
    expect(isWinter('silent-night-chords~keys')).toBe(true);
    expect(isWinter('amazing-grace')).toBe(false);
  });
});

describe('the season', () => {
  it('goes from 15 November to 15 January, both days with it', () => {
    for (const [m, d, h, want] of [[11, 14, 23, false], [11, 15, 0, true], [12, 24, 18, true], [1, 1, 0, true], [1, 15, 23, true], [1, 16, 0, false], [7, 1, 12, false]] as [number, number, number, boolean][]) expect(inSeason(at(2027, m, d, h)), `${d}.${m}. ${h}h`).toBe(want);
  });

  it('puts a winter song among those to choose from on every instrument, and only then', () => {
    for (const inst of ALL) {
      const winter = songChoices(inst);
      expect(winter.length, inst).toBe(3);
      expect(winter.filter((c) => c.winter).length, `${inst} in December`).toBeGreaterThanOrEqual(1);
      expect(winter.filter((c) => c.winter).every((c, i) => /winter song/.test(roleSaid(c, i)))).toBe(true);
      expect(songChoices(inst, 3, [], SUMMER).filter((c) => c.winter), `${inst} in June`).toEqual([]);
      // the clock is the same one where none is given
      vi.setSystemTime(SUMMER);
      expect(songChoices(inst)).toEqual(songChoices(inst, 3, [], SUMMER));
      vi.setSystemTime(DECEMBER);
    }
  });

  it('offers one of the level of the player', () => {
    const levels: Record<Instrument, (id: string) => number> = {
      guitar: (id) => songProfile(findSong(id)).level,
      piano: (id) => pieceProfile(allPieces().find((p) => p.id === id)!).level,
      voice: (id) => voiceProfile(songsToSing().find((s) => s.id === id)!).level,
    };
    for (const inst of ALL) {
      const best = songChoices(inst).filter((c) => c.winter).map((c) => levels[inst](c.id));
      expect(Math.min(...best), inst).toBeLessThanOrEqual(playerLevel(inst) + 1);
    }
  });

  it('takes the place of no song that was starred', () => {
    const stars = ['amazing-grace-chords', 'tom-dooley', 'oh-susanna-chords'];
    for (const id of stars) store.toggleFav('guitar', id);
    const before = songChoices('guitar', 3, [], SUMMER).filter((c) => c.star).map((c) => c.id);
    const now = songChoices('guitar').map((c) => c.id);
    expect(before.length).toBeGreaterThan(0);
    for (const id of before) expect(now).toContain(id);
  });

  it('leaves a winter song that was starred where it is, in summer too', () => {
    store.toggleFav('guitar', 'go-tell-it');
    expect(songChoices('guitar', 3, [], SUMMER).map((c) => c.id)).toContain('go-tell-it');
  });

  it('is no time of the year in which a new player starts on a winter song, but in winter', () => {
    vi.setSystemTime(SUMMER);
    expect(isWinter(currentSong().id) || isWinter(currentPiece().id) || isWinter(currentSongToSing().id)).toBe(false);
    const three = [{ id: 'silent-night' }, { id: 'amazing-grace' }, { id: 'jingle-bells' }];
    expect(inTimeFirst(three, SUMMER).map((s) => s.id)).toEqual(['amazing-grace', 'silent-night', 'jingle-bells']);
    expect(inTimeFirst(three, DECEMBER)).toEqual(three);
  });
});

describe('the winter shelf over the songs', () => {
  it('stands there in the season, with a few songs near the player and the way to all of them', () => {
    for (const inst of ALL) {
      const few = winterSongs(inst);
      expect(few.length, inst).toBe(3);
      expect(few.every((c) => isWinter(c.id))).toBe(true);
      expect(new Set(few.map((c) => c.id)).size).toBe(3);
      // songs of both languages, for a player who has begun none yet
      expect(new Set(few.map((c) => isGerman(c.id))).size, `${inst}: ${few.map((c) => c.id)}`).toBe(2);
      const html = winterShelf(inst, 12);
      for (const c of few) expect(html).toContain(`#/${inst === 'voice' ? 'sing' : 'songs'}/${encodeURIComponent(c.id)}`);
      expect(html).toContain('All 12');
      expect(winterShelf(inst, 12, SUMMER)).toBe('');
    }
    expect(winterShelf('guitar', 0)).toBe('');
  });

  it('shows the starred one first', () => {
    store.toggleFav('guitar', 'god-rest-ye');
    expect(winterSongs('guitar')[0].id).toBe('god-rest-ye');
  });
});
