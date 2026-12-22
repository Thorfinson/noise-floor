/**
 * The hands play music: a phrase of any piece with the fingers it has, and four movements beside it (a broken chord,
 * both hands together, black keys, a change of place). Clips for the stage (ui/handstage.ts), as in pianoclips.ts.
 *
 *   const { hasPhraseClip, phraseClip } = await import('../hand/pianoline');
 *   if (hasPhraseClip(m, line)) handStage(box, phraseClip(m, line));
 *
 * Nothing is drawn per piece. The steps of the phrase become strokes for each hand (piano/score.ts), the strokes a
 * movement (piano/phrase.ts): where the hand stays, where the thumb passes under, where the arm carries the hand on.
 * The sentences come from the same movement, so they can only say what is seen: first how the hand lies, then the two
 * or three moments at which something happens to it, at the end the phrase once more at its own tempo.
 *
 * A phrase that is longer than a picture can be followed is shown from its beginning, whole bars of it, and says so.
 */
import { L, lang } from '../core/i18n';
import { fallNames } from '../music/falling';
import { keysInWords } from '../music/keyway';
import { chordName, isBlackKey, keyTip, noteName, whiteStep } from '../music/theory';
import type { Clip, Sound, Stop } from '../ui/handstage';
import type { Material } from '../music/material';
import { phrase, type Phrase } from './piano/phrase';
import { drawPlay, type PlayScene } from './piano/play';
import { LEAD, scoreOf, type Beat, type Score } from './piano/score';
import { KEY, type Note } from './piano/skeleton';
import { withHands } from './pianoclips';

const list = (w: string[]): string => (w.length > 1 ? `${w.slice(0, -1).join(', ')} ${L('and', 'und')} ${w[w.length - 1]}` : w[0] ?? '');
/** the thumb by its name, the others by the number that stands on the picture; in a sentence, and at its beginning */
const who = (f: number): string => (f === 1 ? L('the thumb', 'der Daumen') : L(`finger ${f}`, `Finger ${f}`));
const Who = (f: number): string => (f === 1 ? L('The thumb', 'Der Daumen') : L(`Finger ${f}`, `Finger ${f}`));
const short = (f: number): string => (f === 1 ? L('thumb', 'Daumen') : String(f));
const NUMBER = [['', ''], ['', ''], ['two', 'zwei'], ['three', 'drei'], ['four', 'vier'], ['five', 'fünf'], ['six', 'sechs']];
type Names = Map<number, string>;
const nameIn = (names: Names) => (k: number): string => names.get(k) ?? noteName(k).replace(/-?\d+$/, '');

// ───────────────────────── a phrase

const made = new WeakMap<Material, Map<string, Clip>>();

/** Whether a phrase can be shown: there has to be something to strike, on keys a piano has. */
export function hasPhraseClip(m: Material, line: number): boolean {
  const steps = m.piano ? (m.lines[line]?.steps ?? []) : [];
  return steps.some((s) => s.key) && steps.every((s) => !s.key || (s.key.midi >= 21 && s.key.midi <= 108));
}

/** from, to: only these steps of the line (to included). */
export function phraseClip(m: Material, line: number, o: { from?: number; to?: number } = {}): Clip {
  let all = made.get(m);
  if (!all) made.set(m, (all = new Map()));
  const id = [line, o.from ?? '', o.to ?? '', lang()].join();
  const known = all.get(id);
  if (known) return known;
  const s = scoreOf(m, line, o);
  if (!s) throw new Error(`${m.id}: nothing to show in phrase ${line + 1}`);
  const names = new Map(fallNames(m));
  for (const b of s.beats) if (b.chord) names.set(-b.step - 1, chordName(b.chord, true));
  const clip = playClip(s, names, {
    title: m.lines.length > 1 ? L(`${m.title}, phrase ${line + 1}`, `${m.title}, Phrase ${line + 1}`) : m.title,
    part: o.from !== undefined || o.to !== undefined,
  });
  all.set(id, clip);
  return clip;
}

