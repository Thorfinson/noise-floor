/** What there is to play: songs for guitar, pieces for piano, finger patterns and chord pairs. */
import { L } from '../core/i18n';
import { store } from '../core/store';
import { tunePiece, tuneSong } from './duet';
import { pianoBook } from './pianobook';
import { SONGBOOK } from './songbook';
import { SONG_WORDS } from './songwords';
import { STRUMS, withWords } from './songwriting';
import { EXERCISES } from './exercises';
import { titled } from './titles';
import { CHORDS, midiToTab as place, OPEN_STRINGS, OVERTONE_STEPS, pianoChord, type Chord } from './theory';

/** One step of a tab: a plucked note (with others struck at the same moment), or a strummed chord. */
export interface TabNote {
  /** string, 0 = low E */
  s: number;
  /** fret */
  f: number;
  /** finger, when it matters */
  fg?: number;
  /** length in note units, 1 when left out */
  len?: number;
  /** other notes struck at the same moment */
  more?: TabNote[];
  /** when set, the step is a strum of this chord and string and fret are not used */
  strum?: string;
  /** a strum made on the way up: the hand comes back across the thin strings */
  up?: boolean;
  /** nothing is struck here: the note of this string and fret goes on over the bar line */
  hold?: boolean;
}

export const tabMidi = (n: TabNote): number => OPEN_STRINGS[n.s] + n.f;
/** Every pitch of a plucked step; any of them counts when the app listens. A strum has none. */
export const stepMidis = (n: TabNote): number[] => (n.strum || n.hold ? [] : [tabMidi(n), ...(n.more ?? []).map(tabMidi)]);

/** Where a pitch sits in open position: the highest string that has it within the first four frets. */
export const midiToTab = (midi: number): TabNote => place(midi);

export interface Bar {
  /** chord to hold while playing the bar, if there is one */
  chord?: string;
  notes: TabNote[];
  /** the part of the song that starts with this bar: "Verse", "Chorus" */
  part?: string;
  /** the words sung over this bar, the first time its part is played */
  words?: string;
}

export interface Song {
  id: string;
  title: string;
  /** who wrote or made it known; "Traditional" for the old ones */
  by?: string;
  /** seconds per note unit at full speed */
  noteDur: number;
  /** note units per metronome click */
  beat: number;
  bars: Bar[];
  /** added by the user */
  custom?: boolean;
  /** a version of another song: the id of the full one */
  of?: string;
  /** an exercise of the app's own (a riff, the pentatonic, a picking pattern), not a song: never chosen as the song of the session */
  exercise?: boolean;
  /** for the guitar only: the piano book and the voice leave it out */
  guitarOnly?: boolean;
  /**
   * The order of the parts when the whole song is played, by the names the bars' `part` gives ("Verse",
   * "Chorus"). The bars hold each part once, which is what is learned line by line; the whole song repeats
   * them. Left out, the whole song is the bars as they stand.
   */
  form?: string[];
  /** the words of each repetition of a part after its first, bar by bar: verses.Verse[0] is the second verse */
  verses?: Record<string, string[][]>;
  /**
   * What each entry of the form is called where that is not the name of the part whose bars it plays ('' where it
   * is): the chorus of Red River Valley is sung to the bars of its verse, so its form says "Verse" and this "Chorus".
   */
  formNames?: string[];
}

/** One bar of the whole song, as it is played from the start to the end with every repetition of its parts. */
export interface FormBar {
  bar: Bar;
  /** its index in song.bars */
  index: number;
  /** the part it belongs to, if the song has parts */
  part?: string;
  /** which time round that part is, counted from 0 */
  rep: number;
  words?: string;
  /** what this time round is called, where the form names it otherwise than its part (a chorus sung to the verse's bars) */
  name?: string;
}

/** The bars of a song's parts: each part from the bar that starts it to the bar before the next part. */
export function partsOf(song: Song): { name: string; from: number; to: number }[] {
  const out: { name: string; from: number; to: number }[] = [];
  song.bars.forEach((b, i) => {
    if (b.part) out.push({ name: b.part, from: i, to: song.bars.length });
    if (out.length > 1 && b.part) out[out.length - 2].to = i;
  });
  return out;
}

/** The whole song from start to end: the parts in the order of its form, each with the words of that time round. */
export function wholeSong(song: Song): FormBar[] {
  const parts = partsOf(song);
  if (!song.form?.length || !parts.length) return song.bars.map((bar, index) => ({ bar, index, rep: 0, words: bar.words, part: parts.find((p) => index >= p.from && index < p.to)?.name }));
  const seen: Record<string, number> = {};
  const out: FormBar[] = [];
  song.form.forEach((name, k) => {
    const p = parts.find((x) => x.name === name);
    if (!p) return;
    const rep = seen[name] ?? 0;
    seen[name] = rep + 1;
    const called = song.formNames?.[k] || undefined;
    for (let i = p.from; i < p.to; i++) {
      const bar = song.bars[i];
      const later = rep > 0 ? song.verses?.[name]?.[rep - 1]?.[i - p.from] : undefined;
      // a bar left empty in a later time round has no words then: the words of the first time are not sung twice
      const words = rep > 0 && song.verses?.[name]?.[rep - 1] ? later || undefined : bar.words;
      out.push({ bar, index: i, part: name, rep, words, ...(called ? { name: called } : {}) });
    }
  });
  return out;
}

