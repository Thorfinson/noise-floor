/**
 * The stage of the moving pictures (src/ui/handstage.ts), with a page that is only as much of one as it needs:
 * elements that hold text and classes, a clock that is moved by hand, and an audio context that writes down
 * what it was asked to play.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener_ = (e: Record<string, unknown>) => void;

/** As much of an element as the stage touches. */
class El {
  children: El[] = [];
  parent: El | null = null;
  className = '';
  textContent = '';
  hidden = false;
  type = '';
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  onclick: ((e: { detail: number }) => void) | null = null;
  clientWidth = 800;
  clientHeight = 400;
  width = 0;
  height = 0;
  constructor(readonly tag: string) {}
  append(...x: El[]): void {
    for (const c of x) {
      c.parent = this;
      this.children.push(c);
    }
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  contains(x: El | null): boolean {
    for (let e: El | null = x; e; e = e.parent) if (e === this) return true;
    return false;
  }
  closest(sel: string): El | null {
    const tags = sel.split(',').map((s) => s.trim());
    for (let e: El | null = this; e; e = e.parent) if (tags.includes(e.tag)) return e;
    return null;
  }
  get isConnected(): boolean {
    return page.contains(this);
  }
  getClientRects(): unknown[] {
    return this.isConnected ? [1] : [];
  }
  blur(): void {}
  ctx: (Record<string, unknown> & { globalAlpha?: number; globalCompositeOperation?: string }) | null = null;
  getContext(): unknown {
    const nothing = (): void => undefined;
    return (this.ctx ??= {
      setTransform: nothing, clearRect: nothing, save: nothing, restore: nothing, fillRect: nothing,
      // only the picture on its way out is laid over the new one like this
      drawImage: (): void => void (this.ctx!.globalCompositeOperation === 'lighter' && mixed.push(this.ctx!.globalAlpha!)),
    });
  }
  find(cls: string): El | undefined {
    return this.className.split(' ').includes(cls) || this.tag === cls ? this : this.children.map((c) => c.find(cls)).find(Boolean);
  }
}
let page: El;
/** how much of the picture before was laid over the new one, frame by frame */
let mixed: number[] = [];

let now = 0;
let frames: ((t: number) => void)[] = [];
let calm = false;
let on: Record<string, Set<Listener_>> = {};
let watching = 0;
const played: { at: number; kind: string }[] = [];
const hang = {
  addEventListener: (k: string, f: Listener_) => void (on[k] ??= new Set()).add(f),
  removeEventListener: (k: string, f: Listener_) => void on[k]?.delete(f),
};
const listening = (): number => Object.values(on).reduce((n, s) => n + s.size, 0);

vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { engine } from '../src/audio/engine';
import { Listener } from '../src/audio/listener';
import { addNoise, mixInto, strum } from '../src/audio/synth';
import { setLang } from '../src/core/i18n';
import { handStage, holdFor, legsOf, onwards, samplesOf, soundsAhead, type At, type Clip } from '../src/ui/handstage';

/** the moments the clip was asked to draw */
let drawn: { t: number; still: boolean }[] = [];
const clip = (more: Partial<Clip> = {}): Clip => ({
  title: 'From Am to F',
  alt: 'A hand changes from Am to F.',
  length: 5,
  rest: 5,
  stops: [
    { t: 0.5, say: 'Am rings.' },
    { t: 2, say: 'The index finger stays and lies down.' },
    { t: 4, say: 'F. Strum.' },
  ],
  sounds: [
    { t: 0.5, midis: [45, 52, 57, 60, 64], kind: 'strum', dur: 1 },
    { t: 4, midis: [53, 57, 60, 65], kind: 'strum', dur: 1 },
  ],
  draw: (_g, t, look) => void drawn.push({ t, still: look.still }),
  ...more,
});

/** Lets the page's clock run, a frame every sixtieth of a second. */
function run(seconds: number): void {
  const end = now + seconds * 1000;
  while (now < end - 1e-6) {
    now = Math.min(end, now + 1000 / 60);
    const due = frames;
    frames = [];
    for (const f of due) f(now);
  }
}
const key = (k: string, target: El = page): { stopped: boolean } => {
  const e = { key: k, target, stopped: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, preventDefault: () => undefined, stopImmediatePropagation: () => void (e.stopped = true) };
  for (const f of [...(on.keydown ?? [])]) f(e as unknown as Record<string, unknown>);
  return e;
};

beforeEach(() => {
  page = new El('body');
  now = 0;
  frames = [];
  calm = false;
  on = {};
  watching = 0;
  drawn = [];
  mixed = [];
  played.length = 0;
  const audio = {
    sampleRate: 8000,
    state: 'running',
    get currentTime(): number {
      return now / 1000;
    },
    outputLatency: 0,
    destination: {},
    createBuffer: (_c: number, n: number) => ({ length: n, getChannelData: () => new Float32Array(n) }),
    createGain: () => ({ gain: { value: 1, setTargetAtTime: () => undefined }, connect: (x: unknown) => x }),
    createBufferSource: () => ({ buffer: null, context: audio, connect: (x: unknown) => x, stop: () => undefined, start: (at: number) => void played.push({ at, kind: '' }) }),
  };
  vi.stubGlobal('document', { createElement: (tag: string) => new El(tag), hidden: false, documentElement: {}, ...hang });
  vi.stubGlobal('window', { ...hang, devicePixelRatio: 2, matchMedia: () => ({ get matches() { return calm; }, ...hang }) });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => void (frames = []));
  vi.stubGlobal('ResizeObserver', class { observe(): void { watching++; } disconnect(): void { watching--; } });
  engine.ctx = audio as unknown as AudioContext;
});
afterEach(() => {
  engine.ctx = null;
  engine.listener = null;
  setLang('en');
  vi.unstubAllGlobals();
});