interface Say { t: number; say: string; weight: number; kind: string }

function playClip(s: Score, names: Names, o: { title: string; part?: boolean }): Clip {
  const right = s.right.length ? phrase(s.right) : null, left = s.left.length ? phrase(s.left, { left: true }) : null;
  const hands = [left, right].filter((h): h is Phrase => !!h), name = nameIn(names);
  const start = LEAD - 0.62, sc: PlayScene = { hands, names, beats: s.beats, ready: LEAD - 0.4, xray: hands.some((h) => h.ways.some((w) => w === 'under' || w === 'over')) };
  const said = pick([...(right ? moments(right, s, name) : []), ...(left && !right ? moments(left, s, name) : []), ...together(s, left, right, name)], s);
  const stops: Stop[] = [{ t: start, say: opening(s, left, right, name) }, ...said, { t: s.end - 0.12, say: closing(s, !!o.part) }];
  const sounds = hands.flatMap((h) => h.strokes.map((q): Sound => ({ t: q.on, midis: q.notes.map((n) => n.key), kind: 'keys', dur: q.off - q.on, ...(hands.length > 1 ? { hand: h.left ? 'left' as const : 'right' as const } : {}) }))).sort((a, b) => a.t - b.t);
  return {
    title: o.title, alt: inWords(s, name), length: s.end + 0.75, stops, sounds, rest: start,
    fast: { from: LEAD - 0.45, to: s.end + 0.2, rate: s.slow },
    draw: withHands((g, t, look, painted) => drawPlay(g, look.w, look.h, sc, t, look.dpr, painted)),
  };
}

/** The moments worth a sentence: at most three, not two of a kind while there are others, and not on each other's heels. */
function pick(all: Say[], s: Score): Stop[] {
  const out: Say[] = [];
  const free = (q: Say): boolean => q.t > LEAD + 0.25 && q.t < s.end - 1 && out.every((p) => Math.abs(p.t - q.t) > 1.4);
  const by = [...all].sort((a, b) => b.weight - a.weight || a.t - b.t);
  for (const again of [false, true]) for (const q of by) if (out.length < 3 && !out.includes(q) && free(q) && (again ? q.weight >= 5 && out.every((p) => p.say !== q.say) : out.every((p) => p.kind !== q.kind))) out.push(q);
  return out.sort((a, b) => a.t - b.t).map(({ t, say }) => ({ t, say }));
}