const PART_DE: Record<string, string> = { verse: 'Strophe', chorus: 'Refrain', refrain: 'Refrain', bridge: 'Bridge', intro: 'Intro', outro: 'Outro', interlude: 'Zwischenspiel', instrumental: 'Zwischenspiel', solo: 'Zwischenspiel', 'pre-chorus': 'Vorrefrain', all: 'Song' };
/** A part's name as it is shown, in the language shown: "Verse 2" is "Strophe 2" in German. Unknown names stay as they are. */
export function partLabel(name: string): string {
  const m = /^(.*?)(\s+\d+)?$/.exec(name.trim())!;
  const de = PART_DE[m[1].toLowerCase()];
  return de ? L(m[1] === 'All' ? 'Song' : m[1], de) + (m[2] ?? '') : name;
}

/** One time round of a part in the whole song: what it is called and which bars of wholeSong() it covers. */
export interface FormPart {
  /** the part whose bars it plays */
  part: string;
  /** what it is called: the part, or the form's own name for it */
  name: string;
  /** as shown: "Strophe 2", "Refrain" */
  label: string;
  rep: number;
  /** its bars in wholeSong(), from the first to the one after the last */
  from: number;
  to: number;
}

/**
 * The whole song as the parts it is played in, each labelled for showing: names that come round with other words
 * each time (verses) are counted ("Verse 1", "Verse 2"), those that come back with the same words (a chorus) are not.
 * Empty for a song without parts.
 */
export function formParts(song: Song): FormPart[] {
  const bars = wholeSong(song);
  const out: FormPart[] = [];
  bars.forEach((f, i) => {
    const name = f.name ?? f.part;
    const last = out[out.length - 1];
    if (!name || !f.part) return;
    if (last && last.part === f.part && last.rep === f.rep) last.to = i + 1;
    else out.push({ part: f.part, name, label: '', rep: f.rep, from: i, to: i + 1 });
  });
  const text = (p: FormPart): string => bars.slice(p.from, p.to).map((f) => f.words ?? '').join('|');
  const kind = (n: string): string => n.replace(/\s+\d+$/, '');
  const count: Record<string, number> = {};
  for (const p of out) {
    const same = out.filter((q) => kind(q.name) === kind(p.name));
    const differ = new Set(same.map(text)).size > 1;
    count[kind(p.name)] = (count[kind(p.name)] ?? 0) + 1;
    p.label = differ && same.length > 1 ? `${partLabel(kind(p.name))} ${count[kind(p.name)]}` : partLabel(p.name);
  }
  return out;
}

/**
 * The whole song as one long song: its bars in the order of the form, each with the words of that time round.
 * What is played when the whole song is heard or played through; its bar keys are those of the song's own bars only
 * where the chords are the same (they are keyed by chord), so measuring is still done on the song itself.
 */
export function flatSong(song: Song): Song {
  if (!song.form?.length) return song;
  const bars = wholeSong(song).map((f, i, all): Bar => ({ ...f.bar, words: f.words, part: i === 0 || all[i - 1].rep !== f.rep || all[i - 1].part !== f.part ? (f.name ?? f.part) : undefined }));
  return { ...song, bars, form: undefined, verses: undefined, formNames: undefined };
}

/** Seconds the whole song lasts at full speed, every repetition of its parts included. */
export const wholeSeconds = (song: Song): number => wholeSong(song).reduce((s, f) => s + noteTimes(f.bar.notes).total, 0) * song.noteDur;

/**
 * The words of some bars as one line to read: "I come from Ala-" and "bama with my" become "I come from Alabama
 * with my". A bar's words end in "-" where a word goes on in the next bar.
 */
export function joinWords(words: (string | undefined)[]): string {
  let out = '';
  for (const w of words) {
    const t = (w ?? '').trim();
    if (!t) continue;
    out = out.endsWith('-') ? out.slice(0, -1) + t : out ? `${out} ${t}` : t;
  }
  return out;
}

/** Bars of strums: one chord a bar, so many strums in each. */
const strums = (chords: string[], per: number): Bar[] => chords.map((c) => ({ chord: c, notes: Array.from({ length: per }, (): TabNote => ({ s: 0, f: 0, strum: c })) }));

/** A melody as bars of [midi, length] pairs, placed in open position. */
const melody = (bars: [number, number?][][]): Bar[] => bars.map((b) => ({ notes: b.map(([m, len]) => ({ ...midiToTab(m), ...(len && len !== 1 ? { len } : {}) })) }));

const [C4, D4, E4, F4, G4] = [60, 62, 64, 65, 67];
const [D3, E3, G3, A3, B3] = [50, 52, 55, 57, 59];

