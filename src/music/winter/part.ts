/**
 * How the winter and Christmas songs are written down: one file for the German ones, one for the English ones.
 *
 * A song may have its words in German and in English, in one file or one language in each. Then both have the same
 * parts in the same order, bar for bar, and as many syllables as the tune has notes: the app shows the ones of its own
 * language, with a switch for the other (music/wordlang.ts), and nothing else of the song changes with it. A song whose
 * words stood in lyrics.ts or songwords.ts before is written here in both, not only in the new one.
 */
import type { Song } from '../content';

export type Lang = 'en' | 'de';

export interface WinterPart {
  /** songs of chords and tunes for the guitar, as in songbook.ts: strummed(...), picked(...), tune(...) */
  songs: Song[];
  /** tunes for the piano (and, where a voice can sing them, for the voice), as in pianobook.ts: [id, title, by, clicks a minute, note units per click, notes] */
  keys: [string, string, string, number, number, string][];
  /** the syllables under the notes of a tune, by the id of the song to sing (`<piece>~voice`), one string per phrase, as in lyrics.ts; in one language or in both */
  sung: Record<string, Partial<Record<Lang, string[]>>>;
  /** which of these lies over the bars of which song of chords, as SING_ALONG in lyrics.ts; `ends: 4` where the tune ends on the third of the last chord */
  over: Record<string, { voice: string; at?: number; repeat?: boolean; lead?: number; ends?: number }>;
  /** songs of chords without sung syllables: the piece of the piano book that has their tune, as FROM_KEYS in tunes.ts */
  tunes: Record<string, { piece: string; times?: number }>;
  /** the verses of a song of chords, bar by bar, as in songwords.ts; in one language or in both: then with the same parts in the same order */
  words: Record<string, Partial<Record<Lang, string>>>;
  /** what a song with words in both languages is called in the other one, by its bare name (`silent-night`): shown beside its author in the lists, and found by the search */
  names: Record<string, Partial<Record<Lang, string>>>;
  /** songs above all for children: offered last */
  children: string[];
}
