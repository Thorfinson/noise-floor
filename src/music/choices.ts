/**
 * Which songs are offered when a new one is to be chosen: three, each for a reason of its own.
 *
 * 1. One that FITS: its chords ring, its pattern is known, at the player's level. It is the app's own proposal
 *    (Space takes it). While there is none, the one that asks for least, and it does not call itself comfortable.
 * 2. One that STRETCHES: one new chord, a new pattern for the strumming hand, or the next level up. One step,
 *    not three at once. Once a level is open and nothing of it fits, it takes the first place every second time.
 * 3. One that is THEIRS: a song they starred. Without a star, one of another kind (a tune, a picked song).
 *
 * The player's level is read off what they have played, never off time: four songs of a level on the shelf, or
 * two of the next one, open the next. The shelf only grows and no chord is taken away, so the level never falls.
 *
 * Taste: a song somebody put on this computer (a private one, one pasted from a chord sheet) goes before the
 * songs of the book, and of those the ones known from a singer or a composer before the rest; children's songs
 * are offered only by a star, or once nothing else is left (`taste` in songbook.ts). No numbers for how popular
 * a song is: made-up ones would be worse than none.
 *
 * Several songs that would do equally well take turns with the number of songs on the shelf, of songs begun and of
 * times one of those was taken up again (week.ts, chooseWeek): a song passed over does not stand there every week,
 * also when for some weeks none reaches the shelf; until the next song is begun the three stay the same.
 *
 * The season (season.ts): from 15 November to 15 January at least one of the songs to choose from is a winter song of
 * the player's level. Where the three have none, one takes the place of the last of them that is neither starred nor
 * begun, by the same reason: it fits, it stretches, or it is of another kind. The rest of the year winter songs are
 * left out, but for the ones that were starred or begun.
 *
 * A song begun and left keeps its place: the one that has come furthest is named under the cards (`underWay`).
 */
import { L } from '../core/i18n';
import { dayOf } from '../core/days';
import { store, type Instrument } from '../core/store';
import { allSongs, basicVersion, KEY_CHORDS, shapeOf, songLines, type Song } from './content';
import { chordKey, LEVELS, pairKey, pieceProfile, piecesByDifficulty, readiness, songProfile, songsByDifficulty, type Profile } from './difficulty';
import { settleLines, songKey } from './lines';
import { LYRICS } from './lyrics';
import { OPEN_CHORDS } from './path';
import { isMade } from './duet';
import { everything, lineCount, repertoire, titleOf } from './review';
import { inSeason, isWinter } from './season';
import { isGerman } from './winter';
import { isFolk, taste } from './songbook';
import { STRUM_PATTERNS, strumKey, strumPatternOf, strumSlots } from './strums';
import { chordName } from './theory';
import { findSongToSing, songsToSing, sungPhraseKey, voiceProfile } from './voicebook';
import { againKey, weekOf } from './week';

/** Why a song is among the three. `begin`: while nothing fits, the one that asks for least. */
export type Role = 'fits' | 'begin' | 'stretch' | 'star' | 'other';

export interface Choice {
  id: string;
  title: string;
  /** who wrote it or made it known; empty when nobody is named */
  by: string;
  role: Role;
  /** what it asks, in a line: "Easy · chords to strum · all its chords ring"; before it, how far it is when it was begun */
  why: string;
  /** the player has starred it, whatever its role */
  star: boolean;
  /** a winter or Christmas song */
  winter: boolean;
}

/** This many songs of a level on the shelf open the next one, up to level 3 ... */
export const SONGS_UP = 4;
/** ... and this many of the next level itself open it, level 4 too: hard songs are only called comfortable once two are played. */
export const NEXT_UP = 2;
/** All open chords ringing and this many of their changes at 30 a minute (skill level 3) open level 2 without a song. */
export const CHANGES_UP = 4;
/** Fewer lines than this are soon through, more than the other are more than a few evenings: such songs come after the others. */
export const FEW_LINES = 4;
export const MANY_LINES = 10;
/** At least so many songs of a role take turns, as long as there are that many; of another kind there are more to show. */
const TURNS = 3;
const TURNS_OTHER = 6;

