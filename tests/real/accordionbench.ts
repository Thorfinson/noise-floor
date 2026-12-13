/**
 * Scorecard: what the listener, as it is, makes of real accordions (the recordings of tests/real/accordionclips.json,
 * fetched by `npm run samples -- accordion`). Nothing in the listener is changed or tuned here: it is set up only as
 * a screen of the app could set it up (what it waits for, the chords to choose from, the piano's voicing, the pitch
 * tracking of the tuner and the voice).
 *
 * Run with: npx vite-node tests/real/accordionbench.ts [part ...]
 *   parts: keys melody bass buttons composed rhchords oompah registers bellows tuner
 * ROOM=1 (or ROOM=rt60,wet) puts every signal into a simulated living room with a laptop microphone, as in bench.ts.
 * V=1 shows every clip. Not a test: it prints what was heard and what not, case by case, to plan the accordion by.
 *
 * Every clip is brought to the same loudest moment (LEVEL), as if the microphone were set so that the accordion is
 * comfortably loud; the recordings themselves are of very different loudness.
 */
import { Listener, type ChordEvent, type NoteEvent, type PitchEvent } from '../../src/audio/listener';
import { Hold, steadiness, type Frame } from '../../src/core/singing';
import { noteName, strumIs, transposed } from '../../src/music/theory';
import { accordion, clipNamed, clipsOf, haveAccordion, heard, onsetOf, peakOf, SR, stretch, together, type Placed } from './accordionclips';
import { room } from './clips';

const LEVEL = 0.3;
const parts = process.argv.slice(2);
const want = (p: string): boolean => !parts.length || parts.includes(p);
const verbose = !!process.env.V;

