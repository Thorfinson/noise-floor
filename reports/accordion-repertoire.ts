/**
 * How much of Noise Floor's repertoire an accordion beginner can play (72-bass Stradella, 34 treble keys
 * G3–E6), and a measured plan for filling four accordion levels. Working material: reports/ is gitignored.
 *
 *   npx vite-node reports/accordion-repertoire.ts      (from the repo root)
 *
 * Reads the app's own modules, changes nothing in them. Prints markdown and writes the same to
 * reports/accordion-repertoire.md; the last line is the raw counts as JSON.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { allPieces, harmonize, noteTimes, SONGS, tabMidi, type PianoPiece, type Song } from '../src/music/content';
import { PRIVATE_SONGS } from '../src/music/songbook';
import { pieceProfile, songProfile } from '../src/music/difficulty';
import { voiceBook, voiceProfile, type SongToSing } from '../src/music/voicebook';
import { tuneOf } from '../src/music/accompany';
import { pianoKey } from '../src/music/pianobook';
import { CHORDS, isBlackKey, pianoChord, transposed } from '../src/music/theory';

// ─────────────────────────────────────────────────────────────── the instrument

/** Right hand: 34 piano keys, G3 to E6. */
const RH_LO = 55;
const RH_HI = 88;
/** The 12 columns of a 72-bass Stradella, left to right (circle of fifths); no column is repeated. */
const COL_NAMES = ['Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#'];
const COL_PC = [1, 8, 3, 10, 5, 0, 7, 2, 9, 4, 11, 6];
const PC_NAME = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const pcOf = (n: number): number => ((n % 12) + 12) % 12;
const colOf = (pc: number): number => COL_PC.indexOf(pcOf(pc));
type Row = 'CB' | 'B' | 'M' | 'm' | '7' | 'd';
const CHORD_ROWS: Row[] = ['M', 'm', '7', 'd'];
interface Button {
  row: Row;
  col: number;
}
const ROW_LABEL: Record<Row, (c: string) => string> = { CB: (c) => `counterbass ${c}`, B: (c) => `bass ${c}`, M: (c) => `${c} major`, m: (c) => `${c}m`, '7': (c) => `${c}7`, d: (c) => `${c}dim` };
const btnName = (b: Button): string => ROW_LABEL[b.row](COL_NAMES[b.col]);

// ─────────────────────────────────────────────────────────────── chord symbols → buttons