/** The four the app began with, and then the songbook. */
export const SONGS: Song[] = [
  // the hymn's five verses, sung to these sixteen bars each (the words and their sources are in songwords.ts)
  withWords(
    {
      id: 'amazing-grace-chords',
      title: 'Amazing Grace (chords)',
      by: 'Traditional',
      noteDur: 0.75,
      beat: 1,
      bars: strums(['G', 'G', 'C', 'G', 'G', 'G', 'D', 'D', 'G', 'G', 'C', 'G', 'Em', 'D', 'G', 'G'], 3).map((b, i) => (i === 0 ? { ...b, part: 'Verse' } : b)),
    },
    SONG_WORDS['amazing-grace-chords'],
  ),
  {
    id: 'four-chords',
    title: 'Four chords in A (with F♯m)',
    noteDur: 0.7,
    beat: 1,
    bars: strums(['A', 'F#m', 'D', 'E', 'A', 'F#m', 'D', 'E'], 4),
  },
  {
    id: 'ode-guitar',
    title: 'Ode to Joy (melody)',
    by: 'Ludwig van Beethoven',
    noteDur: 0.5,
    beat: 1,
    bars: melody([
      [[E4], [E4], [F4], [G4]],
      [[G4], [F4], [E4], [D4]],
      [[C4], [C4], [D4], [E4]],
      [[E4, 1.5], [D4, 0.5], [D4, 2]],
      [[E4], [E4], [F4], [G4]],
      [[G4], [F4], [E4], [D4]],
      [[C4], [C4], [D4], [E4]],
      [[D4, 1.5], [C4, 0.5], [C4, 2]],
    ]),
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace (melody)',
    by: 'Traditional',
    noteDur: 0.6,
    beat: 1,
    bars: melody([
      [[D3]],
      [[G3, 2], [B3, 0.5], [G3, 0.5]],
      [[B3, 2], [A3]],
      [[G3, 2], [E3]],
      [[D3, 2], [D3]],
      [[G3, 2], [B3, 0.5], [G3, 0.5]],
      [[B3, 2], [A3]],
      [[D4, 3]],
    ]),
  },
  ...SONGBOOK,
  // riffs, power chords, the pentatonic and picking patterns: the guitar beyond open chords
  ...EXERCISES(),
].map(titled);

/**
 * The basic version of a picked song: the same chords in the same bars, one slow strum on every click
 * instead of the picking pattern. The way in for whoever knows the chords but not yet the pattern.
 */
export function basicVersion(song: Song): Song | null {
  if (song.of || !song.bars.every((b) => b.chord) || song.bars.some((b) => b.notes.some((n) => n.strum))) return null;
  const clicks = Math.max(1, Math.round(noteTimes(song.bars[0].notes).total / song.beat));
  return { id: `${song.id}~basic`, get title() { return L(`${song.title} · basic version`, `${song.title} · einfache Fassung`); }, noteDur: song.noteDur * song.beat, beat: 1, bars: strums(song.bars.map((b) => b.chord!), clicks), of: song.id };
}

/** What the id of a song in its next strumming pattern ends in. */
const GROWN = '~strum';
/** The song a version in the next pattern belongs to; any other id as it is. */
export const baseId = (id: string): string => (id.endsWith(GROWN) ? id.slice(0, -GROWN.length) : id);
export const grownId = (id: string): string => baseId(id) + GROWN;

type Pattern = 'folk' | 'pop' | 'lilt' | 'roll';
/**
 * Which strumming pattern a song grows into, by the strokes of its bar and how many slots make a click. After pop,
 * lilt and roll there is none: sixteenths at song tempo fall closer together than a take can tell apart.
 */
