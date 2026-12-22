/**
 * Falling notes: each note of a piece is a bar that comes down onto its own key, as long as the note lasts, and
 * reaches the far edge of the keys at the moment to strike it.
 *
 * Bars and keyboard are one drawing with one scale, so that a bar cannot miss its key, whatever the window. The
 * drawing is made in two steps: fallScene says what there is to see at a moment (no drawing in it, so the tests can
 * ask it), ui/fallpaint.ts puts it on a canvas. Over the canvas lies an empty drawing of the same bars and keys, with
 * their step, key and hand written on them: what the browser checks look at.
 *
 * Colour says which hand and nothing else: the right a full wash of ochre, the left blue, striped and outlined, so
 * that they differ without colour too. That a key was right is a tick on the key; a missed bar turns pale. Nothing
 * here is red.
 */
import type { StepLook } from './draw';
import { typeScale } from './draw';
import { barUnits, fallNames, fallScore, KEY_MIN, keyFit, lookAhead, shortNote, type FallMusic, type FallScore, type Hand } from '../music/falling';
import { chordName, isBlackKey, noteName, whiteStep } from '../music/theory';
import { L } from '../core/i18n';
import { paintFall } from './fallpaint';

/** What is said about the steps when the picture is drawn. */
export interface FallPaint {
  /** as in the other views; 'cur' is the one to strike now */
  look: (step: number) => StepLook;
  /** show what was right and what was missed; off for a performance and while the app plays */
  marks?: boolean;
  /** steps without their bar (gapsOf), as far as they have not shown themselves again */
  gaps?: ReadonlySet<number>;
  /** nothing on show gives the notes away: by ear */
  hidden?: boolean;
  /** the key is asked for now, however far above the line its bar stands: the sign a take waits for */
  asked?: boolean;
}

export interface FallOptions {
  /** the whole piece: its keys are shown */
  music: FallMusic;
  /** which of its phrases are on show, in the order they are played */
  phrases: number[];
  /**
   * A take with the click, in note units: how long the count-in runs before the first moment (lead) and how long
   * the picture runs on after the end (tail). Until the count has come that near, the first bar stands in view.
   * A loop shows its notes once more above its end, just where they stand when it begins again.
   */
  run?: { lead: number; tail: number; loop: boolean };
  /** the phrase that comes after these: it stands pale behind their end, so that the picture is not empty there */
  after?: number;
  /** finger numbers on the bars */
  fingers: boolean;
  /** names on every white key; the black keys of the piece, the Cs and the key to strike have theirs always */
  names: boolean;
}

export interface FallView {
  readonly score: FallScore;
  /** the keys are too narrow to find by eye: the hint to turn the phone is of use */
  readonly narrow: boolean;
  /** where the player is: the moment last asked for, also on the way there and while the app plays */
  readonly place: number;
  /** draws bars and keys as they stand; called when a look changes, not for every frame */
  paint(p: FallPaint): void;
  /** the moment at the line, in note units of the score; before a take not further off than the first bar is in view */
  move(u: number): void;
  /** where a take waits for its sign */
  ready(): void;
  /** from where it stands to a moment, in a quarter of a second (at once where motion is unwelcome) */
  glide(u: number): void;
  /** the app plays: the picture runs along with `moment()` and lights what sounds, until that returns null */
  follow(moment: () => number | null, then?: () => void): void;
  /** another key was heard while this one is waited for: a sign on it, and an arrow to the right one, for a moment */
  nudge(heard: number): void;
  /** in a take, a key that is nowhere near in the music: a quiet sign on it */
  other(heard: number): void;
  free(): void;
}

/** The least height of a bar that still carries its number, in pixels from one bar to the next. */
const LABEL = 23;
/** Two bars on one key never touch: this much is taken from the end of the first; any other bar ends a hair early. */
const GAP = 6;
const HAIR = 2;
/** How long the way to the next key takes, how long a tick stands, how long the sign on another key: milliseconds. */
const GLIDE = 260;
const TICKED = 600;
const NUDGED = 1800;
const OTHER = 700;
/** The top of the picture, where the bars come out of the paper: nothing is fully seen there yet, pixels. */
const FADE = 34;

