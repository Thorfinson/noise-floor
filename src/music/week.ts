/**
 * The song of the week. The player picks one song for the week, and everything the session practises serves
 * it: its new chords, its hardest change, its strumming pattern, then the song itself, a part at a time.
 *
 * Its way through the week (the "arc") follows its parts. Each part is first learned line by line without a
 * clock, then played in time with the band; then comes the whole song from start to end, and once that is
 * clean it is recorded and joins the repertoire (the shelf). A song without named parts is split in two
 * halves, so that there is still a first goal close by.
 *
 * Why a week and a song of one's own: a near goal that is one's own carries better than a route made from
 * gaps in a skill model, and each exercise gets a reason ("because the chorus changes from C to G").
 */
import { dayOf, dayStart } from '../core/days';
import { L } from '../core/i18n';
import { store, type Instrument } from '../core/store';
import { allPieces, allSongs, findPiece, findSong, wholeSong, type Song } from './content';
import { madeTitle } from './duet';
import { pieceMaterial, songMaterial, unitDe, type Material } from './material';
import { begunAt, lineStates, nextOn, settleLines, songKey, wholeRuns, type Next } from './lines';
import { reviewKey } from './review';

/** Where one part of the song stands: its lines, how many are learned without a clock and how many sit in time. */
export interface PartState {
  /** the name the song gives it ("Verse"), or a made-up one for a song without parts */
  name: string;
  /** how the player reads it: "Strophe", "Refrain", "Erste Hälfte" */
  label: string;
  /** how it is spoken of inside a sentence: "the verse", "die Strophe" */
  said: string;
  /** indexes into the material's lines */
  lines: number[];
  /** lines that were played clean themselves, with or without the clock (one that only equals another does not count) */
  learned: number;
  /** those, and the lines that ask the same of the hands as one of them: nothing is left to learn there, as the lesson says it */
  sits: number;
  clicked: number;
}

/** What comes next on the way: a line to learn or to play in time, the whole song, or nothing (it is on the shelf). */
export type { Next } from './lines';

export interface Arc {
  inst: Instrument;
  id: string;
  title: string;
  parts: PartState[];
  /** on the shelf: played from start to end at full speed */
  whole: boolean;
  /** the runs through the whole song so far: the fastest that held in % of full speed (0: none), and the days there was one */
  held: number;
  runs: number;
  /** the tempo of the last one, and whether it broke */
  last: number;
  broke: boolean;
  next: Next;
  /** the day of the week it is on, counted from 1 */
  day: number;
}

/** The instruments the week is for: the guitar's songs and the piano's pieces have lines and parts to go through. */
export const hasWeek = (inst: Instrument): boolean => inst === 'guitar' || inst === 'piano';

/** A part's name as the player reads it. */
export function partLabel(name: string): string {
  const n = name.toLowerCase().replace(/\s*\d+$/, '');
  const num = /\d+$/.exec(name)?.[0];
  const base: Record<string, () => string> = {
    verse: () => L('Verse', 'Strophe'),
    chorus: () => L('Chorus', 'Refrain'),
    bridge: () => L('Bridge', 'Bridge'),
    intro: () => L('Intro', 'Intro'),
    outro: () => L('Outro', 'Outro'),
    interlude: () => L('Interlude', 'Zwischenspiel'),
    'pre-chorus': () => L('Pre-chorus', 'Pre-Chorus'),
    prechorus: () => L('Pre-chorus', 'Pre-Chorus'),
    all: () => L('The song', 'Der Song'),
    a: () => L('Part A', 'Teil A'),
    b: () => L('Part B', 'Teil B'),
  };
  const word = base[n]?.() ?? name;
  return num && base[n] ? `${word} ${num}` : word;
}

