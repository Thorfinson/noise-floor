/**
 * Where every line of a song stands, by its place in the song. A line is learned once that very line was played
 * clean, with or without the clock, and in time once it was played clean with the click at full speed. A song
 * goes on the shelf only after a run through the whole of it, from the first line, at full speed, that held.
 *
 * Why not from the skills: a bar on the guitar is measured by its chord (content.ts, barKey), so one clean line
 * with all the chords of a song would tick every line of it. The skills stay what they are: how fast a chord
 * goes in this song. They only say at which tempo a line begins.
 *
 * A song in its next strumming pattern (content.ts, grownVersion) has no lines of its own here: it counts the same
 * song, but its lines are cut otherwise, and what is practised on it must not move the song's. Only a run through
 * the whole of it counts, as one of the song.
 *
 * One record for a song on the guitar and a piece on the piano (their lines are the material's), and for a song
 * to sing only the mark of the whole run: its phrases are measured by their notes already.
 */
import { dayOf, dayStart } from '../core/days';
import { runHolds, TEMPOS, type TakeResult } from '../core/playalong';
import { store, type Instrument, type LineRecord, type SongLines } from '../core/store';
import { lineTakeId } from '../core/takes';
import { allPieces, allSongs, barKey, baseId, findSong, phraseKey } from './content';
import { pieceMaterial, songMaterial, type Line, type Material } from './material';
import { sungPhraseKey, voiceBook } from './voicebook';

/** Where a line stands: learned without a clock; clean with the click at full speed; the tempo the click starts at. */
export interface LineState {
  learned: boolean;
  clicked: boolean;
  tempo: number;
  /** played clean itself; a line that only has the same steps as one that was is learned, but nobody has played it yet */
  own: boolean;
}

export const songKey = (inst: Instrument, id: string): string => `${inst}:${baseId(id)}`;
/** The song in its next strumming pattern: its lines are not those the record holds. */
const isGrown = (m: Material): boolean => baseId(m.id) !== m.id;
const instOf = (m: Material): Instrument => (m.piano ? 'piano' : 'guitar');

/**
 * A save from before there was a record of the lines is read once from what it does hold: before every screen
 * (main.ts), so also after a backup or a progress file of an older version was loaded.
 */
export function settleLines(): Record<string, SongLines> {
  if (!store.lines) {
    adoptFinished();
    store.lines = fromOldRecords();
  }
  return store.lines;
}
const all = settleLines;

/** The record of a song, to read. Its lines count only while the song still has as many of them. */
function look(inst: Instrument, id: string, n?: number): SongLines | undefined {
  const r = all()[songKey(inst, id)];
  return r && (n === undefined || (r.n === n && r.l?.length === n)) ? r : undefined;
}

/** The record of a song, to write: made, or cut anew when the song has another number of lines now (the whole run stays). */
function open(inst: Instrument, id: string, n: number): SongLines {
  const key = songKey(inst, id);
  const was = all()[key];
  if (was && was.n === n && was.l?.length === n) return was;
  return (all()[key] = { n, l: Array.from({ length: n }, () => ({})), ...(was?.whole ? { whole: was.whole } : {}) });
}

/** A day on which the song was practised, counted once; and the first one after a go at the whole song that did not hold. */
function touch(r: SongLines, now: number): void {
  if (r.broke && r.ran !== dayOf(now)) r.mended ??= dayOf(now);
  if (r.day === dayOf(now)) return;
  r.day = dayOf(now);
  r.days = (r.days ?? 0) + 1;
}

/** Practice days before today: the plan of a day does not change under the player's hands. */
const daysBefore = (r: SongLines | undefined, now: number): number => (r?.days ?? 0) - (r?.day === dayOf(now) ? 1 : 0);

/** What a line asks the hands to do: two lines with the same steps at the same moments are the same line to learn. */
const asked = (l: Line): string => JSON.stringify(l.steps.map((s) => [s.chord ?? s.midis, s.at]));

/** The tempo the skills prove for a line, as the click would start it: the first one above the slowest of its bars. */
export const skillTempo = (m: Material, line: number): number => {
  const best = Math.min(...m.lines[line].bars.map((b) => store.skills.get(m.skill(b))?.best ?? 0));
  return TEMPOS.find((t) => t >= 50 && t > best) ?? 100;
};