const ease = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/** Where everything lies, worked out from the room there is; lengths in pixels. */
export interface FallGeo {
  w: number;
  h: number;
  /** where the bars arrive: the strip of felt at the far end of the keys */
  line: number;
  /** top and height of the keys */
  kb: number;
  kbH: number;
  /** width of a white key, how many are shown, where the first begins */
  key: number;
  whites: number;
  x0: number;
  /** the white key the picture begins with, for each phrase on show */
  from: number[];
  whole: boolean;
  /** room beside a key on either side */
  air: number;
  /** the margin on the left, for the names of the chords; 0 without */
  gut: number;
  /** a phone: smaller signs */
  small: boolean;
  /** note units in view above the line, their height, and that of a beat */
  view: number;
  perUnit: number;
  perBeat: number;
  /** the finger numbers on white and black keys, and the names of the keys, pixels */
  number: number;
  numberBlack: number;
  name: number;
}

export function fallGeo(o: Pick<FallOptions, 'music' | 'phrases'>, w: number, h: number): FallGeo {
  const k = typeScale();
  const small = w < 600;
  const chords = o.music.lines.some((l) => l.steps.some((s) => s.key!.chord || s.key!.over));
  // the names of the chords stand in the margin, where there is room for one; the keys come first
  let gut = chords ? (small ? 38 : 58) : 0;
  const right = small ? 2 : o.phrases.length > 1 ? 26 : 4;
  const fit = (g: number): ReturnType<typeof keyFit> => keyFit(o.music, w - g - right - (g ? 0 : small ? 2 : 4), { most: small ? 90 : 76, atLeast: small ? 0 : 15, roomy: small ? 34 : 44 });
  let f = fit(gut);
  if (small && gut && f.key < 30) {
    gut = 0;
    f = fit(0);
  }
  const kbH = Math.round(Math.min(210, Math.max(h < 300 ? Math.min(74, h * 0.4) : 98, h * (small ? 0.24 : 0.25))));
  const kb = h - kbH - 3;
  const line = kb - 7;
  const total = f.key * f.whites;
  const left = gut || (small ? 2 : 4);
  const x0 = Math.max(left, Math.min(w - right - total, left + (w - left - right - total) / 2));
  const view = lookAhead(o.music, line, LABEL * k);
  // as large as the key is wide, but no higher than the short bars it stands on
  const number = Math.round(Math.min(27 * k, Math.max(13, Math.min(f.key * 0.56, ((shortNote(o.music) * line) / view) * 0.95))));
  return { w, h, line, kb, kbH, key: f.key, whites: f.whites, x0, from: o.phrases.map((li) => f.from[li]), whole: f.whole, air: f.key < 34 ? 1 : 1.5, gut, small, view, perUnit: line / view, perBeat: (line / view) * o.music.beat, number, numberBlack: Math.round(Math.min(number, f.key * 0.62 * 0.78)), name: Math.round(Math.min(20 * k, Math.max(11, f.key * 0.46))) };
}

/** Middle and width of a key, with this white key at the left edge. */
export function keyPlace(g: FallGeo, from: number, midi: number): { mid: number; w: number } {
  return { mid: g.x0 + (whiteStep(midi) + 0.5 - from) * g.key, w: isBlackKey(midi) ? g.key * 0.62 : g.key - 2 * g.air };
}

/**
 * How far above the line the picture stands before a take: all of the count-in, or as far as the first bar still
 * is in view with its whole length.
 */
export function restOf(g: FallGeo, score: FallScore, run: FallOptions['run']): number {
  if (!run) return 0;
  const first = score.steps[0];
  return Math.max(0, Math.min(run.lead, g.view - (first ? first.at + first.len : 0) - (FADE * 0.8) / g.perUnit));
}

