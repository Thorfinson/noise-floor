/**
 * The two parts of a song: the chords that accompany and the tune over them, on the guitar and on the piano.
 *
 * Every song of chords whose tune the app knows (accompany.ts, tuneOf) can be played either way: the player takes
 * one part, the app the other one on the other instrument. The parts were written at different times, in different
 * keys and units, so they are matched here: a tune the app already has as a piece of its own is recognised by its
 * notes and used as it is, and where there is none one is made from the tune over the chords (`<song>~tune` for the
 * guitar, `<song>~keys-tune` for the piano). The partner's part is always worked out from the chart of the chords
 * and moved into the key and the units of the version the player is on.
 *
 * The versions made here are found by their id (content.ts, findSong and findPiece) and have a page, a lesson and a
 * record of their own. They stand in no list: the choices, the way and the counts of the songbook stay as they were.
 */
import type { Instrument } from '../core/store';
import { barUnits, tuneOf, type SungNote } from './accompany';
import { allPieces, allSongs, baseId, midiToTab, noteTimes, SONGS, tabMidi, togetherVersion, type Bar, type PianoNote, type PianoPiece, type Song, type TabNote } from './content';
import { fingered, pianoKey } from './pianobook';
import { pianoChord } from './theory';
import { nameIn } from './titles';
import { L } from '../core/i18n';

export type Role = 'chords' | 'melody' | 'both';

/** A strum or a struck chord of the accompaniment. */
export interface ChordHit {
  u: number;
  len: number;
  /** the chord as the chart has it; what sounds is `shift` semitones from it */
  id: string;
  up: boolean;
}

export interface Duet {
  /** the song of chords both parts belong to */
  chart: Song;
  /** the version the player is on */
  id: string;
  inst: Instrument;
  role: Role;
  /** the versions for this instrument, by the part they play */
  ways: Partial<Record<Role, string>>;
  /** the part and the instrument the app takes */
  partner: { part: 'chords' | 'melody'; inst: 'guitar' | 'piano' };
  /** the tune, in note units from the first line of the version (an upbeat before it is negative), in its key */
  tune: SungNote[];
  /** the accompaniment in the same units */
  chords: ChordHit[];
  /** semitones from the chart's chords to the key of the version */
  shift: number;
  /** where the bars of the chart begin, in the same units */
  bars: number[];
  /** from where to where the two parts run together: the tune's first note to the end of the version or of the tune */
  from: number;
  to: number;
}

const TUNE = '~tune';
const KEYS_TUNE = '~keys-tune';
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.03;
const isStrummed = (s: Song): boolean => s.bars.every((b) => b.notes.length > 0 && b.notes.every((n) => !!n.strum));

/** The songs of chords with a tune, by id. */
let known: Map<string, { song: Song; tune: SungNote[] }> | null = null;
function charts(): Map<string, { song: Song; tune: SungNote[] }> {
  if (known) return known;
  const all = new Map<string, { song: Song; tune: SungNote[] }>();
  for (const song of SONGS) {
    if (!isStrummed(song) || song.exercise) continue;
    const tune = tuneOf(song)?.melody;
    const units = barUnits(song);
    if (tune?.length && units.every((u) => u === units[0])) all.set(song.id, { song, tune });
  }
  return (known = all);
}

/** Where a tune the app has as a piece lies over a chart: from its note `i0` on, moved by `shift`, `scale` units of the chart to one of its own. */
interface Fit {
  i0: number;
  shift: number;
  scale: number;
}
type At = { u: number; midi: number };

/** Is this, note for note, the tune (or a stretch of it that the rest only repeats)? */
function fit(piece: At[], tune: SungNote[]): Fit | null {
  const n = piece.length;
  if (n < 12) return null;
  for (let i0 = 0; i0 + n <= tune.length; i0++) {
    const shift = piece[0].midi - tune[i0].midi;
    if (piece[1].midi - tune[i0 + 1].midi !== shift || piece[2].midi - tune[i0 + 2].midi !== shift) continue;
    const scale = (tune[i0 + n - 1].u - tune[i0].u) / (piece[n - 1].u - piece[0].u);
    if (!piece.every((x, i) => x.midi - tune[i0 + i].midi === shift && near(tune[i0].u + (x.u - piece[0].u) * scale, tune[i0 + i].u))) continue;
    // a piece that holds only the first part of the tune is not the tune, unless what follows is the same again
    // (once more from the top, with its upbeat or without it)
    const rest = tune.slice(i0 + n);
    if ([0, 1, 2, 3].some((k) => rest.every((x, j) => x.midi === tune[i0 + ((j + k) % n)].midi))) return { i0, shift, scale };
  }
  return null;
}

