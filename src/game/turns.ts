/**
 * What takes turns from day to day in the guitar's session: the game at its end (the encore), the kind of
 * exercise in its middle (the focus) and the song the hands warm up on. Three small logs say what was had on
 * which day; from them alone follows what comes today, so that Today and the session always agree, and a
 * session taken up again in the evening has the same steps as in the morning.
 *
 * Why turns and not chance: chance repeats itself, and a day that ends as yesterday ended is the first thing a
 * player notices. Why by days that were played and not by the date: whoever plays every second day would meet
 * the same game every time.
 *
 * The logs are numbers in the store's progress, as the nights are (src/game/night.ts): `encore:<day>` and
 * `focus:<day>`, kept a month, and `warmed:guitar:<song>`, the time a song was last warmed up with. A log is no
 * measurement: no level is read from it or given for it.
 */
import { dayOf } from '../core/days';
import { nightLog } from './night';

type Progress = Record<string, number>;

/** The games of the encore. A log keeps their place in this list: a new one goes at its end. */
export const ENCORES = ['night', 'free', 'dares'] as const;
export type EncoreId = (typeof ENCORES)[number];
/** An encore, and which one of its kind: for Freestyle the spot, for Dares the part of the week's song (from 0), or from SHELF on a song of the shelf by its place there. */
export interface EncoreTurn {
  id: EncoreId;
  at: number;
}
/** Where the places of the shelf begin in an encore's `at`: no song has that many parts. */
export const SHELF = 100;

/** The kinds of focus. A log keeps their place in this list: a new one goes at its end. */
export const FOCUS_KINDS = ['chord', 'strum', 'grow', 'change', 'ear'] as const;
export type FocusKind = (typeof FOCUS_KINDS)[number];
/** On how many days running a kind may be the focus while another useful one is waiting. */
const RUN: Record<FocusKind, number> = { chord: 2, strum: 2, grow: 1, change: 2, ear: 2 };

/** How many days a log goes back. */
const KEEP = 30;

/** The entries of a log before a day, newest first. */
function logBefore(p: Progress, what: 'encore' | 'focus', day: number): { day: number; code: number }[] {
  const out: { day: number; code: number }[] = [];
  for (const [k, code] of Object.entries(p)) {
    const m = /^(encore|focus):(\d+)$/.exec(k);
    if (m && m[1] === what && Number(m[2]) < day) out.push({ day: Number(m[2]), code });
  }
  return out.sort((a, b) => b.day - a.day);
}

function write(p: Progress, what: 'encore' | 'focus', day: number, code: number): void {
  p[`${what}:${day}`] = code;
  for (const k of Object.keys(p)) {
    const m = /^(encore|focus):(\d+)$/.exec(k);
    if (m && m[1] === what && Number(m[2]) <= day - KEEP) delete p[k];
  }
}

// ───────────────────────── the encore

const codeOf = (t: EncoreTurn): number => 10 * t.at + ENCORES.indexOf(t.id) + 1;
const turnOf = (code: number | undefined): EncoreTurn | null => {
  const id = code ? ENCORES[(code % 10) - 1] : undefined;
  return id ? { id, at: Math.floor(code! / 10) } : null;
};

/** What the encore can be today: how many spots Freestyle has, and what Dares can be played on. */
export interface EncoreCan {
  spots: number;
  /** the parts of this week's song that sit in time */
  parts: number[];
  /** the whole song is played tonight: Dares on top of it would be the same song three times */
  whole: boolean;
  /** the songs of the shelf that hold, by their places on it, the one to prefer first */
  shelf: number[];
}

/** The encores that can be played today, in the order of the list. Dares needs something that sits in time. */
const open = (can: EncoreCan): EncoreId[] => ENCORES.filter((id) => id !== 'dares' || (can.parts.length > 0 && !can.whole) || can.shelf.length > 0);

/**
 * An encore as it would be played today: Freestyle at the first spot the first two times, then at the other one
 * than last time; Dares on the part that came into time last, without one on the song of the shelf that had its
 * Dares longest ago.
 */
function turn(p: Progress, day: number, id: EncoreId, can: EncoreCan): EncoreTurn {
  if (id === 'night') return { id, at: 0 };
  const had = logBefore(p, 'encore', day).flatMap((e) => {
    const t = turnOf(e.code);
    return t?.id === id ? [{ day: e.day, at: t.at }] : [];
  });
  if (id === 'free') return { id, at: had.length < 2 ? 0 : (had[0].at + 1) % can.spots };
  if (can.parts.length && !can.whole) return { id, at: can.parts[can.parts.length - 1] };
  const last = (place: number): number => had.find((t) => t.at === SHELF + place)?.day ?? -1;
  return { id, at: SHELF + can.shelf.reduce((a, b) => (last(b) < last(a) ? b : a)) };
}

/** The encore written down for a day, when it can still be played. */
export function notedEncore(p: Progress, day: number, can: EncoreCan): EncoreTurn | null {
  const t = turnOf(p[`encore:${day}`]);
  if (!t) return null;
  if (t.id === 'dares') {
    if (t.at >= SHELF ? can.shelf.includes(t.at - SHELF) : can.parts.includes(t.at)) return t;
    // another song since: the part written down is one of the other song's
    return open(can).includes('dares') ? turn(p, day, 'dares', can) : null;
  }
  if (t.id === 'free' && t.at >= can.spots) return { id: 'free', at: 0 };
  return t;
}

