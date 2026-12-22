/**
 * Where the moving pictures of the hand are looked at while something is read or learned: as a sheet of paper over
 * the page (openHand: the chords of a song, the chord library, a bar of a lesson), or in the place of a still
 * picture on the page itself (handPlace: the handbook and the introductions).
 *
 * The picture itself, its sentences, its sound and its buttons are the stage's (handstage.ts). This file decides when
 * it is there. It is asked for by a button that says what it shows, and then it plays at once: asking twice for one
 * thing would be one time too many. The drawing code is large and is fetched when it is asked for the first time; until
 * then, and if it cannot be fetched, the still picture that was always there stays.
 *
 *   const close = openHand(chordViews('G', false), { title: 'G', still: chordStill('G', false), onClose: … });
 *   …
 *   close();   // in the screen's clean-up: a sheet does not outlive its page
 *
 * The sheet is the only thing that hears a key while it is open. Escape, Back and its button close it, and the focus
 * goes back to where it was. What the page behind does meanwhile is the page's business: a lesson stands still.
 */
import { L } from '../core/i18n';
import { store } from '../core/store';
import { barreStrings, chordName, CHORDS } from '../music/theory';
import type { Material } from '../music/material';
import { esc, icon } from './dom';
import { chordBox, keyChord, LEARN } from './draw';
import { bodyHand, guitarHand, lineHand, phraseHand, pianoHand, pluckHand } from './handplace';
import { handStage, type Clip, type Stage } from './handstage';

/** One moving picture that can be asked for, by the name its button carries. */
export interface HandView {
  name: string;
  clip: () => Promise<Clip>;
  /** what the sheet is headed with while this one is on it, where that is not the sheet's own title */
  title?: string;
}

/** What there is to see about one chord: how it is built, and for a full or small barre how the index finger lies down. */
export function chordViews(id: string, keys: boolean): HandView[] {
  if (keys) return [{ name: chordName(id, true), clip: async () => (await pianoHand()).keyChordClip(id) }];
  if (!CHORDS[id]) return [];
  const name = CHORDS[id].name;
  const build: HandView = { name: L(`How ${name} is built`, `Wie ${name} entsteht`), clip: async () => (await guitarHand()).chordClip(id) };
  return barreStrings(CHORDS[id]).length > 1 ? [build, { name: L('The barre', 'Das Barré'), clip: async () => (await guitarHand()).barreClip(id) }] : [build];
}
/** The change from one chord to the next on the guitar: slowly in its order, then at once. */
export const changeView = (from: string, to: string): HandView => ({ name: L('The change', 'Der Wechsel'), clip: async () => (await guitarHand()).changeClip(from, to) });

/**
 * The hand plays a line of a song, or a phrase of a piece, at a calm speed. from: the step of the line it begins with.
 * A line that has no picture of its own shows how its first chord is built, so the button never asks in vain.
 */
export function lineView(m: Material, line: number, o: { from?: number; name?: string; title?: string } = {}): HandView {
  const name = o.name ?? (m.piano ? L('This phrase', 'Diese Phrase') : L('This line', 'Diese Zeile'));
  const span = o.from ? { from: o.from } : {};
  return {
    name,
    title: o.title,
    clip: async () => {
      if (m.piano) {
        const h = await phraseHand();
        if (h.hasPhraseClip(m, line)) return h.phraseClip(m, line, span);
      } else {
        const h = await lineHand();
        if (h.hasLineClip(m, line)) return h.lineClip(m, line, span);
      }
      const chord = m.lines[line]?.steps.find((s) => s.chord)?.chord;
      if (!chord) throw new Error('no picture of this line');
      return chordViews(chord, m.piano)[0].clip();
    },
  };
}

/** The other hand of a guitar song: the arm that strums its pattern, or thumb and fingers in the order it is picked in. */
export const strumView = (slots: string): HandView => ({ name: L('The strumming hand', 'Die Schlaghand'), clip: async () => (await bodyHand()).strumClip([...slots]) });
export const pickingView = (order: string): HandView => ({ name: L('The plucking hand', 'Die Zupfhand'), clip: async () => (await pluckHand()).fingersClip(order) });

/** The still picture of a chord, as the app has always shown it. */
export const chordStill = (id: string, keys: boolean): string =>
  keys ? `<svg viewBox="0 0 520 210" role="img" aria-label="${esc(chordName(id, true))}">${keyChord(id, LEARN, { x: 10, y: 10, w: 500, h: 190 }, true)}</svg>` : `<svg viewBox="0 0 240 210" role="img" aria-label="${esc(CHORDS[id]?.name ?? id)}">${CHORDS[id] ? chordBox(CHORDS[id], 40, 30, 150, LEARN, false, undefined, 34) : ''}</svg>`;