const guitarNotes = (s: Song): At[] => {
  const out: At[] = [];
  let u = 0;
  for (const b of s.bars) {
    const { at, total } = noteTimes(b.notes);
    b.notes.forEach((n, i) => !n.hold && out.push({ u: u + at[i], midi: Math.max(tabMidi(n), ...(n.more ?? []).map(tabMidi)) }));
    u += total;
  }
  return out;
};
const pianoNotes = (p: PianoPiece): At[] => {
  const all = p.phrases.flat();
  const { at } = noteTimes(all);
  return all.map((n, i) => ({ u: at[i], midi: n.midi }));
};

/** The tunes the app has as pieces of their own that belong to a chart: chart id → the version and where it lies. */
const matched: Partial<Record<Instrument, Map<string, { id: string; fit: Fit }>>> = {};
function tunesOf(inst: 'guitar' | 'piano'): Map<string, { id: string; fit: Fit }> {
  const had = matched[inst];
  if (had) return had;
  const out = new Map<string, { id: string; fit: Fit }>();
  const own: { id: string; notes: At[] }[] =
    inst === 'guitar'
      ? allSongs().filter((s) => !s.custom && !s.exercise && !s.of && s.bars.every((b) => !b.chord && b.notes.every((n) => !n.strum))).map((s) => ({ id: s.id, notes: guitarNotes(s) }))
      : allPieces().filter((p) => !p.custom && !p.of && !p.hands && (p.kind ?? 'melody') === 'melody').map((p) => ({ id: p.id, notes: pianoNotes(p) }));
  for (const [id, { tune }] of charts()) {
    // the version for power chords shares its tune with the song itself, which has the piece
    if (id.endsWith('-power')) continue;
    for (const x of own) {
      const f = fit(x.notes, tune);
      if (f) {
        out.set(id, { id: x.id, fit: f });
        break;
      }
    }
  }
  return (matched[inst] = out);
}

/** The title of a version made here: "Clementine · melody". */
const titleOf = (song: Song): string => {
  const name = nameIn(song.id, song.title);
  return L(`${name} · melody`, `${name} · Melodie`);
};

/** The whole tune with a length for every note up to the next one: a rest belongs to the note before it. */
const joined = (tune: SungNote[], end: number): SungNote[] => tune.map((n, i) => ({ ...n, len: (tune[i + 1]?.u ?? Math.max(end, n.u + n.len)) - n.u }));
/** The end of the bar in which the tune ends. */
const endOf = (tune: SungNote[], bar: number): number => {
  const last = tune[tune.length - 1];
  return Math.ceil((last.u + last.len) / bar - 1e-6) * bar;
};

/** The highest note the tune may have on the guitar: the first string at the fifth fret, still in open position. */
const GUITAR_TOP = 69;

const songsMade = new Map<string, Song | null>();
/**
 * The tune over a song of chords as a tab for the guitar, by its id (`<song>~tune`): in the key of the chords, in the
 * octave that lies in open position, bar for bar over the chart. A note held over a bar line stands in the next bar
 * as a hold, not struck again. Null for any other id.
 */