/** Which white key the picture begins with at a moment: between two phrases it slides to the next stretch while the last note lasts. */
export function fromAt(g: FallGeo, score: FallScore, at: number): number {
  let i = 0;
  while (i + 1 < score.starts.length && score.starts[i + 1] <= at + 1e-6) i++;
  const a = g.from[i];
  const b = g.from[i + 1] ?? a;
  if (a === b) return a;
  const end = score.starts[i + 1];
  const last = score.steps.filter((s) => s.phrase === i).pop()!.at;
  return a + (b - a) * ease(((at - last) / Math.max(1e-6, end - last) - 0.12) / 0.63);
}

export interface SceneBar {
  step: number;
  midi: number;
  hand: Hand;
  fg: number;
  at: number;
  len: number;
  /** taken from its end, pixels */
  trim: number;
  look: StepLook;
  alpha: number;
  /** its key was struck: the colour is full */
  struck: boolean;
  moves: boolean;
  letter: string;
  /** a round of the loop that is still to come */
  again: boolean;
}
export interface SceneKey {
  hand: Hand;
  /** how strongly it is lit, 0 to 1 */
  tint: number;
  /** to strike now */
  ring: boolean;
  /** the one after it */
  next: boolean;
  /** it sounds, or was just heard */
  down: boolean;
}
export interface FallScene {
  at: number;
  from: number;
  /** only the names chosen */
  fingers: boolean;
  names: boolean;
  bars: SceneBar[];
  /** a note without its bar; band: a pale stripe over all the keys as long as it lasts, else one small mark; now: its turn */
  gaps: { step: number; at: number; len: number; band: boolean; now: boolean }[];
  /** from a bar down to its key */
  guides: { midi: number; hand: Hand; at: number; strength: number }[];
  lines: { u: number; kind: 'phrase' | 'bar' | 'beat'; label: string }[];
  /** the count before a take, coming down with the bars */
  counts: { u: number; text: string }[];
  leaps: { from: number; midi: number; hand: Hand; at: number; up: boolean; text: string }[];
  /** a note outside the stretch of keys on show */
  flags: { at: number; hand: Hand; left: boolean; name: string }[];
  /** chords in the margin: where each begins and ends */
  chords: { name: string; at: number; end: number }[];
  keys: Map<number, SceneKey>;
  marks: { midi: number; good: boolean }[];
  /** the arrow from a wrong key to the right one */
  point: { from: number; to: number } | null;
}

/** What is on show at a moment, besides what the lesson says about the steps. */
export interface FallNow {
  at: number;
  paint: FallPaint;
  /** the app plays: what sounds is a key held down */
  sounds?: boolean;
  /** the count comes down with the bars: only while a take runs */
  counts?: boolean;
  /** keys with a tick on them, and keys that were another one than asked for */
  ticked?: number[];
  others?: number[];
  /** a key that was heard in place of the one waited for */
  heard?: number;
}