/** A part's name inside a sentence, as its subject: "the verse", "die Strophe"; with a number, or a name of its own, as it stands. */
export function partSaid(name: string): string {
  if (name === '1') return L('the first half', 'die erste Hälfte');
  if (name === '2') return L('the second half', 'die zweite Hälfte');
  const n = name.toLowerCase();
  const said: Record<string, () => string> = {
    verse: () => L('the verse', 'die Strophe'),
    chorus: () => L('the chorus', 'der Refrain'),
    bridge: () => L('the bridge', 'die Bridge'),
    intro: () => L('the intro', 'das Intro'),
    outro: () => L('the outro', 'das Outro'),
    interlude: () => L('the interlude', 'das Zwischenspiel'),
    'pre-chorus': () => L('the pre-chorus', 'der Pre-Chorus'),
    prechorus: () => L('the pre-chorus', 'der Pre-Chorus'),
    all: () => L('all of it', 'alles'),
    a: () => L('part A', 'Teil A'),
    b: () => L('part B', 'Teil B'),
  };
  return said[n]?.() ?? partLabel(name);
}

/** The material of a song or piece by its id on an instrument. */
export function materialOf(inst: Instrument, id: string): Material | null {
  if (inst === 'guitar') return allSongs().some((s) => s.id === id) || madeTitle(inst, id) !== null ? songMaterial(findSong(id)) : null;
  if (inst === 'piano') return allPieces().some((p) => p.id === id) || madeTitle(inst, id) !== null ? pieceMaterial(findPiece(id)) : null;
  return null;
}

/** The week on an instrument, if one was chosen and its song is still there. */
export function weekOf(inst: Instrument): { id: string; start: number } | null {
  const w = store.weeks[inst];
  if (!w || !materialOf(inst, w.id)) return null;
  return w;
}

/** Has today's session on this instrument been taken to its end? */
export const doneToday = (inst: Instrument, now = Date.now()): boolean => store.progress[`session:${inst}:done`] === dayOf(now);

/** The step today's session was left at, counted from 0; 0 when it has not been begun today or is through. */
export function resumeAt(inst: Instrument, now = Date.now()): number {
  return store.progress[`session:${inst}:day`] === dayOf(now) ? (store.progress[`session:${inst}:step`] ?? 0) : 0;
}

/** Under what is counted how often a song that was begun was taken up again: it moves the offers on (choices.ts). */
export const againKey = (inst: Instrument): string => `again:${inst}`;

/**
 * Makes a song the song of the week, from today, or from tomorrow when today's session is through already. It also
 * becomes the song the rest of the app works on. A session left open was one on another song: it begins anew.
 */
export function chooseWeek(inst: Instrument, id: string, now = Date.now()): void {
  if (settleLines()[songKey(inst, id)] || begunAt(inst, id)) store.progress[againKey(inst)] = (store.progress[againKey(inst)] ?? 0) + 1;
  store.weeks[inst] = { id, start: dayOf(now) + (doneToday(inst, now) ? 1 : 0) };
  store.current[inst] = id;
  delete store.progress[`session:${inst}:day`];
  delete store.progress[`session:${inst}:step`];
  store.save();
}

/**
 * Was the song chosen for tomorrow, on a day that was done? A start in the future on a day that is not done comes
 * from a clock that ran ahead (another computer, a journey): the song is simply today's.
 */
export const fromTomorrow = (inst: Instrument, now = Date.now()): boolean => (weekOf(inst)?.start ?? 0) > dayOf(now) && doneToday(inst, now);

/** A session begins on a song that was meant for tomorrow: its first day is today, and today is not done with it. */
export function beginWeek(inst: Instrument, now = Date.now()): void {
  const w = store.weeks[inst];
  if (!w || w.start <= dayOf(now)) return;
  w.start = dayOf(now);
  delete store.progress[`session:${inst}:done`];
}

/** The day of the week the song is on, counted from 1 (the day it was chosen). */
export function weekDay(inst: Instrument, now = Date.now()): number {
  const w = weekOf(inst);
  return w ? Math.max(1, dayOf(now) - w.start + 1) : 0;
}

