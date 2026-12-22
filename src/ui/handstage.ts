/**
 * The stage: the one place that plays a moving picture of a hand, for the guitar and for the piano.
 *
 * What it promises the player: nothing moves before it is asked for. One pass, slowly, standing still at every
 * stop so that its sentence can be read; the decisive stretch once more in one go; then "Now you" and the
 * finished shape stays. No endless loop, no player bar: "Again" and "Slower". A tap on the picture (or Space)
 * pauses and goes on, the arrow keys step from stop to stop. With reduced motion nothing moves at all: the
 * stops are still pictures the player steps through.
 *
 * While it plays, the microphone rests (engine.rest): what the speakers play is not judged by the screen
 * around it, whatever that screen is. The same rule as for hearing a song first, where nothing listens either.
 *
 * It knows nothing about hands. A clip is a pure function of time with its sentences and sounds; the drawing
 * code is large, so a screen loads it when it is asked for:
 *
 *   const stage = handStage($('#show', root), (await import('../hand/clips')).changeClip('Am', 'F'), { onEnd: … });
 *   …
 *   stage.destroy();   // in the screen's clean-up; an element that is simply gone cleans up after itself
 *
 * Clip time. The times of a clip are seconds of the slow pass, holds not counted: the stage adds those, by
 * the length of the sentence. The sentence of a stop appears when its moment is reached and stays until the
 * next one: it is read while the picture stands, and what moves after it is what it spoke of.
 */
import { engine } from '../audio/engine';
import { strum } from '../audio/synth';
import { L } from '../core/i18n';
import { store } from '../core/store';
import { guitarA4 } from '../music/tuning';

/** What a clip needs to know to draw: the size of its sheet in CSS pixels, and how the player wants it. */
export interface Look {
  w: number;
  h: number;
  /** device pixels per CSS pixel. The context is scaled already; only a cache of one's own needs this. */
  dpr: number;
  /** left-handed: the picture mirrored, letters readable */
  lefty: boolean;
  /** with the painted hand, or dots alone */
  hand: boolean;
  /** a still picture stands for the movement: draw the old spots and the paths with it */
  still: boolean;
}
/** A moment where the picture stands and something is said; say is already in the player's language. */
export interface Stop {
  t: number;
  say: string;
}
/**
 * A sound that falls on moment t. hammer and pull end the note before them (one string, one sound), strum and
 * keys end everything before them, a pluck lets the others ring; buzz is a pluck that rattles on the wire.
 */
export interface Sound {
  t: number;
  midis: number[];
  kind: 'strum' | 'pluck' | 'hammer' | 'pull' | 'thud' | 'keys' | 'buzz';
  dur: number;
  /** its pitch moves (a slide, a bend, a peg that is turned): seconds of the clip after it began, and how many semitones away it is then */
  glide?: readonly (readonly [number, number])[];
  /** so many seconds of the clip after it began a hand stops it, whatever dur says */
  ends?: number;
  /** seconds in which it dies away, for a string that is damped and still has its note (a palm mute) */
  ring?: number;
  /** keys, where both hands play: only what the same hand held ends with it, so that a bass goes on under a melody */
  hand?: 'left' | 'right';
}
export interface Clip {
  title: string;
  /** the picture in words, for whoever cannot see it */
  alt: string;
  /** seconds */
  length: number;
  /** in the order of time */
  stops: Stop[];
  sounds: Sound[];
  /** the time whose picture stands before and after */
  rest: number;
  /**
   * The stretch shown once more after the pass, at full speed and without its stops. rate says how much quicker
   * than in the pass that is; left out, QUICK. 1 for a stretch that is drawn at full speed already.
   */
  fast?: { from: number; to: number; rate?: number };
  /** The pass, or its quick stretch, does not begin with the picture that stands: the one then dissolves into the other. */
  cuts?: boolean;
  draw(g: CanvasRenderingContext2D, t: number, look: Look): void;
}
export interface Stage {
  play(): void;
  /** back to the standing picture, silent */
  stop(): void;
  /** another clip: it stands and waits to be asked for */
  show(clip: Clip): void;
  destroy(): void;
  readonly playing: boolean;
}
export interface StageOpts {
  onEnd?(): void;
  /** told when the picture starts and stops moving: a screen that counts time holds its clock meanwhile */
  onPlay?(playing: boolean): void;
  /** beside a task rather than being it: smaller, and Space is only the stage's while it plays or has the focus */
  compact?: boolean;
  /** label of the start button */
  start?: string;
  /** false: the dots alone, without the painted hand */
  hand?: boolean;
}