/** Strummed lines whose chords all went at full speed in this song: nothing new for the hands, so they begin with the click. */
const known = (m: Material, l: Line): boolean => !m.piano && l.steps.every((s) => s.chord) && l.bars.every((b) => store.skills.level(m.skill(b)) >= 4);

/** Every line of a song or piece and where it stands. */
export function lineStates(m: Material): LineState[] {
  // a pattern on top of a song that is learned: nothing of it is new but the strumming
  if (isGrown(m)) return m.lines.map(() => ({ learned: true, clicked: true, tempo: 100, own: true }));
  const r = look(instOf(m), m.id, m.lines.length);
  const learnt = new Set(m.lines.filter((_, k) => r?.l[k]?.learned).map(asked));
  return m.lines.map((l, k) => {
    const x: LineRecord = r?.l[k] ?? {};
    const clicked = (x.best ?? 0) >= 100;
    return { learned: clicked || learnt.has(asked(l)), clicked, tempo: clicked ? 100 : (x.go ?? skillTempo(m, k)), own: !!(x.learned || x.best) };
  });
}

/** Has it been practised, a line of it played clean, or any of it measured by an older version? */
export function begunAt(inst: Instrument, id: string): boolean {
  const r = look(inst, id);
  return !!r?.days || !!r?.l?.some((x) => x.learned || x.best) || Object.keys(store.skills.data).some((k) => k.startsWith(`bar:${id}:`));
}

/** When the whole song first held at full speed; 0 when it never has. */
export const playedWhole = (inst: Instrument, id: string): number => look(inst, id)?.whole ?? 0;
export function markWhole(inst: Instrument, id: string, n: number, now = Date.now()): void {
  open(inst, id, n).whole ??= now;
}
/** A song of the guitar was played whole in its next pattern: that is the song, played whole. Its lines stay as they are. */
export function markGrownWhole(id: string, now = Date.now()): void {
  const r = look('guitar', id);
  if (r) r.whole ??= now;
  else markWhole('guitar', id, songMaterial(findSong(baseId(id))).lines.length, now);
}

/** Lines that were clean once but halting, below half their speed. Not saved: it holds while the app is open. */
const halting = new WeakSet<object>();

/**
 * A line was played without the clock. Clean at half its speed or more, it is learned. Clean but slower than that it
 * is asked for once more, and counts the second time: the right notes are what this step is about, the tempo is what
 * the click is for. A player who needs time for a change would otherwise play it clean for ever and learn nothing.
 */
export function playedLine(m: Material, line: number, clean: boolean, speed: number, now = Date.now()): boolean {
  // the next pattern of a learned song leaves its lines as they are, but asks for no more than the song did
  const r = isGrown(m) ? null : open(instOf(m), m.id, m.lines.length);
  if (r) touch(r, now);
  const slow = r ? r.l[line] : m.lines[line];
  const sits = clean && (speed >= 50 || halting.has(slow));
  if (!sits && clean) halting.add(slow);
  if (sits && r) r.l[line].learned ??= now;
  return sits;
}

/** A line was played with the click. `go`: the tempo it goes on at (a session's), kept until it is in time. */
export function clickedLine(m: Material, line: number, clean: boolean, tempo: number, now = Date.now(), go?: number): void {
  if (isGrown(m)) return;
  const r = open(instOf(m), m.id, m.lines.length);
  touch(r, now);
  const x = r.l[line];
  if (clean) {
    x.learned ??= now;
    x.best = Math.max(x.best ?? 0, tempo);
  }
  if ((x.best ?? 0) < 100) {
    if (go !== undefined) x.go = Math.max(50, Math.min(100, go));
    return;
  }
  delete x.go;
  // the last line to come in time: the whole song is played at full speed from here on
  if (clean && r.l.every((y) => (y.best ?? 0) >= 100)) delete r.go;
}

/**
 * The tempo the whole song is played at next: what every line goes at, then a step up each time it holds. A line
 * that was not played with the click yet goes at what the same line elsewhere in the song goes at, or its chords.
 */