/**
 * The parts of the material, each with its lines. A line belongs to the part its first bar is in. A song
 * without parts, or with one part of four lines or more, is split into two halves.
 */
export function partsOfMaterial(m: Material): { name: string; lines: number[] }[] {
  const out: { name: string; lines: number[] }[] = [];
  m.lines.forEach((l, k) => {
    const name = m.partOf(l.bars[0] ?? 0) ?? '';
    const last = out[out.length - 1];
    // the same name again later (a second verse written out) is a part of its own on the way
    if (last && last.name === name) last.lines.push(k);
    else out.push({ name, lines: [k] });
  });
  const named = out.filter((p) => p.name && p.name.toLowerCase() !== 'all');
  if (named.length >= 2) return out.map((p) => ({ name: p.name || 'Intro', lines: p.lines }));
  const n = m.lines.length;
  if (n < 4) return [{ name: 'All', lines: m.lines.map((_, k) => k) }];
  const half = Math.ceil(n / 2);
  return [
    { name: '1', lines: m.lines.map((_, k) => k).slice(0, half) },
    { name: '2', lines: m.lines.map((_, k) => k).slice(half) },
  ];
}

/** The label of a made-up half, or of a named part. */
const labelOf = (name: string): string => (name === '1' ? L('First half', 'Erste Hälfte') : name === '2' ? L('Second half', 'Zweite Hälfte') : partLabel(name));

/** The label of the part a line of the material is in. */
export const partLabelOf = (m: Material, line: number): string => labelOf(partsOfMaterial(m).find((p) => p.lines.includes(line))?.name ?? '');

/** Where the song of the week stands, and what comes next. Null when no week is chosen. */
export function arcOf(inst: Instrument, id = weekOf(inst)?.id, now = Date.now()): Arc | null {
  if (!id) return null;
  const m = materialOf(inst, id);
  if (!m) return null;
  const s = lineStates(m);
  const parts: PartState[] = partsOfMaterial(m).map((p) => ({
    name: p.name,
    label: labelOf(p.name),
    said: partSaid(p.name),
    lines: p.lines,
    learned: p.lines.filter((k) => s[k].own).length,
    sits: p.lines.filter((k) => s[k].learned).length,
    clicked: p.lines.filter((k) => s[k].clicked).length,
  }));
  const runs = wholeRuns(inst, id);
  return { inst, id, title: m.title, parts, held: runs.held, runs: runs.days, last: runs.last, broke: runs.broke, whole: !!store.reviews[reviewKey(inst, id)], next: nextOn(m, parts, now), day: weekOf(inst)?.id === id ? weekDay(inst, now) : 0 };
}

/** What the song list, the start page and the plan of the piano say about the next visit to a song or piece: what the lesson then opens with. */
export function describe(m: Material): string {
  const n = nextOn(m, partsOfMaterial(m));
  if (n.kind === 'learn') return L(`${m.piano ? 'Phrase by phrase' : 'Line by line'}, from ${m.unit} ${n.line + 1}`, `${unitDe(m)} für ${unitDe(m)}, ab ${unitDe(m)} ${n.line + 1}`);
  if (n.kind === 'click') return L(`With the click at ${lineStates(m)[n.line].tempo}%, from ${m.unit} ${n.line + 1}`, `Mit Klick bei ${lineStates(m)[n.line].tempo}%, ab ${unitDe(m)} ${n.line + 1}`);
  const at = n.kind === 'whole' ? n.tempo : 100;
  return at < 100 ? L(`The whole ${m.piano ? 'piece' : 'song'} at ${at}%`, `${m.piano ? 'Das ganze Stück' : 'Der ganze Song'} bei ${at}%`) : L(`The whole ${m.piano ? 'piece' : 'song'} at full speed`, `${m.piano ? 'Das ganze Stück' : 'Der ganze Song'} im vollen Tempo`);
}