// ───────────────────────── the pass, without a page

/** A movement shown slowly takes about two and a half times as long as it does in playing. */
export const QUICK = 2.5;

/** One leg of a pass: from here to there at this speed, then so many seconds of standing still. */
export interface Leg {
  from: number;
  to: number;
  rate: number;
  hold: number;
  /** the sentence that comes up where the leg ends */
  say: string | null;
  /** which stop it ends at, -1 for none */
  stop: number;
}

/**
 * How long the picture stands for a sentence: about three words a second with an instrument in the hands. What
 * the clip itself leaves until the next stop is reading time too, and counts for half (there is something to watch).
 */
export function holdFor(say: string, gap: number): number {
  const words = say.split(/\s+/).filter(Boolean).length;
  return Math.max(0.6, Math.min(3, 0.5 + words * 0.24 - gap / 2));
}

/** The pass of a clip: from stop to stop, on to its end, and the fast stretch once more. */
export function legsOf(clip: Clip): Leg[] {
  const legs: Leg[] = [];
  let at = 0;
  const stops = clip.stops.filter((s) => s.t >= 0 && s.t <= clip.length);
  stops.forEach((s, i) => {
    const next = stops[i + 1]?.t ?? clip.length;
    // a sentence at the very end is the last word: "Now you" takes its place, nothing waits for it
    legs.push({ from: at, to: s.t, rate: 1, hold: s.t >= clip.length ? 0 : holdFor(s.say, next - s.t), say: s.say, stop: i });
    at = s.t;
  });
  if (at < clip.length) legs.push({ from: at, to: clip.length, rate: 1, hold: 0, say: null, stop: -1 });
  if (clip.fast) legs.push({ from: clip.fast.from, to: clip.fast.to, rate: clip.fast.rate ?? QUICK, hold: 0, say: null, stop: -1 });
  return legs;
}

/** Where a pass is: the leg, the moment of the clip, and how long the picture has stood at the end of the leg. */
export interface At {
  leg: number;
  t: number;
  held: number;
}

/** The pass so many seconds further on. leg is legs.length when it is over. */
export function onwards(legs: Leg[], at: At, seconds: number, speed = 1): At {
  let { leg, t, held } = at;
  let left = seconds;
  while (leg < legs.length) {
    const l = legs[leg];
    const way = (l.to - t) / (l.rate * speed);
    if (way > left) return { leg, t: t + left * l.rate * speed, held: 0 };
    left -= Math.max(0, way);
    t = l.to;
    if (l.hold - held > left) return { leg, t, held: held + left };
    left -= Math.max(0, l.hold - held);
    held = 0;
    leg++;
    if (leg < legs.length) t = legs[leg].from;
  }
  return { leg, t: legs[legs.length - 1]?.to ?? 0, held: 0 };
}

/** The sounds of a leg, and how many seconds from now each falls, seen from a moment inside it. */
export function soundsAhead(clip: Clip, legs: Leg[], at: At, speed = 1): { i: number; in: number }[] {
  const l = legs[at.leg];
  if (!l) return [];
  // a sound on a stop belongs to the leg that ends there; one on the first moment of a stretch, to that stretch
  const opens = at.leg === 0 || l.from !== legs[at.leg - 1].to;
  return clip.sounds.flatMap((s, i) => (s.t <= l.to && (opens ? s.t >= l.from : s.t > l.from) && (at.t < l.to || s.t === l.to) ? [{ i, in: (s.t - at.t) / (l.rate * speed) }] : []));
}

