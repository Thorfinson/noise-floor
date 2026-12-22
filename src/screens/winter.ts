/**
 * The winter shelf: from 15 November to 15 January it stands at the top of the songs, with a painted picture, a few
 * winter songs that lie near the player now, and the way to all of them (which the list shows all year, under "Show").
 */
import { L } from '../core/i18n';
import type { Instrument } from '../core/store';
import { winterSongs } from '../music/choices';
import { inSeason } from '../music/season';
import { $, $$, cap, esc, icon } from '../ui/dom';
import { paintWinter } from '../ui/winterscene';

export const winterSaid = (): string => L('Winter and Christmas', 'Winter und Weihnachten');

/** `all`: how many winter songs the list has. Empty outside the season, and where there is none. */
export function winterShelf(inst: Instrument, all: number, now = Date.now()): string {
  const songs = all && inSeason(now) ? winterSongs(inst, 3, now) : [];
  if (!songs.length) return '';
  const to = inst === 'voice' ? 'sing' : 'songs';
  return `<section class="paper wintershelf" aria-labelledby="wintertitle">
      <canvas aria-hidden="true"></canvas>
      <div>
        <header><h2 id="wintertitle">${L('Winter songs', 'Winterlieder')}</h2><button type="button" class="btn quiet" id="allwinter"><span>${L(`All ${all}<i> winter songs</i>`, `Alle ${all}<i> Winterlieder</i>`)}</span>${icon('right')}</button></header>
        <ul>${songs.map((c) => `<li><a href="#/${to}/${encodeURIComponent(c.id)}"><b>${esc(c.title)}</b><small>${esc(cap(c.why))}</small>${icon('right')}</a></li>`).join('')}</ul>
      </div>
    </section>`;
}

/** Paints the picture and gives the way to all of them: `showAll` sets the list to the winter songs. */
export function bindWinterShelf(root: HTMLElement, showAll: () => void): void {
  const canvas = root.querySelector<HTMLCanvasElement>('.wintershelf canvas');
  if (!canvas) return;
  $('#allwinter', root).onclick = () => {
    showAll();
    const list = $('#shown', root);
    list.scrollIntoView({ block: 'start' });
    // the list is where the keyboard goes on
    $$<HTMLAnchorElement>('#list a', root)[0]?.focus({ preventScroll: true });
  };
  // painted for the size it has, and anew when that changes
  let size = '';
  const paint = (): void => {
    const now = `${canvas.clientWidth}x${canvas.clientHeight}`;
    if (now !== size && paintWinter(canvas)) size = now;
  };
  let wait = 0;
  const watch = new ResizeObserver(() => {
    if (!canvas.isConnected) return watch.disconnect();
    if (!size) return paint();
    clearTimeout(wait);
    wait = window.setTimeout(paint, 150);
  });
  watch.observe(canvas);
}