export function tuneSong(id: string): Song | null {
  if (!id.endsWith(TUNE)) return null;
  const had = songsMade.get(id);
  if (had !== undefined) return had;
  const c = charts().get(id.slice(0, -TUNE.length));
  songsMade.set(id, null);
  if (!c) return null;
  const { song, tune } = c;
  const bar = barUnits(song)[0];
  const hi = Math.max(...tune.map((n) => n.midi));
  // the highest octave that stays in open position: no tune is so wide that its lowest note falls off the low E for it
  let shift = 0;
  while (hi + shift > GUITAR_TOP) shift -= 12;
  while (hi + shift + 12 <= GUITAR_TOP) shift += 12;
  const end = endOf(tune, bar);
  const notes = joined(tune, end);
  const first = Math.floor(tune[0].u / bar + 1e-6);
  const bars: Bar[] = [];
  let sounds: TabNote = midiToTab(tune[0].midi + shift);
  for (let b = first; b * bar < end - 1e-6; b++) {
    const from = Math.max(b * bar, tune[0].u);
    const to = (b + 1) * bar;
    const here = notes.filter((n) => n.u >= from - 1e-6 && n.u < to - 1e-6);
    const line: TabNote[] = [];
    const rest = (here[0]?.u ?? to) - from;
    if (rest > 1e-6) line.push({ ...sounds, hold: true, ...(rest === 1 ? {} : { len: rest }) });
    for (const n of here) {
      const len = Math.min(n.u + n.len, to) - n.u;
      sounds = midiToTab(n.midi + shift);
      line.push({ ...sounds, ...(Math.abs(len - 1) < 1e-6 ? {} : { len }) });
    }
    // an upbeat belongs to the line it leads into: the name of the part stands over it, not over the bar after it
    const upbeat = tune[0].u > first * bar + 1e-6;
    const part = song.bars[upbeat && b === first ? b + 1 : b]?.part;
    if (upbeat && b === first + 1) bars.push({ notes: line });
    else bars.push({ notes: line, ...(part ? { part } : {}) });
  }
  const made: Song = { id, get title() { return titleOf(song); }, by: song.by, noteDur: song.noteDur, beat: song.beat, bars, guitarOnly: true };
  songsMade.set(id, made);
  return made;
}

const piecesMade = new Map<string, PianoPiece | null>();
/** The key the chords of a song have on the piano, in semitones from the guitar's (pianobook.ts, fromChords). */
const keysShift = (song: Song): number => (/ in [A-G]/.test(song.title) ? 0 : pianoKey([...new Set(song.bars.flatMap((b) => [b.chord!, ...b.notes.map((x) => x.strum!)]))]));

/**
 * The tune over a song of chords for the piano (`<song>~keys-tune`), in the key its chords have there, around middle
 * C and cut into phrases at bar lines; with `~together` after it, for both hands: under the tune the left strikes the
 * root of each bar's own chord. Null for any other id.
 */