/** A song as the choice looks at it. */
interface Cand {
  id: string;
  title: string;
  by: string;
  level: number;
  kind: string;
  /** the chords that do not ring yet, in the shapes the app shows */
  fresh: string[];
  /** what the strumming or picking hand has not done yet, as the card says it; empty when it has */
  hand: string;
  /** 0 somebody's own, 1 known from a singer or a composer, 2 the rest, 3 children's songs */
  taste: number;
  star: boolean;
  /** offered only when a star asks for it: exercises, versions for power chords */
  asked: boolean;
  /** its lines or phrases */
  lines: number;
  /** its place in the order of difficulty */
  at: number;
}

/** Too short or too long for the few evenings a song gets. */
const odd = (c: Cand): number => +(c.lines < FEW_LINES || c.lines > MANY_LINES);
/** The new things in a song: its chords, its pattern, the levels above the player's. */
const newIn = (c: Cand, level: number): number => c.fresh.length + (c.hand ? 1 : 0) + Math.max(0, c.level - level);

const shelfOf = (inst: Instrument): Set<string> => new Set(repertoire(inst).map((r) => r.id));

/** How far a song is: its lines, how many were played clean, how many in time, and the fastest whole run that held. */
export interface Stand {
  lines: number;
  learned: number;
  clicked: number;
  held: number;
}

/**
 * How far a song is that was begun; null when no line of it was clean yet. Counted by each line's own record, which
 * holds only while the song has as many lines as then (music/lines.ts).
 */
export function standOf(inst: Instrument, id: string): Stand | null {
  if (inst === 'voice') {
    // a song to sing has no record of its lines: its phrases are measured by their notes
    if (!songsToSing().some((s) => s.id === id)) return null;
    const s = findSongToSing(id);
    const learned = s.phrases.filter((_, k) => store.skills.level(sungPhraseKey(s, k)) >= 1).length;
    return learned ? { lines: s.phrases.length, learned, clicked: 0, held: 0 } : null;
  }
  const r = settleLines()[songKey(inst, id)];
  if (!r || r.l.length !== lineCount(inst, id)) return null;
  const learned = r.l.filter((x) => x.learned || x.best).length;
  return learned ? { lines: r.l.length, learned, clicked: r.l.filter((x) => (x.best ?? 0) >= 100).length, held: r.held ?? 0 } : null;
}

/** "5 of 8 lines", "every line in time", "whole at 85%". */
export function standSaid(inst: Instrument, s: Stand): string {
  const guitar = inst === 'guitar';
  if (s.held) return L(`whole at ${s.held}%`, `ganz bei ${s.held} %`);
  if (s.clicked === s.lines) return guitar ? L('every line in time', 'jede Zeile im Takt') : L('every phrase in time', 'jede Phrase im Takt');
  return guitar ? L(`${s.learned} of ${s.lines} lines`, `${s.learned} von ${s.lines} Zeilen`) : L(`${s.learned} of ${s.lines} phrases`, `${s.learned} von ${s.lines} Phrasen`);
}

/** The songs of an instrument that were played line by line and are not on the shelf, however it went. */
function begunSongs(inst: Instrument, shelf: Set<string>): string[] {
  const ids = new Set<string>();
  for (const k of Object.keys(settleLines())) if (k.startsWith(`${inst}:`)) ids.add(k.slice(inst.length + 1));
  for (const k of Object.keys(store.skills.data)) if (k.startsWith('bar:')) ids.add(k.split(':')[1]);
  const made = [...ids].filter((id) => titleOf(inst, id) !== null && isMade(id));
  return [...everything(inst).filter((x) => ids.has(x.id)).map((x) => x.id), ...made].filter((id) => !shelf.has(id));
}

/** The song that was begun, left for another, and has come furthest: it can be gone on with where it stands. */
export function underWay(inst: Instrument): { id: string; title: string; said: string } | null {
  const now = weekOf(inst)?.id;
  const far = (s: Stand): number => s.held * 10 + s.clicked / s.lines + s.learned / s.lines;
  // a riff or a scale that was practised is no song to go back to
  const riffs = new Set(inst === 'guitar' ? allSongs().filter((s) => s.exercise).map((s) => s.id) : []);
  const songs = begunSongs(inst, shelfOf(inst)).filter((id) => id !== now && !riffs.has(id));
  const best = songs.map((id) => ({ id, s: standOf(inst, id) })).filter((x): x is { id: string; s: Stand } => !!x.s).sort((a, b) => far(b.s) - far(a.s))[0];
  return best ? { id: best.id, title: titleOf(inst, best.id)!, said: standSaid(inst, best.s) } : null;
}