/** "thumb on C, 2 on D and 4 on F" */
const fingersOn = (notes: Note[], name: (k: number) => string): string => list([...notes].sort((a, b) => a.fg - b.fg).map((n) => `${short(n.fg)} ${L('on', 'auf')} ${name(n.key)}`));
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** How the hand lies before it begins. */
function opening(s: Score, left: Phrase | null, right: Phrase | null, name: (k: number) => string): string {
  const b = s.beats[0];
  if (left && right) {
    if (b.left.length && b.right.length) return L(`Both hands: ${short(b.left[0].fg)} of the left on ${name(b.left[0].key)}, ${short(b.right[0].fg)} of the right on ${name(b.right[0].key)}. They go down as one.`, `Beide Hände: links ${short(b.left[0].fg)} auf ${name(b.left[0].key)}, rechts ${short(b.right[0].fg)} auf ${name(b.right[0].key)}. Beide Tasten gehen zugleich hinunter.`);
    if (b.left.length && s.right[0].notes.length > 1) return L(`The left hand begins: ${name(b.left[0].key)} with finger ${b.left[0].fg}. The right hand already lies on its chord.`, `Die linke Hand beginnt: ${name(b.left[0].key)} mit Finger ${b.left[0].fg}. Die rechte liegt schon auf ihrem Akkord.`);
    return L(`The right hand begins, ${who(b.right[0]?.fg ?? 1)} on ${name(b.right[0]?.key ?? 60)}. The left hand waits over its key.`, `Die rechte Hand beginnt, ${who(b.right[0]?.fg ?? 1)} auf ${name(b.right[0]?.key ?? 60)}. Die linke wartet über ihrer Taste.`);
  }
  const h = (right ?? left)!, all = h.places[0].notes, notes = all.filter((n, i) => all.findIndex((q) => q.fg === n.fg) === i).sort((a, c) => a.fg - c.fg), hand = h.left ? L('Left hand', 'Linke Hand') : L('Right hand', 'Rechte Hand'), first = h.strokes[0].notes;
  if (first.length > 1) return `${b.chord ? `${nameOfChord(b)}: ` : `${hand}: `}${cap(fingersOn(first, name)).replace(/^Thumb/, 'thumb')}.`;
  const steps = notes.map((n) => whiteStep(n.key)), row = notes.length >= 4 && notes.every((n, i) => !i || (Math.abs(steps[i] - steps[i - 1]) <= 1 && n.fg === notes[i - 1].fg + 1));
  const begins = first[0].fg === notes[0].fg ? '' : L(` ${Who(first[0].fg)} begins.`, ` ${Who(first[0].fg)} fängt an.`);
  if (row) return L(`${Who(notes[0].fg)} over ${name(notes[0].key)}, then a finger over every key up to ${name(notes[notes.length - 1].key)}.${begins}`, `${Who(notes[0].fg)} über ${name(notes[0].key)}, dann über jeder Taste ein Finger bis ${name(notes[notes.length - 1].key)}.${begins}`);
  // opened over an octave the hand leans to and fro in its place (piano/phrase.ts)
  if (notes.length > 2 && Math.max(...steps) - Math.min(...steps) > 5) return L(`${hand}: ${fingersOn(notes, name)}.${begins} The hand moves along with them a little.`, `${hand}: ${fingersOn(notes, name)}.${begins} Die Hand wandert leicht mit.`);
  if (notes.length > 1) return L(`${hand}: ${fingersOn(notes, name)}.${begins}`, `${hand}: ${fingersOn(notes, name)}.${begins}`);
  return L(`${hand}, ${who(first[0].fg)} over ${name(first[0].key)}.`, `${hand}, ${who(first[0].fg)} über ${name(first[0].key)}.`);
}
const nameOfChord = (b: Beat): string => chordName(b.chord!, true);