/**
 * What the next evening brings, as the end of a sentence without its full stop: "the second half, line by line".
 * Asked of tomorrow, because a day's playing moves the way on, not the plan of the same day. The one place that
 * says it: the lesson's last line and the end of the session both do, so they cannot differ.
 */
export function comesNext(inst: Instrument, id: string, now = Date.now()): string {
  const a = arcOf(inst, id, dayStart(dayOf(now) + 1));
  if (!a) return '';
  const n = a.next;
  const piano = inst === 'piano';
  if (n.kind === 'done') return L(`choose the next ${piano ? 'piece' : 'song'}`, piano ? 'das nächste Stück wählen' : 'den nächsten Song wählen');
  if (n.kind === 'whole') {
    const it = piano ? L('the whole piece', 'das ganze Stück') : L('the whole song', 'der ganze Song');
    return n.tempo < 100 ? L(`${it} at ${n.tempo}%, recorded`, `${it} bei ${n.tempo} %, aufgenommen`) : L(`${it} at full speed, recorded`, `${it} im vollen Tempo, aufgenommen`);
  }
  const part = a.parts[n.part].said;
  if (n.kind === 'learn') return L(`${part}, ${piano ? 'phrase by phrase' : 'line by line'}`, `${part}, ${piano ? 'Phrase für Phrase' : 'Zeile für Zeile'}`);
  if (n.again) return L(`${part} once more, ${piano ? 'phrase by phrase' : 'line by line'} with the click`, `noch einmal ${part}, ${piano ? 'Phrase für Phrase' : 'Zeile für Zeile'} mit Klick`);
  return piano ? L(`${part}, in time with the click`, `${part}, im Takt mit Klick`) : L(`${part}, in time with the band`, `${part}, im Takt mit Band`);
}

/** Has the whole song been tried on three evenings and is not on the shelf yet? Then the next song is offered beside it. */
export const offersNext = (a: Arc): boolean => !a.whole && a.runs >= 3;

/** The parts that sit in time, by their index: every line of them clean at full speed. */
export const partsInTime = (a: Arc): number[] => a.parts.flatMap((p, i) => (p.clicked === p.lines.length ? [i] : []));

/** The part a step of the arc works on, as the player reads it: "den Refrain" is said by the caller. */
export function nextLabel(a: Arc): string {
  const n = a.next;
  if (n.kind === 'click' && n.again) return L(`${a.parts[n.part].label}: line by line with the click, where the whole song broke`, `${a.parts[n.part].label}: Zeile für Zeile mit Klick, wo der ganze Song nicht hielt`);
  if (n.kind === 'learn') return L(`${a.parts[n.part].label}: line by line, each until it is all green`, `${a.parts[n.part].label}: Zeile für Zeile, jede bis alles grün ist`);
  if (n.kind === 'click') return L(`${a.parts[n.part].label}: in time, with the band`, `${a.parts[n.part].label}: im Takt, mit Band`);
  if (n.kind === 'whole') return n.tempo < 100 ? L(`The whole song at ${n.tempo}%, with the band`, `Der ganze Song bei ${n.tempo} %, mit Band`) : L('The whole song, with the band', 'Der ganze Song, mit Band');
  return L('On the shelf', 'Im Regal');
}

/** Is the next song to be chosen: none yet, its song gone, or the song is on the shelf and tonight's session is through. */
export function needsChoice(inst: Instrument, now = Date.now()): boolean {
  if (!hasWeek(inst)) return false;
  const a = arcOf(inst, undefined, now);
  return !a || (a.whole && !resumeAt(inst, now));
}

/** How long the whole song lasts at full speed, in seconds: its form with every repetition. */
export function songSeconds(song: Song): number {
  return wholeSong(song).reduce((t, fb) => t + fb.bar.notes.reduce((u, n) => u + (n.len ?? 1), 0), 0) * song.noteDur;
}

/** The lines of a part as the lesson counts them (from 1), for its address: "#/song/<id>/1/3". */
export const lineParam = (line: number): string => String(line + 1);
