/**
 * From one chord to the next at the piano: where the keys lie, which finger goes where, and one or two sentences
 * that say so. The sentence and the moving hand (hand/pianoclips.ts) are made from the same plan, so that the words
 * can only say what the fingers do.
 *
 * The near way. The app finds a chord by its name: its root is the first key of that name from middle C up. Taken
 * literally that makes C to A minor a jump of five keys, although two of their three keys are the same. So a change
 * is taught the way it is played: one of the two chords as the app shows it, the other in the inversion that lies
 * nearest to it. Fixed is the chord whose root lies lower, whichever comes first: then the way back is the way there
 * read backwards, and a change practised to and fro stays in one place near middle C.
 *
 * Fingers. Thumb and little finger take the outer keys. In between, the usual rule: a finger one nearer to the
 * thumb or to the little finger where the keys on one side lie a fourth or a second apart. It gives way where a key
 * is in both chords: its finger stays, because a finger that is said to stay must not be another one.
 */
import { L } from '../core/i18n';
import { isBlackKey, pianoChord, whiteStep, type KeyChord } from './theory';

export type Side = 'left' | 'right';

/** The usual fingers for keys struck together, low to high (3 or 4 of them; two are thumb and little finger). */
export function usualFingers(midis: number[], side: Side = 'right'): number[] {
  // counted from the thumb: for the left hand the same question in a mirror
  const gaps = midis.slice(1).map((m, i) => m - midis[i]);
  if (side === 'left') gaps.reverse();
  const second = (g: number): boolean => g <= 2;
  const f = midis.length === 3 ? [1, gaps[1] >= 5 ? 2 : second(gaps[1]) ? 4 : 3, 5]
    : midis.length === 4 ? (second(gaps[2]) ? [1, second(gaps[1]) ? 3 : 2, 4, 5] : [1, 2, 3, 5])
    : midis.length === 2 ? [1, 5]
    : midis.map((_, i) => i + 1);
  return side === 'left' ? f.reverse() : f;
}

/** A chord as the app shows it, for either hand: the right from middle C up, the left the same an octave lower. */
export function rootShape(id: string, side: Side = 'right'): KeyChord {
  const c = pianoChord(id);
  if (side === 'right') return c;
  const midis = c.midis.map((m) => m - 12);
  return { ...c, midis, fingers: usualFingers(midis, 'left') };
}

/** Every way to have the keys of a chord close together, over the stretch of keyboard around these keys. */
function inversions(c: KeyChord, around: number[]): KeyChord[] {
  // a chord with its root doubled at the top (C5) has one tone fewer than keys
  const twice = (c.midis[c.midis.length - 1] - c.midis[0]) % 12 === 0;
  const tones = c.midis.slice(0, twice ? -1 : undefined).map((m, i) => ({ m, name: c.keys[i] }));
  const out: KeyChord[] = [];
  const mid = (Math.min(...around) + Math.max(...around)) / 2;
  for (let i = 0; i < tones.length; i++) {
    const turned = [...tones.slice(i), ...tones.slice(0, i).map((t) => ({ ...t, m: t.m + 12 }))];
    if (twice) turned.push({ ...turned[0], m: turned[0].m + 12 });
    const at = (turned[0].m + turned[turned.length - 1].m) / 2;
    const base = Math.round((mid - at) / 12) * 12;
    for (const by of [base - 12, base, base + 12]) out.push({ ...c, midis: turned.map((t) => t.m + by), keys: turned.map((t) => t.name), fingers: [] });
  }
  return out;
}

/** How far the keys of one chord are from those of the other, in white keys, finger order kept; a key that only one has counts little. */
function distance(a: number[], b: number[]): number {
  if (a.length > b.length) return distance(b, a);
  const x = a.map(whiteStep), y = b.map(whiteStep);
  const walk = (i: number, j: number): number => {
    if (i === x.length) return (y.length - j) * 0.25;
    if (y.length - j < x.length - i) return Infinity;
    return Math.min(Math.abs(x[i] - y[j]) + walk(i + 1, j + 1), 0.25 + walk(i, j + 1));
  };
  return walk(0, 0);
}