/** The open chords ring and four of their changes run at 30 a minute: a player who starts beyond the easy songs. */
function handsReady(inst: Instrument): boolean {
  if (inst === 'voice') return false;
  const piano = inst === 'piano';
  const ids = piano ? KEY_CHORDS : OPEN_CHORDS;
  if (ids.some((c) => store.skills.level(chordKey(c, piano)) < 1)) return false;
  return ids.flatMap((a) => ids.filter((b) => b !== a && store.skills.level(pairKey(a, b, piano)) >= 3)).length >= CHANGES_UP;
}

/** The player's level, 1 (easy) to 4 (hard), in the levels the songs have. Exercises on the shelf do not count. */
export function playerLevel(inst: Instrument, shelf = shelfOf(inst)): number {
  // a song played in its basic version and then as written is one song, at the harder of the two levels
  const levels = new Map<string, number>();
  const count = (x: { id: string; of?: string }, l: number): void => {
    if (shelf.has(x.id)) levels.set(x.of ?? x.id, Math.max(l, levels.get(x.of ?? x.id) ?? 0));
  };
  if (inst === 'voice') for (const s of songsToSing()) count({ id: s.id }, voiceProfile(s).level);
  else if (inst === 'piano') for (const p of piecesByDifficulty()) count(p, pieceProfile(p).level);
  else for (const s of songsByDifficulty()) if (!s.exercise) count(s, songProfile(s).level);
  const from = (l: number): number => [...levels.values()].filter((x) => x >= l).length;
  let level = handsReady(inst) ? 2 : 1;
  for (const l of [2, 3, 4]) if ((l < 4 && from(l - 1) >= SONGS_UP) || from(l) >= NEXT_UP) level = Math.max(level, l);
  return level;
}

/** What is new for the hand that strums or picks: a pattern with upstrokes, or picking, that no song on the shelf has. */
function newHand(s: Song, p: Profile, had: Set<string>): string {
  if (p.kind === 'picked') return had.has('picked') ? '' : L('picking, new for you', 'Zupfen, neu für dich');
  const slots = strumSlots(s) ?? '';
  const id = strumPatternOf(s);
  if (!slots.includes('U') || had.has(slots) || (id && store.skills.level(strumKey(id)) >= 1)) return '';
  const name = STRUM_PATTERNS().find((x) => x.id === id)?.name;
  // in German a pattern named by its strokes ("Ab, ab-auf") goes on in small letters, one named by a noun does not
  return name ? L(`new pattern: ${name.toLowerCase()}`, `neues Muster: ${/^(Ab|Auf)\b/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name}`) : L('a new pattern with upstrokes', 'ein neues Muster mit Aufschlägen');
}

/** Everything of an instrument that is not on the shelf yet, in its order of difficulty. */
function candidates(inst: Instrument, shelf: Set<string>, level: number): Cand[] {
  const starOf = (id: string): boolean => store.isFav(inst, id);
  // the song of the week is no other song
  const now = weekOf(inst)?.id;
  const open = (x: { id: string }): boolean => !shelf.has(x.id) && x.id !== now;
  const plain = { fresh: [], hand: '', taste: 0, asked: false };
  if (inst === 'voice')
    return songsToSing().filter(open).map((s, at) => ({ ...plain, id: s.id, title: s.title, by: s.by ?? '', taste: taste(s, true), level: voiceProfile(s).level, kind: LYRICS[s.id] ? 'words' : 'solfa', star: starOf(s.id), lines: s.phrases.length, at }));
  if (inst === 'piano')
    return piecesByDifficulty().filter((p) => !p.of && open(p)).map((x, at) => {
      const p = pieceProfile(x);
      return { ...plain, id: x.id, title: x.title, by: x.by ?? '', level: p.level, kind: p.kind, fresh: p.chords.length ? readiness(p).fresh : [], taste: taste(x, p.kind === 'melody'), star: starOf(x.id), lines: x.phrases.length, at };
    });
  const songs = songsByDifficulty();
  const had = new Set(songs.filter((s) => shelf.has(s.id)).map((s) => (songProfile(s).kind === 'picked' ? 'picked' : (strumSlots(s) ?? ''))));
  return songs.filter((s) => !s.of && open(s)).map((s, at) => {
    const look = (x: Song): Pick<Cand, 'id' | 'title' | 'level' | 'kind' | 'fresh' | 'hand'> => {
      const p = songProfile(x);
      return { id: x.id, title: x.title, level: p.level, kind: p.kind, fresh: p.chords.length ? readiness(p).fresh : [], hand: newHand(x, p, had) };
    };
    let seen = look(s);
    // a starred song to pick comes strummed first (its basic version) while it is two levels up, or asks for new
    // chords and a new hand at once
    if (starOf(s.id) && (seen.level > level + 1 || (seen.hand && seen.fresh.length))) {
      const basic = basicVersion(s);
      if (basic && open(basic)) seen = look(basic);
    }
    return { ...seen, by: s.by ?? '', taste: taste(s, seen.kind === 'melody'), star: starOf(s.id), asked: !!s.exercise || s.id.endsWith('-power'), lines: songLines(s).length, at };
  });
}