/** What happens to one hand on its way through the phrase. */
function moments(h: Phrase, s: Score, name: (k: number) => string): Say[] {
  const out: Say[] = [], out1 = h.left ? -1 : 1;
  /** the key this finger had just before, in the same place, if it was another one */
  const slid = (i: number): Note | undefined => {
    const f = h.strokes[i].notes[0], from = h.places[h.placeOf[i]].from;
    for (let j = i - 1; j >= from; j--) { const q = h.strokes[j].notes.find((x) => x.fg === f.fg); if (q) return q.key === f.key ? undefined : q; }
    return undefined;
  };
  h.ways.forEach((way, i) => {
    if (!i) return;
    const a = h.strokes[i - 1], b = h.strokes[i], d = b.on - a.on, f = a.notes[0], n = b.notes[0], beat = s.beats.find((q) => Math.abs(q.t - b.on) < 1e-6), was = s.beats.find((q) => Math.abs(q.t - a.on) < 1e-6);
    const by = Math.round((h.places[h.placeOf[i]].grip.hand.o[0] - h.places[h.placeOf[i - 1]].grip.hand.o[0]) / KEY.W) * out1;
    const side = by > 0 ? L('right', 'nach rechts') : L('left', 'nach links'), far = keysInWords(Math.abs(by)), at = (x: number): number => a.on + x * d;
    if (b.notes.length > 1) {
      if (way === 'leaps' && beat?.chord && was?.chord) out.push({ t: at(0.3), kind: `chord${was.chord}${beat.chord}`, weight: 8, say: `${chordName(was.chord, true)} ${L('to', 'zu')} ${chordName(beat.chord, true)}: ${keyTip(was.chord, beat.chord, true)}` });
      return;
    }
    if (beat?.over && beat.over !== was?.over && b.fresh) {
      const old = h.places[h.placeOf[i - 1]].notes, stay = b.fresh.filter((q) => old.some((x) => x.key === q.key && x.fg === q.fg)), wide = (q: Note[]): number => Math.max(...q.map((x) => whiteStep(x.key))) - Math.min(...q.map((x) => whiteStep(x.key)));
      const how = stay.length && h.placeOf[i] !== h.placeOf[i - 1] ? (wide(b.fresh) > wide(old) ? L('the hand opens up', 'die Hand öffnet sich weiter') : L('the hand stays where it is, only fingers change', 'die Hand bleibt, wo sie ist, nur Finger wechseln')) : way === 'stays' || !by ? L('the hand stays where it is', 'die Hand bleibt, wo sie ist') : way === 'under' ? L('the thumb passes under the hand', 'der Daumen geht unter der Hand hindurch') : way === 'over' ? L('the hand crosses over the thumb', 'die Hand setzt über den Daumen hinweg') : way === 'leaps' ? L(`the hand lets go and moves ${far} ${side}`, `die Hand lässt los und geht ${far} ${side}`) : L(`the hand glides ${far} ${side}`, `die Hand gleitet ${far} ${side}`);
      out.push({ t: at(0.3), kind: `over${beat.over}`, weight: 8, say: L(`Next comes ${chordName(beat.over, true)}: ${how}, ${fingersOn(b.fresh, name)}.`, `Jetzt kommt ${chordName(beat.over, true)}: ${cap(how)}, ${fingersOn(b.fresh, name)}.`) });
    } else if (way === 'under') out.push({ t: at(0.02), kind: way, weight: 10, say: L(`While ${who(f.fg)} holds ${name(f.key)}, the thumb passes under the hand to ${name(n.key)}.`, `Während ${who(f.fg)} ${name(f.key)} hält, geht der Daumen unter der Hand hindurch auf ${name(n.key)}.`) });
    else if (way === 'over') out.push({ t: at(0.02), kind: way, weight: 10, say: L(`The thumb holds ${name(f.key)}, and ${who(n.fg)} crosses over it to ${name(n.key)}.`, `Der Daumen hält ${name(f.key)}, und ${who(n.fg)} setzt über ihn hinweg auf ${name(n.key)}.`) });
    else if (way === 'swaps') out.push({ t: at(0.3), kind: way, weight: 7, say: L(`${name(n.key)} again, but with another finger: ${who(n.fg)} takes over from ${who(f.fg)}.`, `Noch einmal ${name(n.key)}, aber mit einem anderen Finger: Jetzt spielt ${who(n.fg)} statt ${f.fg === 1 ? 'des Daumens' : `Finger ${f.fg}`}.`) });
    else if (way === 'leaps' && by) out.push({ t: at(0.25), kind: way, weight: 6 + Math.min(2, Math.abs(by) / 4), say: Math.abs(by) < 4 ? L(`The hand lets go and moves ${far} ${side}: ${who(n.fg)} lands on ${name(n.key)}.`, `Die Hand lässt los und geht ${far} ${side}: ${Who(n.fg)} landet auf ${name(n.key)}.`) : L(`Too far for the fingers alone: the arm carries the hand ${far} ${side}, and ${who(n.fg)} lands on ${name(n.key)}.`, `Zu weit für die Finger allein: Der Arm trägt die Hand ${far} ${side}, und ${who(n.fg)} landet auf ${name(n.key)}.`) });
    else if (way === 'glides' && by) out.push({ t: at(0.35), kind: way, weight: 5, say: L(`The hand glides ${far} ${side}, so that ${who(n.fg)} is over ${name(n.key)}.`, `Die Hand gleitet ${far} ${side}, damit ${who(n.fg)} über ${name(n.key)} ist.`) });
    else if (slid(i)) out.push({ t: at(0.3), kind: 'slid', weight: 6, say: L(`${Who(n.fg)} has two keys here: from ${name(slid(i)!.key)} it moves over to ${name(n.key)}.`, `${Who(n.fg)} hat hier zwei Tasten: Von ${name(slid(i)!.key)} rückt er hinüber auf ${name(n.key)}.`) });
    else if (way === 'again') out.push({ t: at(0.4), kind: way, weight: 2, say: L(`${name(n.key)} once more: let the key come up, the finger stays on it.`, `Noch einmal ${name(n.key)}: Lass die Taste hochkommen, der Finger bleibt auf ihr.`) });
    else if (isBlackKey(n.key) && h.places[h.placeOf[i]].grip.hand.o[1] - h.places[h.placeOf[i - 1]].grip.hand.o[1] > 9) out.push({ t: at(0.35), kind: 'black', weight: 6, say: L(`${name(n.key)} is a black key: the whole hand slides in towards the lid.`, `${name(n.key)} ist eine schwarze Taste: Die ganze Hand rückt zum Deckel hin.`) });
  });
  return out;
}