/** What there is to see at a moment. */
export function fallScene(score: FallScore, g: FallGeo, o: FallOptions, now: FallNow): FallScene {
  const { look, marks, gaps, hidden } = now.paint;
  const { beat } = o.music;
  const at = now.at;
  const from = fromAt(g, score, at);
  const ahead = at + g.view;
  const inView = (u: number, len: number): boolean => u <= ahead && u + len >= at - 1e-6;
  const cur = score.steps.findIndex((_, i) => look(i) === 'cur');
  const next = cur < 0 ? -1 : score.steps.findIndex((_, i) => i > cur && look(i) === 'up');
  const away = (i: number): boolean => i >= 0 && (!!hidden || (!!gaps?.has(i) && look(i) !== 'done' && look(i) !== 'miss'));
  const wall = !!hidden || (!!gaps && gaps.size > 0.72 * score.steps.length);
  const rest = restOf(g, score, o.run);
  /** what stands behind the end: the next round of a loop just where it will begin, or the phrase after this one */
  const behind: { s: FallScore; up: number; phrases: number[] } | null = o.run?.loop
    ? { s: score, up: score.end + o.run.tail + rest, phrases: o.phrases }
    : o.after !== undefined && at + g.view > score.end
      ? { s: fallScore(o.music, [o.after]), up: score.end, phrases: [o.after] }
      : null;

  const bars: SceneBar[] = [];
  const holes: FallScene['gaps'] = [];
  const lines: FallScene['lines'] = [];
  const counts: FallScene['counts'] = [];
  const leaps: FallScene['leaps'] = [];
  const flags: FallScene['flags'] = [];
  for (const { s: sc, up, phrases } of [{ s: score, up: 0, phrases: o.phrases }, ...(behind ? [behind] : [])]) {
    const again = up > 0;
    for (const b of sc.bars) {
      const u = b.at + up;
      if (!inView(u, b.len)) continue;
      const lk = again ? 'up' : look(b.step);
      if (lk === 'off') continue;
      if (hidden || (gaps?.has(b.step) && (again ? sc === score : away(b.step)))) {
        // one mark for a step, however many keys it has: that something comes, when and for how long, but not where
        if (holes[holes.length - 1]?.step !== b.step || holes[holes.length - 1].at !== u) holes.push({ step: b.step, at: u, len: b.len, band: !wall, now: !again && b.step === cur });
        continue;
      }
      const struck = lk === 'done' || (!!now.sounds && u <= at);
      bars.push({ step: b.step, midi: b.midi, hand: b.hand, fg: b.fg, at: u, len: b.len, trim: b.tied ? Math.max(3, Math.min(GAP, 0.18 * b.len * g.perUnit)) : HAIR, look: lk, alpha: again ? 0.4 : lk === 'miss' && marks ? 0.3 : 1, struck, moves: b.moves, letter: b.first && !again ? (b.hand === 'left' ? 'L' : 'R') : '', again });
      if (b.leap && !again && u > at - 0.02 && lk !== 'done') {
        const far = Math.abs(b.leap.by);
        leaps.push({ from: b.leap.from, midi: b.midi, hand: b.hand, at: u, up: b.leap.by > 0, text: L(`${far} keys`, `${far} Tasten`) });
      }
      if (!g.whole && u > at) {
        const s = whiteStep(b.midi);
        const left = s < from - 0.85;
        if ((left || s > from + g.whites - 0.15) && !flags.some((f) => f.left === left && u - f.at < 4 * beat)) flags.push({ at: u, hand: b.hand, left, name: noteName(b.midi) });
      }
    }
    for (const b of sc.beats) if (inView(b.u + up, 0) && !sc.starts.some((s) => Math.abs(s - b.u) < 1e-6)) lines.push({ u: b.u + up, kind: b.strong ? 'bar' : 'beat', label: '' });
    sc.starts.forEach((s, i) => inView(s + up, 0) && lines.push({ u: s + up, kind: 'phrase', label: score.starts.length > 1 ? String(phrases[i] + 1) : '' }));
    if (o.run && (again ? sc === score : now.counts)) {
      const first = o.music.lines[o.phrases[0]].clicks[0]?.u ?? 0;
      for (let k = 0; k < o.music.count; k++) {
        const u = first + (k - o.music.count) * beat + up;
        if (inView(u, 0)) counts.push({ u, text: String(k + 1) });
      }
    }
  }
  if (inView(score.end, 0)) lines.push({ u: score.end, kind: 'phrase', label: '' });

  const keys = new Map<number, SceneKey>();
  const guides: FallScene['guides'] = [];
  const of = (i: number): FallScore['bars'] => score.bars.filter((b) => b.step === i);
  if (cur >= 0 && !away(cur)) {
    if (next >= 0 && !away(next) && !now.sounds && score.steps[next].phrase === score.steps[cur].phrase)
      for (const b of of(next)) {
        keys.set(b.midi, { hand: b.hand, tint: 0, ring: false, next: true, down: false });
        guides.push({ midi: b.midi, hand: b.hand, at: b.at, strength: 0.4 });
      }
    // lit as its bar comes near, in a few steps; before that it is the one to come
    const far = now.paint.asked ? 0 : (score.steps[cur].at - at) / beat;
    const tint = now.sounds ? 1 : Math.round(ease(1.1 - far / 0.9) * 5) / 5;
    for (const b of of(cur)) {
      keys.set(b.midi, { hand: b.hand, tint, ring: !now.sounds && far < 0.35, next: tint === 0, down: !!now.sounds && at < b.at + b.len * 0.92 });
      if (!now.sounds) guides.push({ midi: b.midi, hand: b.hand, at: b.at, strength: 0.75 });
    }
  }
  for (const m of now.ticked ?? []) keys.set(m, { hand: score.bars.find((b) => b.midi === m && look(b.step) === 'done')?.hand ?? 'right', tint: 1, ring: false, next: false, down: true });

  let point: FallScene['point'] = null;
  if (now.heard !== undefined && cur >= 0 && !away(cur)) {
    const to = [...score.steps[cur].keys].sort((a, b) => Math.abs(a - now.heard!) - Math.abs(b - now.heard!))[0];
    if (to !== now.heard) point = { from: now.heard, to };
  }
  const shown = score.chords.filter((c) => !hidden && !away(score.steps.findIndex((s) => s.at >= c.u - 1e-6)));
  return {
    at,
    from,
    fingers: o.fingers,
    names: o.names,
    bars,
    gaps: holes,
    guides,
    lines,
    counts,
    leaps,
    flags,
    chords: shown.map((c, i) => ({ name: chordName(c.id, true), at: c.u, end: shown[i + 1]?.u ?? score.end })).filter((c) => c.at <= ahead && c.end > at + 1e-6),
    keys,
    marks: [...(now.others ?? []).map((midi) => ({ midi, good: false })), ...(now.ticked ?? []).map((midi) => ({ midi, good: true }))],
    point,
  };
}

