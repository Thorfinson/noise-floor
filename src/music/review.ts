/**
 * What has been learned is kept by playing it again, spaced out: a song played whole at full speed comes back
 * after 3 days, then 10, 30, 90 and 180, each time cold, two lines at full speed with no run-up. A visit that
 * goes well pushes the next one further out; one that falls apart brings the song back the next day, with
 * the click. Practice skills decay: within half a year half of the accuracy of a skill that is not played
 * is gone (Tatel et al. 2025), and spacing the practice over days is what keeps it.
 *
 * On the guitar a visit that held also lets the song grow (music/forms.ts): its next form opens.
 *
 * From the same records comes the repertoire: what the player can play, since when, how fast, and how it
 * went the last time it was played cold.
 */
import { dayOf, dayStart } from '../core/days';
import { L } from '../core/i18n';
import { store, type Instrument, type Review } from '../core/store';
import { allPieces, allSongs, barKey, baseId, findPiece, findSong, phraseKey, songLines } from './content';
import { formNews, openNext } from './forms';
import { markWhole, playedWhole } from './lines';
import { madeTitle } from './duet';
import { findSongToSing, sungPhraseKey, voiceBook } from './voicebook';

/** Days to the next visit after so many visits passed in a row. */
export const REVIEW_DAYS = [3, 10, 30, 90, 180];

/** Under what a song's visits are kept; a song in its next strumming pattern has those of the song. */
export const reviewKey = (inst: Instrument, id: string): string => `${inst}:${baseId(id)}`;

/**
 * A visit falls due on a day, not at an hour: so many local days after a moment, from the start of that day.
 * Failed at eight in the evening, a song is back the next morning, when the plan of the day is made.
 */
export const dueAfter = (t: number, days: number): number => dayStart(dayOf(t) + days);

/** Is a visit due on the day of now? Compared by local days (a due time of an older version has an hour of the day). */
const isDue = (r: Review, now: number): boolean => dayOf(r.due) <= dayOf(now);

/** The skills a song is measured with: its bars, phrases or sung phrases. */
export function songSkills(inst: Instrument, id: string): string[] {
  if (inst === 'voice') {
    const s = findSongToSing(id);
    return s.phrases.map((_, i) => sungPhraseKey(s, i));
  }
  if (inst === 'piano') {
    const p = findPiece(id);
    return [...new Set(p.phrases.map((_, i) => phraseKey(p, i)))];
  }
  const s = findSong(id);
  return [...new Set(s.bars.map((_, i) => barKey(s, i)))];
}

/** How many lines (or phrases) a visit can start at. */
export function lineCount(inst: Instrument, id: string): number {
  if (inst === 'voice') return findSongToSing(id).phrases.length;
  if (inst === 'piano') return findPiece(id).phrases.length;
  return songLines(findSong(id)).length;
}

/** Every song, piece or song to sing of an instrument, by id and title. */
export function everything(inst: Instrument): { id: string; title: string }[] {
  if (inst === 'voice') return voiceBook();
  if (inst === 'piano') return allPieces();
  return allSongs();
}

/** The title of a song by its id, a melody made from its chart (music/duet.ts) included, which stands in no list; null when there is no such song. */
export const titleOf = (inst: Instrument, id: string): string | null => everything(inst).find((x) => x.id === id)?.title ?? madeTitle(inst, id);
const exists = (inst: Instrument, id: string): boolean => titleOf(inst, id) !== null;
/** The titles of an instrument's songs, looked up by id. */
const titles = (inst: Instrument): ((id: string) => string | null) => {
  const all = new Map(everything(inst).map((x) => [x.id, x.title]));
  return (id) => all.get(id) ?? madeTitle(inst, id);
};

/** The last time any part of a song was measured clean. */
export function lastPlayed(inst: Instrument, id: string): number {
  return Math.max(0, ...songSkills(inst, id).map((k) => store.skills.get(k)?.last ?? 0));
}

/** A song whose whole run held goes on the shelf, and on the list of songs that come back; once. True when it is new there. */
export function shelve(inst: Instrument, played: string, now = Date.now()): boolean {
  const id = baseId(played);
  const key = reviewKey(inst, id);
  if (!exists(inst, id)) return false;
  markWhole(inst, id, lineCount(inst, id), now);
  if (store.reviews[key]) return false;
  store.reviews[key] = { since: now, step: 0, due: dueAfter(now, REVIEW_DAYS[0]), at: 0 };
  return true;
}

/** Is the next visit the whole song? It is on the shelf from before the shelf asked for that, and was never played whole. */
export const visitWhole = (inst: Instrument, id: string): boolean => !!store.reviews[reviewKey(inst, id)] && !store.reviews[reviewKey(inst, id)].relearn && !playedWhole(inst, id);