/** A sound of a clip as samples: the app's own strings and keys, in the tuning the player's guitar is in. */
export function samplesOf(s: Sound, sr: number): Float32Array {
  const keys = s.kind === 'keys';
  const a4 = keys ? store.settings.pianoA4 : guitarA4();
  const n = Math.max(1, s.midis.length);
  // the second note of a slur is a little softer than the plucked one: that is how it should sound
  const amp = s.kind === 'strum' || keys ? 0.2 : s.kind === 'hammer' ? 0.2 : s.kind === 'pull' ? 0.18 : 0.28 / Math.sqrt(n);
  const out = strum(s.midis, sr, Math.max(0.1, s.dur), { a4, piano: keys, amp, art: s.kind === 'thud' ? 'muted' : s.kind === 'buzz' ? 'buzz' : 'clean', ring: s.ring }, keys ? 3 : 14);
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.85) for (let i = 0; i < out.length; i++) out[i] *= 0.85 / peak;
  return out;
}

// ───────────────────────── its sound

/** Where a page has no listening started (the handbook, a song's page), the stage sounds in a context of its own. */
let own: AudioContext | null = null;
function output(): AudioContext | null {
  if (engine.ctx && engine.ctx.state !== 'closed') return engine.ctx;
  if (typeof AudioContext === 'undefined') return null;
  own ??= new AudioContext();
  if (own.state === 'suspended') void own.resume().catch(() => undefined);
  return own;
}

const SINGLE = ['pluck', 'hammer', 'pull', 'thud', 'buzz'];

class Voices {
  private live: { src: AudioBufferSourceNode; gain: GainNode; kind: Sound['kind']; at: number; hand?: Sound['hand'] }[] = [];
  private made = new Map<string, AudioBuffer>();

  private buffer(ctx: AudioContext, s: Sound): AudioBuffer {
    const key = `${ctx.sampleRate}:${s.kind}:${s.midis.join()}:${s.dur}:${s.ring ?? ''}:${s.kind === 'keys' ? store.settings.pianoA4 : guitarA4()}`;
    let b = this.made.get(key);
    if (!b) {
      const x = samplesOf(s, ctx.sampleRate);
      b = ctx.createBuffer(1, x.length, ctx.sampleRate);
      b.getChannelData(0).set(x);
      this.made.set(key, b);
    }
    return b;
  }

  /** Makes a sound before it is needed: a strum takes some milliseconds, and those are not to fall on a frame of the movement. */
  prepare(s: Sound): boolean {
    const ctx = output();
    const n = this.made.size;
    if (ctx) this.buffer(ctx, s);
    return this.made.size > n;
  }

  /** seconds between a sound leaving here and being heard */
  get late(): number {
    const ctx = output();
    return ctx ? Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0) : 0;
  }

  /** speed: how fast the clip runs, for a sound that has to keep step with the picture (glide, ends) */
  play(s: Sound, after: number, speed = 1): void {
    const ctx = output();
    if (!ctx) return;
    const at = ctx.currentTime + Math.max(0, after);
    const cut = s.kind === 'strum' || s.kind === 'keys' ? () => true : s.kind === 'pluck' || s.kind === 'buzz' ? () => false : (k: Sound['kind']) => SINGLE.includes(k);
    for (const v of this.live) if (v.at < at && cut(v.kind) && !(s.hand && v.hand && s.hand !== v.hand)) this.fade(v, at, 0.02);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(ctx, s);
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    // steps of a semitone sound even when the rate grows by the same factor
    s.glide?.forEach(([t, semis], i) => src.playbackRate[i ? 'exponentialRampToValueAtTime' : 'setValueAtTime'](2 ** (semis / 12), at + t / speed));
    if (s.ends !== undefined) gain.gain.setTargetAtTime(0, at + s.ends / speed, 0.02);
    src.connect(gain).connect(ctx.destination);
    const v = { src, gain, kind: s.kind, at, hand: s.hand };
    src.onended = () => (this.live = this.live.filter((x) => x !== v));
    src.start(at);
    this.live.push(v);
  }

  private fade(v: { src: AudioBufferSourceNode; gain: GainNode }, at: number, over: number): void {
    try {
      v.gain.gain.setTargetAtTime(0, at, over / 3);
      v.src.stop(at + over * 2);
    } catch {
      // already ended
    }
  }

  /** Everything dies away, and what was only announced does not come. */
  hush(over = 0.06): void {
    for (const v of this.live) this.fade(v, v.src.context.currentTime, over);
    this.live = [];
  }
}

// ───────────────────────── the stage in the page

