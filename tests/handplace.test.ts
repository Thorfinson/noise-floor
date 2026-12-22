/**
 * The moving hand inside the practice screens: that a picture is only ever of what the screen asks for, on the very
 * keys, strings and frets that are marked there, and that the screen's clock and its place are given back
 * (src/ui/handplace.ts and the four screens that use it).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { strumClip } from '../src/hand/body';
import { slurClip, slurFaultClip } from '../src/hand/clips';
import { KEY_CHORDS, KEY_CHORDS_ON } from '../src/music/content';
import { nearWay, rootShape } from '../src/music/keyway';
import { STRUM_PATTERNS } from '../src/music/strums';
import { OPEN_STRINGS, pianoChord } from '../src/music/theory';
import { keysToShow } from '../src/screens/changes';
import { missedPair, SLURS } from '../src/screens/slur';

describe('the change of chords at the piano', () => {
  const all = [...KEY_CHORDS, ...KEY_CHORDS_ON];

  it('shows the change only where the hand lies on the keys the drill marks', () => {
    for (const from of all)
      for (const to of all) {
        if (from === to) continue;
        const [a, b] = nearWay(from, to);
        const same = a.midis.join() === pianoChord(from).midis.join() && b.midis.join() === pianoChord(to).midis.join();
        expect(keysToShow(from, to), `${from} to ${to}`).toBe(same ? 'change' : 'chord');
      }
    expect(keysToShow('C', 'Dm')).toBe('change');
    expect(keysToShow('C', 'G')).toBe('chord');
  });

  it('elsewhere shows the next chord, on exactly the keys that are marked', () => {
    for (const id of all) {
      expect(rootShape(id).midis, id).toEqual(pianoChord(id).midis);
      expect(rootShape(id).fingers, id).toEqual(pianoChord(id).fingers);
    }
  });
});

describe('slurs', () => {
  it('sounds every note of the pattern, in its order, before the player is asked to', () => {
    for (const p of SLURS()) {
      const clip = slurClip({ s: p.s, frets: p.frets, hows: p.how });
      const slow = clip.sounds.filter((x) => x.t <= clip.length && x.kind !== 'thud').map((x) => x.midis[0]);
      expect(slow, p.name).toEqual(p.frets.map((f) => OPEN_STRINGS[p.s] + f));
      expect(clip.sounds.filter((x) => x.t <= clip.length).map((x) => x.kind), p.name).toEqual(['pluck', ...p.how.map((h) => (h === 'h' ? 'hammer' : 'pull'))]);
    }
  });

  it('after a miss shows the two notes it happened between', () => {
    const both = SLURS()[4];
    expect(missedPair(both, 1)).toEqual({ s: 3, frets: [5, 7], hows: ['h'] });
    expect(missedPair(both, 2)).toEqual({ s: 3, frets: [7, 5], hows: ['p'] });
    // the first note of a round cannot be missed; asked for all the same, it is the first pair
    expect(missedPair(both, 0)).toEqual(missedPair(both, 1));
    for (const p of SLURS())
      for (let at = 1; at < p.frets.length; at++) {
        const pair = missedPair(p, at);
        expect(pair.hows).toEqual([p.how[at - 1]]);
        expect(slurFaultClip(pair).stops.length, `${p.name}, note ${at + 1}`).toBeGreaterThan(2);
      }
  });
});

describe('strumming', () => {
  it('strikes as often as the pattern on show, and in its order', () => {
    for (const p of STRUM_PATTERNS()) {
      const clip = strumClip([...p.slots]);
      const strokes = clip.sounds.filter((x) => x.t <= clip.length);
      expect(strokes.length, p.name).toBe([...p.slots].filter((c) => c !== '.').length);
      // a stroke down begins on a thick string, a stroke up on a thin one
      const down = strokes.map((x) => x.midis[0] < x.midis[x.midis.length - 1]);
      expect(down, p.name).toEqual([...p.slots].filter((c) => c !== '.').map((c) => c === 'D'));
    }
  });
});

describe('the place of the picture', () => {
  /** as much of a page as the place touches; the stage itself has tests of its own */
  class El {
    hidden = false;
    dataset: Record<string, string> = {};
    children: unknown[] = [];
    clientWidth = 1200;
    textContent = '';
    className = '';
    type = '';
    style = { setProperty: vi.fn() };
    listeners: Record<string, (e: unknown) => void> = {};
    isConnected = true;
    onclick: ((e: unknown) => void) | null = null;
    append(...x: unknown[]): void {
      this.children.push(...x);
    }
    setAttribute(): void {}
    addEventListener(k: string, f: (e: unknown) => void): void {
      this.listeners[k] = f;
    }
    querySelector(): El {
      return this.row;
    }
    closest(): El {
      return area;
    }
    focus(): void {}
    blur(): void {}
    get row(): El {
      return (this.row_ ??= new El());
    }
    private row_?: El;
  }
  const area = new El();
  let time = 100;
  let stageOpts: { onPlay?(p: boolean): void; onEnd?(): void } = {};
  const stage = { play: vi.fn(), stop: vi.fn(), show: vi.fn(), destroy: vi.fn(), playing: false };
  const clip = { title: 'x', alt: 'x', length: 1, stops: [{ t: 0, say: 'one two' }], sounds: [], rest: 0, draw: () => undefined };

  beforeEach(() => {
    vi.resetModules();
    vi.doMock('../src/ui/handstage', () => ({ handStage: (_el: unknown, _clip: unknown, o: typeof stageOpts) => ((stageOpts = o), stage) }));
    vi.doMock('../src/audio/engine', () => ({ engine: { listener: { get time() { return time; } } } }));
    vi.stubGlobal('document', { createElement: () => new El() });
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
    time = 100;
    delete area.dataset.hand;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('../src/ui/handstage');
    vi.doUnmock('../src/audio/engine');
    vi.clearAllMocks();
  });

  it('holds the clock from the question to the end of the picture, and only so long', async () => {
    const { handPlace } = await import('../src/ui/handplace');
    const held: number[] = [];
    const p = handPlace(new El() as never, { onHeld: (s) => held.push(s), ask: () => 'pluck' });
    const opening = p.open(async () => ((time += 2), [{ name: 'a', clip }]));
    await opening;
    expect(p.isOpen).toBe(true);
    expect(area.dataset.hand).toBe('');
    expect(stage.play).toHaveBeenCalledTimes(1);
    time += 10;
    stageOpts.onEnd!();
    expect(held).toEqual([12]);
    // now it is the player's turn: this time counts
    time += 5;
    p.close();
    expect(held).toEqual([12]);
    expect(area.dataset.hand).toBeUndefined();
    expect(p.isOpen).toBe(false);
  });

  it('closed in the middle, or played over, gives back the time until then', async () => {
    const { handPlace } = await import('../src/ui/handplace');
    const held: number[] = [];
    const p = handPlace(new El() as never, { onHeld: (s) => held.push(s) });
    await p.open(async () => [{ name: 'a', clip }]);
    time += 3;
    p.close();
    p.close();
    expect(held).toEqual([3]);
  });

  it('a picture that arrives after the player went on is not shown', async () => {
    const { handPlace } = await import('../src/ui/handplace');
    const p = handPlace(new El() as never);
    let come: (v: { name: string; clip: typeof clip }[]) => void = () => undefined;
    const opening = p.open(() => new Promise((done) => (come = done)));
    p.close();
    come([{ name: 'a', clip }]);
    await opening;
    expect(p.isOpen).toBe(false);
    expect(stage.play).not.toHaveBeenCalled();
  });

  it('one that cannot be loaded leaves the screen as it is, says so, and may be asked for again', async () => {
    const { handPlace } = await import('../src/ui/handplace');
    const shown: boolean[] = [];
    const p = handPlace(new El() as never, { onShow: (o) => shown.push(o) });
    await p.open(() => Promise.reject(new Error('offline')));
    expect([p.isOpen, p.failed, shown]).toEqual([false, true, [false]]);
    expect(area.dataset.hand).toBeUndefined();
    await p.open(async () => [{ name: 'a', clip }]);
    expect([p.isOpen, p.failed]).toEqual([true, false]);
  });

  it('a waiting picture stays beside the screen until it is asked for', async () => {
    const { handPlace } = await import('../src/ui/handplace');
    const p = handPlace(new El() as never);
    expect(p.begin()).toBe(false);
    await p.wait(async () => [{ name: 'a', clip }], 'Show me');
    expect([p.isOpen, stage.play.mock.calls.length]).toEqual([false, 0]);
    expect(p.begin()).toBe(true);
    expect([p.isOpen, stage.play.mock.calls.length]).toEqual([true, 1]);
  });
});
