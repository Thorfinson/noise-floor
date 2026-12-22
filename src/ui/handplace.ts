/**
 * The moving picture of the hand inside a practice screen (chord check, chord changes, slurs, strumming). There is no
 * room for a large picture beside what such a screen shows, so it takes the place of all of it while it is open, and
 * gives it back: the screen comes back as it was, one instrument in the hands and nothing to look for.
 *
 * Three things every such screen needs are kept here, so that they are the same everywhere:
 *  - Nothing is loaded and nothing moves before the player asks. The drawing code comes by import() when a button is
 *    pressed; until it is there the screen stands as it is, and if it does not come, the screen stays as it is.
 *  - The screen's clock stands from the question to "Now you" (or to closing the picture): onHeld says how many seconds
 *    that was. What the speakers play meanwhile is not judged, the stage sees to that (engine.rest).
 *  - Playing takes the picture away. The screen calls close() with the first thing it hears, and judges that sound:
 *    whoever has seen enough simply plays.
 *
 * Esc closes at once, also while it moves. Space stays the screen's own before and after (the stage is compact).
 */
import { engine } from '../audio/engine';
import { L } from '../core/i18n';
import { store } from '../core/store';
import { handStage, type Clip, type Stage } from './handstage';

/** One picture to be asked for. More than one: names on tabs, the first is shown first. */
export interface HandView {
  name: string;
  clip: Clip;
}

export interface HandPlaceOpts {
  /** seconds the screen's clock has stood still: told when it goes on */
  onHeld?(seconds: number): void;
  /** the picture has taken the place of the screen, or given it back; also when it could not be loaded */
  onShow?(open: boolean): void;
  /** what the player is to do next, in the screen's own words: stands beside "Now you" when the picture is over */
  ask?(): string;
}

export interface HandPlace {
  /** loads a picture and shows it moving, in the place of the screen. by: the click that asked, for the focus afterwards */
  open(make: () => Promise<HandView[]>, by?: MouseEvent): Promise<void>;
  /** loads a picture and lets it stand and wait in its box, beside what the screen shows; start is what its button says */
  wait(make: () => Promise<HandView[]>, start: string): Promise<void>;
  /** starts a picture that waits; false when none does */
  begin(): boolean;
  /** gives the place back (or takes the waiting picture away) */
  close(): void;
  destroy(): void;
  /** the picture has the place of the screen */
  readonly isOpen: boolean;
  /** the last one asked for could not be loaded */
  readonly failed: boolean;
}

/** What the button says after a picture could not be loaded (no network, and never seen before). A second try is allowed. */
export const notLoaded = (): string => L('The moving picture did not load. Try again', 'Das bewegte Bild ließ sich nicht laden. Noch einmal');

/**
 * The drawing code: large, so it is fetched only when it is asked for, and only by these functions. The guitar's chords,
 * changes and slurs; the arm and the posture; a line of a song; the plucking hand; slides, bends and moves along the neck.
 */
export const guitarHand = () => import('../hand/clips');
export const bodyHand = () => import('../hand/body');
export const lineHand = () => import('../hand/line');
export const pluckHand = () => import('../hand/pluck');
export const fretHand = () => import('../hand/frettech');
/**
 * At the piano the hand is painted from a mesh that is made while its code loads. A moment's patience, so that it is
 * there from the first movement on; on a slower computer the picture starts with keys and numbers, and the hand comes up in it.
 */
export const pianoHand = async () => {
  const p = await import('../hand/pianoclips');
  await Promise.race([p.handReady(), new Promise((done) => setTimeout(done, 1500))]);
  return p;
};
/** A phrase of a piece, and the movements beside it: painted from the same mesh, so it waits for it in the same way. */
export const phraseHand = async () => (await Promise.all([import('../hand/pianoline'), pianoHand()]))[0];

const now = (): number => engine.listener?.time ?? 0;

/**
 * box: an empty element with the class handplace, a child of the screen's .stage or of a row in it. While the picture
 * is open, .stage carries data-hand and the stylesheet hides everything else on it.
 */
