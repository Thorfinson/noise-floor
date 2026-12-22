/**
 * The switch "Deutsch / English" for a song that has its words in both languages (music/wordlang.ts): on the song's
 * page over its words, and on the screens where it is sung. A song in one language has none.
 */
import { L } from '../core/i18n';
import { inBothLangs, setWordsLang, wordsLang } from '../music/wordlang';
import { $$ } from '../ui/dom';

export const wordSwitch = (id: string): string =>
  inBothLangs(id)
    ? `<span class="wordsw" role="group" aria-label="${L('Language of the words', 'Sprache des Textes')}">${(['de', 'en'] as const).map((l) => `<button type="button" data-words="${l}" lang="${l}" aria-pressed="${wordsLang(id) === l}">${l === 'de' ? 'Deutsch' : 'English'}</button>`).join('')}</span>`
    : '';

/** `then`: shows the words anew. */
export function bindWordSwitch(root: HTMLElement, id: string, then: () => void): void {
  const all = $$<HTMLButtonElement>('[data-words]', root);
  all.forEach(
    (b) =>
      (b.onclick = (e) => {
        // after a click Space is the screen's again, not this button's
        if (e.detail) b.blur();
        setWordsLang(id, b.dataset.words === 'de' ? 'de' : 'en');
        all.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        then();
      }),
  );
}
