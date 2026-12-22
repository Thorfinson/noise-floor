/**
 * A piece of the piano as bars that come down onto their keys: what there is to draw, worked out without a
 * screen. The lesson thinks in phrases and steps, one phrase at a time; bars fall through the end of a phrase
 * without a stop, so here every note gets its moment counted from the first of the phrases asked for, and every
 * chord is taken apart into its keys, each with the hand and the finger that strikes it.
 *
 * Moments and lengths are in note units, never in seconds: at a slower tempo the same picture falls slower. A bar
 * is as long as the staff view writes the note (ui/staff.ts), the left hand's too: one length in every view.
 */
import { stepKeys, type PianoNote } from './content';
import { isBlackKey, keyName, pianoChord, whiteStep } from './theory';

export type Hand = 'left' | 'right';

/** What falls: the phrases of a piece (a Material is one as it stands), or of a finger pattern (phraseOf). */
export interface FallMusic {
  /** clicks to a bar, and note units to a click */
  count: number;
  beat: number;
  lines: { steps: { at: number; key?: PianoNote }[]; units: number; clicks: { u: number; accent: boolean }[] }[];
}

/** Keys one after the other without a clock, as the finger gym asks for them: each one beat long. */
export function phraseOf(keys: PianoNote[], hand: Hand): FallMusic['lines'][number] {
  let at = 0;
  const steps = keys.map((k) => {
    const s = { at, key: hand === 'left' ? { ...k, left: true } : k };
    at += k.len ?? 1;
    return s;
  });
  return { steps, units: at, clicks: [] };
}

/** One bar: one key struck once. */
export interface FallBar {
  midi: number;
  hand: Hand;
  /** the finger, 1 the thumb */
  fg: number;
  at: number;
  len: number;
  /** the step it belongs to, counted through all the phrases of the score (as the lesson counts a take) */
  step: number;
  /** another bar on the same key begins where this one ends: a gap is left between the two */
  tied: boolean;
  /** the hand no longer lies where it lay: its number stands in a ring */
  moves: boolean;
  /** the hand jumps to this key, further than the eye finds by itself: from which key, and how many white keys (down negative) */
  leap: { from: number; by: number } | null;
  /** the first bar of its hand in this phrase, where both hands play: it carries the letter of the hand */
  first: boolean;
}

/** What is struck at one moment. */
export interface FallStep {
  at: number;
  len: number;
  /** which of the phrases of the score, counted from 0 */
  phrase: number;
  keys: number[];
  /** what is left out together (gapsOf): the note, or a chord as long as it is struck again; counted in the phrase */
  unit: number;
}

export interface FallScore {
  bars: FallBar[];
  steps: FallStep[];
  /** the beats, the first of a bar strong */
  beats: { u: number; strong: boolean }[];
  /** chords as they come, for the margin: struck, or broken into their keys */
  chords: { u: number; id: string }[];
  /** where each phrase begins, and where the last one ends */
  starts: number[];
  end: number;
  /** both hands play */
  both: boolean;
}

/** Further than this many white keys, a player no longer finds the next key by feel but has to look for it. */
const FAR_OFF = 4;
/** From this many white keys on the hand has moved; one key is a finger stretched. */
const MOVED = 2;
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** These phrases of the material, one after the other, as they are played in a take. */
export function fallScore(m: FallMusic, phrases: number[]): FallScore {
  const bars: FallBar[] = [];
  const steps: FallStep[] = [];
  const beats: FallScore['beats'] = [];
  const chords: FallScore['chords'] = [];
  const starts: number[] = [];
  const last: Partial<Record<Hand, { key: number; home: number }>> = {};
  const both = phrases.some((li) => m.lines[li].steps.some((s) => s.key!.bass || s.key!.left)) && phrases.some((li) => m.lines[li].steps.some((s) => !s.key!.left));
  let u0 = 0;
  phrases.forEach((li, phrase) => {
    const l = m.lines[li];
    const begun = new Set<Hand>();
    let unit = -1;
    let run = '';
    let over: string | undefined;
    starts.push(u0);
    for (const c of l.clicks) beats.push({ u: u0 + c.u, strong: c.accent });
    l.steps.forEach((s, i) => {
      const n = s.key!;
      const at = u0 + s.at;
      const len = (l.steps[i + 1]?.at ?? l.units) - s.at;
      const keys = stepKeys(n);
      const fingers = n.chord ? pianoChord(n.chord).fingers : n.bass ? [5, n.fg ?? 1] : [n.fg ?? 0];
      const hands = keys.map((_, k): Hand => (n.left || (n.bass && k === 0) ? 'left' : 'right'));
      // the name of a chord stands in the margin where it begins, and once more at the start of a phrase
      const named = n.chord ?? (n.left ? undefined : n.over);
      if (named && (named !== over || i === 0)) chords.push({ u: at, id: named });
      if (named) over = named;
      // a chord struck again and again is one thing to know, as long as its bar of music lasts
      const bar = l.clicks.filter((c) => c.accent && c.u <= s.at + 1e-6).length;
      const now = n.chord ? `${n.chord}|${bar}` : `#${i}`;
      if (now !== run) unit++;
      run = now;
      for (const hand of ['left', 'right'] as const) {
        const k = hands.indexOf(hand);
        if (k < 0) continue;
        // where the thumb of the right hand (the little finger of the left) would lie: the hand's place
        const home = whiteStep(keys[k]) - (hand === 'right' ? (fingers[k] || 1) - 1 : 5 - (fingers[k] || 5));
        const was = last[hand];
        const moves = !!was && Math.abs(home - was.home) >= MOVED;
        const by = was ? whiteStep(keys[k]) - whiteStep(was.key) : 0;
        keys.forEach((midi, j) => {
          if (hands[j] !== hand) return;
          bars.push({ midi, hand, fg: fingers[j] ?? 0, at, len, step: steps.length, tied: false, moves, leap: j === k && moves && Math.abs(by) > FAR_OFF ? { from: was!.key, by: Math.sign(by) * Math.round(Math.abs(by)) } : null, first: both && !begun.has(hand) });
        });
        begun.add(hand);
        last[hand] = { key: keys[k], home };
      }
      steps.push({ at, len, phrase, keys, unit });
    });
    u0 += l.units;
  });
  // bars that follow each other on one key: found by the moment a bar begins, not by looking at every pair
  const begins = new Set(bars.map((b) => `${b.midi}|${Math.round(b.at * 1000)}`));
  for (const b of bars) b.tied = begins.has(`${b.midi}|${Math.round((b.at + b.len) * 1000)}`);
  return { bars, steps, beats, chords, starts, end: u0, both };
}