/** What both hands have to do with each other. */
function together(s: Score, left: Phrase | null, right: Phrase | null, name: (k: number) => string): Say[] {
  if (!left || !right) return [];
  const out: Say[] = [], both = s.beats.some((b) => b.left.length && b.right.length);
  s.beats.forEach((b, i) => {
    const was = s.beats[i - 1];
    if (!was || !b.left.length) return;
    if (both && b.right.length) {
      const under = [...s.beats.slice(0, i)].reverse().find((q) => q.left.length), hold = under && under.left[0].key !== b.left[0].key;
      out.push({ t: was.t + was.dur * 0.5, kind: 'bass', weight: 9, say: hold ? L(`On the first beat of the bar again both at once: the left hand moves to ${name(b.left[0].key)}, the right plays ${name(b.right[0].key)}.`, `Auf dem ersten Schlag des Takts wieder beide zugleich: links geht es auf ${name(b.left[0].key)}, rechts auf ${name(b.right[0].key)}.`) : L(`On the first beat of the bar again both at once: ${name(b.left[0].key)} and ${name(b.right[0].key)}.`, `Auf dem ersten Schlag des Takts wieder beide zugleich: ${name(b.left[0].key)} und ${name(b.right[0].key)}.`) });
    } else if (!both) out.push({ t: was.t + was.dur * 0.55, kind: 'turn', weight: 7, say: L(`While the right hand holds its chord, the left is already over ${name(b.left[0].key)}.`, `Während die rechte Hand ihren Akkord hält, ist die linke schon über ${name(b.left[0].key)}.`) });
  });
  return out;
}

function closing(s: Score, part: boolean): string {
  if (s.cut) {
    const n = s.bars, bars = n >= 2 && n <= 6 ? L(`the first ${NUMBER[n][0]} bars`, `die ersten ${NUMBER[n][1]} Takte`) : L('the beginning of the phrase', 'der Anfang der Phrase');
    return n >= 2 && n <= 6 ? L(`These are ${bars}, the phrase goes on from here. Now once at full speed.`, `Das sind ${bars}, von hier geht die Phrase weiter. Jetzt einmal im Tempo.`) : L(`This is ${bars}. Now once at full speed.`, `Das ist ${bars}. Jetzt einmal im Tempo.`);
  }
  return part ? L('Now the same at full speed.', 'Jetzt dasselbe im Tempo.') : L('That is the whole phrase. Now once at full speed.', 'Das ist die ganze Phrase. Jetzt einmal im Tempo.');
}

