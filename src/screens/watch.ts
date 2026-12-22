/**
 * Technique to watch: every moving picture of the instrument on one page, in groups, each with its name and one
 * sentence. One tap plays it on the sheet (ui/handsheet.ts); nothing moves before that. At the top stands the line
 * the player is at in his own song, because that is what most visits are for.
 *
 * What there is, and what it is called, is the list's (ui/handlist.ts); how the small pictures come onto the page,
 * handstill's. Opened from Learn as a page of its own, or in the toolbox over any other page.
 */
import { L } from '../core/i18n';
import { store } from '../core/store';
import { nextOn } from '../music/lines';
import { partsOfMaterial } from '../music/week';
import { $, $$, esc, icon, keys, type Screen } from '../ui/dom';
import { handGroups, lineName, linesToShow, ownSongs, type HandEntry } from '../ui/handlist';
import { lineView, openHand, type HandView } from '../ui/handsheet';
import { paintStills, stillCanvas } from '../ui/handstill';

/** A picture to be tapped: used by the Learn page as well. tint: the colour it is painted on, by the group's number. */
export const handTile = (e: HandEntry, tint: number): string =>
  `<button type="button" class="wt-tile" data-watch="${esc(e.id)}"><span class="wt-pic">${stillCanvas(esc(e.id), tint)}<i class="wt-go" aria-hidden="true">${icon('play')}</i></span><span class="wt-say"><b>${esc(e.name)}</b> <small>${esc(e.say)}</small></span></button>`;

/** Opens an entry on the sheet. back: where closing leads. */
export const openEntry = (e: HandEntry, back: string, at = 0): (() => void) => openHand(e.views, { title: e.name, at, go: e.go, back });