type Cls = 'AS-IS' | 'COMBO' | 'SIMPLIFIED' | 'UNKNOWN';
const CLS_ORDER: Cls[] = ['AS-IS', 'COMBO', 'SIMPLIFIED', 'UNKNOWN'];
interface Mapping {
  cls: Cls;
  /** the buttons as proposed: one button and its bass, or the standard two-button combination */
  buttons: Button[];
  /** the nearest single button with its bass: what a beginner plays instead of a combination */
  plain: Button[];
}
const ROOT: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function parseChord(sym: string): { root: number; suffix: string; bass: number | null } | null {
  const [main, over] = sym.replace(/-easy$/, '').split('/');
  const m = /^([A-G])([#b]?)(.*)$/.exec(main);
  if (!m) return null;
  const acc = (a: string): number => (a === '#' ? 1 : a === 'b' ? -1 : 0);
  let bass: number | null = null;
  if (over !== undefined) {
    const b = /^([A-G])([#b]?)$/.exec(over);
    if (!b) return null;
    bass = pcOf(ROOT[b[1]] + acc(b[2]));
  }
  return { root: pcOf(ROOT[m[1]] + acc(m[2])), suffix: m[3], bass };
}
const MAP_CACHE = new Map<string, Mapping>();
function classify(sym: string): Mapping {
  const hit = MAP_CACHE.get(sym);
  if (hit) return hit;
  const p = parseChord(sym);
  let out: Mapping;
  if (!p) out = { cls: 'UNKNOWN', buttons: [], plain: [] };
  else {
    const { root, suffix: s, bass } = p;
    const one = (row: Row): Button[] => [{ row: 'B', col: colOf(root) }, { row, col: colOf(root) }];
    const two = (row: Row, up: number): Button[] => [{ row: 'B', col: colOf(root) }, { row, col: colOf(root + up) }];
    let cls: Cls;
    let buttons: Button[];
    let plain: Button[];
    if (s === '' || s === 'M' || s === 'maj') [cls, buttons, plain] = ['AS-IS', one('M'), one('M')];
    else if (s === 'm' || s === 'min' || s === '-') [cls, buttons, plain] = ['AS-IS', one('m'), one('m')];
    else if (s === '7' || s === 'dom7') [cls, buttons, plain] = ['AS-IS', one('7'), one('7')];
    else if (/^(dim7?|°7?|o7?)$/.test(s)) [cls, buttons, plain] = ['AS-IS', one('d'), one('d')];
    else if (/^(maj7|M7|Δ7?)$/.test(s)) [cls, buttons, plain] = ['COMBO', two('m', 4), one('M')];
    else if (/^(m7|min7|-7)$/.test(s)) [cls, buttons, plain] = ['COMBO', two('M', 3), one('m')];
    else if (s === '6') [cls, buttons, plain] = ['COMBO', two('m', 9), one('M')];
    else if (/^(m7b5|ø7?)$/.test(s)) [cls, buttons, plain] = ['COMBO', two('m', 3), one('d')];
    else if (s === '9') [cls, buttons, plain] = ['COMBO', one('7'), one('7')];
    else if (/^(sus2|sus4|sus|add9|add2|5|aug|\+|69|6\/9|maj9|maj13)$/.test(s)) [cls, buttons, plain] = ['SIMPLIFIED', one('M'), one('M')];
    else if (/^(7sus4|7sus|11|13|7b9|7#9|9sus4|aug7|7#5)$/.test(s)) [cls, buttons, plain] = ['SIMPLIFIED', one('7'), one('7')];
    else if (/^m(?!aj)/.test(s)) [cls, buttons, plain] = ['SIMPLIFIED', one('m'), one('m')];
    else [cls, buttons, plain] = ['UNKNOWN', [], []];
    // a slash chord: the chord's button over another bass button (the counterbass where it is the chord's third)
    if (bass !== null && buttons.length) {
      const b: Button = bass === pcOf(root + 4) ? { row: 'CB', col: colOf(root) } : { row: 'B', col: colOf(bass) };
      const swap = (bs: Button[]): Button[] => [b, ...bs.filter((x) => CHORD_ROWS.includes(x.row))];
      buttons = swap(buttons);
      plain = swap(plain);
    }
    out = { cls, buttons, plain };
  }
  MAP_CACHE.set(sym, out);
  return out;
}
const worstClass = (syms: string[]): Cls => syms.map((s) => classify(s).cls).reduce((w, c) => (CLS_ORDER.indexOf(c) > CLS_ORDER.indexOf(w) ? c : w), 'AS-IS' as Cls);
function transposeSym(sym: string, t: number): string {
  const p = parseChord(sym);
  if (!p) return sym;
  return PC_NAME[pcOf(p.root + t)] + p.suffix + (p.bass === null ? '' : '/' + PC_NAME[pcOf(p.bass + t)]);
}

// ─────────────────────────────────────────────────────────────── the rule

/**
 * How the points are read. GIVEN is the rule of the brief, word for word; MAIN is what the report uses: the same,
 * except that a leap made after a note held a second or more is not counted (see the report for why). The
 * others are only for the sensitivity table.
 */
interface Rule {
  name: string;
  /** span ≤ a → 0, ≤ b → 1, more → 2 */
  spanCuts: [number, number];
  /** count every bass button too, not only those outside the columns of the chords used */
  everyBass: boolean;
  /** a leap after a note that sounds this many seconds or more is not counted (Infinity: every leap counts) */
  heldLeap: number;
  /** total ≤ a → 1, ≤ b → 2, ≤ c → 3, more → 4 */
  cuts: [number, number, number];
}
/** Total points → accordion level. Chosen after reading the points of all pieces (see the report). */
const LEVEL_CUTS: [number, number, number] = [3, 6, 9];
const GIVEN: Rule = { name: 'the rule as given', spanCuts: [2, 3], everyBass: false, heldLeap: Infinity, cuts: LEVEL_CUTS };
const MAIN: Rule = { ...GIVEN, name: 'adopted: leaps after a held note (≥1 s) not counted', heldLeap: 1 };
const levelOf = (points: number, rule: Rule = MAIN): number => (points <= rule.cuts[0] ? 1 : points <= rule.cuts[1] ? 2 : points <= rule.cuts[2] ? 3 : 4);
/** A tune with more than this share of black keys counts as having many: step 5 tries C, F and G. */
const MANY_BLACK = 0.1;
/** harmonize() must find a chord for at least this share of the bars for the tune to get a left hand. */
const MIN_COVER = 0.5;

interface Left {
  points: number;
  parts: [number, number, number, number];
  buttons: number;
  rows: Row[];
  span: number;
  perBar: number;
  names: string[];
}
/**
 * The left hand. `alternate`: the bass alternates on every chord between the root and the counterbass of its
 * column (the third), as in a polka or a waltz with counterbass: one more button per column, the rule counts it.
 */
interface Extras {
  /** the bass alternates root–counterbass on every chord: one counterbass button per column */
  alternate?: boolean;
  /** a passing diminished chord: the dim button in the column of the song's first chord */
  dim?: boolean;
}
function rateLeft(seq: string[], bars: number, plain = false, rule: Rule = MAIN, extras: Extras = {}): Left {
  const distinct = [...new Set(seq)];
  const all: Button[] = [];
  for (const sym of distinct) {
    const m = classify(sym);
    all.push(...(plain ? m.plain : m.buttons));
  }
  if (extras.dim && all.length) all.push({ row: 'd', col: all.find((b) => CHORD_ROWS.includes(b.row))!.col });
  const chordCols = new Set(all.filter((b) => CHORD_ROWS.includes(b.row)).map((b) => b.col));
  if (extras.alternate) for (const c of chordCols) all.push({ row: 'CB', col: c });
  const chordBtn = new Set(all.filter((b) => CHORD_ROWS.includes(b.row)).map((b) => b.row + b.col));
  // a bass in a column whose chord button the song uses sits next to it and goes with it; any other bass (a slash
  // bass, the bass of a two-button combination) and every counterbass is a button of its own
  const extra = new Set(all.filter((b) => !CHORD_ROWS.includes(b.row) && (rule.everyBass || b.row === 'CB' || !chordCols.has(b.col))).map((b) => b.row + b.col));
  const rows = new Set(all.filter((b) => CHORD_ROWS.includes(b.row)).map((b) => b.row));
  const cols = all.map((b) => b.col);
  const buttons = chordBtn.size + extra.size;
  const changes = seq.filter((c, i) => i > 0 && c !== seq[i - 1]).length;
  const perBar = changes / Math.max(1, bars);
  const span = cols.length ? Math.max(...cols) - Math.min(...cols) : 0;
  const pb = buttons <= 2 ? 0 : buttons === 3 ? 1 : buttons <= 5 ? 2 : 3;
  const pr = (rows.has('m') ? 1 : 0) + (rows.has('7') ? 1 : 0) + (rows.has('d') ? 2 : 0);
  const ps = span <= rule.spanCuts[0] ? 0 : span <= rule.spanCuts[1] ? 1 : 2;
  const pc = perBar <= 0.5 ? 0 : perBar <= 1 ? 1 : 2;
  return { points: pb + pr + ps + pc, parts: [pb, pr, ps, pc], buttons, rows: [...rows], span, perBar, names: [...new Set(all.map(btnName))] };
}

interface Note {
  u: number;
  len: number;
  midi: number;
}
interface Right {
  points: number;
  parts: [number, number, number, number];
  range: number;
  leap: number;
  nps: number;
  black: number;
}
function rateRight(tune: Note[], noteDur: number, rule: Rule = MAIN): Right {
  const m = tune.map((n) => n.midi);
  const range = Math.max(...m) - Math.min(...m);
  let leap = 0;
  for (let i = 1; i < m.length; i++) if (tune[i - 1].len * noteDur < rule.heldLeap) leap = Math.max(leap, Math.abs(m[i] - m[i - 1]));
  const seconds = (Math.max(...tune.map((n) => n.u + n.len)) - Math.min(...tune.map((n) => n.u))) * noteDur;
  const nps = tune.length / Math.max(1e-6, seconds);
  const black = m.filter(isBlackKey).length / m.length;
  const pr = range <= 7 ? 0 : range <= 12 ? 1 : 2;
  const pl = leap <= 4 ? 0 : leap <= 7 ? 1 : 2;
  const pn = nps <= 2 ? 0 : nps <= 3.5 ? 1 : 2;
  const pk = black <= 0.1 ? 0 : black <= 0.3 ? 1 : 2;
  return { points: pr + pl + pn + pk, parts: [pr, pl, pn, pk], range, leap, nps, black };
}

type Fit = 'written' | 'shift' | 'out';
function fitOf(midis: number[]): { fit: Fit; by: number } {
  const lo = Math.min(...midis);
  const hi = Math.max(...midis);
  for (const k of [0, 12, -12, 24, -24]) if (lo + k >= RH_LO && hi + k <= RH_HI) return { fit: k === 0 ? 'written' : 'shift', by: k };
  return { fit: 'out', by: 0 };
}

// ─────────────────────────────────────────────────────────────── the books, read as versions

type Book = 'guitar' | 'piano' | 'voice';
interface Version {
  book: Book;
  id: string;
  title: string;
  key: string;
  level: number;
  publishable: boolean;
  /** the chord symbols in time order (null: no chords) */
  seq: string[] | null;
  /** bars of the music (a guitar bar split between two picked chords is half a bar) */
  bars: number;
  noteDur: number;
  /** the right hand's tune, in note units, in time order */
  tune: Note[] | null;
  tuneFrom: string;
  /** for harmonize(): the bar in note units and the upbeat */
  meter: { bar: number; lead: number } | null;
  beatsPerBar: number;
  bpm: number;
  fit: Fit | null;
  cls: Cls | null;
}
const norm = (title: string): string =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[’'`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function mode(values: number[]): number {
  const count = new Map<number, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
}
const flatNotes = (phrases: { midi: number; len?: number }[][]): Note[] => {
  let u = 0;
  return phrases.flat().map((n) => {
    const x = { u, len: n.len ?? 1, midi: n.midi };
    u += x.len;
    return x;
  });
};
/**
 * The four pieces the app began with carry no bar length (`bar`); for harmonize() this script reads them as
 * written (Ode to Joy and Twinkle in 4/4, Amazing Grace in 3/4 with an upbeat of one beat). Für Elise is left
 * without, since its phrases drop the rests and do not fall into bars.
 */
const METER_OVERRIDE: Record<string, { bar: number; lead: number }> = { 'ode-to-joy': { bar: 4, lead: 0 }, twinkle: { bar: 4, lead: 0 }, 'amazing-grace-piano': { bar: 3, lead: 1 } };

const privateIds = new Set(PRIVATE_SONGS.map((s) => s.id));
/** Guitar songs as docs/songs.md counts them: the songbook without the exercises and the power-chord versions. */
const GUITAR = SONGS.filter((s) => !s.exercise && !s.id.endsWith('-power') && !s.of);
/** Piano pieces as path.ts and difficulty.ts count them: every piece that is not a version of another. */
const PIANO = allPieces().filter((p) => !p.of && !p.custom);
const VOICE = voiceBook().filter((v) => !allPieces().find((p) => p.id === v.from)?.custom);
const POWER = SONGS.filter((s) => s.id.endsWith('-power'));
const isMelodySong = (s: Song): boolean => s.bars.every((b) => !b.chord && b.notes.every((x) => !x.strum));
const odd: string[] = [];

function guitarVersion(s: Song): Version {
  const units = s.bars.map((b) => noteTimes(b.notes).total);
  const barLen = mode(units);
  const total = units.reduce((a, b) => a + b, 0);
  const base = { book: 'guitar' as const, id: s.id, title: s.title, key: norm(s.title), level: songProfile(s).level, publishable: !privateIds.has(s.id), bars: total / barLen, noteDur: s.noteDur, beatsPerBar: barLen / s.beat, bpm: 60 / (s.noteDur * s.beat) };
  if (isMelodySong(s)) {
    let u = 0;
    const tune = s.bars.flatMap((b) => b.notes.map((x) => {
      const n = { u, len: x.len ?? 1, midi: Math.max(tabMidi(x), ...(x.more ?? []).map(tabMidi)) };
      u += n.len;
      return n;
    }));
    return { ...base, seq: null, tune, tuneFrom: 'its notes', meter: { bar: barLen, lead: units[0] < barLen - 1e-6 ? units[0] : 0 }, fit: null, cls: null };
  }
  const seq = s.bars.flatMap((b) => {
    const strums = b.notes.map((x) => x.strum).filter((c): c is string => !!c);
    return strums.length ? strums.filter((c, i) => i === 0 || c !== strums[i - 1]) : b.chord ? [b.chord] : [];
  });
  const t = tuneOf(s);
  const tune = t?.melody.length ? [...t.melody].sort((a, b) => a.u - b.u).map((n) => ({ u: n.u, len: n.len, midi: n.midi })) : null;
  return { ...base, seq, tune, tuneFrom: tune ? (t!.words ? 'tuneOf (words sheet)' : 'tuneOf (tunes.ts)') : 'none', meter: null, fit: null, cls: null };
}

function pianoVersion(p: PianoPiece): Version {
  const notes = p.phrases.flat();
  const total = notes.reduce((s, n) => s + (n.len ?? 1), 0);
  const srcId = p.id.endsWith('~keys') ? p.id.replace(/~keys$/, '') : null;
  const src = srcId ? SONGS.find((s) => s.id === srcId) : undefined;
  const meter = p.bar ? { bar: p.bar, lead: p.leads?.[0] ?? 0 } : (METER_OVERRIDE[p.id] ?? null);
  const barLen = meter?.bar ?? (p.count ?? 4) * p.beat;
  const base = { book: 'piano' as const, id: p.id, title: p.title, key: norm(p.title), level: pieceProfile(p).level, publishable: src ? !privateIds.has(src.id) : true, bars: total / barLen, noteDur: p.noteDur, beatsPerBar: barLen / p.beat, bpm: 60 / (p.noteDur * p.beat) };
  if ((p.kind ?? 'melody') === 'melody') return { ...base, seq: null, tune: flatNotes(p.phrases), tuneFrom: 'its notes', meter, fit: null, cls: null };
  const seq = notes.map((n) => n.chord ?? n.over).filter((c): c is string => !!c);
  // the piece's tune: the one the app holds for the song it is made from, moved into the piano book's key
  let tune: Note[] | null = null;
  if (src) {
    const used = [...new Set(src.bars.flatMap((b) => [b.chord!, ...b.notes.map((x) => x.strum).filter((c): c is string => !!c)]))];
    const shift = / in [A-G]/.test(src.title) ? 0 : pianoKey(used);
    const first = src.bars[0].notes.find((x) => x.strum)?.strum ?? src.bars[0].chord!;
    if (pianoChord(transposed(first, shift)).id !== seq[0]) odd.push(`${p.id}: the piano key worked out here (${shift}) does not give its first chord ${seq[0]}`);
    const t = tuneOf(src);
    if (t?.melody.length) tune = [...t.melody].sort((a, b) => a.u - b.u).map((n) => ({ u: n.u, len: n.len, midi: n.midi + shift }));
  }
  return { ...base, seq, tune, tuneFrom: tune ? 'tuneOf (source song) + piano key' : 'none', meter: null, fit: null, cls: null };
}

function voiceVersion(v: SongToSing): Version {
  const from = allPieces().find((p) => p.id === v.from);
  const srcId = v.from.endsWith('~keys') ? v.from.replace(/~keys$/, '') : null;
  const meter = v.bar ? { bar: v.bar, lead: v.leads?.[0] ?? 0 } : (METER_OVERRIDE[v.from] ?? null);
  const tune = flatNotes(v.phrases);
  const total = tune.reduce((s, n) => s + n.len, 0);
  const barLen = meter?.bar ?? (v.count ?? 4) * v.beat;
  return { book: 'voice', id: v.id, title: v.title, key: norm(v.title), level: voiceProfile(v).level, publishable: srcId ? !privateIds.has(srcId) : !!from, seq: null, bars: total / barLen, noteDur: v.noteDur, tune, tuneFrom: 'its notes', meter, beatsPerBar: barLen / v.beat, bpm: 60 / (v.noteDur * v.beat), fit: null, cls: null };
}

const VERSIONS: Version[] = [...GUITAR.map(guitarVersion), ...PIANO.map(pianoVersion), ...VOICE.map(voiceVersion)];
for (const v of VERSIONS) {
  v.fit = v.tune ? fitOf(v.tune.map((n) => n.midi)).fit : null;
  v.cls = v.seq ? worstClass(v.seq) : null;
}
const PUB = VERSIONS.filter((v) => v.publishable);

// ─────────────────────────────────────────────────────────────── output helpers

const out: string[] = [];
const say = (s = ''): void => void out.push(s);
function table(head: string[], rows: (string | number)[][]): void {
  say(`| ${head.join(' | ')} |`);
  // numbers to the right, words to the left
  const numeric = head.map((_, i) => i > 0 && rows.every((r) => r[i] === '' || /^\**[\d.]+\**$/.test(String(r[i]).split(' ')[0])));
  say(`|${head.map((_, i) => (numeric[i] ? '---:' : '---')).join('|')}|`);
  for (const r of rows) say(`| ${r.join(' | ')} |`);
  say();
}
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const f1 = (x: number): string => x.toFixed(1);

// ─────────────────────────────────────────────────────────────── Part 1

interface Counts {
  pieces: number;
  pub: number;
  tune: number;
  written: number;
  shift: number;
  out: number;
  asis: number;
  combo: number;
  simpl: number;
  unknown: number;
  melodyOnly: number;
  headline: number;
}
const COLS1 = ['pieces', 'publishable', 'with tune', 'fits as written', 'fits after shift', 'out of range', 'chords as-is', 'combos', 'simplified', 'melody only', '**as-is + fitting tune**'];
const headline = (v: Version): boolean => v.cls === 'AS-IS' && (v.fit === 'written' || v.fit === 'shift');
function countVersions(all: Version[]): Counts {
  const pub = all.filter((v) => v.publishable);
  return {
    pieces: all.length,
    pub: pub.length,
    tune: pub.filter((v) => v.tune).length,
    written: pub.filter((v) => v.fit === 'written').length,
    shift: pub.filter((v) => v.fit === 'shift').length,
    out: pub.filter((v) => v.fit === 'out').length,
    asis: pub.filter((v) => v.cls === 'AS-IS').length,
    combo: pub.filter((v) => v.cls === 'COMBO').length,
    simpl: pub.filter((v) => v.cls === 'SIMPLIFIED').length,
    unknown: pub.filter((v) => v.cls === 'UNKNOWN').length,
    melodyOnly: pub.filter((v) => !v.seq).length,
    headline: pub.filter(headline).length,
  };
}
const row1 = (label: string, c: Counts): (string | number)[] => [label, c.pieces, c.pub, c.tune, c.written, c.shift, c.out, c.asis, c.combo, c.simpl + (c.unknown ? ` (+${c.unknown} unknown)` : ''), c.melodyOnly, `**${c.headline}**`];

say('# Accordion repertoire: what an accordion beginner can play of Noise Floor');
say();
say(`Instrument: 72-bass Stradella (columns ${COL_NAMES.join(' ')}; rows counterbass, bass, major, minor, 7th, diminished), right hand G3–E6 (MIDI ${RH_LO}–${RH_HI}). Generated by \`reports/accordion-repertoire.ts\` from the app's own modules.`);
say();
say('## How the books were read');
say();
say(`- **Guitar** (\`SONGS\` in content.ts, minus exercises, power-chord versions and basic versions, as docs/songs.md counts): ${GUITAR.length} songs. Chords: each bar's \`chord\` and the chords of its strums. Tune: a melody song's own notes (top note of each step); a chord song's tune from \`tuneOf()\` (accompany.ts: the words sheet of SING_ALONG, else tunes.ts). Level: \`songProfile()\`.`);
say(`- **Piano** (\`allPieces()\` without versions of another piece, as path.ts and \`piecesByDifficulty()\` count): ${PIANO.length} pieces. A melody piece's tune is its phrases; a piece of chords (struck or broken) has the chords of its notes and, as tune, \`tuneOf()\` of the guitar song it is made from, moved by the same \`pianoKey()\` shift the piano book applied. Level: \`pieceProfile()\`.`);
say(`- **Voice** (\`voiceBook()\`): ${VOICE.length} songs, tunes only (no chords). Level: \`voiceProfile()\`.`);
say(`- **Publishable vs private**: songs kept privately come from \`src/music/private/*.ts\` (gitignored) through \`PRIVATE_SONGS\`; a piano piece \`<id>~keys\` and a song to sing inherit the status of the song they are made from; the tunes written in pianobook.ts and the four built-in pieces are public. On this checkout \`PRIVATE_SONGS\` holds **${PRIVATE_SONGS.length}** songs (the folder is absent), so everything counted is in the public repo. A private song could only ever add chords (the songwriting rule keeps copyrighted songs to title, artist and chord order), never a tune.`);
say(`- **Fit**: a tune fits as written when all its notes lie in ${RH_LO}–${RH_HI}; after a shift when moving the whole tune by ±12 or ±24 does it (a register change, the left hand is not touched). "As-is + fitting tune" counts both.`);
say();

const BOOKS: Book[] = ['guitar', 'piano', 'voice'];
const t1: Record<string, Counts> = {};
say('## Part 1: as they are');
say();
say('### Table 1: per book and book level');
say();
{
  const rows: (string | number)[][] = [];
  for (const b of BOOKS) {
    for (const lv of [1, 2, 3, 4]) {
      const c = countVersions(VERSIONS.filter((v) => v.book === b && v.level === lv));
      t1[`${b}:${lv}`] = c;
      rows.push(row1(`${b} L${lv}`, c));
    }
    const c = countVersions(VERSIONS.filter((v) => v.book === b));
    t1[`${b}:all`] = c;
    rows.push(row1(`**${b} all**`, c));
  }
  const c = countVersions(VERSIONS);
  t1.all = c;
  rows.push(row1('**all books**', c));
  table(['book · level', ...COLS1], rows);
  const viaTune = PUB.filter((v) => v.book === 'piano' && v.seq && v.tune).length;
  say(`Of the piano pieces of chords, ${viaTune} take their tune from the guitar song they are made from (\`tuneOf()\` + piano key); the piano piece itself has no melody notes. Guitar chord songs without a tune: ${PUB.filter((v) => v.book === 'guitar' && v.seq && !v.tune).map((v) => v.id).join(', ')}.`);
  say();
}

// unique songs
interface Unique {
  key: string;
  title: string;
  versions: Version[];
  level: number;
}
const UNIQUE: Unique[] = [];
for (const v of PUB) {
  let u = UNIQUE.find((x) => x.key === v.key);
  if (!u) UNIQUE.push((u = { key: v.key, title: v.title.replace(/\s*\((chords|melody|theme)\)\s*$/, ''), versions: [], level: 9 }));
  u.versions.push(v);
  u.level = Math.min(u.level, v.level);
}
const N = UNIQUE.length;
const UNIQUE_TITLE = (k: string): string => UNIQUE.find((u) => u.key === k)?.title ?? k;
const uniqueCounts = (us: Unique[]): Counts => {
  const any = (u: Unique, f: (v: Version) => boolean): boolean => u.versions.some(f);
  const hasChords = (u: Unique): boolean => any(u, (v) => !!v.seq);
  const best = (u: Unique): Cls | null => (hasChords(u) ? u.versions.filter((v) => v.cls).map((v) => v.cls!).reduce((b, c) => (CLS_ORDER.indexOf(c) < CLS_ORDER.indexOf(b) ? c : b)) : null);
  return {
    pieces: us.length,
    pub: us.length,
    tune: us.filter((u) => any(u, (v) => !!v.tune)).length,
    written: us.filter((u) => any(u, (v) => v.fit === 'written')).length,
    shift: us.filter((u) => !any(u, (v) => v.fit === 'written') && any(u, (v) => v.fit === 'shift')).length,
    out: us.filter((u) => any(u, (v) => !!v.tune) && !any(u, (v) => v.fit === 'written' || v.fit === 'shift')).length,
    asis: us.filter((u) => best(u) === 'AS-IS').length,
    combo: us.filter((u) => best(u) === 'COMBO').length,
    simpl: us.filter((u) => best(u) === 'SIMPLIFIED').length,
    unknown: us.filter((u) => best(u) === 'UNKNOWN').length,
    melodyOnly: us.filter((u) => !hasChords(u)).length,
    headline: us.filter((u) => any(u, headline)).length,
  };
};
const t2: Record<string, Counts> = {};
say('### Table 2: unique publishable songs across the three books');
say();
say(`Deduplicated by normalised title (diacritics, punctuation and any parenthesis removed: "Silent Night (chords)" = "Silent Night"; "Für Elise (theme)" = "Für Elise"). A song's level is its easiest version's book level; a column counts a song when any of its versions qualifies ("fits after shift" only where no version fits as written; chords by the best-classed version). ${PUB.length} publishable versions → **${N} unique songs**.`);
say();
{
  const rows: (string | number)[][] = [];
  for (const lv of [1, 2, 3, 4]) {
    const c = uniqueCounts(UNIQUE.filter((u) => u.level === lv));
    t2[lv] = c;
    rows.push(row1(`L${lv}`, c));
  }
  t2.all = uniqueCounts(UNIQUE);
  rows.push(row1('**all**', t2.all));
  table(['easiest level', ...COLS1], rows);
  const versionsPer = BOOKS.map((b) => `${UNIQUE.filter((u) => u.versions.some((v) => v.book === b)).length} with a ${b} version`).join(', ');
  say(`${versionsPer}; ${UNIQUE.filter((u) => u.versions.length > 1).length} songs have more than one version (up to ${Math.max(...UNIQUE.map((u) => u.versions.length))}).`);
  say();
}

// Table 3
say('### Table 3: every chord symbol that is not one Stradella button');
say();
const symCount = new Map<string, number>();
for (const v of PUB) for (const s of new Set(v.seq ?? [])) symCount.set(s, (symCount.get(s) ?? 0) + 1);
const powerCount = new Map<string, number>();
for (const s of POWER) for (const c of new Set(s.bars.map((b) => b.chord!))) powerCount.set(c, (powerCount.get(c) ?? 0) + 1);
const allSyms = [...symCount.keys()];
const asIsSyms = allSyms.filter((s) => classify(s).cls === 'AS-IS');
const notAsIs = allSyms.filter((s) => classify(s).cls !== 'AS-IS');
const libNotAsIs = Object.keys(CHORDS).map((c) => c.replace(/-easy$/, '')).filter((c, i, a) => a.indexOf(c) === i && classify(c).cls !== 'AS-IS' && !symCount.has(c));
say(`Distinct chord symbols in all publishable pieces: **${allSyms.length}**, of them AS-IS: **${asIsSyms.length}** (${asIsSyms.sort().join(' ')}). Not AS-IS: **${notAsIs.length}**${notAsIs.length ? '' : ': every chord of the public repertoire is a major, minor or dominant-seventh chord'}. So the mappings below are for the chords the app's chord library (theory.ts \`CHORDS\`) knows but no public piece uses: what a private or player-made song could bring, and the power chords of the excluded power-chord versions.`);
say();
{
  const rows = [...notAsIs, ...libNotAsIs].map((s) => {
    const m = classify(s);
    const map = m.buttons.map(btnName).join(' + ');
    const plain = m.plain.map(btnName).join(' + ');
    return [s, symCount.get(s) ?? 0, powerCount.get(s) ? `${powerCount.get(s)} power version${powerCount.get(s) === 1 ? "" : "s"} (excluded)` : '', m.cls, m.cls === 'UNKNOWN' ? '–' : map + (plain !== map ? `; beginner: ${plain}` : '')];
  });
  table(['symbol', 'pieces', 'elsewhere', 'class', 'proposed Stradella mapping'], rows);
}

// ─────────────────────────────────────────────────────────────── Part 2: rating

interface Arr {
  v: Version;
  step: number;
  how: string;
  seq: string[] | null;
  bars: number;
  tune: Note[] | null;
  plain: boolean;
  t: number;
}
interface Rated extends Arr {
  lh: Left | null;
  rh: Right | null;
  points: number;
  level: number;
}
function rate(a: Arr, rule: Rule = MAIN, extras: Extras = {}): Rated {
  const lh = a.seq?.length ? rateLeft(a.seq, a.bars, a.plain, rule, extras) : null;
  const rh = a.tune?.length ? rateRight(a.tune, a.v.noteDur, rule) : null;
  const points = (lh?.points ?? 0) + (rh?.points ?? 0);
  return { ...a, lh, rh, points, level: levelOf(points, rule) };
}
const easiest = (rs: Rated[]): Rated | null => rs.reduce<Rated | null>((b, r) => (!b || r.points < b.points ? r : b), null);
const arrOf = (v: Version, step: number, how: string, o: Partial<Arr> = {}): Arr => ({ v, step, how, seq: v.seq, bars: v.bars, tune: v.tune && v.fit !== 'out' ? v.tune : null, plain: false, t: 0, ...o });
/** For a version with combinations or simplified chords: whichever of the two-button combination and the nearest single button rates easier. */
const rateSimplified = (a: Arr): Rated => easiest([rate({ ...a, plain: false }), rate({ ...a, plain: true })])!;

/** harmonize() of content.ts over a melody: one chord per bar (I, IV, V, vi of its key), as one-button chords. */
function harmonized(v: Version): { seq: string[]; perBar: (string | null)[]; bars: number; cover: number } | null {
  if (!v.tune || !v.meter) return null;
  const t0 = v.tune[0].u;
  const notes = v.tune.map((n) => ({ u: n.u - t0, len: n.len, midi: n.midi }));
  const total = Math.max(...notes.map((n) => n.u + n.len));
  const bars = Math.max(1, Math.ceil((total - v.meter.lead) / v.meter.bar - 1e-6));
  const roots = harmonize(notes, v.meter.bar, v.meter.lead, bars);
  if (!roots) return null;
  const perBar = roots.map((c) => (c ? PC_NAME[c.root] + (c.tones.includes(3) ? 'm' : '') : null));
  const seq = perBar.filter((c): c is string => !!c);
  return { seq, perBar, bars, cover: seq.length / bars };
}
const HARM = new Map<Version, ReturnType<typeof harmonized>>();
for (const v of PUB) if (!v.seq && v.tune) HARM.set(v, harmonized(v));

/** Table 4 categories, as they are (no harmonize(), no simplification). */
type Cat = 'a' | 'b' | 'c' | 'd' | 'e';
const CAT_LABEL: Record<Cat, string> = { a: '(a) as-is buttons + fitting tune', b: '(b) melody only (no chords)', c: '(c) chords but no tune', d: '(d) needs simplification', e: '(e) tune out of range, no chords' };
function asTheyAre(u: Unique): { cat: Cat; r: Rated | null } {
  const vs = u.versions;
  const a = vs.filter(headline).map((v) => rate(arrOf(v, 0, 'both hands')));
  if (a.length) return { cat: 'a', r: easiest(a) };
  const b = vs.filter((v) => !v.seq && v.tune && v.fit !== 'out').map((v) => rate(arrOf(v, 0, 'right hand only')));
  if (b.length) return { cat: 'b', r: easiest(b) };
  const c = vs.filter((v) => v.cls === 'AS-IS').map((v) => rate(arrOf(v, 0, 'left hand only', { tune: null })));
  if (c.length) return { cat: 'c', r: easiest(c) };
  const d = vs.filter((v) => v.cls && v.cls !== 'AS-IS' && v.cls !== 'UNKNOWN').map((v) => rateSimplified(arrOf(v, 0, 'simplified')));
  if (d.length) return { cat: 'd', r: easiest(d) };
  return { cat: 'e', r: null };
}

say('## Part 2: an accordion level, and an even fill');
say();
say('### The rule');
say();
say('Points, in the style of difficulty.ts; the level comes from their total.');
say();
say('- **Left hand** (if it has chords): distinct buttons ≤2 → 0, 3 → 1, 4–5 → 2, ≥6 → 3; rows beyond bass + major: minor +1, seventh +1, diminished +2; column span on the circle of fifths across all buttons used ≤2 → 0, 3 → 1, ≥4 → 2; chord changes per bar ≤0.5 → 0, ≤1 → 1, >1 → 2.');
say('- **Right hand** (if it has a tune): range ≤7 semitones → 0, ≤12 → 1, >12 → 2; largest leap ≤4 → 0, ≤7 → 1, >7 → 2; notes per second at the song\'s tempo ≤2 → 0, ≤3.5 → 1, >3.5 → 2; black-key share ≤10% → 0, ≤30% → 1, more → 2.');
say(`- **Level** (thresholds chosen here): total ≤${LEVEL_CUTS[0]} → 1 (Easy), ≤${LEVEL_CUTS[1]} → 2 (Moderate), ≤${LEVEL_CUTS[2]} → 3 (Demanding), more → 4 (Hard). Highest possible: 11 for the left hand, 8 for the right.`);
{
  // the one change: what the given leap item does to the tunes of the books
  const tunes = PUB.filter((v) => v.tune && v.fit !== 'out');
  const leapPts = (v: Version, r: Rule): number => rateRight(v.tune!, v.noteDur, r).parts[1];
  const differ = tunes.filter((v) => leapPts(v, GIVEN) !== leapPts(v, MAIN));
  const keys = new Set(differ.map((v) => v.key));
  const ex = [...keys].map((k) => UNIQUE_TITLE(k)).join(', ');
  say(`- **One change, documented**: the *largest leap* does not count a leap made after a note that sounds a second or more at full speed. As given, the item mostly measured the jump between two phrases after a held note, where the hand has all the time of that note to move: ${differ.length} of ${tunes.length} fitting tunes (${keys.size} songs: ${ex}) get some or all of their leap points only from such a jump. @@LEAPEFFECT@@ The app's own voice rule (voicebook.ts \`voiceProfile\`) likewise counts leaps inside phrases only. The sensitivity table below gives every count under the rule as given too.`);
}
say('- **How the parts are read** (interpretations, not changes): a *button* is a button of a chord row (major, minor, 7th, dim) plus every bass button outside the columns of those chord buttons (a slash bass, the bass of a two-button combination) and every counterbass; a chord\'s own bass sits beside it in its column and goes with it, so it is not counted again. Counting every bass too would give a plain two-chord song 4 buttons (2 points) and every I–IV–V song 3 points on this item alone (see the sensitivity table). *Column span*: the distance between the outermost columns used (C–F–G spans 2 → 0 points; adding Am in the A column spans 4 → 2). The 72-bass has no repeated columns, so a song in B or F♯ that also needs C♯ (= D♭, at the other end) spans the whole board. *Chord changes per bar*: changes in the chord sequence over the bars of music (a guitar bar picked over two chords is half a bar). *Notes per second*: notes of the tune over the time from its first note to the end of its last.');
say();

// calibration: every version, rated as it is (both hands where it has both)
{
  const all = PUB.map((v) => (v.seq && v.cls !== 'AS-IS' ? rateSimplified(arrOf(v, 0, '')) : rate(arrOf(v, 0, '')))).filter((r) => r.lh || r.rh);
  const hist = new Map<number, number>();
  for (const r of all) hist.set(r.points, (hist.get(r.points) ?? 0) + 1);
  const keys = [...hist.keys()].sort((a, b) => a - b);
  say('**Calibration.** Points of every publishable version as it stands (both hands where it has chords and a tune, one hand otherwise), under the adopted rule:');
  say();
  table(['points', ...keys.map(String)], [['versions', ...keys.map((k) => hist.get(k)!)]]);
  say('Read against where accordion method books put such songs (anchors with their parts in the sensitivity table): two-chord songs with a tune inside an octave come to 2–3 points, three-chord songs to 4–6, minor keys with sevenths, four or five chords or quick tunes to 7–9, many chords in several rows with a wide tune, or runs of sixteenths over two octaves, to 10 and more. The thresholds follow those groups.');
  say();
}

// Table 4
const T4: Record<Cat, number[]> = { a: [0, 0, 0, 0, 0], b: [0, 0, 0, 0, 0], c: [0, 0, 0, 0, 0], d: [0, 0, 0, 0, 0], e: [0, 0, 0, 0, 0] };
const AS = new Map<Unique, { cat: Cat; r: Rated | null }>();
for (const u of UNIQUE) {
  const x = asTheyAre(u);
  AS.set(u, x);
  T4[x.cat][x.r ? x.r.level : 0]++;
}
say('### Table 4: unique songs over accordion levels, as they are');
say();
say('Each song in the first category one of its versions reaches, in this order; its level from its easiest version in that category: (a) both hands, (b) the right hand alone, (c) the left hand alone, (d) with the chords simplified.');
say();
{
  const cats: Cat[] = ['a', 'b', 'c', 'd', 'e'];
  const rows = cats.map((c) => [CAT_LABEL[c], ...T4[c].slice(1), c === 'e' ? T4[c][0] : '', T4[c].reduce((a, b) => a + b, 0)]);
  rows.push(['**all**', ...[1, 2, 3, 4].map((l) => cats.reduce((s, c) => s + T4[c][l], 0)), T4.e[0], N]);
  table(['category', 'acc. L1', 'acc. L2', 'acc. L3', 'acc. L4', 'unrated', 'total'], rows);
}

// ─────────────────────────────────────────────────────────────── the fill plan

const placed = new Map<Unique, Rated>();
const target = N / 4;
const levelCounts = (): number[] => [1, 2, 3, 4].map((l) => [...placed.values()].filter((r) => r.level === l).length);
const steps: { step: string; added: number; counts: number[]; note: string }[] = [];
const record = (step: string, added: number, note = ''): void => void steps.push({ step, added, counts: levelCounts(), note });

// 1. as-is buttons + fitting tune
{
  let n = 0;
  for (const u of UNIQUE) {
    const r = easiest(u.versions.filter(headline).map((v) => rate(arrOf(v, 1, 'both hands, its own chords'))));
    if (r) placed.set(u, r), n++;
  }
  record('1. as-is buttons + fitting tune', n);
}
// 2. melody-only + harmonize()
const harmFail: Unique[] = [];
const harmThin: Unique[] = [];
{
  let n = 0;
  for (const u of UNIQUE) {
    if (placed.has(u)) continue;
    const cands = u.versions.filter((v) => !v.seq && v.tune && v.fit !== 'out');
    const rs: Rated[] = [];
    for (const v of cands) {
      const h = HARM.get(v);
      if (h && h.cover >= MIN_COVER) rs.push(rate(arrOf(v, 2, `harmonize(): ${[...new Set(h.seq)].join(' ')}, ${pct(h.cover)} of bars`, { seq: h.seq, bars: h.bars })));
    }
    const r = easiest(rs);
    if (r) placed.set(u, r), n++;
    else if (cands.length) (cands.some((v) => HARM.get(v)) ? harmThin : harmFail).push(u);
  }
  const covers = [...HARM.values()].filter((h): h is NonNullable<typeof h> => !!h).map((h) => h.cover);
  record('2. + melody-only, left hand from harmonize()', n, `harmonize() gives chords for ${covers.length} of ${HARM.size} melody versions (median ${pct(covers.sort((a, b) => a - b)[Math.floor(covers.length / 2)] ?? 0)} of bars); rule: ≥${pct(MIN_COVER)} of bars`);
}
// 3. chords but no tune → left hand only
{
  let n = 0;
  for (const u of UNIQUE) {
    if (placed.has(u)) continue;
    const r = easiest(u.versions.filter((v) => v.cls === 'AS-IS').map((v) => rate(arrOf(v, 3, 'left hand only, the app plays the tune', { tune: null }))));
    if (r) placed.set(u, r), n++;
  }
  record('3. + chords without tune, left hand only', n);
}
// 4. simplified chords
{
  let n = 0;
  for (const u of UNIQUE) {
    if (placed.has(u)) continue;
    const r = easiest(u.versions.filter((v) => v.cls === 'COMBO' || v.cls === 'SIMPLIFIED').map((v) => rateSimplified(arrOf(v, 4, 'chords simplified'))));
    if (r) placed.set(u, r), n++;
  }
  record('4. + simplified chords (sus/add/power → major, maj7/m7 → two buttons or triad)', n, notAsIs.length ? '' : 'no public piece has such a chord');
}
// 5. transposition to C, F or G
/** The major key (0–11) that leaves out the fewest notes of the tune (or of the chord tones where there is no tune). */
function keyOf(a: Arr): number {
  const pcs: number[] = a.tune ? a.tune.map((n) => pcOf(n.midi)) : (a.seq ?? []).flatMap((s) => pianoChord(transposeSym(s, 0).replace(/\/.*$/, '')).midis.map(pcOf));
  const major = [0, 2, 4, 5, 7, 9, 11];
  let best = 0;
  let fewest = Infinity;
  for (let k = 0; k < 12; k++) {
    const n = pcs.filter((p) => !major.includes(pcOf(p - k))).length;
    // ties: the key with fewer sharps or flats
    if (n < fewest || (n === fewest && Math.abs(colOf(k) - 5) < Math.abs(colOf(best) - 5))) [fewest, best] = [n, k];
  }
  return best;
}
function transposeArr(a: Arr, t: number): Arr | null {
  const tune = a.tune ? a.tune.map((n) => ({ ...n, midi: n.midi + t })) : null;
  if (tune) {
    const f = fitOf(tune.map((n) => n.midi));
    if (f.fit === 'out') return null;
    for (const n of tune) n.midi += f.by;
  }
  return { ...a, t: a.t + t, seq: a.seq ? a.seq.map((s) => transposeSym(s, t)) : null, tune };
}
const toCFG = (a: Arr): Rated[] => {
  const k = keyOf(a);
  return [0, 5, 7]
    .map((target) => {
      let t = pcOf(target - k);
      if (t > 6) t -= 12;
      return t === 0 ? null : transposeArr(a, t);
    })
    .filter((x): x is Arr => !!x)
    .map((x) => rate(x));
};
let moved = 0;
let tried = 0;
let lowered = 0;
const movedList: string[] = [];
{
  for (const [u, r] of placed) {
    if (!r.rh || r.rh.black <= MANY_BLACK) continue;
    tried++;
    const best = easiest(toCFG(r).map((x) => ({ ...x, step: r.step })));
    if (best && best.points < r.points) {
      lowered++;
      const name = PC_NAME[pcOf(keyOf(r) + best.t)];
      if (best.level < r.level) moved++, movedList.push(`${u.title} (${r.level}→${best.level}, to ${name})`);
      placed.set(u, { ...best, how: `${r.how}; transposed ${best.t > 0 ? '+' : ''}${best.t} to ${name}`, step: r.step });
    }
  }
  // songs left out only because their tune does not fit: transposition may bring them in
  let rescued = 0;
  for (const u of UNIQUE) {
    if (placed.has(u)) continue;
    const rs = u.versions.filter((v) => v.tune && v.fit === 'out').flatMap((v) => toCFG(arrOf(v, 5, 'transposed into range', { tune: v.tune, seq: v.cls === 'AS-IS' ? v.seq : null })));
    const r = easiest(rs);
    if (r) placed.set(u, r), rescued++;
  }
  const withTune = [...placed.values()].filter((r) => r.rh).length;
  record('5. + transposition of black-key tunes to C, F or G', rescued, `${withTune - tried} of ${withTune} placed tunes already have ≤${pct(MANY_BLACK)} black keys (the piano book moved them: pianoKey() for chords, fewest black keys for tunes); ${tried} tried, ${lowered} rate lower, **${moved} move down a level**; ${rescued} brought into range`);
}
// what a song offers to accordion-specific material, measured from its versions
const meterOf = (u: Unique): number => mode(u.versions.map((v) => Math.round(v.beatsPerBar * 2) / 2));
const tempoOf = (u: Unique): number => Math.max(...u.versions.map((v) => v.bpm));
const chordsOfSong = (u: Unique): string[] => [...new Set(u.versions.flatMap((v) => v.seq ?? []))];
const tuneOfSong = (u: Unique): Version | undefined => u.versions.find((v) => v.tune);
/** the longest run of one note repeated */
function repeatsOf(u: Unique): number {
  const t = tuneOfSong(u)?.tune;
  if (!t) return 0;
  let run = 1;
  let best = 1;
  for (let i = 1; i < t.length; i++) best = Math.max(best, (run = t[i].midi === t[i - 1].midi ? run + 1 : 1));
  return best;
}
/** notes of the tune outside the major scale that fits it best */
function chromaticOf(u: Unique): number {
  const t = tuneOfSong(u)?.tune;
  if (!t) return 0;
  const major = [0, 2, 4, 5, 7, 9, 11];
  let fewest = Infinity;
  for (let k = 0; k < 12; k++) fewest = Math.min(fewest, t.filter((n) => !major.includes(pcOf(n.midi - k))).length);
  return fewest;
}

// 6 (a proposal beyond the five steps): a second arrangement of a placed song, rated by the same rule, where a level
// is short of the target: its bass alternating between the root and the counterbass of each chord's column, and,
// where the tune has chromatic notes, a passing diminished chord as well
interface Second {
  u: Unique;
  from: number;
  r: Rated;
  with: string;
}
const ALT = [...placed.entries()]
  .filter(([, r]) => r.lh)
  .map(([u, r]) => ({
    u,
    from: r.level,
    alt: { ...rate(r, MAIN, { alternate: true }), step: 6 },
    dim: chromaticOf(u) > 0 ? { ...rate(r, MAIN, { alternate: true, dim: true }), step: 6 } : null,
  }));
const second: Second[] = [];
const reachAlt = (l: number): number => ALT.filter((c) => c.alt.level === l && c.from < l).length;
const reachDim = (l: number): number => ALT.filter((c) => c.alt.level < l && c.dim?.level === l && c.from < l).length;
{
  const base = levelCounts();
  for (const l of [4, 3]) {
    const want = Math.max(0, Math.round(target) - base[l - 1]);
    const pool: Second[] = ALT.filter((c) => c.from < l && !second.some((s) => s.u === c.u)).flatMap((c): Second[] =>
      c.alt.level === l ? [{ u: c.u, from: c.from, r: c.alt, with: 'counterbass' }] : c.dim?.level === l ? [{ u: c.u, from: c.from, r: c.dim, with: 'counterbass + dim' }] : [],
    );
    pool.sort((a, b) => (a.with === b.with ? 0 : a.with === 'counterbass' ? -1 : 1) || b.r.points - a.r.points || a.u.title.localeCompare(b.u.title));
    second.push(...pool.slice(0, want));
  }
  const counts = base.map((c, i) => c + second.filter((s) => s.r.level === i + 1).length);
  steps.push({
    step: '6. (proposal) + second arrangements: alternating root–counterbass bass, a passing dim chord where the tune is chromatic',
    added: second.length,
    counts,
    note: `of ${ALT.length} songs with a left hand: L4 reached by ${reachAlt(4)} with counterbass, ${reachDim(4)} more with a dim chord; L3 by ${reachAlt(3) + reachDim(3)}; taken where short: ${second.filter((s) => s.r.level === 4).length} for L4, ${second.filter((s) => s.r.level === 3).length} for L3 (pieces, not new songs)`,
  });
}

say('### Table 5: fill plan, step by step');
say();
say(`Target for an even spread: ${N} unique songs / 4 = **${f1(target)} per level**. Each step adds the songs not yet placed that one of their versions makes playable at that step; a song takes its easiest qualifying version.`);
say();
table(
  ['step', 'added', 'L1', 'L2', 'L3', 'L4', 'placed', 'note'],
  steps.map((s) => [s.step, s.added, ...s.counts, s.counts.reduce((a, b) => a + b, 0), s.note]),
);
if (movedList.length) say(`Moved down a level by step 5: ${movedList.join('; ')}.`), say();
say('Step 6 is not one of the five steps asked for: it counts *pieces* (a second, harder arrangement of a song already placed), so the even spread it gives is of pieces, not of songs; the songs stay where steps 1–5 put them.');
say();

// sensitivity
say('**Sensitivity of the levels to the reading of the rule** (the songs as placed by steps 1–5, the same version and key, re-rated):');
say();
{
  const variants: Rule[] = [
    MAIN,
    GIVEN,
    { ...MAIN, name: 'adopted + span thresholds one higher (≤3 → 0, 4 → 1)', spanCuts: [3, 4] },
    { ...MAIN, name: 'adopted + every bass button counted', everyBass: true },
    { ...MAIN, name: 'adopted, level thresholds one lower (≤2/≤5/≤8)', cuts: [2, 5, 8] },
    { ...MAIN, name: 'adopted, level thresholds one higher (≤4/≤7/≤10)', cuts: [4, 7, 10] },
  ];
  const entries = [...placed.entries()];
  const rows = variants.map((rule) => {
    const lv = entries.map(([, r]) => rate(r, rule).level);
    const changed = entries.filter(([, r], i) => lv[i] !== r.level).length;
    return [rule.name, ...[1, 2, 3, 4].map((l) => lv.filter((x) => x === l).length), changed];
  });
  table(['reading', 'L1', 'L2', 'L3', 'L4', 'songs on another level than adopted'], rows);
  const anchors = ['tom dooley', 'skip to my lou', 'hes got the whole world in his hands', 'hot cross buns', 'ode to joy', 'oh susanna', 'red river valley', 'oh my darling clementine', 'silent night', 'amazing grace', 'korobeiniki', 'when johnny comes marching home', 'god rest ye merry gentlemen', 'what a friend we have in jesus', 'invention no 1 in c major', 'caprice no 24'];
  const part = (r: Rated): string => `LH ${r.lh ? r.lh.parts.join('+') : '–'} · RH ${r.rh ? r.rh.parts.join('+') : '–'}`;
  table(
    ['anchor', 'version', 'adopted: points (L)', 'parts (buttons+rows+span+changes · range+leap+pace+black)', 'as given: points (L)'],
    anchors
      .map((k) => UNIQUE.find((u) => u.key === k))
      .filter((u): u is Unique => !!u && placed.has(u))
      .map((u) => {
        const r = placed.get(u)!;
        const g = rate(r, GIVEN);
        return [u.title, `${r.v.book}${r.t ? `, moved ${r.t > 0 ? '+' : ''}${r.t}` : ''}`, `${r.points} (L${r.level})`, part(r), `${g.points} (L${g.level})`];
      }),
  );
}

// what is left out
const left = UNIQUE.filter((u) => !placed.has(u));
const reasonOf = (u: Unique): string => {
  if (harmFail.includes(u)) return 'tune leaves its key (more than 10% of its notes outside the major scale), so harmonize() gives no chords';
  if (harmThin.includes(u)) return `harmonize() finds a chord for fewer than ${pct(MIN_COVER)} of the bars`;
  if (u.versions.every((v) => v.tune && v.fit === 'out')) return 'out of range even transposed';
  if (u.versions.every((v) => !v.tune && !v.seq)) return 'nothing to play';
  return 'other';
};
say('**Left out, and why.**');
say();
{
  const groups = new Map<string, Unique[]>();
  for (const u of left) groups.set(reasonOf(u), [...(groups.get(reasonOf(u)) ?? []), u]);
  if (!left.length) say('- nothing');
  for (const [why, us] of groups) {
    const items = us.map((u) => {
      const v = u.versions.find((x) => x.tune && !x.seq) ?? u.versions[0];
      const r = v.tune ? rateRight(v.tune, v.noteDur) : null;
      return `${u.title}${r ? ` (RH ${r.points} pts${r.nps > 3.5 ? `, ${f1(r.nps)} notes/s` : ''})` : ''}`;
    });
    say(`- ${us.length} × ${why}: ${items.join('; ')}.`);
  }
  const dup = PUB.length - N;
  say(`- ${dup} versions are duplicates of another version of the same song (${PUB.length} versions → ${N} songs); each song is counted once, by its easiest playable version.`);
  const fast = [...placed.values()].filter((r) => r.rh && r.rh.nps > 3.5);
  const outs = PUB.filter((v) => v.fit === 'out');
  say(`- Nothing is left out for speed: ${fast.length} placed songs have more than 3.5 notes a second (${fast.map((r) => r.v.title).join(', ') || 'none'}); the rule rates them (2 pace points), and the app practises every bar from half speed up. ${outs.length ? `${outs.length} versions do not fit the 34 keys (${outs.map((v) => v.id).join(', ')}).` : 'Nothing is out of range: every tune fits the 34 keys as written or one or two octaves away.'}`);
  say();
}
// the effect of the one change, written into the rule section above
{
  const moves = [...placed.entries()].map(([u, r]) => ({ u, r, g: rate(r, GIVEN) })).filter((x) => x.g.level !== x.r.level);
  const i = out.findIndex((l) => l.includes('@@LEAPEFFECT@@'));
  const given = (k: string): string => {
    const u = UNIQUE.find((x) => x.key === k);
    const r = u && placed.get(u);
    if (!r) return '';
    const g = rate(r, GIVEN);
    return `${u.title} ${g.points} (L${g.level})`;
  };
  const as = ['tom dooley', 'hes got the whole world in his hands', 'old macdonald had a farm', 'silent night', 'invention no 1 in c major', 'caprice no 24'].map(given).filter(Boolean).join(', ');
  out[i] = out[i].replace('@@LEAPEFFECT@@', `On the songs as placed it moves ${moves.length} of them: ${moves.map((x) => `${x.u.title} L${x.g.level}→L${x.r.level} (${x.g.points}→${x.r.points} points)`).join(', ')}. As given: ${as}; Silent Night's largest leap is the seventh from "night" up to "All", after a dotted half.`);
}

// level 4
const final = levelCounts();
const rhOfSong = (u: Unique): number => Math.max(...u.versions.filter((v) => v.tune).map((v) => rateRight(v.tune!, v.noteDur).points));
say('**Can level 4 be filled from this material?**');
say();
{
  const goal = Math.round(target);
  const short = Math.max(0, goal - final[3]);
  const l4 = [...placed.values()].filter((r) => r.level === 4);
  const written = left.filter((u) => u.versions.some((v) => v.tune));
  say(`After steps 1–5: ${final.map((c, i) => `L${i + 1} ${c}`).join(', ')} (target ${f1(target)}). ${short ? `**Level 4 is ${short} songs short: these songs, as they are, cannot fill it.** What reaches it: ${l4.filter((r) => r.v.seq).length} songs on their own chords (${l4.filter((r) => r.v.seq).map((r) => `${r.v.title}: ${r.lh!.buttons} buttons, rows ${r.lh!.rows.join('/')}`).join('; ')}) and ${l4.filter((r) => !r.v.seq).length} classical tunes with harmonize()'s left hand (${l4.filter((r) => !r.v.seq).map((r) => r.v.title).join(', ')}). Folk songs keep their left hand within a few columns at about one chord a bar; harmonize() never gives more than one chord a bar on at most four buttons; and the ${written.length} classical tunes that leave their key (${written.filter((u) => rhOfSong(u) >= 6).length} of them with 6 or more right-hand points) get no left hand at all.` : 'Level 4 reaches the target.'}`);
  say();
  const s4 = second.filter((s) => s.r.level === 4);
  const after = final[3] + s4.length;
  const rhOf = rhOfSong;
  const strong = written.filter((u) => rhOf(u) >= 6);
  say(`**Measured second arrangements (step 6).** With the bass alternating root–counterbass on every chord (one more button per column, which the rule counts), ${reachAlt(4)} songs rate L4 (${ALT.filter((c) => c.alt.level === 4 && c.from === 3).length} from L3, ${ALT.filter((c) => c.alt.level === 4 && c.from === 2).length} from L2); adding a passing diminished chord where the tune has chromatic notes takes ${reachDim(4)} more there. Taken: ${s4.map((s) => `${s.u.title} ${s.r.points} (${s.with})`).join(', ') || 'none'}${second.some((s) => s.r.level === 3) ? `; for L3: ${second.filter((s) => s.r.level === 3).map((s) => `${s.u.title} ${s.r.points}`).join(', ')}` : ''}. Level 4 then holds ${after} pieces of ${goal}: ${after >= goal ? '**the target is reached**, with accordion arrangements of songs already placed lower, not with new songs.' : `**still ${goal - after} short.** The rest needs material the app does not have: a composed Stradella bass for the ${written.length} classical tunes left out (their scores' left hands are public domain; ${strong.length} of them score 6 or more on the right hand alone, so any bass worth 4 points, e.g. four or five buttons in two rows, puts them on L4: ${strong.map((u) => `${u.title} ${rhOf(u)}`).join(', ')}), and more pieces written for the accordion's own techniques, from the songs listed below.`}`);
  say();
  const lvl = (u: Unique): number => placed.get(u)?.level ?? 0;
  /** the songs at level 2 or 3 (or left out), hardest first; those at level 1 only counted */
  const names = (us: Unique[]): string => {
    const up = us.filter((u) => lvl(u) !== 1).sort((a, b) => lvl(b) - lvl(a) || (placed.get(b)?.points ?? 0) - (placed.get(a)?.points ?? 0) || a.title.localeCompare(b.title));
    const low = us.length - up.length;
    return `${up.map((u) => `${u.title}${lvl(u) ? ` (L${lvl(u)})` : ' (left out)'}`).join(', ')}${low ? `; and ${low} at L1` : ''}`;
  };
  const pool = UNIQUE.filter((u) => (placed.has(u) && lvl(u) < 4) || left.includes(u));
  const hasLeft = (u: Unique): boolean => chordsOfSong(u).length > 0 || !!placed.get(u)?.lh;
  const waltz = pool.filter((u) => meterOf(u) === 3 && hasLeft(u));
  const march = pool.filter((u) => meterOf(u) !== 3 && tempoOf(u) >= 100 && (placed.get(u)?.lh?.perBar ?? 9) <= 0.5);
  const sevenths = pool.filter((u) => chordsOfSong(u).some((c) => /7$/.test(c)));
  const minors = sevenths.filter((u) => chordsOfSong(u).some((c) => /m$/.test(c)));
  const dimCands = pool.filter((u) => chromaticOf(u) > 0 && hasLeft(u));
  const shake = pool.filter((u) => repeatsOf(u) >= 4);
  say('Accordion-specific material, each with the publishable songs it can be built from (measured from the data; each a second, harder arrangement of the song, as the app already has basic and both-hands versions; "(Ln)" is the song\'s level after steps 1–5; songs already on L4 are not listed, those on L1 only counted):');
  say();
  say(`- **Counterbass and alternating bass** (root on the beat, counterbass or fifth on the next bass beat: polka, march) in duple time, 100 clicks a minute or more, chord changes ≤0.5 a bar: ${march.length} — ${names(march)}.`);
  say(`- **Waltz bass** (bass–chord–chord, every other bar on the counterbass or the fifth), songs in triple time with a left hand: ${waltz.length} — ${names(waltz)}.`);
  say(`- **Seventh row beyond V7** (V7 of the relative minor, the 7th chord as a passing chord): ${sevenths.length} songs have dominant sevenths, ${minors.length} of them with minor chords as well — ${names(minors)}.`);
  say(`- **Diminished row**: no public song uses a diminished chord; a passing diminished chord fits where the tune has chromatic notes: ${dimCands.length} songs with a left hand — ${names(dimCands)}.`);
  say(`- **Bellows shake** (repeated notes on bellows reversals): tunes with runs of four or more repeated notes: ${shake.length} — ${names(shake)}.`);
  say(`- **A composed left hand** for the classical tunes harmonize() cannot accompany: ${written.length} — ${written.map((u) => `${u.title} (RH ${rhOf(u)})`).join(', ')}.`);
  say();
  const supply = new Set([...waltz, ...march, ...minors, ...dimCands, ...shake, ...written].filter((u) => lvl(u) >= 2 || !lvl(u)));
  say(`Songs on L2–L3, or left out, that at least one of these techniques applies to: **${supply.size}**, against a level-4 shortfall of ${short} (${Math.max(0, goal - after)} after step 6).`);
  say();
}

// Table 6
say('### Table 6: songs per accordion level after the fill plan');
say();
say('`[n]` = the step that placed it (1 as-is with its own tune, 2 left hand from harmonize(), 3 left hand only, 4 simplified); `T` = transposed in step 5; `b` = the version taken is the piano (p), guitar (g) or voice (v) one. Sorted by points.');
say();
for (const lv of [1, 2, 3, 4]) {
  const rs = [...placed.entries()].filter(([, r]) => r.level === lv).sort((a, b) => a[1].points - b[1].points || a[0].title.localeCompare(b[0].title));
  say(`**L${lv} (${rs.length})**: ${rs.map(([u, r]) => `${u.title} [${r.step}${r.t ? 'T' : ''}${r.v.book[0]}] ${r.points}`).join(' · ')}`);
  say();
  const two = second.filter((s) => s.r.level === lv);
  if (two.length) say(`*+ ${two.length} second arrangements (step 6)*: ${two.map((s) => `${s.u.title} [6 ${s.with}, from L${s.from}] ${s.r.points}`).join(' · ')}`), say();
}

// odd things
say('### Odd things noticed');
say();
{
  const edge = [...placed.values()].filter((r) => r.lh && r.lh.span >= 6);
  const noTuneButOther = UNIQUE.filter((u) => u.versions.some((v) => v.seq && !v.tune) && u.versions.some((v) => !v.seq && v.tune));
  const items = [
    `Every chord of the public repertoire is one Stradella button: ${allSyms.length} symbols, all major, minor or dominant seventh. The maj7/m7/sus/add9/6-9/m7b5 shapes of the chord library are used by no public song; the power chords (X5) only by the excluded power-chord versions.`,
    `${PUB.filter((v) => v.book === 'guitar' && v.seq && !v.tune).length} guitar chord songs have no tune in the app (${PUB.filter((v) => v.book === 'guitar' && v.seq && !v.tune).map((v) => v.id).join(', ')}): the picked songs and the four-chord exercise. docs/songs.md says every *strummed* song has a tune, which holds; the picked ones are not covered.`,
    `${noTuneButOther.length} songs have their chords in one version and their tune in another, not laid over each other (${noTuneButOther.map((u) => u.title).join(', ')}): a tunes.ts entry for the chord version would turn each into an (a) song with its real chords instead of harmonize()'s.`,
    `harmonize() gives V as a plain major chord (no V7) and never a secondary dominant; on a Stradella the 7th row is the idiomatic V, so the step-2 left hands are a little easier than an accordion teacher would write them.`,
    edge.length ? `${edge.length} placed songs span 6 or more columns of the 72-bass (${edge.map((r) => `${r.v.title}: ${r.lh!.names.filter((n) => !n.startsWith('bass')).join(' ')}`).join('; ')}).` : 'No placed song spans more than 5 columns.',
    `The four built-in piano pieces carry no bar length; the script assumes ${Object.entries(METER_OVERRIDE).map(([k, m]) => `${k} ${m.bar}/${m.lead}`).join(', ')} (bar/upbeat in note units) for harmonize(), and none for Für Elise.`,
    `"Four chords in A (with F♯m)" is the app's own chord exercise, not a song, but docs/songs.md counts it among the 69, so it is counted here too (it lands on L${[...placed.entries()].find(([u]) => u.key === norm('Four chords in A'))?.[1].level ?? '–'} as a left-hand piece).`,
    `Table 1's "publishable" column equals "pieces" everywhere because no private songs are present; the script would count them apart if src/music/private/ held any.`,
    `${UNIQUE.filter((u) => u.versions.length === 1 && u.versions[0].book === 'piano').length} songs exist only in the piano book; the piano book holds ${UNIQUE.filter((u) => u.versions.some((v) => v.book === 'piano')).length} of the ${N} unique songs, so an accordion book built on it would miss only ${UNIQUE.filter((u) => !u.versions.some((v) => v.book === 'piano')).length} (${UNIQUE.filter((u) => !u.versions.some((v) => v.book === 'piano')).map((u) => u.title).join(', ')}).`,
    ...odd,
  ];
  for (const i of items) say(`- ${i}`);
  say();
}

// raw counts
const raw = {
  instrument: { rh: [RH_LO, RH_HI], columns: COL_NAMES },
  private: PRIVATE_SONGS.length,
  books: Object.fromEntries(Object.entries(t1).map(([k, c]) => [k, c])),
  unique: { total: N, versions: PUB.length, byLevel: t2 },
  chordSymbols: { total: allSyms.length, asIs: asIsSyms.length, notAsIs: notAsIs.length },
  table4: Object.fromEntries(Object.entries(T4).map(([k, v]) => [k, { L1: v[1], L2: v[2], L3: v[3], L4: v[4], unrated: v[0] }])),
  rule: { levelCuts: LEVEL_CUTS, heldLeapSeconds: MAIN.heldLeap, spanCuts: MAIN.spanCuts, manyBlack: MANY_BLACK, minCover: MIN_COVER },
  target,
  fill: steps.map((s) => ({ step: s.step, added: s.added, L: s.counts })),
  step5: { tried, lowered, movedDownALevel: moved },
  leftOut: left.length,
  finalSongs: final,
  secondArrangements: { reachL4Counterbass: reachAlt(4), reachL4WithDim: reachDim(4), reachL3: reachAlt(3) + reachDim(3), takenL4: second.filter((s) => s.r.level === 4).length, takenL3: second.filter((s) => s.r.level === 3).length },
  finalPieces: steps[steps.length - 1].counts,
};
say('### Raw counts');
say();
say(JSON.stringify(raw));

const md = out.join('\n') + '\n';
writeFileSync(resolve(process.cwd(), 'reports/accordion-repertoire.md'), md);
process.stdout.write(md);