/** "Show me G", "Zeig mir G": what the button on a chord says, to the eye or to a screen reader. */
export const showMe = (what: string): string => L(`Show me ${what}`, `Zeig mir ${what}`);

/** The buttons of the views. first: the key that asks for the first one. */
const viewButtons = (views: HandView[], first = ''): string =>
  views.map((v, i) => `<button type="button" class="hh-view" data-view="${i}" aria-pressed="false">${icon('play')}<span>${esc(v.name)}</span>${!i && first ? ` <kbd>${first}</kbd>` : ''}</button>`).join('');

/**
 * Fetches a view and plays it on a stage in host. The stage is made when the first clip is there, so that whatever stands
 * in host until then stays; a view asked for while another is on its way wins over it.
 */
function viewer(host: HTMLElement, o: { onStage(): void; onFail(): void; onEnd?(): void; onPlay?(on: boolean): void; compact?: boolean }) {
  let stage: Stage | null = null;
  let ask = 0;
  let gone = false;
  return {
    async show(v: HandView): Promise<void> {
      const mine = ++ask;
      stage?.stop();
      host.setAttribute('aria-busy', 'true');
      let clip: Clip | null = null;
      try {
        clip = await v.clip();
      } catch {
        // no network, or a build that is gone: the still picture says it too
      }
      if (gone || mine !== ask) return;
      host.removeAttribute('aria-busy');
      if (!clip) return o.onFail();
      o.onStage();
      if (stage) stage.show(clip);
      else stage = handStage(host, clip, { hand: store.settings.hands !== 'dots', compact: o.compact, onEnd: o.onEnd, onPlay: o.onPlay });
      stage.play();
    },
    /** takes the stage away again; another view makes a new one */
    drop(): void {
      ask++;
      host.removeAttribute('aria-busy');
      stage?.destroy();
      stage = null;
    },
    end(): void {
      gone = true;
      stage?.destroy();
      stage = null;
    },
  };
}
const FAILED = (): string => L('The moving picture could not be loaded. The still one stays.', 'Das bewegte Bild ließ sich nicht laden. Das stehende bleibt.');

// ───────────────────────── in the place of a still picture

export interface HandPlace {
  /** the first view, or the next one of several: what the key D asks for */
  show(): void;
  close(): void;
}

/**
 * Puts the buttons of these views under a still picture. A view that is asked for takes the picture's place, and
 * "The drawing" gives it back. onOpen is told, for a page that makes room meanwhile.
 */
export function handPlace(still: Element, views: HandView[], o: { key?: string; onOpen?(open: boolean): void } = {}): HandPlace {
  const host = document.createElement('div');
  host.className = 'hh-host';
  // the page around it may be one live region: here the sentence of the stage is the one thing read out
  host.setAttribute('aria-live', 'off');
  const row = document.createElement('div');
  row.className = 'hh-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', L('Show me', 'Zeig mir'));
  row.innerHTML = `<b>${L('Show me', 'Zeig mir')}</b>${viewButtons(views, o.key)}<button type="button" class="hh-view hh-back" hidden>${L('The drawing', 'Die Zeichnung')}</button><small role="status" hidden></small>`;
  still.after(host, row);
  const back = row.querySelector<HTMLButtonElement>('.hh-back')!;
  const note = row.querySelector<HTMLElement>('small')!;
  let at = -1;
  const open = (on: boolean): void => {
    still.toggleAttribute('data-away', on);
    back.hidden = !on;
    if (!on) at = -1;
    row.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(on && Number((b as HTMLElement).dataset.view) === at)));
    o.onOpen?.(on);
  };
  const view = viewer(host, {
    onStage: () => {
      note.hidden = true;
      const first = !still.hasAttribute('data-away');
      open(true);
      // on a page that scrolls, picture and buttons come into view together; the stage is measured first
      if (first) requestAnimationFrame(() => row.parentElement?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    },
    onFail: () => {
      view.drop();
      open(false);
      note.textContent = FAILED();
      note.hidden = false;
    },
  });
  const show = (i: number): void => {
    at = i;
    void view.show(views[i]);
  };
  row.onclick = (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    // pressed with the mouse a button does not keep the focus: Space goes on being the page's
    if (e.detail) b.blur();
    if (b === back) {
      view.drop();
      open(false);
    } else show(Number(b.dataset.view));
  };
  return {
    show: () => show((at + 1) % views.length),
    close: () => {
      view.end();
      host.remove();
      row.remove();
      still.removeAttribute('data-away');
    },
  };
}

// ───────────────────────── the sheet

