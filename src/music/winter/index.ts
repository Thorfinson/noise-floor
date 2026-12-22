/**
 * The winter and Christmas songs of both languages, put together for the books that take them in. Where the two files
 * speak of the same song, what they say is joined: one can bring its German words and the other its English ones.
 */
import { DE } from './de';
import { EN } from './en';
import type { Lang, WinterPart } from './part';

export type { Lang } from './part';

/** The words of every song by language: those of both files, in one language or in both. */
const words = <K extends 'sung' | 'words'>(of: K): WinterPart[K] => {
  const out: Record<string, Partial<Record<Lang, unknown>>> = {};
  for (const part of [DE, EN]) for (const [id, by] of Object.entries(part[of])) out[id] = { ...out[id], ...by };
  return out as WinterPart[K];
};

export const WINTER_SONGS = [...DE.songs, ...EN.songs];
export const WINTER_KEYS = [...DE.keys, ...EN.keys];
/** the syllables under the notes of a song to sing, by language */
export const WINTER_SUNG = words('sung');
/** the verses of a song of chords, by language */
export const WINTER_WORDS = words('words');
export const WINTER_OVER = { ...DE.over, ...EN.over };
export const WINTER_TUNES = { ...DE.tunes, ...EN.tunes };
export const WINTER_CHILDREN = [...DE.children, ...EN.children];
export const WINTER_NAMES = { ...DE.names, ...EN.names };

const bare = (id: string): string => id.replace(/~.*$/, '');
const GERMAN: ReadonlySet<string> = new Set([...DE.songs.map((s) => s.id), ...DE.keys.map((k) => bare(k[0]))]);
/** Is a winter song, in whatever version, one of the German ones? The others are English, or have no words. */
export const isGerman = (id: string): boolean => GERMAN.has(bare(id));

/** Songs of winter, Christmas and the turn of the year that were in the books before. */
const BEFORE = ['silent-night', 'silent-night-chords', 'jingle-bells', 'jingle-bells-chords', 'good-king-wenceslas', 'deck-the-halls', 'joy-to-the-world', 'god-rest-ye', 'go-tell-it', 'auld-lang-syne', 'auld-lang-syne-chords'];
/** The ids of all winter songs, without the ending of a version; `isWinter` in season.ts asks for one. */
export const WINTER_IDS: ReadonlySet<string> = new Set([...BEFORE, ...WINTER_SONGS.map((s) => s.id), ...WINTER_KEYS.map((k) => k[0])]);