/**
 * Today's encore: the one written down for today, else the one had longest ago, those never had first. A night
 * played from the Games page counts as had too: otherwise the day after an update, or after an evening of
 * nights, would bring another one.
 */
export function pickEncore(p: Progress, day: number, can: EncoreCan): EncoreTurn {
  const noted = notedEncore(p, day, can);
  if (noted) return noted;
  const log = logBefore(p, 'encore', day).map((e) => ({ day: e.day, id: turnOf(e.code)?.id }));
  const last = (id: EncoreId): number => Math.max(log.find((e) => e.id === id)?.day ?? -1, id === 'night' ? (nightLog(p, day - 1, 1)[0]?.day ?? -1) : -1);
  const id = open(can).reduce((a, b) => (last(b) < last(a) ? b : a));
  return turn(p, day, id, can);
}

/** The encore the player can have instead of today's: the next one in the list. Null when there is no other. */
export function otherEncore(p: Progress, day: number, can: EncoreCan): EncoreTurn | null {
  const ids = open(can);
  const now = ids.indexOf(pickEncore(p, day, can).id);
  return ids.length > 1 ? turn(p, day, ids[(now + 1) % ids.length], can) : null;
}

/** From now on this is today's encore. */
export const noteEncore = (p: Progress, day: number, t: EncoreTurn): void => write(p, 'encore', day, codeOf(t));

// ───────────────────────── the focus

/**
 * The kind of focus for today, from those that are useful today, the most pressing first: that one, unless it
 * has been the focus on as many days running as it may. Then, of the others, the one had longest ago.
 */
export function pickFocus(p: Progress, day: number, useful: FocusKind[]): FocusKind {
  const kindOf = (code: number | undefined): FocusKind | undefined => FOCUS_KINDS[(code ?? 0) - 1];
  const today = kindOf(p[`focus:${day}`]);
  if (today && useful.includes(today)) return today;
  const first = useful[0];
  const log = logBefore(p, 'focus', day).map((e) => ({ day: e.day, kind: kindOf(e.code) }));
  let run = 0;
  while (run < log.length && log[run].kind === first) run++;
  const others = useful.filter((k) => k !== first);
  if (run < RUN[first] || !others.length) return first;
  const last = (k: FocusKind): number => log.find((e) => e.kind === k)?.day ?? -1;
  return others.reduce((a, b) => (last(b) < last(a) ? b : a));
}

/** The kind of focus a day had, if any. */
export const focusOn = (p: Progress, day: number): FocusKind | undefined => FOCUS_KINDS[(p[`focus:${day}`] ?? 0) - 1];

export const noteFocus = (p: Progress, day: number, kind: FocusKind): void => write(p, 'focus', day, FOCUS_KINDS.indexOf(kind) + 1);

// ───────────────────────── the warm-up

const WARMED = 'warmed:guitar:';

/** The song today's session warmed up with, if it has. */
export function warmedOn(p: Progress, day: number): string | null {
  const hit = Object.entries(p)
    .filter(([k, t]) => k.startsWith(WARMED) && dayOf(t) === day)
    .sort((a, b) => b[1] - a[1])[0];
  return hit ? hit[0].slice(WARMED.length) : null;
}

/** The songs warmed up with on the days before, each once, the latest first. */
export const warmedBefore = (p: Progress, day: number): string[] =>
  Object.entries(p)
    .filter(([k, t]) => k.startsWith(WARMED) && dayOf(t) < day)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k.slice(WARMED.length));

/** Of some songs the one played longest ago, warm-ups counted: `last` is when it was last played otherwise. */
export function longestAgo<T extends { id: string; last: number }>(p: Progress, songs: T[]): T {
  const at = (s: T): number => Math.max(s.last, p[WARMED + s.id] ?? 0);
  return songs.reduce((a, b) => (at(b) < at(a) ? b : a));
}

/**
 * The song to warm up on. `own`: what the player can play, the one played longest ago first, each resting for two
 * evenings. When all of them rest because there are so few, `book` helps out: songs nobody has practised here, whose
 * chords all ring. `spare` is what is left when there is neither. Never the song of the evening before while there is
 * another one, and the same all day.
 */
export function pickWarm<T extends { id: string; last: number }>(p: Progress, day: number, own: T[], book: T[], spare: T): T {
  const all = [own, book, [spare]];
  const today = all.flat().find((s) => s.id === warmedOn(p, day));
  if (today) return today;
  const before = warmedBefore(p, day);
  const rested = own.filter((s) => !before.slice(0, 2).includes(s.id));
  if (rested.length) return longestAgo(p, rested);
  const other = [book, own, [spare]].map((songs) => songs.filter((s) => s.id !== before[0])).find((songs) => songs.length);
  return longestAgo(p, other ?? all.find((songs) => songs.length)!);
}

export const noteWarmed = (p: Progress, id: string, now: number): void => void (p[WARMED + id] = now);