const parts = (): { say: El; main: El; slower: El; canvas: El; root: El } => {
  const root = page.find('hstage')!;
  const [main, slower] = root.find('hs-do')!.children;
  return { root, say: root.find('hs-say')!, canvas: root.find('canvas')!, main, slower };
};
const at = (): number => drawn.at(-1)!.t;
const stageOn = (c = clip(), opts = {}): ReturnType<typeof handStage> => handStage(page as unknown as HTMLElement, c, opts);

describe('the stage before anything is asked for', () => {
  it('shows the standing picture and moves nothing, however long it waits', () => {
    stageOn();
    const { say, main, slower, canvas } = parts();
    expect(at()).toBe(5);
    expect(say.textContent).toBe('From Am to F');
    expect(main.textContent).toBe('Show me');
    expect(main.className).toContain('primary');
    expect(slower.hidden).toBe(true);
    expect(canvas.attrs).toMatchObject({ role: 'img', 'aria-label': 'A hand changes from Am to F.' });
    expect(say.attrs['aria-live']).toBe('polite');
    // sharp on a display with two pixels to one
    expect([canvas.width, canvas.height]).toEqual([1600, 800]);
    const n = drawn.length;
    run(20);
    expect(drawn.length).toBe(n);
    expect(played).toEqual([]);
    expect(frames).toEqual([]);
  });

  it('leaves the keys to the screen beside a task, and takes Space where it is the task', () => {
    stageOn(clip(), { compact: true });
    expect(key(' ').stopped).toBe(false);
    expect(key('ArrowRight').stopped).toBe(false);
    const other = stageOn();
    expect(key('ArrowRight').stopped).toBe(false);
    expect(key(' ').stopped).toBe(true);
    expect(other.playing).toBe(true);
  });

  it('is in German when the app is', () => {
    setLang('de');
    stageOn();
    expect(parts().main.textContent).toBe('Zeig’s mir');
  });
});

