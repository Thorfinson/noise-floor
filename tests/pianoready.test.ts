/**
 * How the hand comes into a picture, goes when the browser takes the drawing surface away, and comes back: with a
 * painter that only says whether it is there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const made = vi.hoisted(() => ({ painters: [] as { canvas: EventTarget; gl: { isContextLost(): boolean }; lose(): void }[], works: true }));
vi.mock('../src/hand/piano/paint', () => ({
  Painter: {
    make: async () => {
      if (!made.works) return null;
      let gone = false;
      const canvas = new EventTarget();
      const p = { canvas, gl: { isContextLost: () => gone }, warm: () => undefined, settled: async () => undefined, upload: () => undefined, lose: () => { gone = true; canvas.dispatchEvent(new Event('webglcontextlost')); } };
      made.painters.push(p);
      return p;
    },
  },
}));
vi.mock('../src/hand/piano/skin', () => ({ bodyAtRest: () => [], loadBody: async () => ({ what: 'body' }), loadHand: async () => ({ what: 'hand' }) }));

class Canvas { isConnected = true; width = 10; height = 10; }
const page = globalThis as unknown as Record<string, unknown>;
const OWN = ['document', 'HTMLCanvasElement', 'WebGL2RenderingContext', 'requestAnimationFrame'];
/** a picture on the page; painted: how often it was drawn */
const picture = (): { g: CanvasRenderingContext2D; painted: () => number; again: () => void } => {
  let n = 0;
  const none = (): undefined => undefined;
  const g = { canvas: new Canvas(), getTransform: () => ({}), save: none, restore: none, setTransform: none, clearRect: none } as unknown as CanvasRenderingContext2D;
  return { g, painted: () => n, again: () => void n++ };
};

describe('getting the hand at the piano ready', () => {
  let R: typeof import('../src/hand/piano/ready');
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    made.painters.length = 0;
    made.works = true;
    Object.assign(page, { document: {}, HTMLCanvasElement: Canvas, WebGL2RenderingContext: class {}, requestAnimationFrame: (f: () => void) => setTimeout(f, 16) });
    R = await import('../src/hand/piano/ready');
  });
  afterEach(() => {
    vi.useRealTimers();
    for (const k of OWN) delete page[k];
  });

  it('draws a picture that stands once more when the hand is there, and leaves one alone that shows no hand any more', async () => {
    const a = picture(), b = picture();
    R.remember(a.g, a.again);
    R.remember(b.g, b.again);
    R.forget(b.g);
    expect(R.handsNow()).toBeNull();
    void R.handReady();
    await vi.advanceTimersByTimeAsync(4000);
    expect(R.handsNow()?.alpha).toBe(1);
    expect(a.painted()).toBeGreaterThan(3);
    expect(b.painted()).toBe(0);
  });

  it('brings back hand and person after the drawing surface was lost, three times and no more', async () => {
    R.bodyReady();
    await vi.advanceTimersByTimeAsync(4000);
    expect(R.handsNow()?.body).toEqual({ what: 'body' });
    for (let i = 1; i <= 4; i++) {
      made.painters.at(-1)!.lose();
      expect(R.handsNow()).toBeNull();
      expect(R.handExpected()).toBe(i < 4);
      await vi.advanceTimersByTimeAsync(6000);
      expect(R.handsNow()?.body, `lost ${i} times`).toEqual(i < 4 ? { what: 'body' } : undefined);
    }
  });

  it('expects no hand where none can be painted', async () => {
    made.works = false;
    expect(R.handExpected()).toBe(true);
    void R.handReady();
    await vi.advanceTimersByTimeAsync(4000);
    expect(await R.handReady()).toBe(false);
    expect(R.handExpected()).toBe(false);
  });
});