export function wholeTempo(m: Material): number {
  if (isGrown(m)) return 100;
  const r = look(instOf(m), m.id, m.lines.length);
  if (r?.go) return r.go;
  const s = lineStates(m);
  if (s.every((l) => l.clicked)) return 100;
  const twins = new Map<string, number>();
  m.lines.forEach((l, k) => twins.set(asked(l), Math.max(twins.get(asked(l)) ?? 0, r?.l[k].best ?? 0)));
  const chords = (l: Line): number => Math.min(...l.bars.map((b) => store.skills.get(m.skill(b))?.best ?? 0));
  const slowest = Math.min(...m.lines.map((l, k) => r?.l[k].best || twins.get(asked(l)) || (r?.l[k].go ? 0 : chords(l))));
  return [...TEMPOS].reverse().find((t) => t >= 50 && t <= slowest) ?? 50;
}

/**
 * How the runs through the whole song have gone: the fastest that held, on how many days there was one, the tempo
 * set for the next; the tempo of the last one, and whether it broke (and was not followed by one that held).
 */
export function wholeRuns(inst: Instrument, id: string): { held: number; days: number; go: number; last: number; broke: boolean } {
  const r = look(inst, id);
  return { held: r?.held ?? 0, days: r?.runs ?? 0, go: r?.go ?? 100, last: r?.last ?? 0, broke: !!r?.broke };
}

export interface WholeRun {
  held: boolean;
  /** it held from the first line on at full speed: that is what the shelf asks for */
  shelf: boolean;
  /** the tempo of the next go */
  next: number;
  /** the line with the most steps gone wrong; -1 when none */
  weakest: number;
  /** how far it came: the lines before the first one that broke (more than one step wrong, and more than one in ten) */
  far: number;
}

/**
 * The whole song was played, from one of its lines to the end. `wrong`: how many steps went wrong in each line.
 * A run that held goes a step faster next time, one that fell apart, or the fourth in a row that did not hold, a
 * step slower; from the first line and at full speed it is what puts the song on the shelf. Of one that did not
 * hold the bars that broke are kept, line by line: the next evening is for the part with the most of them (nextOn).
 */
export function playedThrough(m: Material, o: { from: number; tempo: number; result: TakeResult; wrong: number[] }, now = Date.now()): WholeRun {
  const inst = instOf(m);
  const held = runHolds(o.result);
  const grown = isGrown(m);
  // what a run in the next pattern says is said, and only that it was the whole song is kept
  const r: SongLines = grown ? { n: m.lines.length, l: m.lines.map(() => ({})) } : open(inst, m.id, m.lines.length);
  touch(r, now);
  // a line that went clean in the run was played clean with the click at that tempo: the same evidence as alone
  for (let k = o.from; k < m.lines.length; k++) if (m.lines[k].bars.every((b) => o.result.cleanBars.includes(b))) clickedLine(m, k, true, o.tempo, now);
  const up = TEMPOS.find((t) => t > o.tempo) ?? 100;
  const down = [...TEMPOS].reverse().find((t) => t < o.tempo && t >= 50) ?? 50;
  const missed = held ? 0 : (r.missed ?? 0) + 1;
  const slower = !held && (missed >= 4 || o.result.hits < 0.6 * o.result.total);
  const next = Math.min(100, held ? up : slower ? down : o.tempo);
  const worst = Math.max(...o.wrong);
  if (o.from === 0) {
    r.go = next;
    r.missed = slower ? 0 : missed;
    if (held) r.held = Math.max(r.held ?? 0, o.tempo);
    if (r.ran !== dayOf(now)) {
      r.ran = dayOf(now);
      r.runs = (r.runs ?? 0) + 1;
    }
    r.last = o.tempo;
    delete r.mended;
    if (held) delete r.broke;
    else r.broke = m.lines.map((l) => l.bars.filter((b) => !o.result.cleanBars.includes(b)).length);
  }
  const shelf = held && o.from === 0 && o.tempo >= 100;
  if (shelf && grown) markGrownWhole(m.id, now);
  else if (shelf) r.whole ??= now;
  const stop = o.wrong.findIndex((w, k) => k >= o.from && w > 1 && w > 0.1 * m.lines[k].steps.length);
  return { held, shelf, next, weakest: worst > 0 ? o.wrong.indexOf(worst) : -1, far: (stop < 0 ? m.lines.length : stop) - o.from };
}