/** The fingers for the moving chord: the usual ones, unless a key it shares with the other chord can keep its finger. */
function fingersNextTo(fixed: KeyChord, midis: number[], usual: number[], side: Side): number[] {
  const inner = midis.length === 3 ? [[2], [3], [4]] : midis.length === 4 ? [[2, 3], [2, 4], [3, 4]] : [];
  const w = midis.map(whiteStep);
  let best = usual, cost = Infinity;
  for (const [n, f] of [usual, ...inner.map((q) => (side === 'left' ? [5, ...q.slice().reverse(), 1] : [1, ...q, 5]))].entries()) {
    // what two neighbouring fingers can span, in white keys: a lot next to the thumb, little between 3, 4 and 5
    let c = n === 0 ? 0 : 1;
    for (let i = 1; i < f.length; i++) {
      const [p, q] = [Math.min(f[i], f[i - 1]), Math.max(f[i], f[i - 1])], gap = Math.abs(w[i] - w[i - 1]);
      if (gap > (p === 1 ? 5 : (q - p) * 1.6 + 0.5)) c += 10;
      if (gap < (q - p) * 0.8) c += 10;
    }
    midis.forEach((m, i) => {
      const k = fixed.midis.indexOf(m);
      if (k >= 0 && fixed.fingers[k] !== f[i]) c += 2;
    });
    if (c < cost) [best, cost] = [f, c];
  }
  return best;
}

/**
 * The two chords of a change as they lie nearest to each other, with their fingers: what the moving hand shows, what
 * keyTip says, and what a keyboard picture beside that sentence has to show. Names of keys in the player's language.
 */
export function nearWay(from: string, to: string, side: Side = 'right'): [KeyChord, KeyChord] {
  const a = rootShape(from, side), b = rootShape(to, side);
  // keys struck together that are no chord have one place only
  if (from.startsWith('keys:') || to.startsWith('keys:') || a.midis.join() === b.midis.join()) return [a, b];
  const first = a.midis[0] < b.midis[0] || (a.midis[0] === b.midis[0] && a.midis.length <= b.midis.length);
  const [fixed, moving] = first ? [a, b] : [b, a];
  if (fixed.midis[0] === moving.midis[0]) return [a, b];
  let best = moving, cost = Infinity;
  for (const c of inversions(moving, fixed.midis)) {
    const d = distance(fixed.midis, c.midis)
      // of two that are equally near: the one that keeps a key, then the plain shape, then the lower one
      - 0.1 * c.midis.filter((m) => fixed.midis.includes(m)).length
      - (((c.midis[0] - moving.midis[0]) % 12 === 0 ? 1 : 0) * 0.05)
      + c.midis[0] * 0.0001;
    if (d < cost) [best, cost] = [c, d];
  }
  const near = { ...best, fingers: fingersNextTo(fixed, best.midis, best.midis.join() === moving.midis.join() ? moving.fingers : usualFingers(best.midis, side), side) };
  return first ? [a, near] : [near, b];
}

// ───────────────────────── in words

const NUMBER = [['no', 'keine'], ['one', 'eine'], ['two', 'zwei'], ['three', 'drei'], ['four', 'vier'], ['five', 'fünf'], ['six', 'sechs'], ['seven', 'sieben'], ['eight', 'acht']];
const inWords = (n: number): string => (NUMBER[n] ? L(NUMBER[n][0], NUMBER[n][1]) : String(n));
const list = (w: (string | number)[]): string => (w.length > 1 ? `${w.slice(0, -1).join(', ')} ${L('and', 'und')} ${w[w.length - 1]}` : String(w[0] ?? ''));
/** "one key", "drei Tasten" */
export const keysInWords = (n: number): string => `${inWords(n)} ${n === 1 ? L('key', 'Taste') : L('keys', 'Tasten')}`;
/** the thumb by its name, the others by the number that stands on the picture */
const who = (f: number, first = true): string => (f === 1 ? L(first ? 'The thumb' : 'the thumb', first ? 'Der Daumen' : 'der Daumen') : first ? L(`Finger ${f}`, `Finger ${f}`) : String(f));
const WHOLE = [['', ''], ['the thumb', 'der Daumen'], ['the index finger', 'der Zeigefinger'], ['the middle finger', 'der Mittelfinger'], ['the ring finger', 'der Ringfinger'], ['the little finger', 'der kleine Finger']];