/** Two songs that would look like one choice: the same song as chords and as a tune, or the same name behind both. */
const alike = (a: Cand, b: Cand): boolean => {
  const name = (t: string): string => t.replace(/\s*[(·].*$/, '').toLowerCase();
  return name(a.title) === name(b.title) || (!!a.by && a.by === b.by && !isFolk(a.by));
};

/**
 * One song out of those that qualify, best first by its key (smaller is better), then by difficulty. Those that
 * would do equally well, and at least `turns` of them, take turns with `n`.
 */
function take(list: Cand[], key: (c: Cand) => number[], n: number, turns = TURNS): Cand | undefined {
  const cmp = (a: number[], b: number[]): number => a.map((x, i) => x - b[i]).find((d) => d !== 0) ?? 0;
  const order = list.map((c) => ({ c, k: key(c) })).sort((a, b) => cmp(a.k, b.k) || a.c.at - b.c.at);
  if (!order.length) return undefined;
  const best = Math.max(order.filter((x) => cmp(x.k, order[0].k) === 0).length, Math.min(turns, order.length));
  return order[n % best].c;
}

/**
 * The songs to choose from, at most `count`: what fits (Space takes it), what stretches, what the player starred
 * or else one of another kind. `shown`: the ones to leave out, for "Three others". The answer stays the same until
 * the shelf, the songs begun, the stars or the chords change, so a page shown again shows the same three.
 */
export function songChoices(inst: Instrument, count = 3, shown: string[] = [], now = Date.now()): Choice[] {
  const shelf = shelfOf(inst);
  const level = playerLevel(inst, shelf);
  const begun = begunSongs(inst, shelf);
  const n = shelf.size + begun.length + (store.progress[againKey(inst)] ?? 0);
  const season = inSeason(now);
  /** starred, or begun already: it stays whatever the season is, and nothing takes its place */
  const theirOwn = (c: Cand): boolean => c.star || begun.includes(c.id);
  const all = candidates(inst, shelf, level).filter((c) => !shown.includes(c.id) && (season || !isWinter(c.id) || theirOwn(c)));
  const unasked = all.filter((c) => !c.asked);
  const grown = unasked.filter((c) => c.taste < 3);
  const free = grown.length ? grown : unasked;
  const picks: { c: Cand; role: Role }[] = [];
  const put = (c: Cand | undefined, role: Role, at = picks.length): void => void (c && picks.splice(at, 0, { c, role }));
  /** those not chosen yet; look-alikes of the chosen only when nothing else is left */
  const rest = (from: Cand[]): Cand[] => {
    const left = from.filter((c) => !picks.some((p) => p.c === c));
    const apart = left.filter((c) => !picks.some((p) => alike(p.c, c)));
    return apart.length ? apart : left;
  };
  // on the guitar the session is about chords: tunes come as another kind, or by a star
  const chordal = (c: Cand): boolean => inst !== 'guitar' || c.kind !== 'melody';
  const main = free.filter((c) => !c.star && chordal(c));
  const fits = (c: Cand): boolean => c.fresh.length === 0 && c.level <= level && !c.hand;
  const steps = (c: Cand): number => newIn(c, level);
  /** those that ask for the fewest new things, long and very short ones aside: the first card says "easiest", so only they take turns there */
  const least = (list: Cand[]): Cand[] => {
    const handy = list.some((c) => !odd(c)) ? list.filter((c) => !odd(c)) : list;
    const min = Math.min(...handy.map(steps));
    return handy.filter((c) => steps(c) === min);
  };

  // 1. what fits, a starred one first, then the nearest to the player's level; while nothing fits, what asks for
  // least, a new pattern before a new chord
  const starred = all.filter((c) => c.star && chordal(c) && fits(c));
  if (starred.length) put(take(starred, () => [], n), 'fits');
  else if (main.some(fits)) put(take(main.filter(fits), (c) => [level - c.level, c.taste, odd(c)], n), 'fits');
  else put(take(least(main), (c) => [c.fresh.length, c.taste], n), 'begin');

  // 3. theirs: a starred one that is left, within two steps before further off (worked out before the stretch,
  // which must not look like it)
  const theirs = take(rest(all.filter((c) => c.star)), (c) => [+(steps(c) > 2)], n);
  put(theirs, 'star');

  // 2. one step on: the fewest new things, at the player's level rather than below it, so that what is offered
  // grows with the shelf. While nothing fits it asks for no more than the first one, as a rule, and is then no
  // stretch; beside "easiest" a long one waits like there
  const easy = picks[0]?.role === 'begin';
  const next = take(rest(main.filter((c) => !fits(c))), (c) => [easy ? odd(c) : 0, steps(c), Math.max(0, level - c.level), c.taste, odd(c)], n);
  if (next) put(next, easy && steps(next) <= steps(picks[0].c) ? 'begin' : 'stretch', Math.min(1, picks.length));

  if (!theirs) {
    const kinds = picks.map((p) => p.c.kind);
    put(take(rest(free.filter((c) => !c.star)), (c) => [+(c.level > level + 1), +kinds.includes(c.kind), Math.max(0, steps(c) - 1), c.taste, +(c.level < level - 1), odd(c)], n, TURNS_OTHER), 'other');
  }
  // near the end of the book a role can stay empty: filled with what is left, easiest first
  while (picks.length < count && picks.length < unasked.length) {
    const more = rest(free).concat(unasked).find((c) => !picks.some((p) => p.c === c));
    if (!more) break;
    put(more, 'other');
  }
  // In the season one of them is a winter song of the player's level (the next level while there is none left of it).
  // It comes in for the last one that is not the player's own wish, and by the same reason if there is such a song.
  if (season && !picks.some((p) => isWinter(p.c.id) && p.c.level <= level)) {
    const winter = unasked.filter((c) => isWinter(c.id) && !picks.some((p) => p.c === c));
    const near = [level, level + 1].map((l) => winter.filter((c) => c.level <= l)).find((x) => x.length) ?? [];
    const pool = near.some((c) => c.taste < 3) ? near.filter((c) => c.taste < 3) : near;
    // "easiest from here" is said only of one that asks for no more than the song it comes in for
    const may: Record<Role, (c: Cand) => boolean> = { fits: (c) => chordal(c) && fits(c), begin: (c) => chordal(c) && steps(c) <= steps(picks[0].c), stretch: (c) => chordal(c) && !fits(c) && steps(c) <= 2, star: () => false, other: () => true };
    const places = picks.map((_, i) => i).filter((i) => i < 3 && !theirOwn(picks[i].c)).reverse();
    /** the winter song for a place, best first as the choice does it: few new things, another kind than the rest, near the level */
    const comes = (i: number, list: Cand[]): Cand | undefined => {
      const others = picks.filter((_, k) => k !== i).map((p) => p.c);
      const apart = list.filter((c) => !others.some((o) => alike(o, c)));
      return take(apart.length ? apart : list, (c) => [Math.max(0, steps(c) - 1), +others.some((o) => o.kind === c.kind), Math.max(0, level - c.level), c.taste, odd(c)], n);
    };
    const at = places.find((i) => pool.some(may[picks[i].role])) ?? places[0];
    if (at !== undefined && pool.length) {
      const same = pool.filter(may[picks[at].role]);
      picks[at] = { c: comes(at, same.length ? same : pool)!, role: same.length ? picks[at].role : 'other' };
    }
  }
  // The app's own proposal grows too. Once a level is open but nothing of it fits (each of its songs brings a new
  // pattern or chord), every second song is the one a step further: it stands first, where Space takes it.
  // Whoever just goes along would otherwise be given easy songs for ever.
  const up = picks.findIndex((x) => x.role === 'stretch');
  if (up > 0 && picks[0].role === 'fits' && !picks[0].c.star && picks[0].c.level < level && shelf.size % 2 === 1) picks.unshift(...picks.splice(up, 1));
  return picks.slice(0, count).map(({ c, role }) => ({ id: c.id, title: c.title, by: c.by, role, why: why(c, level, inst), star: c.star, winter: isWinter(c.id) }));
}

/**
 * The winter shelf over the list of songs: a few winter songs that lie near this player now, the ones they starred or
 * began first. German ones and English ones, and a tune beside songs of chords; then those that bring the fewest new
 * things. The best few take turns by the day.
 */
export function winterSongs(inst: Instrument, count = 3, now = Date.now()): Choice[] {
  const shelf = shelfOf(inst);
  const level = playerLevel(inst, shelf);
  const begun = begunSongs(inst, shelf);
  const all = candidates(inst, shelf, level).filter((c) => isWinter(c.id) && !c.asked);
  const picks: Cand[] = [];
  while (picks.length < Math.min(count, all.length)) {
    const left = all.filter((c) => !picks.includes(c));
    const apart = left.filter((c) => !picks.some((p) => alike(p, c)));
    const german = (c: Cand): boolean => isGerman(c.id);
    const like = (is: (p: Cand, c: Cand) => boolean, c: Cand): number => picks.filter((p) => is(p, c)).length;
    // to sing, a song with words is not one of several kinds but the better one
    const kind = (c: Cand): number => (inst === 'voice' ? +(c.kind !== 'words') : like((p) => p.kind === c.kind, c));
    const theirs = (c: Cand): boolean => c.star || begun.includes(c.id);
    const from = apart.length ? apart : left;
    picks.push(take(from, (c) => [+!theirs(c), +(c.taste === 3), +(c.level > level + 1), like((p) => german(p) === german(c), c), kind(c), newIn(c, level), Math.max(0, level - c.level), odd(c)], dayOf(now), from.some(theirs) ? 1 : 3)!);
  }
  return picks.map((c) => ({ id: c.id, title: c.title, by: c.by, role: c.star ? 'star' : 'other', why: why(c, level, inst), star: c.star, winter: true }));
}

/** What a choice is offered for, in two or three words. `i`: its place among them, 0 for the first. */
export function roleSaid(c: Choice, i: number): string {
  const said: Record<Role, string> = {
    fits: L('Comfortable', 'Liegt dir'),
    begin: i ? L('Just as easy', 'Genauso leicht') : L('Easiest from here', 'Am leichtesten'),
    stretch: L('One step further', 'Ein Schritt weiter'),
    star: L('Your star', 'Dein Stern'),
    other: L('Something else', 'Mal was anderes'),
  };
  return said[c.role] + (c.star && c.role !== 'star' ? L(' · your star', ' · dein Stern') : '') + (c.winter ? L(' · winter song', ' · Winterlied') : '');
}

/** What a song asks of this player, in a line. */
function why(c: Cand, level: number, inst: Instrument): string {
  const kind: Record<string, string> = {
    strummed: L('chords to strum', 'Akkorde zum Anschlagen'),
    picked: L('picking', 'Zupfen'),
    melody: L('a tune', 'eine Melodie'),
    chords: L('chords', 'Akkorde'),
    broken: L('broken chords', 'gebrochene Akkorde'),
    words: L('with words', 'mit Text'),
    solfa: L('in solfège', 'in Solmisation'),
  };
  const up = c.level - level;
  const grade = LEVELS[c.level] + (up === 1 ? L(', one level up', ', eine Stufe höher') : up > 1 ? L(`, ${up} levels up`, `, ${up} Stufen höher`) : '');
  const name = (x: string): string => (inst === 'piano' ? chordName(x, true) : shapeOf(x).name);
  const f = c.fresh;
  const chords = c.kind === 'melody' || inst === 'voice' ? '' : !f.length ? L('all its chords ring', 'alle Akkorde klingen schon') : f.length > 2 ? L(`${f.length} new chords`, `${f.length} neue Akkorde`) : L(`new: ${f.map(name).join(', ')}`, `neu: ${f.map(name).join(', ')}`);
  const long = c.lines > MANY_LINES ? (inst === 'guitar' ? L(`long: ${c.lines} lines`, `lang: ${c.lines} Zeilen`) : L(`long: ${c.lines} phrases`, `lang: ${c.lines} Phrasen`)) : '';
  const stand = standOf(inst, c.id);
  const begun = stand ? L(`Begun, ${standSaid(inst, stand)}`, `Angefangen, ${standSaid(inst, stand)}`) : '';
  return [begun, grade, c.hand || kind[c.kind], chords, long].filter(Boolean).join(' · ');
}
