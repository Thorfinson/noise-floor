/**
 * Getting the hand ready beside the page, and bringing it into a picture that already stands.
 *
 * A clip draws at once, with keys, finger numbers and paths. The painted hand needs its net (a small file) and its
 * shaders (translated by the browser in the background); as soon as both are there, every picture on show is drawn
 * again and the hand comes up in it within a quarter of a second, under numbers that stay where they were. Nothing
 * waits, nothing jumps. Without WebGL 2 on a graphics chip, or after the browser has taken the drawing surface away
 * for good, that first version simply stays.
 */
import { ease } from './skeleton';
import { Painter } from './paint';
import { bodyAtRest, loadBody, loadHand, type Mesh } from './skin';

export interface Hands {
  painter: Painter;
  hand: Mesh;
  /** the person on the bench, once it was asked for */
  body: Mesh | null;
}
const FADE = 260;

let hands: Hands | null = null;
let since = 0;
let bodySince = 0;
let asked: Promise<boolean> | null = null;
let askedBody: Promise<void> | null = null;
let wantBody = false;
let lost = 0;
/** it is known that no hand will be painted on this page any more */
let never = false;
/**
 * Whether a hand can still be expected, or is there. A picture leaves room for what is only shown with the hand (the
 * look from the side), and has to know that before the hand is there: otherwise everything would move when it comes.
 */
export const handExpected = (): boolean => !never && typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** every canvas a clip was drawn on, and how to draw it once more */
interface Shown {
  g: CanvasRenderingContext2D;
  at: DOMMatrix;
  again: () => void;
  when: number;
}
const shown = new Map<HTMLCanvasElement, Shown>();

/** What can be painted with at this moment, and how far hand and body have come up (0..1). */
export function handsNow(): (Hands & { alpha: number; bodyAlpha: number }) | null {
  if (!hands || hands.painter.gl.isContextLost()) return null;
  const up = (t: number): number => ease((performance.now() - t) / FADE);
  return { ...hands, alpha: up(since), bodyAlpha: hands.body ? Math.min(up(since), up(bodySince)) : 0 };
}

/** Called by every clip before it draws: this canvas shows this, so that the hand can be brought in later. */
export function remember(g: CanvasRenderingContext2D, again: () => void): void {
  if (typeof g.getTransform !== 'function' || !(g.canvas instanceof HTMLCanvasElement)) return;
  if (!shown.has(g.canvas)) for (const c of shown.keys()) if (!c.isConnected) shown.delete(c);
  shown.set(g.canvas, { g, at: g.getTransform(), again, when: performance.now() });
}
/** This canvas now shows something without a hand: nothing is to come up in it. */
export function forget(g: CanvasRenderingContext2D): void {
  shown.delete(g.canvas as HTMLCanvasElement);
}

function redraw(): void {
  const now = performance.now();
  for (const [c, s] of [...shown]) {
    if (!c.isConnected) {
      shown.delete(c);
      continue;
    }
    // a picture that is moving is drawn by whoever moves it
    if (now - s.when < 12) continue;
    s.g.save();
    s.g.setTransform(1, 0, 0, 1, 0, 0);
    s.g.globalAlpha = 1;
    s.g.clearRect(0, 0, c.width, c.height);
    s.g.setTransform(s.at);
    s.again();
    s.g.restore();
  }
}
function fadeIn(): void {
  const from = performance.now();
  const step = (): void => {
    redraw();
    if (performance.now() - from < FADE + 40) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Asking for a drawing surface holds the page up for a moment: whatever is about to be shown is shown first. */
const afterPicture = (): Promise<void> => new Promise((done) => {
  // no frames are drawn in a tab in the background, but the hand may get ready there all the same
  setTimeout(done, 150);
  requestAnimationFrame(() => setTimeout(done, 0));
});

/**
 * A drawing surface is had only when the graphics process has done everything else, the shaders of the page's own
 * first picture too, and that can take a third of a second. So a worker asks first and does the waiting: once it has
 * its surface, the page gets its own at once. Where that does not work, the page waits itself, as it would have.
 */
const queueEmpty = (): Promise<void> => new Promise((done) => {
  setTimeout(done, 2500);
  try {
    const url = URL.createObjectURL(new Blob(["const g = new OffscreenCanvas(8, 8).getContext('webgl2'); if (g) g.getParameter(g.VERSION); postMessage(0);"], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = w.onerror = () => {
      w.terminate();
      URL.revokeObjectURL(url);
      done();
    };
  } catch {
    done();
  }
});

async function make(): Promise<boolean> {
  if (typeof document === 'undefined' || typeof DecompressionStream === 'undefined') return false;
  try {
    const [painter, hand] = await Promise.all([afterPicture().then(queueEmpty).then(() => Painter.make()), loadHand()]);
    if (!painter) return false;
    painter.warm(hand);
    await painter.settled();
    if (painter.gl.isContextLost()) return false;
    painter.canvas.addEventListener('webglcontextlost', () => {
      // sleep, a driver restart: the pictures go on without the hand, and it comes back with a new surface
      hands = null;
      asked = null;
      askedBody = null;
      never = ++lost > 3;
      redraw();
      // whoever sat on the bench comes back too
      if (!never) setTimeout(() => (wantBody ? bodyReady() : void handReady()), 1500);
    }, { once: true });
    hands = { painter, hand, body: null };
    since = performance.now();
    fadeIn();
    return true;
  } catch (e) {
    console.warn('the hand cannot be painted here', e);
    return false;
  }
}

/** Gets ready what the hand needs, in the background; false: this browser cannot paint it, the clips do without. */
export const handReady = (): Promise<boolean> => (asked ??= make().then((ok) => {
  never ||= !ok;
  return ok;
}));

/** The person on the bench is needed for one picture only, and is fetched when that is opened. */
export function bodyReady(): void {
  wantBody = true;
  askedBody ??= Promise.all([handReady(), loadBody(bodyAtRest())]).then(([ok, body]) => {
    if (!ok || !hands) return;
    hands.painter.upload(body);
    hands.body = body;
    bodySince = performance.now();
    fadeIn();
  }).catch(() => undefined);
}