/** The songs due today: first those that slipped last time, then the longest waiting. */
export function dueReviews(inst: Instrument, now = Date.now()): { id: string; title: string; review: Review }[] {
  const prefix = inst + ':';
  const named = titles(inst);
  return Object.entries(store.reviews)
    .filter(([k, r]) => k.startsWith(prefix) && isDue(r, now) && named(k.slice(prefix.length)) !== null)
    .map(([k, review]) => ({ id: k.slice(prefix.length), title: named(k.slice(prefix.length))!, review }))
    .sort((a, b) => Number(!!b.review.relearn) - Number(!!a.review.relearn) || a.review.due - b.review.due);
}

/** The lines a visit plays: two, starting where the last visit stopped, so that the visits go round the song. */
export function reviewLines(inst: Instrument, id: string): number[] {
  const r = store.reviews[reviewKey(inst, id)];
  const n = lineCount(inst, id);
  const at = Math.min(n - 1, r?.at ?? 0);
  return n > 1 ? [at, (at + 1) % n].filter((v, i, a) => a.indexOf(v) === i) : [0];
}

/** The speed the first go at a whole song is played at that is on the shelf from before the shelf asked for one; if it holds, a second follows at full speed. */
export const FIRST_WHOLE = 85;

/**
 * A visit is over. It held: the gap to the next one grows. It did not: it is due again the next day, with the
 * click. A visit to a song that was never played whole (whole) asks for something new, so when it does not hold
 * nothing has slipped: the whole song comes again after the first gap. Returns what to tell the player.
 */
export function reviewed(inst: Instrument, id: string, clean: boolean, now = Date.now(), whole = false): string {
  const key = reviewKey(inst, id);
  const r = store.reviews[key] ?? { since: now, step: 0, due: now, at: 0 };
  const n = lineCount(inst, id);
  // the song grows only from what is settled: a visit from cold at full speed that held, of a song played whole
  const cold = clean && !r.relearn && playedWhole(inst, id) > 0;
  r.last = now;
  r.ok = clean;
  if (!whole) r.at = (r.at + 2) % Math.max(1, n);
  if (whole && !clean) r.due = dueAfter(now, REVIEW_DAYS[0]);
  else if (clean) {
    r.step = Math.min(REVIEW_DAYS.length - 1, r.step + (r.relearn ? 0 : 1));
    r.relearn = false;
    r.due = dueAfter(now, REVIEW_DAYS[r.step]);
  } else {
    r.step = 0;
    r.relearn = true;
    r.due = dueAfter(now, 1);
  }
  store.reviews[key] = r;
  const opens = cold && inst === 'guitar' ? openNext(r, id, now) : null;
  store.save();
  const days = dayOf(r.due) - dayOf(now);
  if (whole && !clean) return inst === 'piano' ? L(`The whole piece comes again in ${days} days.`, `Das ganze Stück kommt in ${days} Tagen wieder.`) : L(`The whole song comes again in ${days} days.`, `Der ganze Song kommt in ${days} Tagen wieder.`);
  if (clean) {
    const back = whole
      ? L(`All of it, from cold. It comes back in ${days} days.`, `Ganz durch, aus dem Stand. Es kommt in ${days} Tagen wieder.`)
      : L(`Still there, from cold. It comes back in ${days} days.`, `Sitzt noch, aus dem Stand. Es kommt in ${days} Tagen wieder.`);
    return opens ? `${back} ${formNews(findSong(baseId(id)), opens)}` : back;
  }
  return L('It has slipped a little: that is what the visits are for. Next time it comes back with the click.', 'Es ist ein wenig verrutscht: Genau dafür sind die Besuche da. Beim nächsten Mal kommt es mit Klick wieder.');
}

export type Freshness = 'fresh' | 'due' | 'slipped';

export interface RepertoireItem {
  id: string;
  title: string;
  since: number;
  last: number;
  /** the slowest part at its best, in % of full speed */
  best: number;
  /** the first try of the last day it was played, the slowest part, in % of full speed; 0 if not known */
  cold: number;
  due: number;
  freshness: Freshness;
  /** how many visits it has passed in a row */
  step: number;
  /** played from start to end at full speed; a song from before the shelf asked for that waits for its first whole run */
  whole: boolean;
}

