/**
 * Which songs belong to the winter, and when it is their time. From 15 November to 15 January they are offered like
 * every other song, and one of them stands among the songs to choose from (choices.ts); the rest of the year the app
 * does not come up with one by itself. A winter song that was starred or begun stays, and the lists always show all.
 */
import { PRIVATE_WINTER } from './songbook';
import { WINTER_IDS } from './winter';

const HERE: ReadonlySet<string> = new Set(PRIVATE_WINTER);

/** Is it a winter or Christmas song, in whatever version (`~keys`, `~voice`, `~basic`)? */
export const isWinter = (id: string): boolean => {
  const song = id.replace(/~.*$/, '');
  return WINTER_IDS.has(song) || HERE.has(song);
};

/** 15 November to 15 January, both days with it, where the player is. */
export function inSeason(now = Date.now()): boolean {
  const d = new Date(now);
  const day = (d.getMonth() + 1) * 100 + d.getDate();
  return day >= 1115 || day <= 115;
}

/** The same songs in the same order, winter songs last while it is not their time. */
export const inTimeFirst = <T extends { id: string }>(songs: T[], now = Date.now()): T[] => (inSeason(now) ? songs : [...songs.filter((s) => !isWinter(s.id)), ...songs.filter((s) => isWinter(s.id))]);