/** The phrase in words, for whoever cannot see the picture: every key with its finger. */
function inWords(s: Score, name: (k: number) => string): string {
  const one = (b: Beat): string => {
    const r = b.chord ? nameOfChord(b) : b.right.map((n) => `${name(n.key)} ${n.fg}`).join(' '), l = b.left.map((n) => `${name(n.key)} ${n.fg}`).join(' ');
    return l && r ? L(`${r} with left ${l}`, `${r} mit links ${l}`) : l ? L(`left ${l}`, `links ${l}`) : r;
  };
  const hands = s.left.length && s.right.length ? L('Both hands play', 'Beide Hände spielen') : s.left.length ? L('The left hand plays', 'Die linke Hand spielt') : L('The right hand plays', 'Die rechte Hand spielt');
  return `${hands}: ${s.beats.map(one).join(', ')}. ${L('The number after a key is the finger, 1 is the thumb.', 'Die Zahl nach der Taste ist der Finger, 1 ist der Daumen.')}`;
}

// ───────────────────────── movements beside the pieces

/** "60:1 64:3 67:5": keys, each with its finger */
const notesOf = (s: string): Note[] => s.split(' ').filter(Boolean).map((x) => x.split(':').map(Number)).map(([key, fg]) => ({ key, fg }));
/** One step written by hand: how long it lasts, what each hand strikes, and what it lies over from here on. */
interface Step { len: number; right?: string; left?: string; over?: string; hold?: number; bar?: boolean; chord?: string }

/** A few steps as a clip. say: the sentences, each with the step before which it stands, or a moment between two steps. */
function shown(o: { title: string; alt: string; slow: number; names?: [number, string][]; say: [at: number, say: string][] }, steps: Step[]): Clip {
  const t0: number[] = [];
  let t = LEAD;
  for (const x of steps) { t0.push(t); t += x.len; }
  const beats = steps.map((x, i): Beat => ({ t: t0[i], dur: x.len, right: notesOf(x.right ?? ''), left: notesOf(x.left ?? ''), bar: !!x.bar, step: i, ...(x.chord ? { chord: x.chord } : {}) }));
  const side = (k: 'left' | 'right'): Score['right'] => steps.flatMap((x, i) => (beats[i][k].length ? [{ on: t0[i], off: t0[i] + (k === 'left' && x.hold ? x.hold : x.len), notes: beats[i][k], ...(k === 'right' && x.over ? { fresh: notesOf(x.over) } : {}) }] : []));
  const names: Names = new Map([...beats.flatMap((b) => [...b.left, ...b.right].map((n): [number, string] => [n.key, noteName(n.key).replace(/-?\d+$/, '')])), ...(o.names ?? []), ...beats.flatMap((b): [number, string][] => (b.chord ? [[-b.step - 1, chordName(b.chord, true)]] : []))]);
  const c = playClip({ beats, right: side('right'), left: side('left'), slow: o.slow, end: t, cut: false, bars: 0 }, names, { title: o.title });
  // 1.4 is a little before the middle between the steps 1 and 2
  const when = (x: number): number => (x < 0 ? c.rest ?? 0 : t0[Math.floor(x)] + (x % 1) * steps[Math.floor(x)].len - (x % 1 ? 0 : 0.2));
  return { ...c, alt: o.alt, stops: [...o.say.map(([at, say]): Stop => ({ t: when(at), say })), { t: t - 0.12, say: L('Now once at full speed.', 'Jetzt einmal im Tempo.') }] };
}