const level = (s: Float32Array, peak = LEVEL): Float32Array => {
  const g = peak / (peakOf(s) || 1);
  return s.map((x) => x * g);
};
const pc = (m: number): number => ((Math.round(m) % 12) + 12) % 12;
const PC = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const ROOT: Record<string, number> = { C: 0, Db: 1, 'C#': 1, D: 2, Eb: 3, 'D#': 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, 'G#': 8, A: 9, Bb: 10, 'A#': 10, B: 11 };
const rootOf = (id: string): number => ROOT[/^[A-G][#b]?/.exec(id)![0]];
/** A chord as the app names it, from its root and its row on the bass side. */
const appId = (rootPc: number, row: 'M' | 'm' | '7' | 'd'): string => {
  const r = row === 'm' ? ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'][rootPc] : ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][rootPc];
  return r + { M: '', m: 'm', '7': '7', d: 'dim' }[row];
};
/** the name of a root among the recorded clips of the one piano accordion */
const CLIP_ROOT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const names = (m: number[]): string => m.map((x) => noteName(Math.round(x))).join(' ') || '-';
const count = <T extends string>(list: T[]): string => {
  const m = new Map<string, number>();
  for (const x of list) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ');
};
const show = (title: string, lines: string[]): void => {
  if (verbose) for (const l of lines) console.log('      ' + l);
  else if (lines.length) console.log(`      (${lines.length} clips; V=1 lists them)`);
  void title;
};

interface Got {
  notes: NoteEvent[];
  chords: ChordEvent[];
  pitches: PitchEvent[];
  onsets: number[];
  levels: { time: number; db: number }[];
}
// ROOM=1 (or ROOM=rt60,wet) puts everything into a living room, heard by a laptop microphone (as in bench.ts)
const ROOM = process.env.ROOM ? process.env.ROOM.split(',').map(Number) : null;
if (ROOM) console.log(`in a room: reverberation ${ROOM[0] > 0.05 ? ROOM[0] : 0.5} s, ${ROOM[1] ?? 0.7} times the direct sound, small microphone`);

/** Feeds a signal to a listener in the slices the browser hands over, collecting what it reports. */
function listen(dry: Float32Array, setup?: (l: Listener) => void, during?: (l: Listener, t: number) => void): Got {
  const sig = ROOM ? room(dry, ROOM[0] > 0.05 ? ROOM[0] : 0.5, ROOM[1] ?? 0.7) : dry;
  const l = new Listener(SR);
  const got: Got = { notes: [], chords: [], pitches: [], onsets: [], levels: [] };
  l.onNote = (e) => got.notes.push(e);
  l.onChord = (e) => got.chords.push(e);
  l.onPitch = (e) => got.pitches.push(e);
  l.onOnset = (e) => got.onsets.push(e.time);
  l.onLevel = (e) => got.levels.push({ time: e.time, db: e.db });
  setup?.(l);
  for (let i = 0; i < sig.length; i += 128) {
    during?.(l, i / SR);
    l.push(sig.subarray(i, Math.min(sig.length, i + 128)));
  }
  return got;
}

/** A heard note against the one wanted: right, an octave or two off, or another note. */
function verdict(got: number | undefined, wanted: number): string {
  if (got === undefined) return 'nothing';
  const d = Math.round(got) - wanted;
  if (d === 0) return 'right';
  if (d % 12 === 0) return `${d > 0 ? '+' : ''}${d / 12} octave`;
  return 'other note';
}
/** Every octave of a note's name in the listener's range: what a screen waits for when any octave is right. */
const anyOctaveOf = (p: number): number[] => Array.from({ length: 6 }, (_, k) => 36 + ((p - 36 + 120) % 12) + 12 * k).filter((m) => m <= 96);

/** The pitch readings of a stretch, as frames (time, MIDI with fraction). */
const framesOf = (g: Got, from: number, to: number): Frame[] => g.pitches.filter((p) => p.time >= from && p.time <= to).map((p) => ({ t: p.time, midi: p.midi + p.cents / 100 }));
/** The middle of the readings, and how much of the stretch had a reading (in 50 ms steps). */
function yinSummary(fr: Frame[], from: number, to: number): { mid: number; share: number } {
  const steps = Math.max(1, Math.floor((to - from) / 0.05));
  const filled = new Set(fr.map((f) => Math.floor((f.t - from) / 0.05)));
  const sorted = fr.map((f) => f.midi).sort((a, b) => a - b);
  return { mid: sorted.length ? sorted[sorted.length >> 1] : NaN, share: Math.min(1, filled.size / steps) };
}
const pitchSetup = (l: Listener): void => {
  l.pitchTracking = true;
};

// ---------------------------------------------------------------- the right hand: single keys

interface Single {
  name: string;
  clip: Float32Array;
  midi: number;
  set: string;
}
function singles(): Single[] {
  const out: Single[] = [];
  // the Cellini keys are named by their lower reed (16'): the key that is pressed, and written, is an octave above
  for (const c of clipsOf('note').filter((x) => x.name.startsWith('cellini.'))) out.push({ name: c.name, clip: accordion(c.name), midi: c.truth.midi! + 12, set: 'Cellini, L+M (16\'+8\', dry)' });
  for (const c of clipsOf('note').filter((x) => x.name.startsWith('giulietti.'))) out.push({ name: c.name, clip: accordion(c.name), midi: c.truth.midi!, set: 'Giulietti, MM (musette)' });
  // the Toriana notes before their bellows reversal: the first 1.5 s of the pull
  for (const c of clipsOf('bellows').filter((x) => x.name.startsWith('toriana.'))) {
    const s = accordion(c.name);
    const on = onsetOf(s);
    out.push({ name: c.name, clip: stretch(s, Math.max(0, on - 0.05), on + 1.5), midi: c.truth.midi!, set: 'Toriana, pulled (sharp)' });
  }
  return out;
}

if (want('keys')) {
  console.log('\n== RIGHT HAND: single keys, each heard alone (note path free and waited for; YIN pitch path) ==');
  const all = singles();
  for (const set of [...new Set(all.map((s) => s.set))]) {
    const group = all.filter((s) => s.set === set);
    const free: string[] = [];
    const guided: string[] = [];
    const yin: string[] = [];
    const extra: string[] = [];
    const spreads: number[] = [];
    const cents: number[] = [];
    let held = 0;
    const lines: string[] = [];
    for (const s of group) {
      const sig = heard(level(s.clip));
      const start = 0.6 + onsetOf(s.clip);
      const end = 0.6 + s.clip.length / SR - 0.05;
      const a = listen(sig);
      const b = listen(sig, (l) => (l.expected = [s.midi]));
      const y = listen(sig, pitchSetup);
      const fr = framesOf(y, start + 0.1, end);
      const sum = yinSummary(fr, start + 0.1, end);
      const v1 = verdict(a.notes[0]?.midi, s.midi);
      const v2 = verdict(b.notes[0]?.midi, s.midi);
      const v3 = verdict(Number.isNaN(sum.mid) ? undefined : sum.mid, s.midi);
      free.push(v1);
      guided.push(v2);
      yin.push(v3);
      if (a.notes.length > 1 || a.onsets.length > 1) extra.push(s.name);
      if (fr.length) {
        const st = steadiness(fr, s.midi);
        spreads.push(st.spread);
        cents.push(sum.mid - Math.round(sum.mid));
      }
      const h = new Hold(s.midi, 50, 0.3);
      if (fr.some((f) => h.push(f))) held++;
      lines.push(`${s.name} want ${noteName(s.midi)}: free [${names(a.notes.map((n) => n.midi))}] onsets at [${a.onsets.map((t) => (t - 0.6).toFixed(2)).join(" ")}] of ${(s.clip.length / SR).toFixed(2)} s; waited ${v2}; YIN ${Number.isNaN(sum.mid) ? '-' : noteName(Math.round(sum.mid))} ${(100 * (sum.mid - Math.round(sum.mid))).toFixed(0)}c, read ${(100 * sum.share).toFixed(0)}%`);
    }
    const med = (v: number[]): number => v.slice().sort((x, y) => x - y)[v.length >> 1];
    console.log(`  ${set}: ${group.length} keys`);
    console.log(`    note path, free:       ${count(free)}`);
    console.log(`    note path, waited for: ${count(guided)}`);
    console.log(`    more than one onset or note: ${extra.length}`);
    console.log(`    YIN, middle reading:   ${count(yin)}; tuning ${cents.length ? (100 * med(cents)).toFixed(0) : '-'} cents (A = ${cents.length ? (440 * Math.pow(2, med(cents) / 12)).toFixed(1) : '-'} Hz); spread round its middle ${spreads.length ? med(spreads).toFixed(1) : '-'} cents; held (voice rule, 50 c, 0.3 s) ${held} of ${group.length}`);
    show(set, lines);
  }
}

// ---------------------------------------------------------------- melodies

/** Lines the heard notes up with the played ones by their names (longest common run), then counts. */
function align(wanted: number[], got: number[]): { exact: number; octave: number; missed: number; extra: number } {
  const n = wanted.length;
  const m = got.length;
  const t = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = pc(wanted[i]) === pc(got[j]) ? 1 + t[i + 1][j + 1] : Math.max(t[i + 1][j], t[i][j + 1]);
  let i = 0;
  let j = 0;
  let exact = 0;
  let octave = 0;
  while (i < n && j < m) {
    if (pc(wanted[i]) === pc(got[j])) {
      if (Math.round(got[j]) === wanted[i]) exact++;
      else octave++;
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return { exact, octave, missed: n - exact - octave, extra: m - exact - octave };
}
/** The app's first rung: it waits for each note in turn; a wrong one is simply not taken. How far it gets. */
function waited(sig: Float32Array, tune: number[]): { got: number; stray: number } {
  let k = 0;
  let stray = 0;
  listen(sig, (l) => {
    l.expected = [tune[0]];
    l.onNote = (e) => {
      if (k < tune.length && Math.round(e.midi) === tune[k]) {
        k++;
        l.expected = k < tune.length ? [tune[k]] : null;
      } else stray++;
    };
  });
  return { got: k, stray };
}
function melodyLine(title: string, s: Float32Array, tune: number[]): void {
  const sig = heard(level(s, 0.5));
  const a = listen(sig);
  const r = align(tune, a.notes.map((n) => n.midi));
  const w = waited(sig, tune);
  console.log(`  ${title}: ${tune.length} notes. free: ${r.exact} right, ${r.octave} an octave off, ${r.missed} missed, ${r.extra} extra. waited for in turn: ${w.got} of ${tune.length} taken, ${w.stray} other notes heard`);
  if (verbose) console.log(`      heard: ${names(a.notes.map((n) => n.midi))}`);
}

if (want('melody')) {
  console.log('\n== RIGHT HAND: melodies, notes one after the other, legato as an accordion plays them ==');
  for (const name of ['commons.chromatic.up', 'commons.chromatic.down', 'commons.chromatic.tune', 'lq.dfa']) {
    const c = clipNamed(name);
    if (c) melodyLine(`${name} (${c.truth.register === 'M' ? 'one reed' : 'register unknown'})`, accordion(name), c.truth.notes!);
  }
  const b = clipNamed('commons.bellows');
  if (b) {
    const p = b.truth.parts![3];
    melodyLine(`commons.bellows, ${p.what}`, stretch(accordion(b.name), p.from, p.to), p.notes);
  }
}

// ---------------------------------------------------------------- the left hand: bass buttons and chord buttons

/** The keys a Stradella chord button sounds, in the band of its chord reeds (F#3 to F4): its voicing as keys. */
function buttonKeys(rootPc: number, row: 'M' | 'm' | '7' | 'd'): number[] {
  const steps = { M: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 10], d: [0, 3, 9] }[row];
  return steps.map((s) => 54 + ((rootPc + s - 54 + 120) % 12)).sort((a, b) => a - b);
}
const stradellaId = (id: string): string => {
  const row = /m$/.test(id) ? 'm' : /7$/.test(id) ? '7' : /dim$/.test(id) ? 'd' : 'M';
  return 'keys:' + buttonKeys(rootOf(id), row).join('+');
};
/** The chords of a song in the key of a chord: I, IV, V and vi (of a minor chord: i, iv, V and the relative major). */
function keySet(id: string): string[] {
  if (/m$/.test(id)) return [id, transposed(id, 5), transposed(id.slice(0, -1), 7), transposed(id.slice(0, -1), 3)];
  return [id, transposed(id, 5), transposed(id, 7), transposed(id, 9) + 'm'];
}
/** The first chord heard after a moment, as the app would take it: the wanted one, another, or nothing. */
function chordVerdict(g: Got, after: number, wanted: string): string {
  const e = g.chords.find((x) => x.time >= after - 0.05);
  if (!e) return 'nothing';
  if (strumIs(e, wanted, true)) return 'right';
  return `other (${e.best?.startsWith('keys:') ? 'another button' : e.best})`;
}
function chordRun(sig: Float32Array, ids: string[], anyOctave = true): Got {
  return listen(sig, (l) => {
    l.voicing = 'piano';
    l.anyOctave = anyOctave;
    l.noteDetection = false;
    l.chordCandidates = ids;
  });
}

if (want('bass')) {
  console.log('\n== LEFT HAND: Stradella bass buttons (one piano accordion, 12 buttons, sustained) ==');
  const free: string[] = [];
  const any: string[] = [];
  const octaves: string[] = [];
  const yin: string[] = [];
  const asChord: string[] = [];
  const lines: string[] = [];
  for (const c of clipsOf('bass')) {
    const p = ROOT[c.truth.root!];
    const s = accordion(c.name);
    const sig = heard(level(s));
    const start = 0.6 + onsetOf(s);
    const a = listen(sig);
    const b = listen(sig, (l) => (l.expected = anyOctaveOf(p)));
    const y = listen(sig, pitchSetup);
    const sum = yinSummary(framesOf(y, start + 0.1, start + 2.5), start + 0.1, start + 2.5);
    const ok = (m: number | undefined): string => (m === undefined ? 'nothing' : pc(m) === p ? 'right name' : 'other note');
    free.push(ok(a.notes[0]?.midi));
    any.push(ok(b.notes[0]?.midi));
    if (b.notes[0] && pc(b.notes[0].midi) === p) octaves.push(noteName(b.notes[0].midi).replace(/[^0-9-]/g, '') as string);
    yin.push(Number.isNaN(sum.mid) ? 'nothing' : pc(sum.mid) === p ? `right name (${noteName(Math.round(sum.mid))})` : `other (${noteName(Math.round(sum.mid))})`);
    // while chords are waited for (the oom-pah): is the bass button taken for one of them?
    const ids = keySet(appId(p, 'M'));
    const g = chordRun(sig, ids);
    const taken = g.chords.filter((e) => ids.some((id) => strumIs(e, id, true)));
    asChord.push(taken.length ? 'taken for a chord' : g.chords.length ? 'a chord event, none taken' : 'no chord event');
    lines.push(`${c.name}: free [${names(a.notes.map((n) => n.midi))}], any octave waited [${names(b.notes.map((n) => n.midi))}], YIN ${Number.isNaN(sum.mid) ? '-' : noteName(Math.round(sum.mid))} read ${(100 * sum.share).toFixed(0)}%, chords: ${taken.map((e) => e.best).join(' ') || '-'}`);
  }
  console.log(`  note path, free:                 ${count(free)}`);
  console.log(`  note path, any octave waited for: ${count(any)}; in octave ${count(octaves)}`);
  console.log(`  YIN, middle reading:             ${count(yin.map((v) => v.replace(/ \(.*/, '')))}  (${yin.filter((v) => v.startsWith('right')).map((v) => v.replace(/.*\(|\)/g, '')).join(' ')})`);
  console.log(`  with the key's chords waited for (piano voicing): ${count(asChord)}`);
  show('bass', lines);
}

/** Four ways to wait for a button's chord: how the app's piano could, and with the button's own keys. */
function buttonScores(items: { name: string; sig: Float32Array; at: number; id: string }[], title: string): Map<string, string[]> {
  const res = new Map<string, string[]>();
  const add = (k: string, v: string): void => void res.set(k, [...(res.get(k) ?? []), v]);
  const lines: string[] = [];
  for (const it of items) {
    const isDim = /dim$/.test(it.id);
    const r0 = rootOf(it.id);
    // the app's piano voicing: the chords of the song's key; the same with the octave rule off; all 24 triads; the
    // chord rows of the button's own column (major, minor, seventh: the app's piano has no diminished chord)
    if (!isDim) {
      const ks = /7$/.test(it.id) ? [appId((r0 + 5) % 12, 'M'), appId((r0 + 10) % 12, 'M'), it.id, appId((r0 + 2) % 12, 'm')] : keySet(it.id);
      add('piano voicing, the key\'s chords', chordVerdict(chordRun(it.sig, ks), it.at, it.id));
      add('  the same, anyOctave off', chordVerdict(chordRun(it.sig, ks, false), it.at, it.id));
      if (!/7$/.test(it.id)) add('piano voicing, all 24 major and minor', chordVerdict(chordRun(it.sig, PC.flatMap((_, r) => [appId(r, 'M'), appId(r, 'm')])), it.at, it.id));
      add('piano voicing, its column (M m 7)', chordVerdict(chordRun(it.sig, (['M', 'm', '7'] as const).map((row) => appId(r0, row))), it.at, it.id));
    }
    // the button's own keys (keys: ids): its column's four rows
    const rows = (['M', 'm', '7', 'd'] as const).map((row) => stradellaId(appId(r0, row)));
    add('button keys, its column (M m 7 d)', chordVerdict(chordRun(it.sig, rows), it.at, stradellaId(it.id)));
    // the note path: is the button taken for one key?
    const n = listen(it.sig);
    add('note path (no chords waited for)', n.notes.length === 0 ? 'no note' : n.notes.length === 1 ? `one note (${PC[pc(n.notes[0].midi)]} ${rootOf(it.id) === pc(n.notes[0].midi) ? '= root' : '≠ root'})` : `${n.notes.length} notes`);
    lines.push(`${it.name} ${it.id}: ${[...res].map(([k, v]) => `${k.trim()}=${v[v.length - 1]}`).join('; ')}`);
  }
  console.log(`  ${title}`);
  for (const [k, v] of res) console.log(`    ${k.padEnd(40)} ${v.filter((x) => x === 'right').length} of ${v.length} right   (${count(v)})`);
  show(title, lines);
  return res;
}

if (want('buttons')) {
  console.log('\n== LEFT HAND: chord buttons as recorded (one piano accordion, 12 major and 12 minor, staccato, 0.2 to 0.5 s) ==');
  const items = clipsOf('button').map((c) => {
    const s = accordion(c.name);
    return { name: c.name, sig: heard(level(s)), at: 0.6 + onsetOf(s), id: appId(rootOf(c.truth.chord!), c.truth.row === 'm' ? 'm' : 'M') };
  });
  buttonScores(items, 'recorded buttons');
}

/** A chord button put together from three keys of the same accordion, struck at once, held 0.3 s. */
function composedButton(rootPc: number, row: 'M' | 'm' | '7' | 'd'): Float32Array | null {
  const placed: Placed[] = [];
  for (const k of buttonKeys(rootPc, row)) {
    const c = clipNamed(`cellini.key.${k}`);
    if (!c) return null;
    placed.push({ clip: accordion(c.name), at: 0.6, dur: 0.3, peak: 0.2 });
  }
  return level(together(placed, 1.8));
}

if (want('composed')) {
  console.log('\n== LEFT HAND: chord buttons put together from three real keys of the same accordion (no 7th or diminished button was recorded) ==');
  console.log('  each key sounds its note and the octave above (its 16\' and 8\' reeds), as chord reeds sound in two or three octaves');
  for (const row of ['M', 'm', '7', 'd'] as const) {
    const items: { name: string; sig: Float32Array; at: number; id: string }[] = [];
    for (let r = 0; r < 12; r++) {
      const sig = composedButton(r, row);
      if (sig) items.push({ name: `composed ${row}`, sig, at: 0.6, id: appId(r, row) });
    }
    buttonScores(items, `composed ${{ M: 'major', m: 'minor', '7': 'seventh (root, 3rd, 7th: no fifth)', d: 'diminished (root, b3, 6th: no fifth)' }[row]} buttons`);
  }
}

if (want('rhchords')) {
  console.log('\n== RIGHT HAND: chords on the keys in a musette register (another accordion) ==');
  const items = clipsOf('rhchord');
  const ids = items.map((c) => c.truth.chord!).filter((x) => !/dim/.test(x));
  const lines: string[] = [];
  const r1: string[] = [];
  const r2: string[] = [];
  for (const c of items) {
    const s = accordion(c.name);
    const sig = heard(level(s));
    const at = 0.6 + onsetOf(s);
    const id = c.truth.chord!;
    r1.push(/dim/.test(id) ? 'not in the piano\'s chords' : chordVerdict(chordRun(sig, ids), at, id));
    const own = items.map((x) => 'keys:' + x.truth.notes!.join('+'));
    r2.push(chordVerdict(chordRun(sig, own), at, 'keys:' + c.truth.notes!.join('+')));
    lines.push(`${c.name}: piano voicing ${r1[r1.length - 1]}; own keys ${r2[r2.length - 1]}`);
  }
  console.log(`  piano voicing, the four chords (C Cm C#m C#7): ${count(r1)}`);
  console.log(`  the chords' own keys, all five:               ${count(r2)}`);
  show('rh', lines);
}

// ---------------------------------------------------------------- oom-pah: bass and chord buttons in turn

interface Beat {
  t: number;
  kind: 'bass' | 'chord';
  pc: number;
  id: string;
}
/** An oom-pah or a waltz put together from the recorded bass and chord buttons: bass on one, chords after. */
function oompah(bars: string[], meter: 2 | 3, bpm: number, alternate = false): { sig: Float32Array; beats: Beat[] } {
  const beat = 60 / bpm;
  const placed: Placed[] = [];
  const beats: Beat[] = [];
  let t = 0.8;
  bars.forEach((id, bar) => {
    const r = rootOf(id);
    for (let k = 0; k < meter; k++) {
      if (k === 0) {
        // alternating bass: the fifth (the next button up the bass row) every other bar
        const b = alternate && bar % 2 === 1 ? (r + 7) % 12 : r;
        placed.push({ clip: accordion(`cellini.bass.${CLIP_ROOT[b]}`), at: t, dur: 0.6 * beat, peak: 0.8 * LEVEL });
        beats.push({ t, kind: 'bass', pc: b, id });
      } else {
        const row = /m$/.test(id) ? 'minor' : 'major';
        const seventh = /7$/.test(id);
        const clip = seventh ? composedButton(r, '7') : accordion(`cellini.${row}.${CLIP_ROOT[r]}`);
        if (clip) placed.push({ clip, at: t, dur: Math.min(0.5 * beat, 0.3), peak: LEVEL });
        beats.push({ t, kind: 'chord', pc: r, id });
      }
      t += beat;
    }
  });
  return { sig: together(placed, t + 1), beats };
}
function oompahScore(title: string, bars: string[], meter: 2 | 3, bpm: number, alternate = false): void {
  const { sig, beats } = oompah(bars, meter, bpm, alternate);
  const ids = [...new Set(bars)];
  for (const guided of [false, true]) {
    const g = listen(
      sig,
      (l) => {
        l.voicing = 'piano';
        l.anyOctave = true;
        l.chordCandidates = ids;
      },
      guided
        ? (l, t) => {
            const next = beats.find((b) => b.kind === 'bass' && b.t > t - 0.15);
            l.expected = next ? anyOctaveOf(next.pc) : null;
          }
        : undefined,
    );
    const bass: string[] = [];
    const chord: string[] = [];
    let bassAsChord = 0;
    let chordAsNote = 0;
    for (const b of beats) {
      const near = <T extends { time: number }>(list: T[]): T[] => list.filter((e) => e.time > b.t - 0.08 && e.time < b.t + 0.15);
      if (b.kind === 'bass') {
        const n = near(g.notes);
        bass.push(n.some((e) => pc(e.midi) === b.pc) ? 'right' : n.length ? 'other note' : 'nothing');
        if (near(g.chords).some((e) => ids.some((id) => strumIs(e, id, true)))) bassAsChord++;
      } else {
        const c = near(g.chords);
        chord.push(c.some((e) => strumIs(e, b.id, true)) ? 'right' : c.length ? `other` : 'nothing');
        if (near(g.notes).length) chordAsNote++;
      }
    }
    console.log(`  ${title}, ${guided ? 'bass waited for' : 'free           '}: bass ${bass.filter((x) => x === 'right').length} of ${bass.length} (${count(bass)}); chords ${chord.filter((x) => x === 'right').length} of ${chord.length} (${count(chord)}); bass taken for a chord ${bassAsChord}; a note also reported at a chord ${chordAsNote}`);
  }
}

if (want('oompah')) {
  console.log('\n== LEFT HAND: oom-pah and waltz, put together from the recorded bass and chord buttons (piano voicing, the song\'s chords waited for) ==');
  const polka = ['C', 'C', 'G', 'C', 'F', 'C', 'G', 'C'];
  oompahScore('polka C F G, 2/4 at 100', polka, 2, 100);
  oompahScore('polka C F G, 2/4 at 132', polka, 2, 132);
  oompahScore('polka with alternating bass, 2/4 at 100', polka, 2, 100, true);
  oompahScore('minor Am Dm E, 2/4 at 100', ['Am', 'Dm', 'E', 'Am', 'Am', 'Dm', 'E', 'Am'], 2, 100);
  oompahScore('waltz C F G, 3/4 at 132', ['C', 'F', 'G', 'C', 'C', 'F', 'G', 'C'], 3, 132);
  oompahScore('waltz G D7 (composed 7th), 3/4 at 132', ['G', 'D7', 'D7', 'G', 'G', 'C', 'D7', 'G'], 3, 132);
}

// ---------------------------------------------------------------- registers: dry and musette

if (want('registers')) {
  console.log('\n== REGISTERS: the same scale C4 to C5 in five registers of one piano accordion ==');
  const c = clipNamed('commons.registers');
  if (c) {
    const s = accordion(c.name);
    for (const p of c.truth.parts!) {
      const part = stretch(s, p.from, p.to);
      melodyLine(p.register!, part, p.notes);
      const y = listen(heard(level(part, 0.5)), pitchSetup);
      const fr = framesOf(y, 0.6, 0.6 + part.length / SR);
      // the readings of each note held for a quarter second or more: how steady, and is it taken as held
      const runs: Frame[][] = [];
      for (const f of fr) {
        const last = runs[runs.length - 1];
        if (last && Math.round(last[last.length - 1].midi) === Math.round(f.midi) && f.t - last[last.length - 1].t < 0.06) last.push(f);
        else runs.push([f]);
      }
      const long = runs.filter((r) => r[r.length - 1].t - r[0].t >= 0.25);
      const sp = long.map((r) => steadiness(r, Math.round(r[r.length >> 1].midi)).spread).sort((a, b) => a - b);
      const sum = yinSummary(fr, 0.6, 0.6 + part.length / SR);
      const inScale = long.filter((r) => p.notes.map(pc).includes(pc(r[r.length >> 1].midi))).length;
      const sameOct = long.filter((r) => p.notes.includes(Math.round(r[r.length >> 1].midi))).length;
      console.log(`      YIN: read ${(100 * sum.share).toFixed(0)}% of the time; ${long.length} steady stretches, ${inScale} on a note of the scale, ${sameOct} in its octave; spread round the middle ${sp.length ? sp[sp.length >> 1].toFixed(1) : '-'} cents (most ${sp.length ? sp[sp.length - 1].toFixed(1) : '-'})`);
    }
  }
}

// ---------------------------------------------------------------- the bellows

/** Loudness in 10 ms steps, dB. */
function envelope(s: Float32Array): number[] {
  const hop = Math.round(0.01 * SR);
  const out: number[] = [];
  for (let i = 0; i + hop <= s.length; i += hop) {
    let sq = 0;
    for (let j = 0; j < hop; j++) sq += s[i + j] * s[i + j];
    out.push(10 * Math.log10(sq / hop + 1e-12));
  }
  return out;
}

if (want('bellows')) {
  console.log('\n== BELLOWS: one key held while the bellows turn from pulling to pushing (Toriana, 15 keys) ==');
  const lines: string[] = [];
  const asOnset: string[] = [];
  const asNote: string[] = [];
  const yinGap: number[] = [];
  const dips: number[] = [];
  const widths: number[] = [];
  const shifts: number[] = [];
  let heldBoth = 0;
  const items = clipsOf('bellows').filter((c) => c.name.startsWith('toriana.'));
  for (const c of items) {
    const s = level(accordion(c.name));
    // the dip as the microphone gets it: in the room too, when ROOM is set
    const env = envelope(ROOM ? room(s, ROOM[0] > 0.05 ? ROOM[0] : 0.5, ROOM[1] ?? 0.7) : s);
    const on = Math.round(onsetOf(s) / 0.01);
    const loud = env.slice(on).map((v, i) => [v, i + on] as const).filter(([v]) => v > Math.max(...env) - 30);
    const end = loud.length ? loud[loud.length - 1][1] : env.length - 1;
    // the reversal: the deepest dip in the middle of the held note, against the note's middle loudness
    const a = on + Math.floor(0.2 * (end - on));
    const b = on + Math.floor(0.8 * (end - on));
    let at = a;
    for (let i = a; i < b; i++) if (env[i] < env[at]) at = i;
    const middle = env.slice(on + 20, end - 20).sort((x, y) => x - y)[Math.floor(0.5 * (end - on - 40))];
    const depth = middle - env[at];
    let w = 0;
    for (let i = at; i > a && env[i] < middle - 6; i--) w++;
    for (let i = at + 1; i < b && env[i] < middle - 6; i++) w++;
    dips.push(depth);
    widths.push(w * 10);
    const rev = 0.6 + at * 0.01;
    const sig = heard(s);
    const g = listen(sig);
    const y = listen(sig, pitchSetup);
    const onsets = g.onsets.filter((t) => Math.abs(t - rev) < 0.15);
    const notes = g.notes.filter((e) => Math.abs(e.time - rev) < 0.15);
    asOnset.push(onsets.length ? 'an onset at the reversal' : 'no onset');
    asNote.push(notes.length ? (notes.every((e) => pc(e.midi) === pc(c.truth.midi!)) ? 'the same note again' : 'another note') : 'no note');
    const near = y.pitches.filter((p) => Math.abs(p.time - rev) < 0.3).map((p) => p.time);
    let gap = 0;
    for (let i = 1; i < near.length; i++) gap = Math.max(gap, near[i] - near[i - 1]);
    yinGap.push(near.length ? gap : 0.6);
    const before = framesOf(y, rev - 1.0, rev - 0.15).map((f) => f.midi);
    const after = framesOf(y, rev + 0.15, rev + 1.0).map((f) => f.midi);
    const med = (v: number[]): number => v.slice().sort((p, q) => p - q)[v.length >> 1];
    if (before.length && after.length) shifts.push(100 * (med(after) - med(before)));
    const h1 = new Hold(c.truth.midi!, 50, 0.3);
    const h2 = new Hold(c.truth.midi!, 50, 0.3);
    if (framesOf(y, 0.6, rev - 0.1).some((f) => h1.push(f)) && framesOf(y, rev + 0.1, 0.6 + s.length / SR).some((f) => h2.push(f))) heldBoth++;
    lines.push(`${c.name} (${noteName(c.truth.midi!)}): dip ${depth.toFixed(1)} dB, ${w * 10} ms below -6 dB at ${(rev - 0.6).toFixed(2)} s; onsets near it ${onsets.length}; notes near it [${names(notes.map((e) => e.midi))}]; YIN gap ${(yinGap[yinGap.length - 1] * 1000).toFixed(0)} ms; push vs pull ${shifts.length ? shifts[shifts.length - 1].toFixed(1) : '-'} cents`);
  }
  const med = (v: number[]): string => (v.length ? v.slice().sort((p, q) => p - q)[v.length >> 1].toFixed(1) : '-');
  const range = (v: number[]): string => (v.length ? `${Math.min(...v).toFixed(1)} .. ${Math.max(...v).toFixed(1)}` : '-');
  console.log(`  the dip at the reversal: ${med(dips)} dB in the middle (${range(dips)}), ${med(widths)} ms below -6 dB (${range(widths)})`);
  console.log(`  note path: ${count(asOnset)}; ${count(asNote)}`);
  console.log(`  YIN: longest gap in the readings around the reversal ${med(yinGap.map((v) => v * 1000))} ms (${range(yinGap.map((v) => v * 1000))}); pushed against pulled ${med(shifts)} cents (${range(shifts)}); held (voice rule) both before and after: ${heldBoth} of ${items.length}`);
  show('bellows', lines);

  const c = clipNamed('commons.bellows');
  if (c) {
    console.log('  the effects of the bellows on a held C4 (one piano accordion):');
    const s = accordion(c.name);
    for (const p of c.truth.parts!.slice(0, 3)) {
      const part = level(stretch(s, p.from, p.to), 0.5);
      const env = envelope(part);
      // dips of 6 dB or more below the loudness around them: reversals, as the ear would count them
      let n = 0;
      for (let i = 10; i < env.length - 10; i++) {
        const around = Math.max(...env.slice(i - 10, i - 3), ...env.slice(i + 3, i + 10));
        if (env[i] < around - 6 && env[i] <= env[i - 1] && env[i] <= env[i + 1] && env[i] < Math.max(...env) - 3) n++;
      }
      const sig = heard(part);
      const g = listen(sig);
      const y = listen(sig, pitchSetup);
      const fr = framesOf(y, 0.6, 0.6 + part.length / SR);
      const sum = yinSummary(fr, 0.7, 0.6 + part.length / SR - 0.2);
      const st = steadiness(fr, 60);
      console.log(`    ${p.what}: ${n} dips of 6 dB or more; onsets ${g.onsets.length}; notes [${names(g.notes.map((e) => e.midi))}]; YIN read ${(100 * sum.share).toFixed(0)}%, middle ${Number.isNaN(sum.mid) ? '-' : noteName(Math.round(sum.mid))}, spread ${st.spread.toFixed(1)} cents`);
    }
  }
}

// ---------------------------------------------------------------- the tuner step: the app takes on the instrument's pitch

/**
 * The piano tuner's way (src/screens/tuner.ts, piano()): the strongest partial within five semitones of the note,
 * against A = 440, about fifty times a second (the onPartial path); the pitch is taken once 12 readings in a row lie
 * within 6 cents of their middle. Here with the note of each clip in place of the A, and the YIN reading beside it.
 */
function tunerRun(sig: Float32Array, midi: number, from: number, to: number): { settled: number | null; after: number; spread: number; yin: number } {
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const readings: { t: number; c: number }[] = [];
  const g = listen(sig, (l) => {
    l.a4 = 440;
    l.pitchTracking = true;
    l.noteDetection = false;
    l.partialBand = [f * Math.pow(2, -5 / 12), f * Math.pow(2, 5 / 12)];
    l.onPartial = (e) => {
      if (e.level >= 0.004 && e.time >= from && e.time <= to) readings.push({ t: e.time, c: 1200 * Math.log2(e.freq / f) });
    };
  });
  const mid = (v: number[]): number => v.slice().sort((a, b) => a - b)[v.length >> 1];
  let settled: number | null = null;
  let after = NaN;
  for (let i = 12; i <= readings.length && settled === null; i++) {
    const last = readings.slice(i - 12, i).map((r) => r.c);
    const m = mid(last);
    if (last.every((c) => Math.abs(c - m) <= 6)) {
      settled = m;
      after = readings[i - 1].t - from;
    }
  }
  const sorted = readings.map((r) => r.c).sort((a, b) => a - b);
  const spread = sorted.length ? sorted[Math.floor(0.9 * (sorted.length - 1))] - sorted[Math.floor(0.1 * (sorted.length - 1))] : NaN;
  // YIN: cents against the note in whichever octave it was read
  const ys = g.pitches.filter((p) => p.time >= from && p.time <= to).map((p) => {
    const d = p.midi + p.cents / 100 - midi;
    return 100 * (d - 12 * Math.round(d / 12));
  });
  return { settled, after, spread, yin: ys.length ? mid(ys) : NaN };
}

if (want('tuner')) {
  console.log('\n== TUNER STEP: the piano tuner\'s way (strongest partial near the note, 12 readings within 6 cents) and YIN, per held key ==');
  const sets: { title: string; items: { name: string; s: Float32Array; midi: number }[] }[] = [
    { title: 'Cellini, L+M (16\'+8\', dry), 41 keys', items: clipsOf('note').filter((c) => c.name.startsWith('cellini.')).map((c) => ({ name: c.name, s: accordion(c.name), midi: c.truth.midi! + 12 })) },
    { title: 'Giulietti, MM (musette), 10 keys', items: clipsOf('note').filter((c) => c.name.startsWith('giulietti.')).map((c) => ({ name: c.name, s: accordion(c.name), midi: c.truth.midi! })) },
    { title: 'Toriana, the pull before the reversal, 15 keys', items: clipsOf('bellows').filter((c) => c.name.startsWith('toriana.')).map((c) => { const s = accordion(c.name); return { name: c.name, s: stretch(s, 0, onsetOf(s) + 1.5), midi: c.truth.midi! }; }) },
  ];
  for (const set of sets) {
    const lines: string[] = [];
    const took: number[] = [];
    const afters: number[] = [];
    const spreads: number[] = [];
    const yins: number[] = [];
    for (const it of set.items) {
      const s = level(it.s);
      const start = 0.6 + onsetOf(s);
      const r = tunerRun(heard(s), it.midi, start + 0.15, 0.6 + s.length / SR);
      if (r.settled !== null) {
        took.push(r.settled);
        afters.push(r.after);
      }
      if (!Number.isNaN(r.spread)) spreads.push(r.spread);
      if (!Number.isNaN(r.yin)) yins.push(r.yin);
      lines.push(`${it.name} ${noteName(it.midi)}: ${r.settled === null ? 'never settled' : `settled at ${r.settled.toFixed(1)} cents after ${r.after.toFixed(2)} s`}; readings spread (10th to 90th) ${r.spread.toFixed(1)} cents; YIN ${r.yin.toFixed(1)} cents`);
    }
    const med = (v: number[]): number => v.slice().sort((a, b) => a - b)[v.length >> 1];
    const hz = (c: number): string => (440 * Math.pow(2, c / 1200)).toFixed(1);
    console.log(`  ${set.title}`);
    console.log(`    partial path: settled ${took.length} of ${set.items.length}${took.length ? `, after ${med(afters).toFixed(2)} s in the middle; A = ${hz(med(took))} Hz (keys from ${hz(Math.min(...took))} to ${hz(Math.max(...took))})` : ''}; readings spread ${spreads.length ? med(spreads).toFixed(1) : '-'} cents in the middle (most ${spreads.length ? Math.max(...spreads).toFixed(1) : '-'})`);
    console.log(`    YIN:          A = ${yins.length ? hz(med(yins)) : '-'} Hz in the middle (keys from ${yins.length ? hz(Math.min(...yins)) : '-'} to ${yins.length ? hz(Math.max(...yins)) : '-'})`);
    show(set.title, lines);
  }
}

if (!haveAccordion) console.log('needs the accordion clips: npm run samples -- accordion');