/** The same picture as empty shapes that say what they are: for the browser checks, which cannot look into a canvas. */
function hooks(g: FallGeo, o: FallOptions, s: FallScene): string {
  const y = (u: number): number => -u * g.perUnit;
  let out = '<g class="fmove">';
  for (const b of s.bars) {
    const p = keyPlace(g, s.from, b.midi);
    const high = Math.max(1, b.len * g.perUnit - b.trim);
    out += `<rect class="${b.again ? 'fagain' : 'fb'}" data-step="${b.step}" data-midi="${b.midi}" data-hand="${b.hand}" data-look="${b.look}"${o.fingers && b.fg ? ` data-fg="${b.fg}"` : ''} x="${(p.mid - p.w / 2).toFixed(1)}" y="${(y(b.at) - high).toFixed(1)}" width="${p.w.toFixed(1)}" height="${high.toFixed(1)}"/>`;
  }
  for (const h of s.gaps) out += `<rect class="fgap" data-step="${h.step}" x="${g.x0}" y="${(y(h.at + h.len) + HAIR).toFixed(1)}" width="${g.key * g.whites}" height="${Math.max(1, h.len * g.perUnit - HAIR)}"/>`;
  out += '</g>';
  const lo = Math.floor(s.from);
  for (let k = 0; k < g.whites; k++)
    for (const d of [0, 0.5]) {
      const m = Math.floor((lo + k) / 7) * 12 + [0, 1, 2, 3, 4, -1, 5, 6, 7, 8, 9, 10, 11, -1][(((lo + k) % 7) + 7) % 7 * 2 + (d ? 1 : 0)];
      if (d && ((((lo + k) % 7) + 7) % 7 === 2 || (((lo + k) % 7) + 7) % 7 === 6)) continue;
      const p = keyPlace(g, s.from, m);
      const st = s.keys.get(m);
      out += `<rect class="fk" data-midi="${m}"${st && st.tint > 0 ? ' data-hot' : ''}${st?.next ? ' data-next' : ''} x="${(p.mid - p.w / 2).toFixed(1)}" y="${g.kb}" width="${p.w.toFixed(1)}" height="${(d ? 0.63 : 1) * g.kbH}"/>`;
    }
  for (const k of s.marks) out += `<rect class="${k.good ? 'ftick' : 'fother'}" data-midi="${k.midi}" x="${keyPlace(g, s.from, k.midi).mid - 6}" y="${g.kb}" width="12" height="12"/>`;
  if (s.point) out += `<rect class="farrow" data-from="${s.point.from}" data-to="${s.point.to}" x="${Math.min(keyPlace(g, s.from, s.point.from).mid, keyPlace(g, s.from, s.point.to).mid)}" y="${g.kb}" width="10" height="10"/>`;
  return `${out}<rect class="fline" x="${g.x0}" y="${g.line}" width="${g.key * g.whites}" height="1"/>`;
}