/** `again`: an evening on the part of the whole song that broke most, these of its lines first although they were in time before. */
export type Next = { kind: 'learn' | 'click'; line: number; part: number; again?: number[] } | { kind: 'whole'; tempo: number } | { kind: 'done' };

/** However long a song is: after so many practice days it is played from start to end. */
export const DAYS_TO_WHOLE = 6;

/**
 * The practice day by which each part has had its time: a day for every two of its lines, whatever came of them,
 * and at least one. A line that comes again in the song is learned once, so it counts once; days a part did not
 * need go to the next.
 */
function partDays(m: Material, parts: { lines: number[] }[]): number[] {
  const seen = new Set<string>();
  let until = 0;
  return parts.map((p) => {
    const fresh = p.lines.filter((k) => !seen.has(asked(m.lines[k])) && seen.add(asked(m.lines[k]))).length;
    until += Math.max(1, Math.ceil(fresh / 2));
    return Math.min(DAYS_TO_WHOLE, until);
  });
}

/**
 * After a go at the whole song that did not hold comes an evening on the part with the most broken bars, before
 * the whole song again: the same evening's plan all day, and over once its lines were practised on that day.
 */
function weakPart(parts: { lines: number[] }[], r: SongLines | undefined, now: number): { part: number; lines: number[] } | null {
  const today = dayOf(now);
  if (!r?.broke || (r.ran ?? 0) >= today || (r.mended !== undefined && r.mended < today)) return null;
  const broke = r.broke;
  const of = parts.map((p) => p.lines.reduce((n, k) => n + (broke[k] ?? 0), 0));
  const part = of.indexOf(Math.max(...of));
  if (part < 0) return null;
  const lines = parts[part].lines.filter((k) => broke[k] > 0);
  return { part, lines: lines.length ? lines : parts[part].lines };
}

/**
 * What comes next on the way through a song: part by part its lines are learned, then played in time, then the
 * whole song. A part gets a practice day for every two of its lines; what will not sit by then comes along in
 * the whole song, which is played at the tempo all of it goes at. So the whole song comes for everybody: a song
 * of eight lines is played from start to end on the fifth day at the latest, a long one on the seventh. A whole
 * song that did not hold is not simply asked for again: first the part that broke has an evening.
 */
export function nextOn(m: Material, parts: { lines: number[] }[], now = Date.now()): Next {
  const inst = instOf(m);
  if (store.reviews[songKey(inst, m.id)]) return { kind: 'done' };
  const s = lineStates(m);
  const r = look(inst, m.id, m.lines.length);
  const days = daysBefore(r, now);
  const until = partDays(m, parts);
  for (let i = 0; i < parts.length; i++) {
    const ls = parts[i].lines;
    if (days >= until[i]) continue;
    const learn = ls.find((k) => !s[k].learned && !known(m, m.lines[k]));
    if (learn !== undefined) return { kind: 'learn', line: learn, part: i };
    const click = ls.find((k) => !s[k].clicked);
    if (click !== undefined) return { kind: 'click', line: click, part: i };
  }
  const weak = weakPart(parts, r, now);
  if (weak) return { kind: 'click', line: weak.lines[0], part: weak.part, again: weak.lines };
  return { kind: 'whole', tempo: wholeTempo(m) };
}

/** How much a session's step does: tries on a line, lines without the clock, takes with it, and when it goes straight on to the click. */
export const limits = (short: boolean): { tries: number; misses: number; waits: number; plays: number; onward: number } => (short ? { tries: 4, misses: 8, waits: 6, plays: 10, onward: 4 } : { tries: 4, misses: 8, waits: 12, plays: 18, onward: 8 });

/** A session's work on one part of a song: where it is and what it has done today. */
export interface Work {
  part: number[];
  line: number;
  rung: 0 | 1;
  tempo: number;
  /** goes at this line today that were not clean, and takes in a row that fell apart */
  misses: number;
  fails: number;
  waits: number;
  takes: number;
  /** the lines that will not sit today: they come again another day */
  rested: number[];
  short: boolean;
  /** lines to play today although they are in time: they broke in the whole song (Next.again) */
  again: number[];
  /** the part was offered in one go, its lines joined */
  joined?: boolean;
}