describe('a pass', () => {
  it('stands at each stop with its sentence, ends with the finished shape and "Now you"', () => {
    const news: string[] = [];
    const s = stageOn(clip(), { onEnd: () => news.push('end'), onPlay: (p: boolean) => news.push(p ? 'moves' : 'stands') });
    const { say, main, slower } = parts();
    s.play();
    expect(s.playing).toBe(true);
    run(0.6);
    expect(say.textContent).toBe('Am rings.');
    expect(at()).toBe(0.5); // it stands there to be read
    run(0.3);
    expect(at()).toBe(0.5);
    run(3);
    expect(say.textContent).toBe('The index finger stays and lies down.');
    run(10);
    expect(s.playing).toBe(false);
    expect(at()).toBe(5);
    expect(say.textContent).toBe('Now you.');
    expect(main.textContent).toBe('Again');
    expect(main.className).not.toContain('primary');
    expect(slower.hidden).toBe(false);
    expect(news).toEqual(['moves', 'stands', 'end']);
    // no loop
    const n = drawn.length;
    run(20);
    expect(drawn.length).toBe(n);
    // the screen has its Space back
    expect(key(' ').stopped).toBe(false);
  });

  it('sounds on the landing, to the hundredth of a second, at either speed', () => {
    const c = clip();
    for (const slow of [false, true]) {
      played.length = 0;
      const s = stageOn(c);
      const { main, slower, root } = parts();
      if (slow) {
        s.play();
        slower.onclick!({ detail: 0 });
        expect(slower.attrs['aria-pressed']).toBe('true');
      } else main.onclick!({ detail: 1 });
      /** when the picture first showed each landing, seconds */
      const seen: number[] = [];
      for (let i = 0; i < 60 * 40 && s.playing; i++) {
        run(1 / 60);
        for (const [k, t] of [0.5, 4].entries()) if (seen[k] === undefined && s.playing && at() >= t - 1e-6) seen[k] = now / 1000;
      }
      expect(played.length).toBe(2);
      played.forEach((p, k) => expect(Math.abs(p.at - seen[k]), `landing ${k}`).toBeLessThan(0.02));
      s.destroy();
      expect(root.isConnected).toBe(false);
    }
  });

  it('pauses on a tap and goes on from there without sounding anything twice', () => {
    const s = stageOn();
    const { canvas, main } = parts();
    s.play();
    run(1);
    canvas.onclick!({ detail: 1 });
    expect(s.playing).toBe(false);
    const t = at();
    run(5);
    expect(at()).toBe(t);
    expect(main.textContent).toBe('Go on');
    canvas.onclick!({ detail: 1 });
    run(20);
    expect(played.length).toBe(2);
    expect(parts().say.textContent).toBe('Now you.');
  });

  it('steps from stop to stop with the arrow keys, and Escape ends it', () => {
    const s = stageOn();
    s.play();
    run(0.1);
    key('ArrowRight');
    expect([at(), s.playing]).toEqual([0.5, false]);
    key('ArrowRight');
    expect([at(), parts().say.textContent]).toEqual([2, 'The index finger stays and lies down.']);
    key('ArrowLeft');
    expect(at()).toBe(0.5);
    expect(key('Escape').stopped).toBe(true);
    expect([at(), parts().say.textContent]).toEqual([5, 'From Am to F']);
    expect(key('Escape').stopped).toBe(false);
  });

  it('shows the fast stretch once more, quicker and without stops', () => {
    const legs = legsOf(clip({ fast: { from: 0.5, to: 4 } }));
    expect(legs.map((l) => [l.from, l.to, l.rate])).toEqual([[0, 0.5, 1], [0.5, 2, 1], [2, 4, 1], [4, 5, 1], [0.5, 4, 2.5]]);
    const before = legs.slice(0, 4).reduce((n, l) => n + l.to - l.from + l.hold, 0);
    expect(onwards(legs, { leg: 0, t: 0, held: 0 }, before + 1).t).toBeCloseTo(0.5 + 2.5, 6);
    expect(onwards(legs, { leg: 0, t: 0, held: 0 }, before + 3.5 / 2.5 + 0.01).leg).toBe(5);
    // its sounds come again, the one on its first moment too
    expect(soundsAhead(clip(), legs, { leg: 4, t: 0.5, held: 0 }).map((x) => [x.i, x.in])).toEqual([[0, 0], [1, 3.5 / 2.5]]);
    const s = stageOn(clip({ fast: { from: 0.5, to: 4, rate: 1 } }));
    s.play();
    run(before + 1);
    expect(parts().say.textContent).toBe('Once more, in one go.');
    run(20);
    expect(played.length).toBe(4);
  });

  it('lets one picture come out of the other where a pass does not go on from what stands there', () => {
    /** as in the clips of how to sit: the picture that stands is another than the one a pass begins with */
    const s = stageOn(clip({ cuts: true, fast: { from: 0.5, to: 4, rate: 1 } }));
    expect(mixed).toEqual([]);
    s.play();
    run(0.2);
    // the clip waits at its first moment, and less and less of the old picture is left
    expect(at()).toBe(0);
    expect(mixed.length).toBeGreaterThan(8);
    expect(mixed.every((k, i) => !i || k < mixed[i - 1])).toBe(true);
    run(0.2);
    expect(at()).toBeGreaterThan(0);
    const start = mixed.length;
    // back to the quick stretch and at the end: twice more, and then it stands still
    for (let i = 0; i < 60 * 40 && s.playing; i++) run(1 / 60);
    expect(mixed.length).toBeGreaterThan(start * 1.7);
    run(1);
    expect(mixed.length).toBeGreaterThan(start * 2.7);
    expect([at(), frames.length, played.length]).toEqual([5, 0, 4]);
    // leaving in the middle of it leaves nothing running
    s.play();
    run(0.1);
    s.destroy();
    expect([listening(), frames.length]).toEqual([0, 0]);
    // a clip that goes on from its standing picture has nothing to wait for
    mixed = [];
    stageOn().play();
    run(0.1);
    expect([at() > 0.05, mixed.length]).toEqual([true, 0]);
  });

  it('gives a longer sentence more time, within bounds, and counts what the clip leaves itself', () => {
    expect(holdFor('Am rings.', 1)).toBeLessThan(holdFor('Middle and ring finger move as one to the next thinner string.', 1));
    expect(holdFor('Middle and ring finger move as one to the next thinner string.', 4)).toBeLessThan(holdFor('Middle and ring finger move as one to the next thinner string.', 1));
    expect(holdFor('', 9)).toBe(0.6);
    expect(holdFor('word '.repeat(60), 0)).toBe(3);
  });

  it('goes over a pass in frames of any length and arrives at the same moment', () => {
    const legs = legsOf(clip({ fast: { from: 0.5, to: 4 } }));
    let a: At = { leg: 0, t: 0, held: 0 };
    for (let i = 0; i < 300; i++) a = onwards(legs, a, 0.021);
    const b = onwards(legs, { leg: 0, t: 0, held: 0 }, 6.3);
    expect(a.leg).toBe(b.leg);
    expect(a.t).toBeCloseTo(b.t, 6);
    expect(a.held).toBeCloseTo(b.held, 6);
  });
});