const AHEAD = 0.12;
/** half speed: slow enough to see a finger land, quick enough to stay one movement */
const SLOW = 0.5;
/**
 * Seconds one picture takes to turn into another where a pass does not go on from what stands there: at its start,
 * at the leap back to the quick stretch, and at its end. The clip's own clock waits meanwhile, so nothing is missed
 * and no sound moves. Only for clips that say so (cuts): the hand on the neck always goes on from where it is.
 */
const FADE = 0.28;

/** wait: stands and waits to be asked for; play; pause (also at a stop stepped to); done: shown once, "Now you" */
type State = 'wait' | 'play' | 'pause' | 'done';

export function handStage(el: HTMLElement, clip: Clip, opts: StageOpts = {}): Stage {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] => {
    const x = document.createElement(tag);
    x.className = cls;
    return x;
  };
  const root = make('div', `hstage${opts.compact ? ' compact' : ''}`);
  const say = make('p', 'hs-say');
  // the sentence is the one thing read out; the buttons say their own names
  say.setAttribute('aria-live', 'polite');
  const pic = make('div', 'hs-pic');
  const canvas = make('canvas', '');
  canvas.setAttribute('role', 'img');
  const row = make('div', 'hs-do');
  const main = make('button', 'btn');
  const slower = make('button', 'btn');
  main.type = slower.type = 'button';
  pic.append(canvas);
  row.append(main, slower);
  root.append(say, pic, row);
  el.append(root);

  const less = window.matchMedia('(prefers-reduced-motion: reduce)');
  const voices = new Voices();
  let legs = legsOf(clip);
  let state: State = 'wait';
  let at: At = { leg: 0, t: clip.rest, held: 0 };
  let slow = false;
  /** the player has seen this clip: from then on Space belongs to the screen again */
  let seen = false;
  let raf = 0;
  let last = 0;
  let sent = new Set<number>();
  let gone = false;
  let size = { w: 0, h: 0, dpr: 1 };
  /** the picture that is on its way out, and the seconds it still has */
  let old: HTMLCanvasElement | null = null;
  let left = 0;
  const speed = (): number => (slow ? SLOW : 1);
  const sounding = (): boolean => clip.sounds.length > 0;

  function draw(): void {
    const g = canvas.getContext('2d');
    if (!g || !size.w || !size.h) return;
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    g.save();
    clip.draw(g, state === 'play' || state === 'pause' ? at.t : clip.rest, { ...size, lefty: store.settings.leftHanded, hand: opts.hand ?? true, still: less.matches });
    g.restore();
    if (left <= 0 || !old) return;
    // a true dissolve: the pictures have no ground of their own, so the new one has to be thinned as well
    const k = Math.min(1, left / FADE);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = k;
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'lighter';
    g.drawImage(old, 0, 0);
    g.restore();
  }

  /** Keeps what stands on the canvas now, to let the next picture come out of it. */
  function dissolve(): void {
    left = 0;
    if (!clip.cuts || less.matches || !canvas.width || !canvas.height) return;
    old ??= document.createElement('canvas');
    old.width = canvas.width;
    old.height = canvas.height;
    const g = old.getContext('2d');
    if (!g) return;
    g.drawImage(canvas, 0, 0);
    left = FADE;
  }

  /** After the end of a pass only the picture is still turning into the one that stays. */
  function settle(now: number): void {
    if (gone || state === 'play' || left <= 0) return;
    if (!root.isConnected) return destroy();
    left -= Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    draw();
    if (left > 0) raf = requestAnimationFrame(settle);
  }

  function measure(): void {
    // the observer also reports an element that was taken off the page: then nobody is left to clean up
    if (!root.isConnected) return destroy();
    const w = pic.clientWidth;
    const h = pic.clientHeight;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (w === size.w && h === size.h && dpr === size.dpr) return;
    size = { w, h, dpr };
    left = 0;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  }

  function words(): void {
    let text = clip.title;
    if (state === 'done') text = L('Now you.', 'Jetzt du.');
    else if (state !== 'wait') {
      const l = legs[at.leg];
      if (at.leg > 0 && l && l.from !== legs[at.leg - 1].to) text = L('Once more, in one go.', 'Noch einmal, in einem Zug.');
      else text = clip.stops.filter((s) => s.t <= at.t + 1e-6).at(-1)?.say ?? clip.title;
    }
    // "H-Saite" stays on one line: a line that ends in "H-" reads like a slip
    text = text.replace(/(\S)-(?=\S)/g, '$1-\u2060');
    if (say.textContent !== text) say.textContent = text;
  }

  function buttons(): void {
    const still = less.matches;
    const stops = legs.filter((l) => l.stop >= 0).length;
    main.textContent = state === 'wait' ? (opts.start ?? L('Show me', 'Zeig’s mir')) : state === 'done' ? L('Again', 'Noch einmal') : still ? L(`Next (${Math.min(at.leg + 1, stops)} of ${stops})`, `Weiter (${Math.min(at.leg + 1, stops)} von ${stops})`) : state === 'play' ? L('Pause', 'Pause') : L('Go on', 'Weiter');
    // one obvious thing to do: first to ask for it, then, with the shape standing there, to play it oneself
    main.className = `btn${state === 'wait' || state === 'pause' ? ' primary' : ''}`;
    slower.textContent = L('Slower', 'Langsamer');
    slower.hidden = state === 'wait' || still;
    slower.setAttribute('aria-pressed', String(slow && state !== 'done'));
    canvas.setAttribute('aria-label', clip.alt);
    root.dataset.state = state;
  }

  function set(next: State): void {
    const was = state === 'play';
    state = next;
    if (was !== (next === 'play')) opts.onPlay?.(next === 'play');
    words();
    buttons();
    draw();
  }

  /** The microphone rests a little longer than the sound: what is on its way from the speakers, and the room. */
  const letHear = (after: number): void => {
    if (sounding()) engine.rest(after + engine.speakerLatency() + 0.2);
  };

  function hush(over: number): void {
    cancelAnimationFrame(raf);
    voices.hush(over);
    sent = new Set();
    letHear(over);
  }

  function frame(now: number): void {
    if (gone) return;
    if (!root.isConnected) return destroy();
    if (state !== 'play') return;
    if (left > 0) {
      // the first pictures of a clip may take long to paint: then the dissolve takes longer too, rather than being skipped
      left -= Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      if (sounding()) engine.rest(0.5);
      draw();
      raf = requestAnimationFrame(frame);
      return;
    }
    const before = at;
    at = onwards(legs, at, Math.max(0, now - last) / 1000, speed());
    last = now;
    if (at.leg !== before.leg) sent = new Set();
    if (at.leg >= legs.length) return finish();
    if (at.leg !== before.leg && legs[at.leg].from !== legs[at.leg - 1].to) {
      at = { leg: at.leg, t: legs[at.leg].from, held: 0 };
      dissolve();
    }
    if (sounding()) engine.rest(0.5);
    // sounds are announced a moment ahead, on the audio clock, and earlier by what the way out takes: they are
    // heard on the landing, not a frame or a loudspeaker later
    const late = sounding() ? voices.late : 0;
    for (const s of soundsAhead(clip, legs, at, speed()))
      if (!sent.has(s.i) && s.in < AHEAD + late) {
        sent.add(s.i);
        voices.play(clip.sounds[s.i], s.in - late, legs[at.leg].rate * speed());
      }
    // one of the coming sounds is made per frame, so that none of them has to be made in the middle of a movement
    clip.sounds.some((s) => voices.prepare(s));
    words();
    draw();
    raf = requestAnimationFrame(frame);
  }

  function roll(): void {
    set('play');
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function play(): void {
    if (gone || state === 'play') return;
    if (less.matches) return state === 'pause' ? step(1) : step(1, true);
    engine.stopDemo();
    if (sounding()) {
      engine.rest(0.5);
      // the first sounds before the clock starts, the others along the way
      clip.sounds.slice(0, 2).forEach((s) => voices.prepare(s));
    }
    if (state !== 'pause') {
      dissolve();
      at = { leg: 0, t: legs[0]?.from ?? 0, held: 0 };
    }
    sent = new Set();
    // going on from a pause: what lay on this very moment has sounded
    if (state === 'pause') soundsAhead(clip, legs, at, speed()).forEach((s) => s.in <= 0 && sent.add(s.i));
    roll();
  }

  function pause(): void {
    if (state !== 'play') return;
    hush(0.06);
    left = 0;
    set('pause');
  }

  function finish(): void {
    hush(0.35);
    dissolve();
    at = { leg: 0, t: clip.rest, held: 0 };
    seen = true;
    slow = false;
    set('done');
    last = performance.now();
    if (left > 0) raf = requestAnimationFrame(settle);
    opts.onEnd?.();
  }

  function stop(): void {
    if (state === 'wait' || state === 'done') return;
    hush(0.06);
    left = 0;
    at = { leg: 0, t: clip.rest, held: 0 };
    slow = false;
    set(seen ? 'done' : 'wait');
  }

  /** To the next stop, or the one before, and stand there. Past the last one the pass is over. */
  function step(by: 1 | -1, first = false): void {
    const stops = legs.map((l, i) => (l.stop >= 0 ? i : -1)).filter((i) => i >= 0);
    if (!stops.length) return finish();
    const idle = first || state === 'wait' || state === 'done';
    const there = legs[at.leg] && at.t >= legs[at.leg].to - 1e-6;
    const k = idle ? (by > 0 ? stops[0] : undefined) : by > 0 ? stops.find((i) => i > at.leg || (i === at.leg && !there)) : stops.filter((i) => i < at.leg).at(-1);
    if (k === undefined) return by > 0 ? finish() : undefined;
    hush(0.06);
    left = 0;
    const l = legs[k];
    const from = idle || by < 0 ? l.from : at.t;
    at = { leg: k, t: l.to, held: l.hold };
    set('pause');
    // what sounds on the way to this picture is heard beside it, in its own time
    if (by < 0) return;
    const heard = clip.sounds.filter((s) => s.t <= l.to && (s.t > from || (k === 0 && s.t === from)));
    heard.forEach((s) => voices.play(s, s.t - heard[0].t));
    if (heard.length) engine.rest(Math.max(...heard.map((s) => s.t - heard[0].t + s.dur)) + engine.speakerLatency() + 0.2);
  }

  const toggle = (): void => (state === 'play' ? pause() : play());
  main.onclick = (e) => {
    // pressed with the mouse the button does not keep the focus: afterwards Space is the screen's again
    if (e.detail) main.blur();
    toggle();
  };
  canvas.onclick = toggle;
  slower.onclick = () => {
    slow = state === 'done' ? true : !slow;
    if (state === 'done') play();
    else buttons();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (!root.isConnected) return destroy();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, select, textarea')) return;
    const inside = !!t && root.contains(t);
    const active = state === 'play' || state === 'pause';
    // while the picture is what the player is busy with the keys are the stage's; before it was seen its Space
    // is the page's first thing to do; afterwards the screen has its keys back
    if (!active && !inside && (opts.compact || seen || !root.getClientRects().length)) return;
    if (e.key === ' ' || e.key === 'Enter') {
      if (t?.closest?.('a, button')) return; // that button's own click
      if (!e.repeat) toggle();
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && (active || inside)) step(e.key === 'ArrowRight' ? 1 : -1);
    else if (e.key === 'Escape' && active) stop();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onHide = (): void => {
    if (!root.isConnected) return destroy();
    if (document.hidden) pause();
  };
  const onLess = (): void => {
    if (!root.isConnected) return destroy();
    if (state === 'play') pause();
    buttons();
    draw();
  };
  const watch = new ResizeObserver(measure);
  watch.observe(pic);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', measure);
  document.addEventListener('visibilitychange', onHide);
  less.addEventListener('change', onLess);
  // letters painted before the app's type has arrived would stay in another one
  void document.fonts?.ready.then(() => !gone && draw());

  function destroy(): void {
    if (gone) return;
    const moving = state === 'play';
    if (moving || state === 'pause') hush(0.06);
    gone = true;
    state = 'done';
    cancelAnimationFrame(raf);
    watch.disconnect();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', measure);
    document.removeEventListener('visibilitychange', onHide);
    less.removeEventListener('change', onLess);
    root.remove();
    if (moving) opts.onPlay?.(false);
  }

  set('wait');
  measure();
  return {
    play,
    stop,
    show(next: Clip): void {
      if (gone) return;
      if (state === 'play' || state === 'pause') hush(0.06);
      left = 0;
      clip = next;
      legs = legsOf(next);
      at = { leg: 0, t: next.rest, held: 0 };
      slow = false;
      seen = false;
      set('wait');
    },
    destroy,
    get playing(): boolean {
      return state === 'play';
    },
  };
}