const NEXT_PATTERN: Record<string, Pattern> = {
  'D.D.D.D./2': 'folk', 'D...D.../2': 'folk', 'DDDD/1': 'folk', 'DD/1': 'folk',
  'D.DUD.DU/2': 'pop', 'DUDUDUDU/2': 'pop',
  'D.D.D./2': 'lilt', 'DDD/1': 'lilt',
  'D..D../3': 'roll',
};
/** The strumming pattern a song grows into; null when it has none after its own, or is not strummed. */
export function nextPattern(song: Song): Pattern | null {
  if (song.of || song.exercise || !song.bars.every((b) => b.notes.length > 0 && b.notes.every((n) => !!n.strum))) return null;
  const count = new Map<string, number>();
  for (const b of song.bars) {
    const slots = b.notes.map((n) => (n.up ? 'U' : 'D') + '.'.repeat(Math.max(0, Math.round(n.len ?? 1) - 1))).join('');
    count.set(slots, (count.get(slots) ?? 0) + 1);
  }
  // the bar that comes most often: the last one of a song is often a short one
  const most = [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  return NEXT_PATTERN[`${most}/${song.beat}`] ?? null;
}

/**
 * The song in its next strumming pattern: the same bars, chords, words, parts and length, and in each bar the
 * chord that was held at that moment. Null when there is none. Such a version is not in the list of songs
 * (allSongs) and has no records of its own: it is the same song, further on (music/forms.ts).
 */
export function grownVersion(song: Song): Song | null {
  const pattern = nextPattern(song);
  if (!pattern) return null;
  const to = STRUMS[pattern];
  const bars = song.bars.map((bar): Bar => {
    const { at, total } = noteTimes(bar.notes);
    // a longer bar repeats the pattern, a shorter one cuts it
    const want = Math.max(1, Math.round((total / song.beat) * to.beat));
    const slots = to.slots.repeat(Math.ceil(want / to.slots.length)).slice(0, want);
    const hits = [...slots].map((c, i) => ({ c, i })).filter((x) => x.c !== '.');
    const notes = hits.map((h, k): TabNote => {
      // where this strum lies in the old bar, and the chord held there
      const u = (h.i / to.beat) * song.beat;
      let j = 0;
      while (j + 1 < at.length && at[j + 1] <= u + 1e-6) j++;
      const len = (hits[k + 1]?.i ?? want) - h.i;
      return { s: 0, f: 0, strum: bar.notes[j].strum, ...(len !== 1 ? { len } : {}), ...(h.c === 'U' ? { up: true } : {}) };
    });
    return { ...bar, notes };
  });
  return {
    ...song,
    id: grownId(song.id),
    // after the spread, which would freeze it in one language
    get title() { return pattern === 'pop' ? L(`${song.title} · new pattern`, `${song.title} · neues Muster`) : L(`${song.title} · with upstrokes`, `${song.title} · mit Aufschlägen`); },
    of: song.id,
    noteDur: (song.noteDur * song.beat) / to.beat,
    beat: to.beat,
    bars,
  };
}

/** Every song: the built-in ones, the basic versions of the picked ones, and the player's own. A song in its next pattern is not among them. */
export const allSongs = (): Song[] => [...SONGS, ...SONGS.map(basicVersion).filter((s): s is Song => !!s), ...store.songs];
/** A song by its id, also in its next strumming pattern (grownId); the first one when there is none of that id. */
export const findSong = (id: string | undefined): Song => {
  const base = id ? (allSongs().find((s) => s.id === baseId(id)) ?? tuneSong(id)) : undefined;
  return (base && id !== base.id ? grownVersion(base) : null) ?? base ?? SONGS[0];
};
/** Skill a bar measures. Bars over the same chord share one; melody bars have one each. A song in its next pattern measures the chords of the song. */
export const barKey = (song: Song, bar: number): string => `bar:${baseId(song.id)}:${song.bars[bar].chord ?? 'b' + (bar + 1)}`;

/** Bars shown side by side as one line: more of them when the bars are short. A new part always begins a new line. */
export function songLines(song: Song): number[][] {
  const steps = song.bars.reduce((sum, b) => sum + b.notes.filter((n) => !n.hold).length, 0) / Math.max(1, song.bars.length);
  const per = steps <= 3 ? 4 : steps <= 6 ? 2 : 1;
  const lines: number[][] = [];
  song.bars.forEach((b, i) => {
    const line = lines[lines.length - 1];
    if (!line || line.length >= per || (b.part && i > 0)) lines.push([i]);
    else line.push(i);
  });
  return lines;
}

const SMALL: Record<string, string> = { 'F#m': 'F#m-easy', Bm: 'Bm-easy' };
/**
 * The easiest shape the app offers for a chord: the small one where there is one and small shapes are
 * switched on. What a song is rated by, so that its level does not change with what the player has learned.
 */
export const easiestShape = (id: string): Chord => CHORDS[store.settings.smallShapes && SMALL[id] ? SMALL[id] : id];
/** The shape shown for a chord in songs and runs: the small one until the full barre has been clean. */
export const shapeOf = (id: string): Chord => CHORDS[store.settings.smallShapes && SMALL[id] && store.skills.level('chord:' + id) < 2 ? SMALL[id] : id];

export interface FingerPattern {
  id: string;
  name: string;
  /** steps relative to the position: frets on the guitar, keys of the hand position on the piano */
  steps: number[];
}

export const FINGER_PATTERNS: FingerPattern[] = [
  { id: 'spider', get name() { return L('Spider', 'Spinne'); }, steps: [0, 1, 2, 3] },
  { id: 'reverse', get name() { return L('Reverse', 'Rückwärts'); }, steps: [3, 2, 1, 0] },
  { id: 'skip', get name() { return L('Skip', 'Sprung'); }, steps: [0, 2, 1, 3] },
];

/** The notes of a finger pattern on one string, with index finger at the given fret. */
export const patternNotes = (p: FingerPattern, s: number, position = 5): TabNote[] => p.steps.map((d) => ({ s, f: position + d, fg: d + 1 }));

/** Five-finger patterns for the piano: steps count the keys of the position, from its lowest. */
export const PIANO_PATTERNS: FingerPattern[] = [
  { id: 'piano-up', get name() { return L('Up', 'Aufwärts'); }, steps: [0, 1, 2, 3, 4] },
  { id: 'piano-down', get name() { return L('Down', 'Abwärts'); }, steps: [4, 3, 2, 1, 0] },
  { id: 'piano-thirds', get name() { return L('Thirds', 'Terzen'); }, steps: [0, 2, 1, 3, 2, 4] },
  { id: 'piano-broken', get name() { return L('Broken chord', 'Gebrochener Akkord'); }, steps: [0, 2, 4, 2, 0] },
];

export interface PianoPosition {
  id: string;
  name: string;
  hand: 'right' | 'left';
  /** the five keys under the fingers, low to high */
  keys: number[];
}

export const PIANO_POSITIONS: PianoPosition[] = [
  { id: 'C', get name() { return L('C position', 'C-Position'); }, hand: 'right', keys: [60, 62, 64, 65, 67] },
  { id: 'G', get name() { return L('G position', 'G-Position'); }, hand: 'right', keys: [67, 69, 71, 72, 74] },
  { id: 'F', get name() { return L('F position', 'F-Position'); }, hand: 'right', keys: [65, 67, 69, 70, 72] },
  { id: 'C-left', get name() { return L('C position', 'C-Position'); }, hand: 'left', keys: [48, 50, 52, 53, 55] },
  { id: 'G-left', get name() { return L('G position', 'G-Position'); }, hand: 'left', keys: [43, 45, 47, 48, 50] },
];

export interface PianoNote {
  /** the key; for a chord struck as a whole, its lowest key */
  midi: number;
  fg?: number;
  /** length in note units, 1 when left out */
  len?: number;
  /** when set, the step is this chord with all its keys struck together */
  chord?: string;
  /** the chord whose keys are played one after the other from this note on: printed above it */
  over?: string;
  /** a key for the left hand: the root of the chord, an octave under the right hand */
  left?: boolean;
  /** a key the left hand strikes together with this one: the root of the bar's chord, under the melody */
  bass?: number;
}

/** A five-finger pattern in a hand position. The right thumb is finger 1 on the lowest key, the left on the highest. */
export const positionNotes = (p: FingerPattern, pos: PianoPosition): PianoNote[] => p.steps.map((d) => ({ midi: pos.keys[d], fg: pos.hand === 'right' ? d + 1 : 5 - d }));

export interface PianoScale {
  id: string;
  name: string;
  notes: PianoNote[];
}

/** One octave up with the right hand: the thumb passes under after the third finger. */
const scale = (id: string, en: string, de: string, from: number): PianoScale => ({ id, get name() { return L(en, de); }, notes: [0, 2, 4, 5, 7, 9, 11, 12].map((d, i) => ({ midi: from + d, fg: [1, 2, 3, 1, 2, 3, 4, 5][i] })) });
export const PIANO_SCALES: PianoScale[] = [scale('C', 'C major scale', 'C-Dur-Tonleiter', 60), scale('G', 'G major scale', 'G-Dur-Tonleiter', 55)];

/** The first chords on the piano: three white keys each, every other one. */
export const KEY_CHORDS = ['C', 'F', 'G', 'Am', 'Dm', 'Em'];
/** The next ones: a black key in the middle, or four keys. */
export const KEY_CHORDS_ON = ['D', 'A', 'E', 'G7', 'C7', 'Bm', 'E7', 'A7', 'D7', 'B7', 'F#m', 'Bb'];

/** Chord changes worth drilling on the piano, easiest first. */
export const KEY_PAIRS: [string, string][] = [
  ['C', 'G'],
  ['C', 'F'],
  ['F', 'G'],
  ['C', 'Am'],
  ['Am', 'F'],
  ['Dm', 'G'],
  ['Em', 'Am'],
  ['G', 'Em'],
  ['G', 'D'],
  ['D', 'A'],
  ['A', 'E'],
  ['Am', 'E'],
];

/** Chord changes worth drilling, easiest first. */
export const CHORD_PAIRS: [string, string][] = [
  ['Em', 'Am'],
  ['Am', 'C'],
  ['C', 'G'],
  ['G', 'D'],
  ['D', 'Em'],
  ['Am', 'E'],
  ['C', 'D'],
  ['Dm', 'Am'],
  ['F', 'C'],
  ['Em', 'F#m'],
  ['A', 'F#m'],
  ['F#m', 'D'],
];

export interface PianoPiece {
  id: string;
  title: string;
  /** who wrote it or made it known */
  by?: string;
  /** a tune of single notes (what is meant when left out), chords struck as a whole, or chords broken into single keys */
  kind?: 'melody' | 'chords' | 'broken';
  /** a version of another piece: the id of the full one */
  of?: string;
  /** the version for both hands: the left hand strikes the root of each chord under the right */
  hands?: boolean;
  /** the part of the song a phrase begins: "Verse", "Chorus" */
  parts?: (string | undefined)[];
  /** a song that is played in another key here than on the guitar: the chords it has there, in order of appearance */
  guitar?: string[];
  hand: string;
  /** seconds per note unit at full speed */
  noteDur: number;
  /** note units per metronome click */
  beat: number;
  phrases: PianoNote[][];
  /** clicks counted in before playing along; 4 when left out */
  count?: number;
  /** note units in a bar, where that is known: the click is heavier on the first of them */
  bar?: number;
  /** for each phrase, the note units of its upbeat: what is played before the first heavy click */
  leads?: number[];
  /** added by the user */
  custom?: boolean;
}

const keys = (notes: [number, number?][], fingers?: number[]): PianoNote[] => notes.map(([midi, len], i) => ({ midi, ...(fingers?.[i] ? { fg: fingers[i] } : {}), ...(len && len !== 1 ? { len } : {}) }));
/** five-finger position on C: thumb on C4 */
const cPos = (notes: [number, number?][]): PianoNote[] =>
  keys(
    notes,
    notes.map(([m]) => ({ 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 })[m] ?? 0),
  );

const [A4, B4, C5, D5, E5] = [69, 71, 72, 74, 76];

/** In the order they are suggested. */
export const PIANO_PIECES: PianoPiece[] = [
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy',
    by: 'Ludwig van Beethoven',
    hand: 'right hand',
    noteDur: 0.5,
    beat: 1,
    phrases: [
      cPos([[E4], [E4], [F4], [G4], [G4], [F4], [E4], [D4]]),
      cPos([[C4], [C4], [D4], [E4], [E4, 1.5], [D4, 0.5], [D4, 2]]),
      cPos([[E4], [E4], [F4], [G4], [G4], [F4], [E4], [D4]]),
      cPos([[C4], [C4], [D4], [E4], [D4, 1.5], [C4, 0.5], [C4, 2]]),
    ],
  },
  {
    id: 'twinkle',
    title: 'Twinkle, Twinkle, Little Star',
    by: 'French melody',
    hand: 'right hand',
    noteDur: 0.5,
    beat: 1,
    phrases: [
      keys([[C4], [C4], [G4], [G4], [A4], [A4], [G4, 2]], [1, 1, 4, 4, 5, 5, 4]),
      keys([[F4], [F4], [E4], [E4], [D4], [D4], [C4, 2]], [4, 4, 3, 3, 2, 2, 1]),
      keys([[G4], [G4], [F4], [F4], [E4], [E4], [D4, 2]], [5, 5, 4, 4, 3, 3, 2]),
      keys([[G4], [G4], [F4], [F4], [E4], [E4], [D4, 2]], [5, 5, 4, 4, 3, 3, 2]),
      keys([[C4], [C4], [G4], [G4], [A4], [A4], [G4, 2]], [1, 1, 4, 4, 5, 5, 4]),
      keys([[F4], [F4], [E4], [E4], [D4], [D4], [C4, 2]], [4, 4, 3, 3, 2, 2, 1]),
    ],
  },
  // the whole hymn tune (New Britain, 1831), compared note for note with Excell's public-domain hymnal setting
  // of 1900 as HymnWiki prints it; "me" and "see" are held over a second bar, as the sixteen bars of the chords
  // (amazing-grace-chords) and Wikiversity's "Sing free" score have them (a rest is added to the note before)
  {
    id: 'amazing-grace-piano',
    title: 'Amazing Grace',
    by: 'Traditional',
    hand: 'right hand',
    noteDur: 0.6,
    beat: 1,
    count: 3,
    phrases: [
      keys([[D4], [G4, 2], [B4, 0.5], [G4, 0.5], [B4, 2], [A4], [G4, 2], [E4], [D4, 2]], [1, 2, 4, 2, 4, 3, 2, 1, 1]),
      keys([[D4], [G4, 2], [B4, 0.5], [G4, 0.5], [B4, 2], [A4], [D5, 5]], [1, 2, 4, 2, 4, 3, 5]),
      keys([[B4], [D5, 1.5], [B4, 0.5], [D5, 0.5], [B4, 0.5], [G4, 2], [D4], [E4, 1.5], [G4, 0.5], [G4, 0.5], [E4, 0.5], [D4, 2]], [4, 5, 4, 5, 4, 2, 1, 2, 3, 3, 2, 1]),
      keys([[D4], [G4, 2], [B4, 0.5], [G4, 0.5], [B4, 2], [A4], [G4, 6]], [1, 2, 4, 2, 4, 3, 2]),
    ],
  },
  {
    id: 'fur-elise',
    title: 'Für Elise',
    by: 'Ludwig van Beethoven',
    hand: 'right hand',
    noteDur: 0.3,
    beat: 2,
    count: 3,
    phrases: [
      keys([[E5], [75], [E5], [75], [E5], [B4], [D5], [C5], [A4, 2]], [5, 4, 5, 4, 5, 2, 4, 3, 1]),
      keys([[C4], [E4], [A4], [B4, 2]], [1, 2, 4, 5]),
      keys([[E4], [68], [B4], [C5, 2]], [1, 3, 4, 5]),
      keys([[E5], [75], [E5], [75], [E5], [B4], [D5], [C5], [A4, 2]], [5, 4, 5, 4, 5, 2, 4, 3, 1]),
      keys([[C4], [E4], [A4], [B4, 2]], [1, 2, 4, 5]),
      keys([[E4], [C5], [B4], [A4, 2]], [1, 5, 4, 3]),
    ],
  },
];

