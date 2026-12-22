/**
 * What a song is called in the language the app is shown in: "O Tannenbaum (chords)" is "O Tannenbaum (Akkorde)" in
 * German, and a winter song that has a German name of its own goes by that: "Stille Nacht, heilige Nacht". The titles
 * are written once, where the song is; `titled` makes them follow the language.
 */
import { lang, L } from '../core/i18n';
import { WINTER_NAMES, WINTER_OVER, WINTER_TUNES } from './winter';

const bare = (id: string): string => id.replace(/~.*$/, '');
/** The name all versions of a song share: silent-night for silent-night-chords, silent-night~keys and silent-night~voice. */
export const family = (id: string): string => bare(WINTER_OVER[bare(id)]?.voice ?? WINTER_TUNES[bare(id)]?.piece ?? id).replace(/-(chords|guitar|picked)$/, '');

const ENDS: Record<string, string> = { chords: 'Akkorde', tune: 'Melodie', melody: 'Melodie', picked: 'gezupft' };
const END = / \((chords|tune|melody|picked)\)$/;

/** A title as the language shown has it. */
export function titleIn(id: string, title: string): string {
  if (lang() !== 'de') return title;
  const end = END.exec(title)?.[1];
  const name = WINTER_NAMES[family(id)]?.de ?? title.replace(END, '');
  return end ? `${name} (${ENDS[end]})` : name;
}

/** The name alone, without "(chords)" after it, for a version that says something else there. */
export const nameIn = (id: string, title: string): string => titleIn(id, title.replace(END, ''));

/** The titles as they are written, for the name in the other language and for the search. */
const WRITTEN = new Map<string, string>();

/** The same song, its title following the language; one that does so already (an exercise, a version for power chords) is left as it is. */
export function titled<T extends { id: string; title: string }>(song: T): T {
  if (Object.getOwnPropertyDescriptor(song, 'title')?.get) return song;
  const title = song.title;
  if (!WRITTEN.has(family(song.id))) WRITTEN.set(family(song.id), title.replace(END, ''));
  return Object.defineProperty(song, 'title', { get: () => titleIn(song.id, title), enumerable: true, configurable: true });
}

/** What a song with words in both languages is called in the one its title is not shown in: "in German: Stille Nacht, heilige Nacht"; empty for the others. */
export function otherName(id: string): string {
  const by = WINTER_NAMES[family(id)];
  if (!by) return '';
  if (by.de) return L(`in German: ${by.de}`, `auf Englisch: ${WRITTEN.get(family(id)) ?? ''}`);
  return L(`in English: ${by.en}`, `auf Englisch: ${by.en}`);
}