export function handPlace(box: HTMLElement, opts: HandPlaceOpts = {}): HandPlace {
  const area = box.closest<HTMLElement>('.stage') ?? box;
  let stage: Stage | null = null;
  /** counts the questions: an answer that arrives after the player went on is not shown any more */
  let turn = 0;
  let heldFrom = -1;
  let big = false;
  let failed = false;
  /** the button to give the focus back to, if the keyboard had it */
  let from: HTMLElement | null = null;

  const hold = (): void => {
    if (heldFrom < 0) heldFrom = now();
  };
  const release = (): void => {
    if (heldFrom < 0) return;
    const s = now() - heldFrom;
    heldFrom = -1;
    if (s > 0) opts.onHeld?.(s);
  };
  let stageClicks = false;
  const ask = document.createElement('p');
  ask.className = 'hp-ask';

  function onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !big || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  }
  function grow(): void {
    if (big) return;
    big = true;
    area.dataset.hand = '';
    opts.onShow?.(true);
  }

  /** Puts pictures into the box. moving: at once and in the place of the screen; otherwise the first one waits. */
  function put(views: HandView[], moving: boolean, start?: string): void {
    clear();
    box.hidden = false;
    // before the stage listens: Esc closes the picture, it does not only stop it
    window.addEventListener('keydown', onKey, true);
    // room for the longest sentence from the start: the picture must not change its size while something moves in it
    const longest = Math.max(...views.flatMap((v) => v.clip.stops.map((s) => s.say.length)));
    box.style.setProperty('--hp-lines', String(Math.min(4, Math.ceil(longest / Math.max(30, area.clientWidth / 10.5)))));
    if (views.length > 1) box.append(tabs(views));
    stage = handStage(box, views[0].clip, {
      compact: true,
      start,
      hand: store.settings.hands !== 'dots',
      onPlay: (playing) => {
        if (!playing) return;
        hold();
        ask.textContent = '';
        grow();
      },
      onEnd: () => {
        release();
        ask.textContent = opts.ask?.() ?? '';
      },
    });
    const shut = document.createElement('button');
    shut.type = 'button';
    shut.className = 'btn quiet hp-close';
    shut.append(L('Close', 'Schließen'), ' ', Object.assign(document.createElement('kbd'), { textContent: 'Esc' }));
    shut.onclick = close;
    ask.textContent = '';
    box.querySelector('.hs-do')?.append(shut, ask);
    // a waiting picture asked for with its own button. Also here because with reduced motion a picture is stepped
    // through and never "plays"; and in the capture phase, before the stage finds that a step was the last one
    if (!stageClicks) {
      stageClicks = true;
      box.addEventListener('click', (e) => {
        if (!(e.target as HTMLElement).closest('.hs-do .btn:not(.hp-close), canvas, .hp-tabs button')) return;
        hold();
        grow();
      }, true);
    }
    if (!moving) box.querySelector('.hs-do .btn')?.append(' ', Object.assign(document.createElement('kbd'), { textContent: 'D' }));
    if (moving) {
      grow();
      stage.play();
      if (from) box.querySelector<HTMLElement>('.hs-do .btn')?.focus();
    }
  }

  function tabs(views: HandView[]): HTMLElement {
    const row = document.createElement('div');
    row.className = 'hp-tabs seg';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', L('Pictures', 'Bilder'));
    const buttons = views.map((v, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = v.name;
      b.setAttribute('aria-pressed', String(i === 0));
      b.onclick = (e) => {
        if (e.detail) b.blur();
        buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        // asked for by name: it moves at once
        stage?.show(v.clip);
        stage?.play();
      };
      return b;
    });
    row.append(...buttons);
    return row;
  }

  function clear(): void {
    window.removeEventListener('keydown', onKey, true);
    stage?.destroy();
    stage = null;
    box.textContent = '';
    box.hidden = true;
  }
  function close(): void {
    turn++;
    clear();
    release();
    if (!big) return;
    big = false;
    delete area.dataset.hand;
    opts.onShow?.(false);
    if (from?.isConnected) from.focus();
    from = null;
  }

  async function load(make: () => Promise<HandView[]>, then: (views: HandView[]) => void): Promise<void> {
    const mine = ++turn;
    let views: HandView[] = [];
    try {
      views = await make();
    } catch {
      // offline and never seen: the still picture stays
    }
    if (mine !== turn) return;
    failed = !views.length;
    if (failed) {
      release();
      opts.onShow?.(false);
    } else then(views);
  }

  return {
    async open(make, by) {
      // a click with a detail came from a finger or a mouse: then the focus is not the player's concern
      from = by && by.detail === 0 && by.currentTarget instanceof HTMLElement ? by.currentTarget : null;
      if (by?.detail && by.currentTarget instanceof HTMLElement) by.currentTarget.blur();
      hold();
      await load(make, (views) => put(views, true));
    },
    async wait(make, start) {
      await load(make, (views) => put(views, false, start));
    },
    begin() {
      if (!stage || big) return false;
      hold();
      grow();
      stage.play();
      return true;
    },
    close,
    destroy() {
      turn++;
      clear();
      heldFrom = -1;
      big = false;
      delete area.dataset.hand;
    },
    get isOpen() {
      return big;
    },
    get failed() {
      return failed;
    },
  };
}