/** A broken chord: the hand lies on all of it and stays, the keys go down one after the other. */
export function brokenClip(): Clip {
  return shown({
    title: L('A broken chord', 'Ein gebrochener Akkord'), slow: 2.2,
    alt: L('The right hand lies over C, E and G with the thumb, finger 3 and finger 5. It plays them at once, then one after the other: C, E, G, E, twice. The hand does not leave its place.', 'Die rechte Hand liegt mit Daumen, Finger 3 und Finger 5 über C, E und G. Sie spielt sie zugleich, dann nacheinander: C, E, G, E, zweimal. Die Hand verlässt ihren Platz nicht.'),
    say: [
      [-1, L('The hand lies over the whole chord: thumb on C, 3 on E and 5 on G. First all three at once.', 'Die Hand liegt über dem ganzen Akkord: Daumen auf C, 3 auf E und 5 auf G. Zuerst alle drei zugleich.')],
      [0.62, L('Now the same keys one after the other. The hand stays open over all three, only one finger at a time goes down.', 'Jetzt dieselben Tasten nacheinander. Die Hand bleibt offen über allen dreien, nur je ein Finger geht hinunter.')],
      [2.55, L('One key comes up while the next goes down: that joins the notes.', 'Eine Taste kommt hoch, während die nächste hinuntergeht: So verbinden sich die Töne.')],
      [4.55, L('And round again. There is nothing to look for: the thumb is still over C.', 'Und noch einmal von vorn. Du musst nichts suchen, der Daumen ist noch über C.')],
    ],
  }, [
    { len: 2, right: '60:1 64:3 67:5', chord: 'C', bar: true },
    { len: 0.85, right: '60:1', over: '60:1 64:3 67:5', bar: true }, { len: 0.85, right: '64:3' }, { len: 0.85, right: '67:5' }, { len: 0.85, right: '64:3' },
    { len: 0.85, right: '60:1', bar: true }, { len: 0.85, right: '64:3' }, { len: 0.85, right: '67:5' }, { len: 0.85, right: '64:3' },
  ]);
}

/** Both hands: a bass that lasts, and a melody that goes on over it. */
export function togetherClip(): Clip {
  const b = 0.9, five = '60:1 62:2 64:3 65:4 67:5';
  return shown({
    title: L('Both hands together', 'Beide Hände zusammen'), slow: 2,
    alt: L('The left hand holds a bass note for each bar: C with finger 5, G with the thumb, C again. Over it the right hand plays E, F, G, E, then F, E, D, D, at the end C. On the first beat of each bar both hands strike at once.', 'Die linke Hand hält in jedem Takt einen Basston: C mit Finger 5, G mit dem Daumen, wieder C. Darüber spielt die rechte Hand E, F, G, E, dann F, E, D, D, am Ende C. Auf dem ersten Schlag jedes Takts schlagen beide Hände zugleich an.'),
    say: [
      [-1, L('The bass is on the left, finger 5 over C. The melody is on the right, finger 3 over E. Both keys go down as one.', 'Links liegt der Bass, Finger 5 über C. Rechts liegt die Melodie, Finger 3 über E. Beide Tasten gehen zugleich hinunter.')],
      [0.6, L('The left hand simply holds its key for the whole bar. Only the right goes on.', 'Die linke Hand hält ihre Taste einfach den ganzen Takt lang. Nur die rechte spielt weiter.')],
      [3.55, L('On the first beat of the next bar both at once again: the left thumb on G, on the right finger 4 on F.', 'Auf dem ersten Schlag des nächsten Takts wieder beide zugleich: links der Daumen auf G, rechts Finger 4 auf F.')],
      [7.55, L('And the last pair: left finger 5 on C, right thumb on C.', 'Und das letzte Paar: links Finger 5 auf C, rechts der Daumen auf C.')],
    ],
  }, [
    { len: b, right: '64:3', over: five, left: '48:5', hold: 4 * b - 0.1, bar: true }, { len: b, right: '65:4' }, { len: b, right: '67:5' }, { len: b, right: '64:3' },
    { len: b, right: '65:4', left: '55:1', hold: 4 * b - 0.1, bar: true }, { len: b, right: '64:3' }, { len: b, right: '62:2' }, { len: b, right: '62:2' },
    { len: 2, right: '60:1', left: '48:5', bar: true },
  ]);
}