export function tunePiece(id: string): PianoPiece | null {
  const both = id.endsWith('~together');
  const plain = both ? id.slice(0, -'~together'.length) : id;
  if (!plain.endsWith(KEYS_TUNE)) return null;
  const had = piecesMade.get(id);
  if (had !== undefined) return had;
  piecesMade.set(id, null);
  const c = charts().get(plain.slice(0, -KEYS_TUNE.length));
  if (!c) return null;
  const { song, tune } = c;
  const bar = barUnits(song)[0];
  const key = keysShift(song);
  if (both) {
    const p = tunePiece(plain);
    if (!p) return null;
    const lead = p.leads?.[0] ?? 0;
    const at = Math.round((tune[0].u + lead) / bar);
    const roots = song.bars.slice(at).map((b) => {
      const midis = pianoChord(b.notes[0].strum!).midis;
      return { root: (midis[0] + key + 120) % 12, tones: midis.slice(0, 3).map((x) => x - midis[0]) };
    });
    const made = togetherVersion(p, roots);
    // where the left hand would have to rest most of the time there is no version for both
    const keys = made?.phrases.flat().filter((n) => n.bass).length ?? 0;
    if (keys < 0.3 * (song.bars.length - at)) return null;
    piecesMade.set(id, made);
    return made;
  }
  const lo = Math.min(...tune.map((n) => n.midi)) + key;
  const hi = Math.max(...tune.map((n) => n.midi)) + key;
  // the octave that lies best around middle C, where the left hand has room for its key below; not below the F under it
  let octave = 0;
  for (const k of [12, 24, -12]) if (lo + k >= 53 && (lo + octave < 53 || Math.abs((lo + hi) / 2 + k - 66) < Math.abs((lo + hi) / 2 + octave - 66))) octave = k;
  const end = endOf(tune, bar);
  const notes = joined(tune, end);
  const line = Math.ceil(tune[0].u / bar - 1e-6) * bar;
  const phrases: PianoNote[][] = [[]];
  const parts: (string | undefined)[] = [song.bars[Math.round(line / bar)]?.part];
  let begun = notes[0].u;
  notes.forEach((n, i) => {
    const cur = phrases[phrases.length - 1];
    const onBar = Math.abs(n.u / bar - Math.round(n.u / bar)) < 1e-6;
    const part = onBar && n.u > line + 1e-6 ? song.bars[Math.round(n.u / bar)]?.part : undefined;
    // how many notes come before the next bar line at which something is struck
    const next = notes.findIndex((x, j) => j > i && Math.abs(x.u / bar - Math.round(x.u / bar)) < 1e-6);
    const more = (next < 0 ? notes.length : next) - i;
    if (onBar && n.u > line + 1e-6 && n.u - begun > 1e-6 && (part || cur.length >= 6 || (cur.length >= 4 && cur.length + more > 11))) {
      phrases.push([]);
      parts.push(part);
      begun = n.u;
    }
    phrases[phrases.length - 1].push({ midi: n.midi + key + octave, ...(Math.abs(n.len - 1) < 1e-6 ? {} : { len: n.len }) });
  });
  // a last phrase of one or two notes belongs to the one before it
  if (phrases.length > 1 && phrases[phrases.length - 1].length < 3 && !parts[parts.length - 1]) {
    parts.pop();
    phrases.splice(phrases.length - 2, 2, [...phrases[phrases.length - 2], ...phrases[phrases.length - 1]]);
  }
  const lead = line - notes[0].u;
  const made: PianoPiece = {
    id,
    get title() {
      return titleOf(song);
    },
    by: song.by,
    kind: 'melody',
    hand: 'right hand',
    noteDur: song.noteDur,
    beat: song.beat,
    count: Math.round(bar / song.beat) === 3 ? 3 : 4,
    bar,
    ...(lead > 1e-6 ? { leads: phrases.map((_, k) => (k === 0 ? lead : 0)) } : {}),
    ...(parts.some(Boolean) ? { parts } : {}),
    phrases: fingered(phrases),
  };
  piecesMade.set(id, made);
  return made;
}

/** Was this version made here? It stands in no list, so what looks a title up in one has to ask. */
export const isMade = (id: string): boolean => id.includes(TUNE) || id.includes(KEYS_TUNE);
/** The title of a version made here on an instrument; null for any other id, or where there is none. */
export const madeTitle = (inst: Instrument, id: string): string | null => (inst === 'voice' || !isMade(id) ? null : ((inst === 'guitar' ? tuneSong(id) : tunePiece(id))?.title ?? null));

/** The versions of a chart for an instrument. */
function waysOf(inst: 'guitar' | 'piano', chart: string): Duet['ways'] {
  const own = tunesOf(inst).get(chart)?.id;
  if (inst === 'guitar') return { chords: chart, melody: own ?? chart + TUNE };
  const ids = new Set(allPieces().map((p) => p.id));
  if (!ids.has(`${chart}~keys`)) return {};
  const melody = own ?? chart + KEYS_TUNE;
  const both = own ? (ids.has(`${own}~together`) ? `${own}~together` : undefined) : tunePiece(`${melody}~together`) ? `${melody}~together` : undefined;
  return { chords: `${chart}~keys`, melody, ...(both ? { both } : {}) };
}

const duets = new Map<string, Duet | null>();
/** The two parts of the song a version belongs to, seen from that version; null where the app knows only one of them. */
export function duetOf(inst: Instrument, id: string): Duet | null {
  if (inst === 'voice') return null;
  const key = `${inst}:${id}`;
  let d = duets.get(key);
  if (d === undefined) duets.set(key, (d = make(inst, id)));
  return d;
}