/** What each finger does on the way from one chord to the other. */
export interface KeyMove {
  finger: number;
  from: number | null;
  to: number | null;
  way: 'stays' | 'goes' | 'takes' | 'leaves';
}
export function movesOf(a: KeyChord, b: KeyChord): KeyMove[] {
  const out: KeyMove[] = [];
  for (let f = 1; f <= 5; f++) {
    const from = a.midis[a.fingers.indexOf(f)] ?? null, to = b.midis[b.fingers.indexOf(f)] ?? null;
    if (from === null && to === null) continue;
    out.push({ finger: f, from, to, way: from === null ? 'takes' : to === null ? 'leaves' : from === to ? 'stays' : 'goes' });
  }
  return out;
}

/** longer than this it would not be read with the hands on the keys: about two lines beside a picture */
const LONG = 96;
/**
 * How to get from these keys to those, in one or two short sentences, from what the fingers really do. Where every
 * finger has something else to do, only where each one goes: the sharp or flat in the name says that a key is black,
 * and a finger without a new key lets go by itself.
 */
export function sayMoves(a: KeyChord, b: KeyChord): string {
  const all = say(a, b, false);
  return all.length > LONG ? say(a, b, true) : all;
}
function say(a: KeyChord, b: KeyChord, brief: boolean): string {
  const moves = movesOf(a, b);
  const nameA = (m: number): string => a.keys[a.midis.indexOf(m)], nameB = (m: number): string => b.keys[b.midis.indexOf(m)];
  /** a key that is in both chords, by both its names where they differ: C♯ (D♭) */
  const kept = (m: number): string => (nameA(m) === nameB(m) ? nameA(m) : `${nameA(m)} (${nameB(m)})`);
  const stay = moves.filter((m) => m.way === 'stays'), go = moves.filter((m) => m.way === 'goes');
  const rest = moves.filter((m) => m.way === 'takes' || (m.way === 'leaves' && !brief));
  const black = (m: number, en: string, de: string): string => (isBlackKey(m) && !brief ? L(en, de) : '');
  /** white keys from here to there, signed; not a whole number when a black key is one end */
  const by = (m: KeyMove): number => whiteStep(m.to!) - whiteStep(m.from!);
  const plain = (m: KeyMove): boolean => !isBlackKey(m.from!) && !isBlackKey(m.to!);
  const side = (d: number): string => (d > 0 ? L('right', 'nach rechts') : L('left', 'nach links'));
  /** "one key left to B", "to the black key F♯" */
  const where = (m: KeyMove, first = true): string => (plain(m) && (first || !brief) ? `${keysInWords(Math.abs(by(m)))} ${side(by(m))} ${L('to', 'auf')} ${nameB(m.to!)}` : `${L('to', 'auf')} ${black(m.to!, 'the black key ', 'die schwarze Taste ')}${nameB(m.to!)}`);
  const staying = (): string => {
    if (!stay.length) return '';
    if (stay.length + go.length === moves.length && go.length === 1 && stay.length > 1) return L('The others stay.', 'Die anderen bleiben.');
    if (stay.length === 1) return L(`${who(stay[0].finger).replace('Finger ', '')} stays on ${kept(stay[0].from!)}.`, `${who(stay[0].finger).replace('Finger ', '')} bleibt auf ${kept(stay[0].from!)}.`);
    const names = list(stay.map((m) => kept(m.from!))), f = list(stay.map((m, i) => (i ? String(m.finger) : who(m.finger).replace('Finger ', ''))));
    return L(`${f} stay on ${names}.`, `${f} bleiben auf ${names}.`);
  };

  // the same shape somewhere else: one thing to say, not three
  const shift = go.length === moves.length && go.every((m) => plain(m) && by(m) === by(go[0])) ? by(go[0]) : 0;
  if (shift) return L(`The hand keeps its shape and moves ${keysInWords(Math.abs(shift))} ${side(shift)}: the thumb lands on ${nameB(moves[0].to!)}.`, `Die Hand behält ihre Form und wandert ${keysInWords(Math.abs(shift))} ${side(shift)}: Der Daumen landet auf ${nameB(moves[0].to!)}.`);
  const lands = (m: KeyMove): string => `${black(m.to!, 'the black key ', 'der schwarzen Taste ')}${nameB(m.to!)}`;
  // a jump into another shape: where the hand lands is what counts, not how far each finger comes
  if (!stay.length && moves[0].way === 'goes' && Math.abs(by(moves[0])) >= 2.5) {
    const land = moves.filter((m) => m.to !== null), d = by(moves[0]);
    return L(`The hand moves ${side(d)}: the thumb lands on ${lands(land[0])}, ${list(land.slice(1).map((m) => `${m.finger} on ${lands(m)}`))}.`, `Die Hand wandert ${side(d)}: Der Daumen landet auf ${lands(land[0])}, ${list(land.slice(1).map((m) => `${m.finger} auf ${lands(m)}`))}.`);
  }
  if (go.length === 1 && !rest.length) return `${L(`Only ${WHOLE[go[0].finger][0]} lifts and goes ${where(go[0])}.`, `Nur ${WHOLE[go[0].finger][1]} hebt sich und geht ${where(go[0])}.`)} ${staying()}`;

  const parts: string[] = [];
  // fingers that go the same way together are one movement
  const together = go.length > 1 && go.every((m) => plain(m) && by(m) === by(go[0]));
  if (together) parts.push(L(`${go[0].finger === 1 ? 'The thumb' : `Fingers ${go[0].finger}`} and ${list(go.slice(1).map((m) => m.finger))} go ${keysInWords(Math.abs(by(go[0])))} ${side(by(go[0]))}, to ${list([...new Set(go.map((m) => nameB(m.to!)))])}.`, `${go[0].finger === 1 ? 'Der Daumen' : `Finger ${go[0].finger}`} und ${list(go.slice(1).map((m) => m.finger))} gehen ${keysInWords(Math.abs(by(go[0])))} ${side(by(go[0]))}, auf ${list([...new Set(go.map((m) => nameB(m.to!)))])}.`));
  else if (go.length) parts.push(`${go.map((m, i) => (i ? `${m.finger} ${where(m, false)}` : `${who(m.finger)} ${L('goes', 'geht')} ${where(m)}`)).join(', ')}.`);
  if (rest.length) {
    // the finger that takes a key before the one that lets go
    const t = [...rest].sort((p, q) => (p.way === q.way ? p.finger - q.finger : p.way === 'takes' ? -1 : 1));
    const off = t.filter((m) => m.way === 'leaves');
    const said = off.length > 1 ? t.filter((m) => m.way === 'takes') : t;
    if (off.length > 1) parts.push(`${L('Fingers', 'Finger')} ${list(off.map((m) => m.finger))} ${L('let go', 'lassen los')}.`);
    if (said.length) parts.push(`${said.map((m, i) => { const w = i ? String(m.finger) : who(m.finger); return m.way === 'takes' ? L(`${w} takes ${black(m.to!, 'the black key ', '')}${nameB(m.to!)}`, `${w} nimmt ${black(m.to!, '', 'die schwarze Taste ')}${nameB(m.to!)}`) : L(`${w} lets go of ${nameA(m.from!)}`, `${w} lässt ${nameA(m.from!)} los`); }).join(', ')}.`);
  }
  if (stay.length) parts.push(staying());
  return parts.join(' ');
}