describe('with reduced motion', () => {
  it('moves nothing: the stops are still pictures the player steps through', () => {
    calm = true;
    let ended = 0;
    const s = stageOn(clip({ fast: { from: 0.5, to: 4 } }), { onEnd: () => ended++ });
    const { main, slower, say } = parts();
    const shown: [number, string][] = [];
    for (let i = 0; i < 3; i++) {
      main.onclick!({ detail: 1 });
      expect(s.playing).toBe(false);
      shown.push([at(), say.textContent]);
      const n = drawn.length;
      run(8);
      expect(drawn.length).toBe(n);
    }
    expect(shown).toEqual([[0.5, 'Am rings.'], [2, 'The index finger stays and lies down.'], [4, 'F. Strum.']]);
    expect(drawn.every((d) => d.still)).toBe(true);
    expect(main.textContent).toBe('Next (3 of 3)');
    expect(slower.hidden).toBe(true);
    expect(played.length).toBe(2);
    main.onclick!({ detail: 1 });
    expect([at(), say.textContent, ended]).toEqual([5, 'Now you.', 1]);
  });
});

describe('leaving', () => {
  it('takes everything with it when it is destroyed', () => {
    const news: boolean[] = [];
    const s = stageOn(clip(), { onPlay: (p: boolean) => news.push(p) });
    expect(listening()).toBeGreaterThan(0);
    s.play();
    run(1);
    s.destroy();
    s.destroy();
    expect([listening(), watching, frames.length, page.children.length]).toEqual([0, 0, 0, 0]);
    expect(news).toEqual([true, false]);
    s.play();
    run(1);
    expect([frames.length, s.playing]).toEqual([0, false]);
  });

  it('notices by itself that its element has left the page', () => {
    const s = stageOn();
    s.play();
    run(1);
    page.children[0].remove();
    run(0.1);
    expect([listening(), watching, s.playing]).toEqual([0, 0, false]);
    // and when nothing was moving: at the next key
    page = new El('body');
    stageOn();
    page.children[0].remove();
    key(' ');
    expect([listening(), watching]).toEqual([0, 0]);
  });

  it('stands still when the page is hidden, and with another clip waits to be asked again', () => {
    const s = stageOn();
    s.play();
    run(1);
    (document as unknown as { hidden: boolean }).hidden = true;
    for (const f of on.visibilitychange) f({});
    expect(s.playing).toBe(false);
    s.show(clip({ title: 'From C to G', rest: 0 }));
    expect([parts().say.textContent, parts().main.textContent, at()]).toEqual(['From C to G', 'Show me', 0]);
  });
});