/** `join`: every line of the part is in time and there is time left: once through the whole part, its lines joined. */
export type Say = 'again' | 'flowing' | 'next' | 'rests' | 'needs-time' | 'part' | 'part-rested' | 'enough' | 'to-click' | 'faster' | 'slower' | 'in-time' | 'join';
export interface Move {
  leave: boolean;
  say: Say;
  /** the line that is meant: the one that rests, or sits */
  of: number;
}

export function startWork(m: Material, part: number[], line: number, rung: 0 | 1, short: boolean, again: number[] = []): Work {
  return { part, line, rung, tempo: lineStates(m)[line].tempo, misses: 0, fails: 0, waits: 0, takes: 0, rested: [], short, again };
}

/** The next line of the part after this one, round the part, that is open and does not rest today. */
function after(w: Work, isOpen: (k: number) => boolean): number | undefined {
  const at = w.part.indexOf(w.line);
  return [...w.part.slice(at + 1), ...w.part.slice(0, at)].find((k) => isOpen(k) && !w.rested.includes(k));
}
function to(w: Work, m: Material, line: number, rung: 0 | 1 = w.rung): void {
  w.line = line;
  w.rung = rung;
  w.misses = 0;
  w.fails = 0;
  w.tempo = lineStates(m)[line].tempo;
}

/** After a line without the clock (already kept, playedLine): the same one until it sits, then the next, then the click. */
export function afterWait(w: Work, m: Material, sits: boolean, clean: boolean): Move {
  const lim = limits(w.short);
  const of = w.line;
  w.waits++;
  if (!sits) w.misses++;
  const s = lineStates(m);
  const rest = !sits && w.misses >= lim.tries;
  // one that rested and was taken up again by the player rests no longer when it sits now
  if (rest || sits) w.rested = [...w.rested.filter((k) => k !== of), ...(rest ? [of] : [])];
  if (sits || rest) {
    const next = after(w, (k) => !s[k].learned && !known(m, m.lines[k]));
    if (next === undefined) {
      if (w.rested.length) return { leave: true, say: rest ? 'needs-time' : 'part-rested', of };
      const loose = w.part.find((k) => !s[k].clicked);
      // learned early: on to the click in the same step
      if (w.waits > lim.onward || loose === undefined) return { leave: true, say: 'part', of };
      to(w, m, loose, 1);
      return { leave: false, say: 'to-click', of };
    }
    if (w.waits >= lim.waits) return { leave: true, say: 'enough', of };
    to(w, m, next);
    return { leave: false, say: rest ? 'rests' : 'next', of };
  }
  if (w.waits >= lim.waits) return { leave: true, say: 'enough', of };
  return { leave: false, say: clean ? 'flowing' : 'again', of };
}

/** After a take with the click (not of one bar alone): the same line up to full speed, then the next one of the part. */
export function afterTake(w: Work, m: Material, r: TakeResult, now = Date.now()): Move {
  const lim = limits(w.short);
  const of = w.line;
  const clean = r.hits === r.total && r.strays === 0;
  const played = w.tempo;
  let slower = false;
  w.takes++;
  if (clean) {
    w.fails = 0;
    w.tempo = TEMPOS.find((t) => t > played) ?? 100;
  } else {
    w.misses++;
    if (r.hits < 0.6 * r.total) w.fails++;
    slower = w.fails >= 2 && played > 50;
    if (slower) {
      w.tempo = [...TEMPOS].reverse().find((t) => t < played) ?? 50;
      w.fails = 0;
    }
  }
  clickedLine(m, of, clean, played, now, w.tempo);
  if (clean && played >= 100) w.again = w.again.filter((k) => k !== of);
  const s = lineStates(m);
  const isOpen = (k: number): boolean => !s[k].clicked || w.again.includes(k);
  const rest = !clean && w.misses >= lim.misses;
  if (rest || !isOpen(of)) w.rested = [...w.rested.filter((k) => k !== of), ...(rest ? [of] : [])];
  const over = w.takes + w.waits >= lim.plays;
  if (!isOpen(of) || rest) {
    const next = after(w, isOpen);
    if (next === undefined) {
      if (w.rested.length) return { leave: true, say: rest ? 'needs-time' : 'part-rested', of };
      if (over || w.joined || w.part.length < 2) return { leave: true, say: 'in-time', of };
      w.joined = true;
      return { leave: false, say: 'join', of };
    }
    if (over) return { leave: true, say: 'enough', of };
    to(w, m, next);
    return { leave: false, say: rest ? 'rests' : 'next', of };
  }
  if (over) return { leave: true, say: 'enough', of };
  return { leave: false, say: clean ? 'faster' : slower ? 'slower' : 'again', of };
}