function make(inst: 'guitar' | 'piano', id: string): Duet | null {
  const plain = id.replace(/~together$/, '');
  const both = plain !== id;
  /** the version as notes in time: which tune over which chart, or null when it plays the chords */
  let chart = '';
  let lies: { i0: number; scale: number; shift: number } | null = null;
  for (const [c, m] of tunesOf(inst))
    if (m.id === plain) {
      chart = c;
      lies = m.fit;
      break;
    }
  const made = inst === 'guitar' ? tuneSong(plain) : tunePiece(plain);
  if (made) {
    chart = plain.slice(0, -(inst === 'guitar' ? TUNE : KEYS_TUNE).length);
    const first = inst === 'guitar' ? guitarNotes(made as Song)[0].midi : (made as PianoPiece).phrases[0][0].midi;
    lies = { i0: 0, scale: 1, shift: first - charts().get(chart)!.tune[0].midi };
  }
  if (!chart) chart = inst === 'guitar' ? baseId(id).replace(/~basic$/, '') : id.replace(/~keys(-basic)?(~hands)?$/, '');
  const c = charts().get(chart);
  if (!c) return null;
  const ways = waysOf(inst, chart);
  if (!ways.chords || !ways.melody) return null;
  const { song, tune } = c;
  const units = barUnits(song);
  const starts: number[] = [];
  const all = units.reduce((u, n) => (starts.push(u), u + n), 0);
  // from a moment of the chart to one of the version
  let at: (u: number) => number;
  let shift = 0;
  let length: number;
  if (lies) {
    const { i0, scale } = lies;
    // the tune moves by whole octaves too: the chords only by what is left of it
    shift = ((((lies.shift % 12) + 12) % 12) + 5) % 12 - 5;
    at = (u) => (u - tune[i0].u) / scale;
    const m = inst === 'guitar' ? barsLength(made as Song ?? allSongs().find((s) => s.id === plain)!) : (made ? (made as PianoPiece) : allPieces().find((p) => p.id === plain)!).phrases.flat().reduce((s, n) => s + (n.len ?? 1), 0);
    length = m;
  } else if (inst === 'guitar') {
    const s = allSongs().find((x) => x.id === baseId(id));
    if (!s) return null;
    // a song in its next pattern keeps its bars, in the units of the pattern
    length = id === baseId(id) ? barsLength(s) : 0;
    const of = length ? all / length : 1;
    at = (u) => u / of;
    if (!length) length = all;
  } else {
    const p = allPieces().find((x) => x.id === id);
    if (!p) return null;
    const flat = p.phrases.flat();
    length = flat.reduce((s, n) => s + (n.len ?? 1), 0);
    const of = all / length;
    at = (u) => u / of;
    const named = flat.map((n) => n.chord ?? n.over).find((x): x is string => !!x);
    if (named) shift = ((pianoChord(named).midis[0] - pianoChord(song.bars[0].notes[0].strum!).midis[0] + 17) % 12) - 5;
  }
  const role: Role = both ? 'both' : lies ? 'melody' : 'chords';
  const chords = song.bars.flatMap((b, k) => {
    const t = noteTimes(b.notes);
    return b.notes.map((n, i): ChordHit => ({ u: at(starts[k] + t.at[i]), len: at(starts[k] + t.at[i] + (n.len ?? 1)) - at(starts[k] + t.at[i]), id: n.strum!, up: !!n.up }));
  });
  const sung = tune.map((n) => ({ u: at(n.u), len: at(n.u + n.len) - at(n.u), midi: n.midi + (lies ? lies.shift : shift) }));
  const last = sung[sung.length - 1];
  return {
    chart: song,
    id,
    inst,
    role,
    ways,
    partner: { part: role === 'chords' ? 'melody' : 'chords', inst: inst === 'guitar' ? 'piano' : 'guitar' },
    tune: sung,
    chords,
    shift,
    bars: starts.map(at),
    from: lies ? 0 : Math.max(0, sung[0].u),
    to: Math.min(length, Math.max(last.u + last.len, lies ? length : 0)),
  };
}
const barsLength = (s: Song): number => barUnits(s).reduce((a, b) => a + b, 0);

/** The songs that can be played in two parts on an instrument: each by the version with the chords. */
export const duetSongs = (inst: 'guitar' | 'piano'): { chart: Song; ways: Duet['ways'] }[] =>
  [...charts().values()].map(({ song }) => ({ chart: song, ways: waysOf(inst, song.id) })).filter((x) => x.ways.chords && x.ways.melody);