/** Every piece: the four the app began with, the piano book, and the player's own. */
/**
 * A piece of chords for both hands: on the first beat of each bar, and wherever the chord changes, the left
 * hand strikes the root of the chord an octave below the right hand, with the little finger; the right hand
 * strikes the chord on the beats after it. Bass and chord in turn, the first way of playing with both hands
 * that piano courses teach for songs with chords. Struck one after the other, each can be heard for what it
 * is: a root struck together with its chord is drowned by it, since all its upper partials are the chord's.
 */
export function handsVersion(p: PianoPiece): PianoPiece | null {
  if (p.kind !== 'chords' || p.of || p.custom) return null;
  const bar = p.bar ?? p.beat * 4;
  const phrases = p.phrases.map((ph, k) => {
    const { at } = noteTimes(ph);
    const lead = p.leads?.[k] ?? 0;
    const barOf = (u: number): number => Math.floor((u - lead) / bar + 1e-6);
    const out: PianoNote[] = [];
    ph.forEach((n, i) => {
      if (!n.chord) return void out.push({ ...n });
      const first = i === 0 || ph[i - 1].chord !== n.chord || barOf(at[i]) !== barOf(at[i - 1]);
      if (!first) return void out.push({ ...n });
      const root = pianoChord(n.chord).midis[0] - 12;
      const more = ph[i + 1]?.chord === n.chord && barOf(at[i + 1]) === barOf(at[i]);
      const len = n.len ?? 1;
      // the root takes this beat when the chord is struck again in the bar; otherwise the two share it, where
      // both halves stay long enough to be heard (the listener needs some 0.45 s of a chord); where not, the
      // right hand keeps the beat alone
      if (more) out.push({ midi: root, fg: 5, left: true, ...(len !== 1 ? { len } : {}) });
      else if ((len / 2) * p.noteDur >= 0.45) {
        out.push({ midi: root, fg: 5, left: true, ...(len / 2 !== 1 ? { len: len / 2 } : {}) });
        out.push({ ...n, ...(len / 2 !== 1 ? { len: len / 2 } : { len: undefined }) });
      } else out.push({ ...n });
    });
    return out;
  });
  // a piece whose bars give the left hand no room is not one for both hands
  if (!phrases.some((ph) => ph.some((n) => n.left))) return null;
  return {
    ...p,
    id: `${p.id}~hands`,
    get title() {
      return L(`${p.title} · both hands`, `${p.title} · beide Hände`);
    },
    of: p.id,
    hands: true,
    hand: 'both hands',
    phrases,
  };
}