export const watchPage: Screen = (root) => {
  const inst = store.settings.instrument;
  if (inst === 'voice') {
    root.innerHTML = `<div class="page bare watchpage"><section class="paper"><p class="kick">${L('Learn · voice', 'Lernen · Stimme')}</p><h1>${L('Technique to watch', 'Technik zum Anschauen')}</h1>
      <p class="lede">${L('These are pictures of hands, for the guitar and the piano. What the voice does cannot be seen; the pages of the handbook describe it, and the app lets you hear it.', 'Das sind Bilder von Händen, für Gitarre und Klavier. Was die Stimme tut, kann man nicht sehen; die Seiten im Handbuch beschreiben es, und die App lässt es dich hören.')}</p>
      <div class="row"><a class="btn primary" href="#/basics">${L('To the handbook', 'Zum Handbuch')}</a></div></section></div>`;
    return () => undefined;
  }
  const piano = inst === 'piano';
  const groups = handGroups(inst);
  const entries = new Map(groups.flatMap((g) => g.entries).map((e) => [e.id, e]));

  // the line the player is at, with the other lines of the song beside it
  const song = ownSongs(inst, 1)[0];
  const next = nextOn(song, partsOfMaterial(song));
  const line = 'line' in next ? next.line : 0;
  const lines = linesToShow(song, line);
  const lead: HandEntry = {
    id: 'lead',
    name: song.title,
    say: '',
    views: lines.map((i): HandView => lineView(song, i, { name: lineName(song, i) })),
    go: { label: L('Practise it', 'Üben'), href: `#/${piano ? 'piano' : 'song'}/${song.id}` },
  };

  root.innerHTML = `<div class="page bare watchpage">
    <section class="paper wt-lead">
      <div>
        <p class="kick">${piano ? L('Learn · piano', 'Lernen · Klavier') : L('Learn · guitar', 'Lernen · Gitarre')}</p>
        <h1>${L('Technique to watch', 'Technik zum Anschauen')}</h1>
        <p class="lede">${piano ? L('See the hand do it, as slowly as you like: which finger takes which key, and how the hand gets there.', 'Sieh der Hand zu, so langsam du willst: welcher Finger welche Taste nimmt, und wie die Hand dorthin kommt.') : L('See the hand do it, as slowly as you like: which finger goes where, and how it gets there.', 'Sieh der Hand zu, so langsam du willst: welcher Finger wohin kommt, und wie er dorthin kommt.')}</p>
        <div class="row"><button type="button" class="btn primary" id="wtlead">${icon('play')}<span>${esc(L(`Watch ${lineName(song, line).toLowerCase()} of ${song.title}`, `${song.title}, ${lineName(song, line)} ansehen`))}</span> <kbd>${L('Space', 'Leertaste')}</kbd></button></div>
      </div>
      <button type="button" class="wt-big" id="wtbig" tabindex="-1" aria-hidden="true">${stillCanvas('lead', 4)}<i class="wt-go">${icon('play')}</i></button>
      <nav class="wt-jump" aria-label="${L('Groups', 'Gruppen')}">${groups.map((g) => `<button type="button" data-to="${g.id}">${esc(g.title)}</button>`).join('')}</nav>
    </section>
    ${groups
      .map(
        (g, i) => `<section class="paper wt-group" id="wt-${g.id}" aria-labelledby="wth-${g.id}" tabindex="-1">
      <header><h2 id="wth-${g.id}">${esc(g.title)}</h2><p>${esc(g.about)}</p></header>
      <div class="wt-grid">${g.entries.map((e) => handTile(e, i)).join('')}</div>
    </section>`,
      )
      .join('')}
  </div>`;

  let shut = (): void => undefined;
  const back = L('Back', 'Zurück');
  const watchLead = (): void => {
    shut = openEntry(lead, back, lines.indexOf(line));
  };
  $('#wtlead', root).onclick = (e) => {
    if (e.detail) (e.currentTarget as HTMLElement).blur();
    watchLead();
  };
  $('#wtbig', root).onclick = watchLead;
  const tiles = $$<HTMLButtonElement>('.wt-tile', root);
  tiles.forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.detail) b.blur();
        shut = openEntry(entries.get(b.dataset.watch!)!, back);
      }),
  );
  $$<HTMLButtonElement>('[data-to]', root).forEach(
    (b) =>
      (b.onclick = () => {
        const to = $(`#wt-${b.dataset.to}`, root);
        to.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        // the next Tab goes on from there
        to.focus({ preventScroll: true });
      }),
  );
  /** From picture to picture with the arrow keys, once one of them has the focus; before that they scroll the page. */
  function step(by: number, row = false): void {
    const i = tiles.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const here = tiles[i].getBoundingClientRect();
    // up and down: the picture nearest below or above, also over the edge of a group
    const to = !row
      ? tiles[i + by]
      : tiles
          .map((t) => ({ t, r: t.getBoundingClientRect() }))
          .filter(({ r }) => (r.top - here.top) * by > 8)
          .sort((a, b) => Math.abs(a.r.top - here.top) - Math.abs(b.r.top - here.top) || Math.abs(a.r.left - here.left) - Math.abs(b.r.left - here.left))[0]?.t;
    to?.focus({ preventScroll: true });
    to?.scrollIntoView({ block: 'nearest' });
  }
  const onArrow = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || !(document.activeElement as Element | null)?.classList.contains('wt-tile')) return;
    const go: Record<string, [number, boolean]> = { ArrowRight: [1, false], ArrowLeft: [-1, false], ArrowDown: [1, true], ArrowUp: [-1, true] };
    const to = go[e.key];
    if (!to) return;
    e.preventDefault();
    step(...to);
  };
  addEventListener('keydown', onArrow);
  const stopKeys = keys({ ' ': watchLead });
  const stopStills = paintStills(root, (id) => (id === 'lead' ? lead.views[lines.indexOf(line)] : entries.get(id)?.views[0]));
  return () => {
    shut();
    stopStills();
    stopKeys();
    removeEventListener('keydown', onArrow);
  };
};
