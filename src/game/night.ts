/**
 * "Tonight's night": one run a day at the lighthouse, the same all day. Its one rule, the place in the song it
 * begins at and the chords the mixed night brings in come from the date, and its order of pieces is the song's: so a
 * retry meets the same tide, and the next day brings another. Nothing in it hangs on a level, which may move during
 * the day; only a chord that rings for the first time joins that same evening. About four minutes:
 * three waves on the groove and a short Mute. Only the player's own nights are compared: the best of today,
 * and a few lines of the nights before. No streak to lose: a missed day costs nothing.
 *
 * No drawing, audio or storage in here: the log is read from and written to the progress numbers it is given.
 */
import { L } from '../core/i18n';
import type { RuleId } from './groove';

export const NIGHT_WAVES = 3;
export const NIGHT_BARS = 16;

export interface NightRule {
  id: RuleId;
  name: string;
  text: string;
}

// fair rules only: each changes the night, none hides a chord or asks for more than the player has
export const NIGHT_RULES: NightRule[] = [
  { id: 'calm', get name() { return L('Calm sea', 'Ruhige See'); }, get text() { return L('The pieces drift at half speed.', 'Die Teile treiben halb so schnell.'); } },
  { id: 'mixed', get name() { return L('Mixed waters', 'Wechselbad'); }, get text() { return L('Every second piece wears a chord from outside the song.', 'Jedes zweite Teil trägt einen Akkord von außerhalb des Songs.'); } },
  { id: 'pairs', get name() { return L('Two beams', 'Zwei Strahlen'); }, get text() { return L('The pieces come in pairs.', 'Die Teile kommen paarweise.'); } },
  { id: 'spring', get name() { return L('Spring tide', 'Springflut'); }, get text() { return L('Faster pieces, and a fourth light in the lamp.', 'Schnellere Teile, und ein viertes Licht in der Lampe.'); } },
  { id: 'full', get name() { return L('Full band', 'Volle Kapelle'); }, get text() { return L('The whole band from your first chord; a miss costs two layers.', 'Die ganze Band ab deinem ersten Akkord; ein Fehler kostet zwei Schichten.'); } },
];

/** A whole number from a day that looks random and is the same every time. */
export function nightSeed(day: number): number {
  let t = Math.imul(day | 0, 2654435761) ^ 0x5bd1e995;
  t = Math.imul(t ^ (t >>> 15), 2246822507);
  t = Math.imul(t ^ (t >>> 13), 3266489909);
  return (t ^ (t >>> 16)) >>> 0;
}

/** Random-looking numbers from a seed, the same for the same seed (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The first night (23 December 2026) whose rule comes from the rounds below; the nights before keep the rule they had. */
const ROUNDS_FROM = 20810;

/**
 * Which rule the date alone gives a night, as a place in NIGHT_RULES: the rules go round, each once in as many nights
 * as there are rules, every round in an order of its own, and never the same two nights running.
 */
function drawn(day: number): number {
  const n = NIGHT_RULES.length;
  if (day < ROUNDS_FROM) {
    const raw = (d: number): number => nightSeed(d) % n;
    return raw(day) === raw(day - 1) ? (raw(day) + 1) % n : raw(day);
  }
  const dealt = (round: number): number[] => {
    const rng = seeded(nightSeed(-1 - round));
    const order = NIGHT_RULES.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  };
  const round = Math.floor((day - ROUNDS_FROM) / n);
  const order = dealt(round);
  // a round does not begin with the rule the one before ended with (its last place is never touched by this)
  const before = round ? dealt(round - 1)[n - 1] : drawn(ROUNDS_FROM - 1);
  if (order[0] === before) [order[0], order[1]] = [order[1], order[0]];
  return order[(day - ROUNDS_FROM) % n];
}

/**
 * The rule of a night: the date's, or, where that one cannot be played (the mixed night needs chords from outside the
 * song), another that is neither yesterday's nor tomorrow's. So no two nights running are alike, whatever the hand
 * learns between them.
 */
export function nightRule(day: number, playable: (id: RuleId) => boolean = () => true): NightRule {
  const own = NIGHT_RULES[drawn(day)];
  if (playable(own.id)) return own;
  const can = NIGHT_RULES.filter((r) => playable(r.id));
  const beside = [NIGHT_RULES[drawn(day - 1)], NIGHT_RULES[drawn(day + 1)]];
  const other = can.filter((r) => !beside.includes(r));
  const from = other.length ? other : can.length ? can : [own];
  return from[nightSeed(day) % from.length];
}

/** What a night takes from a list that goes round day by day (the beginnings of a song, the pairs a hand knows). */
export const nightPick = <T>(day: number, from: T[]): T => from[((day % from.length) + from.length) % from.length];

/** The date of a night as the language writes it: November 20, 20. November. Days are local days. */
export function nightDate(day: number, lang: 'en' | 'de'): string {
  const d = new Date(day * 86400000);
  return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** What is kept of a night: its rule, the best score, how many tries, how far the band came (0 to 3) and whether the light held. */
export interface NightEntry {
  day: number;
  best: number;
  tries: number;
  level: number;
  held: boolean;
  /** the rule it was played under; not known of the first nights, where it is the date's */
  rule?: RuleId;
}

const KEY = (day: number, what: 'best' | 'tries' | 'level' | 'held' | 'rule'): string => `night:${day}:${what}`;
/** How many nights the log keeps. */
const KEEP = 30;

/** A night was played: its try is counted, and its best kept. Older nights than the log keeps are let go. */
export function noteNight(progress: Record<string, number>, day: number, r: { score: number; level: number; held: boolean; rule?: RuleId }): { best: boolean } {
  const best = r.score > (progress[KEY(day, 'best')] ?? -1);
  progress[KEY(day, 'tries')] = (progress[KEY(day, 'tries')] ?? 0) + 1;
  if (best) progress[KEY(day, 'best')] = r.score;
  progress[KEY(day, 'level')] = Math.max(progress[KEY(day, 'level')] ?? 0, r.level);
  if (r.held) progress[KEY(day, 'held')] = 1;
  // by its place in the list of rules: the progress keeps numbers
  if (r.rule) progress[KEY(day, 'rule')] = NIGHT_RULES.findIndex((x) => x.id === r.rule);
  for (const k of Object.keys(progress)) {
    const m = /^night:(\d+):/.exec(k);
    if (m && Number(m[1]) <= day - KEEP) delete progress[k];
  }
  return { best };
}

/** The nights played, newest first: today's included if it was played. */
export function nightLog(progress: Record<string, number>, upTo: number, n = 7): NightEntry[] {
  const days = new Set<number>();
  for (const k of Object.keys(progress)) {
    const m = /^night:(\d+):tries$/.exec(k);
    if (m && Number(m[1]) <= upTo) days.add(Number(m[1]));
  }
  return [...days]
    .sort((a, b) => b - a)
    .slice(0, n)
    .map((day) => ({ day, best: progress[KEY(day, 'best')] ?? 0, tries: progress[KEY(day, 'tries')] ?? 0, level: progress[KEY(day, 'level')] ?? 0, held: progress[KEY(day, 'held')] === 1, rule: NIGHT_RULES[progress[KEY(day, 'rule')]]?.id }));
}