/**
 * What the old version called finished (every chord or phrase of it clean at full speed) joined the shelf when a
 * page that shows the shelf was opened. Songs finished since then do so now, the last ones by that rule: nothing
 * the player had is taken away.
 */
function adoptFinished(): void {
  const add = (inst: Instrument, id: string, keys: string[]): void => {
    const recs = keys.map((k) => store.skills.get(k));
    if (!keys.length || store.reviews[songKey(inst, id)] || recs.some((r) => (r?.level ?? 0) < 4)) return;
    const last = Math.max(...recs.map((r) => r!.last)) || Date.now();
    store.reviews[songKey(inst, id)] = { since: last, step: 0, due: dayStart(dayOf(last) + 3), at: 0 };
  };
  for (const s of allSongs()) add('guitar', s.id, s.bars.map((_, i) => barKey(s, i)));
  for (const p of allPieces()) add('piano', p.id, p.phrases.map((_, i) => phraseKey(p, i)));
  for (const s of voiceBook()) add('voice', s.id, s.phrases.map((_, i) => sungPhraseKey(s, i)));
}

/**
 * A save from before lines had a record of their own. What it can prove is taken over, nothing more: a line is
 * learned where its chords or phrases were clean without the clock (that is what the old version called learned),
 * and in time where a kept recording of that line, or of the whole song, was clean at full speed, or where the
 * song is on the shelf already. A song on the shelf stays there; only a kept recording proves it was played whole.
 */
export function fromOldRecords(): Record<string, SongLines> {
  const out: Record<string, SongLines> = {};
  const touched = new Set(Object.keys(store.skills.data).filter((k) => k.startsWith('bar:')).map((k) => k.split(':')[1]));
  const each = (inst: Instrument, m: Material): void => {
    const key = songKey(inst, m.id);
    const shelf = !!store.reviews[key];
    const takes = store.takes[key];
    const whole = [takes?.first, takes?.last].filter((t) => !!t && t.tempo >= 100);
    const all = new Set(m.lines.flatMap((l) => l.bars));
    const l = m.lines.map((ln, k): LineRecord => {
      const recs = ln.bars.map((b) => store.skills.get(m.skill(b)));
      const learned = recs.every((r) => (r?.level ?? 0) >= 1);
      const own = store.takes[songKey(inst, lineTakeId(m.id, k))];
      const clean = [own?.first, own?.last, ...whole].filter((t) => !!t && ln.bars.every((b) => t.bars.some((x) => x.bar === b && x.clean))).map((t) => t!.tempo);
      const best = Math.max(shelf ? 100 : 0, ...clean);
      return { ...(learned || best ? { learned: Math.max(...recs.map((r) => r?.last ?? 0)) || Date.now() } : {}), ...(best ? { best } : {}) };
    });
    const held = whole.find((t) => t!.bars.length >= all.size && t!.bars.filter((b) => b.clean).length >= 0.9 * all.size);
    if (l.some((x) => x.learned) || held) out[key] = { n: m.lines.length, l, ...(shelf && held ? { whole: held.t } : {}) };
  };
  for (const s of allSongs()) if (touched.has(s.id) || store.reviews[songKey('guitar', s.id)]) each('guitar', songMaterial(s));
  for (const p of allPieces()) if (touched.has(p.id) || store.reviews[songKey('piano', p.id)]) each('piano', pieceMaterial(p));
  return out;
}
