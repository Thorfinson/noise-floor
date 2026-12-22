/**
 * Small still pictures of the moving ones, for a page that shows many of them (Technique to watch, Learn): each is the
 * clip itself, drawn once at the moment it rests on, over a stain of watercolour. Nothing moves here.
 *
 * A picture is fetched and drawn when it comes near the window, one at a time and between two frames, so that a page of
 * forty opens as quickly as a page of none; the one nearest to the middle of the window comes first, however far the
 * player has scrolled. Until then, and if the drawing code cannot be fetched, the stain stands alone with the name.
 */
import { store } from '../core/store';
import type { HandView } from './handsheet';
import type { Clip } from './handstage';
import { blot, painted, prng, rgb, stain } from './scene';

/** what the pictures of a group are painted on: moss, water, evening sun, lilac, straw, rose */
const TINTS = ['#a9c9b4', '#94c2cf', '#f0b88a', '#b9b0dc', '#f0cf82', '#e9a493'].map(rgb);
/** the size a clip is drawn at before it is made small: as on a sheet of middling width, so that a hand fills it */
const W = 560;
const H = 320;

/** The markup of one picture: the canvas is named by the key of its view, tint is the number of its group. */
export const stillCanvas = (key: string, tint: number): string => `<canvas class="hstill" data-still="${key}" data-tint="${tint}" width="${W}" height="${H}" aria-hidden="true"></canvas>`;

function paper(g: CanvasRenderingContext2D, w: number, h: number, tint: number, seed: number): void {
  const r = prng(seed);
  const c = TINTS[tint % TINTS.length];
  blot(g, w * 0.5, h * 0.53, w * 0.44, h * 0.4, c, 0.3, h * 0.07, r);
  blot(g, w * (0.32 + r() * 0.36), h * (0.4 + r() * 0.2), w * 0.26, h * 0.26, c, 0.16, h * 0.06, r);
  stain(g, w * 0.5, h * 0.48, h * 0.62, [255, 253, 248], 0.75);
}

/** The clip at its resting moment on a sheet of its own (it may wipe its edges out, and must not wipe the stain with them), fading out at the edges like a painted vignette. */
function still(clip: Clip, k: number): HTMLCanvasElement {
  return painted(W, H, k, (g) => {
    g.save();
    clip.draw(g, clip.rest, { w: W, h: H, dpr: k, lefty: store.settings.leftHanded, hand: store.settings.hands !== 'dots', still: false });
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    for (const [x, y, len] of [[W, 0, W], [0, H, H]]) {
      const f = g.createLinearGradient(0, 0, x, y);
      const e = 26 / len;
      [[0, 0], [e, 1], [1 - e, 1], [1, 0]].forEach(([at, a]) => f.addColorStop(at, `rgba(0,0,0,${a})`));
      g.fillStyle = f;
      g.fillRect(0, 0, W, H);
    }
  });
}
/** Nothing on it yet: some pictures are painted from a model that is still being made while their code is there already. */
function blank(c: HTMLCanvasElement): boolean {
  const px = painted(28, 16, 1, (g) => g.drawImage(c, 0, 0, 28, 16)).getContext('2d')!.getImageData(0, 0, 28, 16).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 0) return false;
  return true;
}

/** Paints every picture under root as it comes into view. of: the view of a key. Returns what stops it. */
export function paintStills(root: HTMLElement, of: (key: string) => HandView | undefined): () => void {
  const line: HTMLCanvasElement[] = [];
  /** how often a picture was still empty: it goes to the back and is asked again, a few times */
  const tries = new Map<HTMLCanvasElement, number>();
  let busy = false;
  let gone = false;
  const seen = new IntersectionObserver(
    (list) => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        const c = e.target as HTMLCanvasElement;
        ground(c);
        line.push(c);
      }
      void next();
    },
    { rootMargin: '240px 0px' },
  );
  /** the stain, at once: made ready at the size the canvas is shown at */
  function ground(c: HTMLCanvasElement): void {
    const k = Math.max(0.25, Math.min(2, ((c.clientWidth || W) * Math.min(2, devicePixelRatio || 1)) / W));
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const g = c.getContext('2d');
    g?.scale(k, k);
    if (g) paper(g, W, H, Number(c.dataset.tint), [...(c.dataset.still ?? '')].reduce((s, x) => (s * 31 + x.charCodeAt(0)) % 9973, 3));
  }
  const away = (c: HTMLCanvasElement): number => {
    const r = c.getBoundingClientRect();
    return Math.abs(r.top + r.height / 2 - innerHeight / 2);
  };
  async function next(): Promise<void> {
    if (busy) return;
    busy = true;
    // the letters in a picture are set in the app's own typeface
    await document.fonts?.ready;
    while (line.length && !gone) {
      const c = line.reduce((a, b) => (away(b) < away(a) ? b : a));
      line.splice(line.indexOf(c), 1);
      const g = c.getContext('2d');
      if (!g) break;
      const k = c.width / W;
      try {
        const clip = await of(c.dataset.still!)?.clip();
        if (gone) break;
        const pic = clip && still(clip, k);
        const n = tries.get(c) ?? 0;
        if (pic && n < 8 && blank(pic)) {
          tries.set(c, n + 1);
          setTimeout(() => {
            line.push(c);
            void next();
          }, 250);
        } else {
          if (pic) g.drawImage(pic, 0, 0, W, H);
          c.dataset.done = '';
        }
      } catch {
        // offline and never seen: the stain and the name
      }
      await new Promise((done) => setTimeout(done, 16));
    }
    busy = false;
  }
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-still]').forEach((c) => seen.observe(c));
  return () => {
    gone = true;
    seen.disconnect();
  };
}