export interface HandSheetOpts {
  title: string;
  /** the still picture that stands until the moving one is there: markup */
  still?: string;
  /** where closing leads, as the button says it: "Back to the song" */
  back?: string;
  /** the view to begin with */
  at?: number;
  /** where this movement is practised: a link beside the names of the pictures. The page it leads to takes the sheet's place */
  go?: { label: string; href: string };
  /** the sheet is closed, by the player or by the page */
  onClose?(): void;
}

/** The sheet that is open: there is never more than one. */
let shut: (() => void) | null = null;

/** Opens the sheet over the page and plays what was asked for: one clip, or the chosen one of several. Returns what closes it. */
export function openHand(what: (() => Promise<Clip>) | HandView[], o: HandSheetOpts): () => void {
  shut?.();
  const views = Array.isArray(what) ? what : [{ name: o.title, clip: what }];
  const from = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.className = 'handwrap';
  wrap.innerHTML = `<div class="handscrim"></div>
    <section class="handsheet" role="dialog" aria-modal="true" aria-labelledby="handh" tabindex="-1">
      <header><h2 id="handh">${esc(o.title)}</h2>${views.length > 1 || o.go ? `<div class="hh-row${views.length + (o.go ? 1 : 0) > 3 ? ' many' : ''}" role="group" aria-label="${L('Show me', 'Zeig mir')}">${views.length > 1 ? viewButtons(views) : ''}${o.go ? `<a class="hh-go" href="${esc(o.go.href)}">${esc(o.go.label)}${icon('right')}</a>` : ''}</div>` : ''}
        <button type="button" class="btn" id="handclose">${icon('x')}<span>${esc(o.back ?? L('Close', 'Schließen'))}</span> <kbd>Esc</kbd></button></header>
      <div class="hh-host"></div>
      <div class="hh-still">${o.still ?? ''}</div>
      <p class="note" role="status" hidden></p>
    </section>`;
  const $ = <T extends HTMLElement>(sel: string): T => wrap.querySelector(sel) as T;
  const closer = $<HTMLButtonElement>('#handclose');
  /** shown to its end: the next thing to do is to play it, so Space leads back there */
  let seen = false;
  const lead = (on: boolean): void => {
    seen = on;
    closer.classList.toggle('primary', on);
    closer.querySelector('kbd')!.textContent = on ? L('Space', 'Leertaste') : 'Esc';
  };
  const view = viewer($('.hh-host'), {
    onStage: () => ($('.hh-still').hidden = true),
    onFail: () => {
      view.drop();
      $('.hh-still').hidden = false;
      const p = $('.note');
      p.textContent = FAILED();
      p.hidden = false;
      lead(true);
    },
    onEnd: () => lead(true),
    onPlay: (on) => on && lead(false),
  });
  const show = (i: number): void => {
    $('.note').hidden = true;
    wrap.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.view) === i)));
    $('#handh').textContent = views[i].title ?? o.title;
    void view.show(views[i]);
  };

  // everything that was on the page waits, and cannot be reached with Tab
  const behind = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  behind.forEach((el) => (el.inert = true));
  document.body.append(wrap);

  // these come before the stage's own keys, which it is given when it is made
  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // the page behind hears nothing; the stage listens at the same place as this and does
    e.stopPropagation();
    const onButton = !!(e.target as Element | null)?.closest?.('a, button');
    if (e.key === 'Escape' || (seen && !onButton && (e.key === ' ' || e.key === 'Enter'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) close();
    }
  };
  // Back closes the sheet and stays on the page: the sheet is a step of its own in the history
  const onBack = (): void => close(true);
  const onRoute = (): void => close(true);
  let open = true;
  function close(left = false): void {
    if (!open) return;
    open = false;
    shut = null;
    removeEventListener('keydown', onKey, true);
    removeEventListener('popstate', onBack);
    removeEventListener('hashchange', onRoute);
    view.end();
    wrap.remove();
    behind.forEach((el) => (el.inert = false));
    if (!left && (history.state as { hand?: boolean } | null)?.hand) history.back();
    if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
    o.onClose?.();
  }
  history.pushState({ hand: true }, '');
  addEventListener('keydown', onKey, true);
  addEventListener('popstate', onBack);
  addEventListener('hashchange', onRoute);
  closer.onclick = () => close();
  const go = wrap.querySelector<HTMLAnchorElement>('.hh-go');
  if (go)
    go.onclick = (e) => {
      e.preventDefault();
      // in place of the sheet's own step in the history: Back leads to the page the sheet lay on
      location.replace(go.href);
    };
  $('.handscrim').onclick = () => close();
  wrap.querySelectorAll<HTMLElement>('[data-view]').forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.detail) b.blur();
        show(Number(b.dataset.view));
      }),
  );
  shut = () => close();
  $('.handsheet').focus({ preventScroll: true });
  show(o.at ?? 0);
  return () => close();
}