/**
 * The chord of each bar of a melody, from the melody itself: I, IV or V of its key (vi where none of them
 * holds the note on the first beat), the one that holds that note and most of the bar. Folk tunes and
 * children's songs are made of these; a tune that leaves its key, or a bar none of them fits, gets none there.
 * Returns, per bar, the chord (its root, 0 to 11, and its tones in semitones above it) or null.
 */
export function harmonize(notes: { u: number; len: number; midi: number }[], bar: number, lead: number, bars: number): ({ root: number; tones: number[] } | null)[] | null {
  const major = [0, 2, 4, 5, 7, 9, 11];
  let key = -1;
  let fewest = Infinity;
  for (let r = 0; r < 12; r++) {
    const out = notes.filter((n) => !major.includes((((n.midi - r) % 12) + 12) % 12)).length;
    if (out < fewest) {
      fewest = out;
      key = r;
    }
  }
  // a tune with notes outside its key in more than one in ten is not one for three chords
  if (fewest > notes.length / 10) return null;
  const chords = [
    { root: key, tones: [0, 4, 7] },
    { root: (key + 7) % 12, tones: [0, 4, 7] },
    { root: (key + 5) % 12, tones: [0, 4, 7] },
    { root: (key + 9) % 12, tones: [0, 3, 7] },
  ];
  const holds = (c: { root: number; tones: number[] }, midi: number): boolean => c.tones.includes((((midi - c.root) % 12) + 12) % 12);
  const out: ({ root: number; tones: number[] } | null)[] = [];
  for (let b = 0; b < bars; b++) {
    const from = lead + b * bar;
    const inBar = notes.filter((n) => n.u >= from - 1e-6 && n.u < from + bar - 1e-6);
    const first = inBar.find((n) => Math.abs(n.u - from) < 1e-6);
    if (!first) {
      out.push(null);
      continue;
    }
    // the chords that hold the first note, the one holding the most of the bar first; I before V before IV before vi
    const fits = chords.filter((c) => holds(c, first.midi));
    if (!fits.length) {
      out.push(null);
      continue;
    }
    const weight = (c: { root: number; tones: number[] }): number => inBar.filter((n) => holds(c, n.midi)).reduce((s, n) => s + n.len, 0);
    const best = fits.reduce((a, c) => (weight(c) > weight(a) + 1e-9 ? c : a), fits[0]);
    out.push(best);
  }
  return out;
}