describe('what the stage plays is not judged', () => {
  const SR = 48000;
  /** a quiet room, as a microphone hears it */
  const room = (seconds: number, seed: number): Float32Array => {
    const x = new Float32Array(Math.round(seconds * SR));
    addNoise(x, 0.002, seed);
    return x;
  };
  /** a new listener begins its clock at nought, as when listening is started again */
  const listen = (): Listener => {
    const l = (engine.listener = new Listener(SR));
    engine.rest(0);
    return l;
  };
  const feed = (x: Float32Array): void => {
    const block = (engine as unknown as { block(b: Float32Array, end: number): void }).block.bind(engine);
    for (let i = 0; i + 512 <= x.length; i += 512) block(x.slice(i, i + 512), (i + 512) / SR);
  };

  it('the listener hears nothing of it, reports nothing of it, and hears the player right after', () => {
    const l = listen();
    const heard: string[] = [];
    l.onNote = () => heard.push('note');
    l.onChord = (e) => heard.push('chord ' + e.best);
    l.onOnset = () => heard.push('onset');
    l.onString = (e) => heard.push('string ' + e.result);
    const am = strum([45, 52, 57, 60, 64], SR, 1.5, { amp: 0.2 });
    feed(room(1.5, 1));
    expect(heard).toEqual([]);
    // the picture sounds, and the microphone picks it up; the string check asked for keeps waiting
    l.startStringCheck(40);
    engine.rest(3);
    const loud = room(3, 2);
    mixInto(loud, am, 0.5 * SR);
    feed(loud);
    feed(room(1, 3));
    expect(heard).toEqual([]);
    // the same strum from the player afterwards is heard
    const mine = room(2, 4);
    mixInto(mine, strum([40, 47, 52, 55, 59, 64], SR, 1.6, { amp: 0.2 }), 0.3 * SR);
    feed(mine);
    expect(heard).toContain('onset');
    expect(heard).toContain('string clean');
  });

  it('what had begun when it started is forgotten, not called dead', () => {
    const l = listen();
    const heard: string[] = [];
    l.onString = (e) => heard.push(e.result);
    l.startStringCheck(52);
    feed(room(1, 1));
    const x = room(0.35, 2);
    mixInto(x, strum([52], SR, 0.3, { amp: 0.3 }), 0.1 * SR);
    feed(x);
    engine.rest(1);
    feed(room(2.5, 3));
    expect(heard).toEqual([]);
  });

  it('makes a sound for every kind, in the tuning of the guitar', () => {
    for (const kind of ['strum', 'pluck', 'hammer', 'pull', 'thud', 'keys', 'buzz'] as const) {
      const x = samplesOf({ t: 0, midis: kind === 'strum' ? [45, 52, 57, 60, 64] : [52], kind, dur: 0.5 }, SR);
      const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, kind).toBeGreaterThan(0.02);
      expect(peak, kind).toBeLessThanOrEqual(0.86);
    }
  });
});