/** Black keys begin further back, so the hand goes in to them, all of it. */
export function blackClip(): Clip {
  return shown({
    title: L('Black keys', 'Schwarze Tasten'), slow: 1.8, names: [[61, 'D♭'], [68, 'A♭']],
    alt: L(`The right hand plays a chord on white keys, C, E and G, close to their front edge. For the chord D♭, F and A♭ the whole hand slides in towards the lid, then back out again.`, `Die rechte Hand spielt einen Akkord auf weißen Tasten, C, E und G, nahe an der Vorderkante. Für den Akkord D♭, F und A♭ rückt die ganze Hand zum Deckel hin, danach wieder heraus.`),
    say: [
      [-1, L('Three white keys, C, E and G: the hand lies at the front of the keys, the thumb on the very edge.', 'Drei weiße Tasten, C, E und G: Die Hand liegt vorn an den Tasten, der Daumen ganz am Rand.')],
      [0.55, L(`Now thumb and finger 5 need black keys, D♭ and A♭. Those begin further back: so the whole hand slides in, arm and all.`, `Jetzt brauchen Daumen und Finger 5 schwarze Tasten, D♭ und A♭. Die beginnen weiter hinten: Also rückt die ganze Hand hinein, samt Arm.`)],
      [1.12, L('Finger 3 plays its white key in between the black ones. No finger has to stretch.', 'Finger 3 spielt seine weiße Taste zwischen den schwarzen. Kein Finger muss sich strecken.')],
      [1.6, L('Back to the white keys: the hand comes out again.', 'Zurück auf die weißen Tasten: Die Hand kommt wieder heraus.')],
    ],
  }, [{ len: 2.4, right: '60:1 64:3 67:5', chord: 'C', bar: true }, { len: 2.6, right: '61:1 65:3 68:5', chord: 'Db', bar: true }, { len: 1.8, right: '60:1 64:3 67:5', chord: 'C', bar: true }]);
}

/** From one place of five fingers to the next: the arm carries the hand, and the fingers arrive together. */
export function moveClip(): Clip {
  const low = '60:1 62:2 64:3 65:4 67:5', high = '67:1 69:2 71:3 72:4 74:5', b = 0.8;
  return shown({
    title: L('From one place to the next', 'Von einer Lage zur nächsten'), slow: 1.9,
    alt: L('The right hand lies with five fingers over C to G and plays C, D, E, D, C. Then it lets go, moves four keys right through the air and lies over G to D, where it plays the same with G, A, B, A, G.', 'Die rechte Hand liegt mit fünf Fingern über C bis G und spielt C, D, E, D, C. Dann lässt sie los, geht vier Tasten nach rechts durch die Luft und liegt über G bis D. Dort spielt sie dasselbe mit G, A, H, A, G.'),
    say: [
      [-1, L('One place: the thumb over C, and over each key up to G a finger.', 'Eine Lage: der Daumen über C und über jeder Taste bis G ein Finger.')],
      [4.12, L('The next place is four keys higher. While the last note sounds, your eyes already go to the new key for the thumb: G.', 'Die nächste Lage ist vier Tasten höher. Während der letzte Ton klingt, gehen deine Augen schon zur neuen Taste für den Daumen: G.')],
      [4.42, L('Now the hand lets go, and the forearm carries it there, all five fingers together, low over the keys.', 'Jetzt lässt die Hand los, und der Unterarm trägt sie hinüber, alle fünf Finger zusammen, flach über den Tasten.')],
      [4.9, L('It lies down over G to D. The other fingers have their keys at once, and it goes on as before.', 'Sie liegt über G bis D. Auch die anderen Finger haben sofort ihre Tasten, und es geht weiter wie vorher.')],
    ],
  }, [
    { len: b, right: '60:1', over: low, bar: true }, { len: b, right: '62:2' }, { len: b, right: '64:3' }, { len: b, right: '62:2' }, { len: 2.2, right: '60:1' },
    { len: b, right: '67:1', over: high, bar: true }, { len: b, right: '69:2' }, { len: b, right: '71:3' }, { len: b, right: '69:2' }, { len: 1.4, right: '67:1' },
  ]);
}