/**
 * Both hands together: the melody in the right hand, and on the first beat of each bar the root of the bar's
 * chord in the left, struck with it. Tested on real piano recordings before it was built: a bass key with a
 * melody key is heard as the pair (68 of 82 pairs, never taken for the melody alone or another bass), except
 * where the melody key lies among the bass's own overtones; there the left hand rests for that bar. A bass
 * struck under a whole chord was not heard (0 of 8): that is why the chords' version plays root, then chord.
 */
/** How far above the bass the melody key may lie: the distances the real recordings were tested at and passed. */
export const TOGETHER_GAPS = [13, 22];

export function togetherVersion(p: PianoPiece, own?: ({ root: number; tones: number[] } | null)[]): PianoPiece | null {
  if ((p.kind ?? 'melody') !== 'melody' || p.of || p.custom || !p.bar || p.hand === 'left hand') return null;
  const bar = p.bar;
  const flat: { u: number; len: number; midi: number; k: number; i: number }[] = [];
  let u = 0;
  p.phrases.forEach((ph, k) => ph.forEach((n, i) => (flat.push({ u, len: n.len ?? 1, midi: n.midi, k, i }), (u += n.len ?? 1))));
  const lead = p.leads?.[0] ?? 0;
  const bars = Math.ceil((u - lead) / bar - 1e-6);
  // the song's own chords where they are known, otherwise the ones the tune asks for
  const roots = own ?? harmonize(flat, bar, lead, bars);
  if (!roots) return null;
  const bassAt = new Map<string, number>();
  roots.forEach((chord, b) => {
    if (chord === null) return;
    const first = flat.find((n) => Math.abs(n.u - (lead + b * bar)) < 1e-6);
    // the listener needs some 0.45 s of the pair
    if (!first || first.len * p.noteDur < 0.45) return;
    // the root between G2 and F♯3 under the right hand; where the melody key lies in its overtones, the chord's
    // third (as a teacher writes C/E), then its fifth; where none will do, the left hand rests in this bar
    for (const tone of chord.tones) {
      const bass = 43 + ((chord.root + tone - 7 + 24) % 12);
      const gap = first.midi - bass;
      if (gap >= TOGETHER_GAPS[0] && gap <= TOGETHER_GAPS[1] && !OVERTONE_STEPS.includes(gap)) {
        bassAt.set(`${first.k}:${first.i}`, bass);
        break;
      }
    }
  });
  if (bassAt.size < 2) return null;
  return {
    ...p,
    id: `${p.id}~together`,
    get title() {
      return L(`${p.title} · both hands together`, `${p.title} · beide Hände zusammen`);
    },
    of: p.id,
    hands: true,
    hand: 'both hands',
    phrases: p.phrases.map((ph, k) => ph.map((n, i) => (bassAt.has(`${k}:${i}`) ? { ...n, bass: bassAt.get(`${k}:${i}`) } : { ...n }))),
  };
}

