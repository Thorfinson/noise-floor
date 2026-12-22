/**
 * A sheet for tests: it takes what a picture draws and keeps in mind what was written where. For the clips of the hands,
 * which are drawn on a canvas and leave nothing in the page that a test could read.
 */
import type { Clip } from '../src/ui/handstage';

/** what was written where; discs are the circles that carry a finger's number */
export interface Page { texts: { s: string; x: number; y: number; size: number }[]; discs: { f: number; x: number; y: number; r: number }[] }
export function paper(page: Page): CanvasRenderingContext2D {
  let font = 10, last = { x: 0, y: 0, r: 0 };
  const own: Record<string, unknown> = {
    measureText: (s: string) => ({ width: s.length * font * 0.6 }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    arc: (x: number, y: number, r: number) => {
      if (![x, y, r].every(Number.isFinite)) throw new Error('a circle nowhere');
      last = { x, y, r };
    },
    fillText: (s: string, x: number, y: number) => {
      if (![x, y].every(Number.isFinite)) throw new Error(`"${s}" is written nowhere`);
      page.texts.push({ s, x, y, size: font });
      if (/^[1-5]$/.test(s) && Math.hypot(last.x - x, last.y - y) < 3) page.discs.push({ f: Number(s), ...last });
    },
  };
  return new Proxy(own, {
    get: (o, k) => (k in o ? o[k as string] : () => undefined),
    set: (o, k, v) => {
      if (k === 'font') font = Number(/([\d.]+)px/.exec(String(v))?.[1] ?? 10);
      o[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
/** What stands on a sheet of w by h when a clip draws its moment t. */
export const drawn = (c: Clip, t: number, w: number, h: number, hand = false): Page => {
  const page: Page = { texts: [], discs: [] };
  c.draw(paper(page), t, { w, h, dpr: 1, lefty: false, hand, still: false });
  return page;
};