/** The step that sounds at a moment: the last one begun; -1 before the first. */
export function stepAt(s: FallScore, u: number): number {
  let k = -1;
  while (k + 1 < s.steps.length && s.steps[k + 1].at <= u + 1e-6) k++;
  return k;
}

/** The names of the keys a piece uses, spelled as the chord they first belong to spells them (B♭ in F, not A♯). */
export function fallNames(m: FallMusic): Map<number, string> {
  const out = new Map<number, string>();
  let over: string | undefined;
  for (const l of m.lines)
    for (const s of l.steps) {
      const n = s.key!;
      if (n.over) over = n.over;
      if (n.chord) over = undefined;
      for (const k of stepKeys(n)) if (!out.has(k)) out.set(k, keyName(k, n.chord ?? over, false));
    }
  return out;
}

/** Note units in a bar of music: from one heavy click to the next, where the piece has them; else what is counted in. */
export function barUnits(m: FallMusic): number {
  for (const l of m.lines) {
    const heavy = l.clicks.filter((c) => c.accent);
    if (heavy.length > 1) return heavy[1].u - heavy[0].u;
  }
  return m.count * m.beat;
}

/** The least room a white key needs, so that a finger can be found on it by eye from the bench, in pixels. */
export const KEY_MIN = 26;

/** The keyboard drawn for a piece: how wide a white key is, how many there are, and which white key comes first in each phrase of the piece. */
export interface KeyFit {
  key: number;
  whites: number;
  /** counted as whiteStep does; the same for every phrase where the whole piece fits */
  from: number[];
  whole: boolean;
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
/** The white key with this number (whiteStep the other way round). */
export const whiteKey = (s: number): number => Math.floor(s / 7) * 12 + WHITE[((s % 7) + 7) % 7];

/** The white keys these notes need, first and last. */
const spanOf = (midis: number[]): [number, number] => [Math.floor(Math.min(...midis.map(whiteStep))), Math.ceil(Math.max(...midis.map(whiteStep)))];

/**
 * The keyboard for a piece in this much width. Where all of its keys fit at KEY_MIN or more it is shown whole and
 * never moves. Otherwise a stretch as wide as fits is shown and moves between phrases, as seldom as may be: a
 * keyboard that moves costs the player their place on it.
 */
export function keyFit(m: FallMusic, width: number, o: { least?: number; most?: number; atLeast?: number; roomy?: number } = {}): KeyFit {
  const { least = KEY_MIN, most = 76, atLeast = 0, roomy = 40 } = o;
  const spans = m.lines.map((l) => spanOf(l.steps.flatMap((s) => stepKeys(s.key!))));
  let a = Math.min(...spans.map((s) => s[0]));
  let b = Math.max(...spans.map((s) => s[1]));
  const room = Math.floor(width / least);
  if (b - a + 1 <= room) {
    // whole groups of black keys show where one is: the edges go out to a C or F, and to an E or B, where there is room
    const mod = (s: number): number => ((s % 7) + 7) % 7;
    const cap = Math.min(room, Math.max(b - a + 1, Math.floor(width / roomy)));
    let turn = 0;
    while (b - a + 1 < atLeast && b - a + 1 < cap) turn++ % 2 ? a-- : b++;
    for (let i = 0; i < 3 && ![0, 3].includes(mod(a)) && b - a + 1 < cap; i++) a--;
    for (let i = 0; i < 3 && ![2, 6].includes(mod(b)) && b - a + 1 < cap; i++) b++;
    const whites = b - a + 1;
    return { key: Math.min(most, width / whites), whites, from: spans.map(() => a), whole: true };
  }
  const whites = Math.max(room, ...spans.map(([lo, hi]) => hi - lo + 1));
  const from: number[] = [];
  let was: number | null = null;
  let k = 0;
  while (k < spans.length) {
    let [lo, hi] = spans[k];
    let e = k + 1;
    while (e < spans.length && Math.max(hi, spans[e][1]) - Math.min(lo, spans[e][0]) + 1 <= whites) {
      lo = Math.min(lo, spans[e][0]);
      hi = Math.max(hi, spans[e][1]);
      e++;
    }
    // anywhere from hi - whites + 1 to lo shows this stretch: as near as may be to the one before
    const want: number = was ?? Math.round((lo + hi - whites + 1) / 2);
    was = Math.min(lo, Math.max(hi - whites + 1, want));
    for (; k < e; k++) from.push(was);
  }
  return { key: width / whites, whites, from, whole: false };
}

/** The short notes of a piece, note units: a few that are shorter still do not decide how it is shown. */
export function shortNote(m: FallMusic): number {
  const lens = m.lines.flatMap((l) => l.steps.map((s, i) => (l.steps[i + 1]?.at ?? l.units) - s.at)).sort((a, b) => a - b);
  return lens[Math.floor(lens.length * 0.06)] ?? m.beat;
}

/**
 * How many note units are in view above the keys: two bars of music. Less where the short notes would be lower
 * than the number written on them (`label`, pixels), but never less than one bar; more on a tall window, where the
 * notes would otherwise only fall faster. The same for the whole piece. A few very short notes do not decide it.
 */
export function lookAhead(m: FallMusic, height: number, label: number): number {
  const bar = barUnits(m);
  const short = shortNote(m);
  // on a tall window a beat is not drawn higher than this
  const tall = Math.min(3 * bar, (height * m.beat) / 56);
  return Math.max(bar, Math.min(Math.max(2 * bar, tall), (height * short) / label));
}

/** The levels of leaving gaps: none, a third of the notes, two thirds, all but the first of each bar, all of them. */
export const GAP_LEVELS = 5;

/**
 * The way out of the bars: which steps come without theirs. Level 1 leaves out every third, 2 two of three, 3 all
 * but the first of each bar, 4 is from memory. The first of a phrase shows up to level 3, and so does a leap up to
 * level 2, so that nobody has to guess where to begin. A chord struck several times in a bar goes as one.
 */
export function gapsOf(s: FallScore, level: number): Set<number> {
  const out = new Set<number>();
  if (level <= 0) return out;
  const heavy = new Set(s.beats.filter((b) => b.strong).map((b) => Math.round(b.u * 1000)));
  const far = new Set(s.bars.filter((b) => b.leap).map((b) => b.step));
  s.steps.forEach((x, i) => {
    if (level >= 4) return void out.add(i);
    if (x.unit === 0 || (level < 3 && far.has(i))) return;
    if (level === 1 ? x.unit % 3 === 2 : level === 2 ? x.unit % 3 !== 0 : !heavy.has(Math.round(x.at * 1000))) out.add(i);
  });
  return out;
}

/**
 * Has the player dropped out? Yes once every step of about a bar of music (`bar`, note units, and at least two
 * steps) has gone by unplayed, one after the other, up to the last one decided: then the step where that began,
 * to take it up again from there. Otherwise -1.
 */
export function lostAt(states: readonly ('wait' | 'hit' | 'miss')[], steps: readonly { at: number; len: number }[], bar: number): number {
  let i = states.length - 1;
  while (i >= 0 && states[i] === 'wait') i--;
  const end = i >= 0 ? steps[i].at + steps[i].len : 0;
  let from = -1;
  let n = 0;
  for (; i >= 0 && states[i] === 'miss'; i--) {
    n++;
    from = i;
  }
  return n >= 2 && end - steps[from].at >= bar - 1e-6 ? from : -1;
}

/** From a key that was struck to the one that is asked for, in words: a black key by its neighbours, a white one by how far. */
export function wayTo(from: number, to: number, L: (en: string, de: string) => string): string {
  if (isBlackKey(to)) {
    const [a, b] = [keyName(to - 1, undefined, false), keyName(to + 1, undefined, false)];
    return L(`the black key between ${a} and ${b}`, `die schwarze Taste zwischen ${a} und ${b}`);
  }
  const by = whiteStep(to) - whiteStep(from);
  const n = Math.max(1, Math.round(Math.abs(by)));
  const side = by < 0 ? L('left', 'links') : L('right', 'rechts');
  if (same(Math.abs(by), 0.5) || same(Math.abs(by), 1)) return L(`right beside it, on the ${side}`, `gleich daneben, ${side}`);
  return L(`${n} keys further ${side}`, `${n} Tasten weiter ${side}`);
}
