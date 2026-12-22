/**
 * Which language a song's words are shown in. Most songs have their words in the one language they are sung in, and
 * for those nothing here matters. A winter song can have them in German and in English (winter/): it shows the ones of
 * the language the app speaks, or the ones the player asked for with the switch "Deutsch / English", which is kept
 * for each song. One answer holds for every version of a song: its chords, its tune, the song to sing.
 */
import { lang, type Lang } from '../core/i18n';
import { store } from '../core/store';
import { family } from './titles';
import { WINTER_OVER, WINTER_SUNG, WINTER_WORDS } from './winter';

const bare = (id: string): string => id.replace(/~.*$/, '');

/** The language to show a song's words in, where they are there in it. */
export const wordsLang = (id: string): Lang => store.settings.wordsIn[family(id)] ?? lang();

/** What there is of a song in the language it is shown in; the other language's where it has only that. */
export const inItsLang = <T>(id: string, by: Partial<Record<Lang, T>> | undefined): T | undefined => by?.[wordsLang(id)] ?? by?.en ?? by?.de;

const two = (by: Partial<Record<Lang, unknown>> | undefined): boolean => !!by?.en && !!by?.de;
/** Has a song its words in both languages, over its chords or under its notes? Then there is a switch. */
export const inBothLangs = (id: string): boolean => two(WINTER_WORDS[bare(id)]) || two(WINTER_SUNG[WINTER_OVER[bare(id)]?.voice ?? `${bare(id)}~voice`]);

/** The language it is shown in is there for the verses over the bars only, not for the syllables under the notes. */
export const inVersesOnly = (id: string): boolean => {
  const sung = WINTER_SUNG[WINTER_OVER[bare(id)]?.voice ?? ''];
  return !!sung && !sung[wordsLang(id)] && !!WINTER_WORDS[bare(id)]?.[wordsLang(id)];
};

/** The player asks for a song's words in a language; kept for this song. */
export function setWordsLang(id: string, l: Lang): void {
  // replaced as a whole: the defaults share the empty one
  store.settings.wordsIn = { ...store.settings.wordsIn, [family(id)]: l };
  store.save();
}