let withHands: PianoPiece[] | null = null;
/** Every piece: the built-in ones, the piano book, the versions for both hands, and the player's own. */
export const allPieces = (): PianoPiece[] => {
  if (!withHands) {
    const book = [...PIANO_PIECES, ...pianoBook()];
    withHands = [...book, ...book.map(handsVersion).filter((p): p is PianoPiece => !!p), ...book.map((p) => togetherVersion(p)).filter((p): p is PianoPiece => !!p)];
  }
  return [...withHands, ...store.pieces];
};
export const findPiece = (id: string | undefined): PianoPiece => allPieces().find((p) => p.id === id) ?? (id ? tunePiece(id) : null) ?? PIANO_PIECES[0];

const sameAs = new WeakMap<PianoPiece, number[]>();
/** Skill a phrase measures. Phrases that are note for note the same share one: the first of them. */
export function phraseKey(piece: PianoPiece, phrase: number): string {
  let first = sameAs.get(piece);
  if (!first) {
    const text = piece.phrases.map((p) => JSON.stringify(p.map((n) => [n.chord ?? n.midi, n.len ?? 1])));
    first = text.map((t) => text.indexOf(t));
    sameAs.set(piece, first);
  }
  return `bar:${piece.id}:p${(first[phrase] ?? phrase) + 1}`;
}

/** Every key a step of a piece asks for: the one key of a note, or all keys of a chord. */
export const stepKeys = (n: PianoNote): number[] => (n.chord ? pianoChord(n.chord).midis : n.bass ? [n.bass, n.midi] : [n.midi]);

/** Start of every note in note units, and the total length. */
export function noteTimes(notes: { len?: number }[]): { at: number[]; total: number } {
  const at: number[] = [];
  let t = 0;
  for (const n of notes) {
    at.push(t);
    t += n.len ?? 1;
  }
  return { at, total: t };
}