/** Falling notes for some phrases of a piece, drawn into this element, which keeps its place and size. */
export function fallView(el: HTMLElement, o: FallOptions): FallView {
  el.innerHTML = '<canvas></canvas><svg aria-hidden="true"></svg>';
  const canvas = el.querySelector('canvas')!;
  const svg = el.querySelector('svg')!;
  const ctx = canvas.getContext('2d')!;
  const score = fallScore(o.music, o.phrases);
  const names = fallNames(o.music);
  const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let g = fallGeo(o, 900, 420);
  let paint: FallPaint = { look: () => 'up' };
  let looks: StepLook[] = [];
  let at = score.steps[0]?.at ?? 0;
  let place = at;
  let raf = 0;
  let timer = 0;
  let sounds = false;
  let counts = false;
  let ticks: { midi: number; until: number }[] = [];
  let others: { midi: number; until: number }[] = [];
  let heard: { midi: number; until: number } | null = null;
  let hooked = '';
  let freed = false;

  function draw(): void {
    if (freed) return;
    const t = performance.now();
    ticks = ticks.filter((k) => k.until > t);
    others = others.filter((k) => k.until > t);
    if (heard && heard.until <= t) heard = null;
    const s = fallScene(score, g, o, { at, paint, sounds, counts, ticked: ticks.map((k) => k.midi), others: [...others.map((k) => k.midi), ...(heard ? [heard.midi] : [])], heard: heard?.midi });
    paintFall(ctx, g, s, names, Math.min(2, devicePixelRatio || 1));
    // the empty shapes are written anew only where the picture has changed; in between they are moved along
    const sig = `${s.bars.map((b) => `${b.step}${b.look}${b.again ? 'a' : ''}`).join()}|${s.gaps.map((h) => h.step).join()}|${[...s.keys].map(([m, k]) => `${m}${k.tint > 0}${k.next}`).join()}|${s.marks.length}|${s.from}|${!!s.point}|${g.w}x${g.h}`;
    if (sig !== hooked) {
      hooked = sig;
      svg.innerHTML = hooks(g, o, s);
    }
    svg.firstElementChild?.setAttribute('transform', `translate(0 ${(g.line + at * g.perUnit).toFixed(2)})`);
    el.dataset.at = at.toFixed(2);
  }
  /** Once a sign has stood long enough, it is taken away again. */
  function fade(ms: number): void {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      draw();
      const left = Math.max(0, ...[...ticks, ...others, ...(heard ? [heard] : [])].map((k) => k.until - performance.now()));
      if (left) fade(left);
    }, ms + 10);
  }
  function stop(): void {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function fit(): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    g = fallGeo(o, Math.max(200, el.clientWidth), Math.max(120, el.clientHeight));
    canvas.width = Math.round(g.w * dpr);
    canvas.height = Math.round(g.h * dpr);
    svg.setAttribute('viewBox', `0 0 ${g.w} ${g.h}`);
    el.dataset.number = String(g.number);
    el.dataset.name = String(g.name);
    el.dataset.line = String(g.line);
    el.dataset.bars = (g.view / barUnits(o.music)).toFixed(2);
    el.classList.toggle('narrow', g.key < KEY_MIN - 0.01);
  }
  function show(p: FallPaint): void {
    const was = looks;
    looks = score.steps.map((_, i) => p.look(i));
    const fresh = p.marks && was.length ? looks.flatMap((lk, i) => (lk === 'done' && was[i] !== 'done' ? score.steps[i].keys : [])) : [];
    if (fresh.length) {
      const until = performance.now() + TICKED;
      ticks = [...ticks.filter((t) => !fresh.includes(t.midi)), ...fresh.map((midi) => ({ midi, until }))];
      heard = null;
      fade(TICKED);
    }
    const now = looks;
    paint = { ...p, look: (i) => now[i] };
    // which hand is asked for: the instruction names its key in that hand's colour
    const hands = new Set(score.bars.filter((b) => looks[b.step] === 'cur').map((b) => b.hand));
    el.dataset.hand = p.hidden ? '' : hands.size > 1 ? 'both' : ([...hands][0] ?? '');
    draw();
  }
  const move = (u: number): void => {
    stop();
    at = place = o.run ? Math.max(u, -restOf(g, score, o.run)) : u;
    counts = true;
    draw();
  };

  const watch = new ResizeObserver(() => {
    if (Math.abs(el.clientWidth - g.w) < 1 && Math.abs(el.clientHeight - g.h) < 1) return;
    const waits = !!o.run && !counts;
    fit();
    if (waits) at = place = -restOf(g, score, o.run);
    draw();
  });
  fit();
  if (o.run) at = place = -restOf(g, score, o.run);
  draw();
  watch.observe(el);
  // the numbers are drawn in the app's own typeface, which may come a moment later
  void document.fonts?.ready.then(draw);

  return {
    score,
    get narrow() {
      return g.key < KEY_MIN - 0.01;
    },
    get place() {
      return place;
    },
    paint: show,
    move,
    ready: () => {
      stop();
      at = place = o.run ? -restOf(g, score, o.run) : (score.steps[0]?.at ?? 0);
      counts = false;
      draw();
    },
    glide: (u) => {
      stop();
      place = u;
      if (calm() || Math.abs(u - at) < 1e-6) {
        at = u;
        return draw();
      }
      const a = at;
      const t0 = performance.now();
      const step = (): void => {
        const p = Math.min(1, (performance.now() - t0) / GLIDE);
        at = a + (u - a) * (1 - (1 - p) ** 3);
        draw();
        raf = p < 1 ? requestAnimationFrame(step) : 0;
      };
      step();
    },
    follow: (moment, then) => {
      stop();
      sounds = true;
      let lit = -2;
      const step = (): void => {
        const u = moment();
        if (u === null) {
          raf = 0;
          sounds = false;
          then?.();
          return;
        }
        at = o.run ? Math.max(u, -restOf(g, score, o.run)) : u;
        let k = -1;
        while (k + 1 < score.steps.length && score.steps[k + 1].at <= u + 1e-6) k++;
        // by ear the picture runs along without its keys
        if (k !== lit) show({ look: (i) => (i < k ? 'done' : i === k ? 'cur' : 'up'), hidden: paint.hidden });
        else draw();
        lit = k;
        raf = requestAnimationFrame(step);
      };
      step();
    },
    nudge: (midi) => {
      heard = { midi, until: performance.now() + NUDGED };
      draw();
      fade(NUDGED);
    },
    other: (midi) => {
      others = [...others.filter((k) => k.midi !== midi), { midi, until: performance.now() + OTHER }];
      fade(OTHER);
    },
    free: () => {
      freed = true;
      stop();
      clearTimeout(timer);
      watch.disconnect();
      el.innerHTML = '';
    },
  };
}

/** The picture as an image, for a page that is read: the handbook. The moment `at` stands at the line. */
export function fallImage(o: FallOptions, w: number, h: number, now: FallNow): string {
  const canvas = document.createElement('canvas');
  const dpr = 2;
  const score = fallScore(o.music, o.phrases);
  const g = fallGeo(o, w, h);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  paintFall(canvas.getContext('2d')!, g, fallScene(score, g, o, now), fallNames(o.music), dpr);
  return canvas.toDataURL();
}