/** What the player can play on an instrument: every song that has been played from start to end at full speed. */
export function repertoire(inst: Instrument, now = Date.now()): RepertoireItem[] {
  const prefix = inst + ':';
  const named = titles(inst);
  return Object.entries(store.reviews)
    .filter(([k]) => k.startsWith(prefix) && named(k.slice(prefix.length)) !== null)
    .map(([k, r]): RepertoireItem => {
      const id = k.slice(prefix.length);
      const recs = songSkills(inst, id).map((key) => store.skills.get(key));
      const best = Math.min(...recs.map((x) => (x && isFinite(x.best) ? x.best : 0)));
      const coldDay = Math.max(0, ...recs.map((x) => x?.cold?.[0] ?? 0));
      const colds = recs.map((x) => (x?.cold && x.cold[0] === coldDay ? x.cold[1] : null)).filter((v): v is number => v !== null);
      return {
        id,
        title: named(id)!,
        since: r.since,
        last: Math.max(r.last ?? 0, lastPlayed(inst, id)),
        best: Math.round(best),
        cold: colds.length ? Math.round(Math.min(...colds)) : 0,
        // the start of the day it is due on: an older save has an hour of the day in it
        due: dayStart(dayOf(r.due)),
        freshness: r.relearn ? 'slipped' : isDue(r, now) ? 'due' : 'fresh',
        step: r.step,
        whole: playedWhole(inst, id) > 0,
      };
    })
    .sort((a, b) => a.since - b.since);
}

/** The shelf in numbers, the same wherever it is counted: the songs played whole, and those that wait for their first whole run. */
export function shelfCount(inst: Instrument): { whole: number; waiting: number } {
  const items = repertoire(inst);
  const whole = items.filter((x) => x.whole).length;
  return { whole, waiting: items.length - whole };
}

/** The shelf in words: "5 songs you can play whole, 3 more waiting for their first whole run"; empty when there is nothing on it. */
export function shelfSaid(inst: Instrument): string {
  const { whole: n, waiting: m } = shelfCount(inst);
  const piano = inst === 'piano';
  const songs = (k: number): string => (piano ? L(k === 1 ? 'piece' : 'pieces', k === 1 ? 'Stück' : 'Stücke') : L(k === 1 ? 'song' : 'songs', k === 1 ? 'Song' : 'Songs'));
  const can = inst === 'voice' ? L('sing', 'singen') : L('play', 'spielen');
  const first = L('first whole run', 'ersten ganzen Durchgang');
  const wait = (more: boolean): string =>
    L(`${m} ${more ? 'more' : songs(m)} waiting for ${m === 1 ? 'its' : 'their'} ${first}`, `${m} ${more ? (m === 1 ? (piano ? 'weiteres' : 'weiterer') : 'weitere') : songs(m)} ${m === 1 ? 'wartet' : 'warten'} auf ${m === 1 ? 'seinen' : 'ihren'} ${first}`);
  if (!n) return m ? wait(false) : '';
  const have = L(`${n} ${songs(n)} you can ${can} whole`, `${n} ${songs(n)}, ${n === 1 ? (piano ? 'das' : 'den') : 'die'} du ganz ${can} kannst`);
  return m ? `${have}${L(', ', '; ')}${wait(true)}` : have;
}

/** "today", "tomorrow", "in 3 days", "3 days ago": a day relative to today. */
export function relDay(t: number, now = Date.now()): string {
  const d = dayOf(t) - dayOf(now);
  if (d === 0) return L('today', 'heute');
  if (d === 1) return L('tomorrow', 'morgen');
  if (d === -1) return L('yesterday', 'gestern');
  return d > 0 ? L(`in ${d} days`, `in ${d} Tagen`) : L(`${-d} days ago`, `vor ${-d} Tagen`);
}

/**
 * Does coming back keep the songs? The one measurement the app can make on its own player: of the songs in the
 * repertoire for a month or longer, those that came back twice or more against the others, by how much of
 * their best is left at the first try of a later day (the last cold try against the best). The research it
 * rests on found that skills lose half their accuracy in about six months without practice, and that spacing
 * helps; whether it does for this player, only their own songs can say. Below five songs a side, or before a
 * month, it says that it is too early.
 */
export interface StayResult {
  /** songs that came back at least twice, and the others: how many, and the share of their best that was left (0 to 1) */
  often: { n: number; kept: number };
  seldom: { n: number; kept: number };
  /** enough to say something: five songs a side, each a month in the repertoire, each with a cold try */
  enough: boolean;
}

export function whatStays(inst: Instrument, now = Date.now(), min = 5): StayResult {
  const month = 30 * 86400000;
  const items = repertoire(inst, now).filter((x) => now - x.since >= month && x.cold > 0 && x.best > 0);
  const side = (xs: RepertoireItem[]): { n: number; kept: number } => ({ n: xs.length, kept: xs.length ? xs.reduce((s, x) => s + Math.min(1, x.cold / x.best), 0) / xs.length : 0 });
  const often = side(items.filter((x) => x.step >= 2));
  const seldom = side(items.filter((x) => x.step < 2));
  return { often, seldom, enough: often.n >= min && seldom.n >= min };
}
