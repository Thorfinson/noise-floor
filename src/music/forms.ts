/**
 * A song on the shelf grows. It stands there as it was learned; from then on it can have up to three more forms, one
 * after the other: in the next strumming pattern (for most songs the one with upstrokes), from memory (the chart goes
 * dark, as with Dares' "lights out"), and sung, for a song with words. A visit from cold that held opens the next
 * form; it is then the focus of an evening now and then, until the whole song holds once in it.
 *
 * Why: a song that is only repeated two lines at a time gets boring before it is safe, and the way on for a beginner
 * is not only the next song but the same song played better. And why so slowly: a new pattern on top of a song that
 * still wobbles makes both worse, so nothing opens before a visit from cold at full speed held.
 *
 * Nothing about it is asked for. A form can be left out and taken up again, one that was reached stays reached,
 * whatever comes later, and the song itself (its lines, its visits) is never touched by what is practised here
 * (music/lines.ts). Guitar only: patterns, lights out and singing over the chords exist only there.
 *
 * The step that practises a form is src/screens/grow.ts.
 */
import { dayOf } from '../core/days';
import { L } from '../core/i18n';
import { store, type FormId, type FormState, type Review } from '../core/store';
import { canSing } from './accompany';
import { allSongs, baseId, findSong, grownId, nextPattern, type Song } from './content';
import { markGrownWhole } from './lines';
import { strumKey } from './strums';

export type { FormId } from '../core/store';

/** The forms in the order they open. */
export const FORMS: FormId[] = ['strum', 'memory', 'sung'];
/** What the forms ask of the whole song: the tempo it holds at from memory (Dares begins there too), and sung; when singing, the share of bars whose chord was heard. */
export const MEMORY_TEMPO = 90;
export const SUNG_TEMPO = 80;
export const SUNG_BARS = 0.8;
/** So many songs grow in turn; after so many days of practice that did not get there a form rests until a visit holds again. */
export const GROWING_AT_ONCE = 2;
export const REST_AFTER = 8;

const reviewOf = (id: string): Review | undefined => store.reviews[`guitar:${baseId(id)}`];

/** The forms a song has beyond the one it was learned in. Eight strokes down are the point of a power chord song: it keeps them. */
export function formsOf(song: Song): FormId[] {
  if (song.exercise) return [];
  const power = song.id.endsWith('-power');
  return FORMS.filter((f) => f === 'memory' || (!power && (f === 'strum' ? !!nextPattern(song) : canSing(song))));
}

/** A form as it is named beside a song: "with upstrokes", "from memory", "sung". */
export function formName(song: Song, f: FormId): string {
  if (f === 'memory') return L('from memory', 'auswendig');
  if (f === 'sung') return L('sung', 'gesungen');
  return nextPattern(song) === 'pop' ? L('with a new pattern', 'mit neuem Muster') : L('with upstrokes', 'mit Aufschlägen');
}

/** What a visit that opened a form says about it. */
export function formNews(song: Song, f: FormId): string {
  if (f === 'memory') return L('One of the next evenings you play it from memory.', 'An einem der nächsten Abende spielst du ihn auswendig.');
  if (f === 'sung') return L('One of the next evenings you sing along.', 'An einem der nächsten Abende singst du dazu.');
  return nextPattern(song) === 'pop' ? L('One of the next evenings it gets a new strumming pattern.', 'An einem der nächsten Abende bekommt er ein neues Schlagmuster.') : L('One of the next evenings it gets upstrokes.', 'An einem der nächsten Abende bekommt er Aufschläge.');
}

/** What a form asks for, once. */
export function formAsks(f: FormId): string {
  if (f === 'strum') return L('the whole song at full speed', 'der ganze Song im vollen Tempo');
  if (f === 'memory') return L(`the whole song in the dark, at ${MEMORY_TEMPO}%`, `der ganze Song im Dunkeln, bei ${MEMORY_TEMPO} %`);
  return L(`sung and played, at ${SUNG_TEMPO}%`, `gesungen und gespielt, bei ${SUNG_TEMPO} %`);
}

/** Is a form being worked on: open, not reached, not left out? */
const isOpen = (s: FormState | undefined): s is FormState => !!s && !s.reached && !s.skipped;

/** One form of a song on the shelf, as the pages show it. `next` opens at the next visit that holds, `later` after that. */
export interface FormView {
  id: FormId;
  name: string;
  state: 'reached' | 'open' | 'skipped' | 'next' | 'later';
  /** how far it got (FormState.at) */
  at?: number;
  /** when it was reached */
  reached?: number;
}

/** The forms of a song on the shelf and where each stands; empty when the song is not there, or has none. */
export function formViews(id: string): FormView[] {
  const r = reviewOf(id);
  const song = findSong(baseId(id));
  if (!r || song.id !== baseId(id)) return [];
  let ahead = !FORMS.some((f) => isOpen(r.forms?.[f]));
  return formsOf(song).map((f): FormView => {
    const s = r.forms?.[f];
    let state: FormView['state'] = s?.reached ? 'reached' : s?.skipped ? 'skipped' : s ? 'open' : 'later';
    if (state === 'later' && ahead) {
      state = 'next';
      ahead = false;
    }
    return { id: f, name: formName(song, f), state, ...(s?.at ? { at: s.at } : {}), ...(s?.reached ? { reached: s.reached } : {}) };
  });
}

/** What is ahead of a song after a form of it was reached: the next one, and when it opens. */
export function comesThen(id: string): string {
  const all = formViews(id);
  const open = all.find((v) => v.state === 'open');
  if (open) return L(`Still open: ${open.name}.`, `Noch offen: ${open.name}.`);
  const next = all.find((v) => v.state === 'next');
  if (next) return L(`Next: ${next.name}, once a visit from cold holds.`, `Als Nächstes: ${next.name}, sobald ein Besuch aus dem Stand hält.`);
  return L('It has all its forms.', 'Er hat alle seine Formen.');
}

/** The forms of a song as a sentence without its start: "as learned, with upstrokes. Growing: from memory." */
export function formsSaid(id: string): string {
  const all = formViews(id);
  const has = [L('as learned', 'wie gelernt'), ...all.filter((v) => v.state === 'reached').map((v) => v.name)].join(', ');
  const open = all.filter((v) => v.state === 'open').map((v) => v.name).join(', ');
  return `${has}.${open ? L(` Growing: ${open}.`, ` Wächst: ${open}.`) : ''}`;
}

/** The forms that were reached since a moment, with their songs: what the end of a session tells. */
export function reachedSince(t: number): { id: string; title: string; form: FormId; name: string }[] {
  return Object.entries(store.reviews).flatMap(([key, r]) => {
    const id = key.startsWith('guitar:') ? key.slice(7) : '';
    const song = findSong(id);
    return r.forms && song.id === id ? FORMS.filter((f) => (r.forms![f]?.reached ?? 0) >= t).map((f) => ({ id, title: song.title, form: f, name: formName(song, f) })) : [];
  });
}

/** The forms of a song in one line of markup, each with its mark: reached, open, or still ahead. `now`: the one being worked on. */
export function formLine(id: string, now?: FormId): string {
  const mark = { reached: '✓', open: '●', skipped: '–', next: '○', later: '○' };
  const one = (name: string, state: FormView['state'], cur = false): string => `<li data-state="${state}"${cur ? ' class="cur"' : ''}><i aria-hidden="true">${mark[state]}</i>${name}</li>`;
  return `<ol class="grow-line" aria-label="${L('The forms of the song', 'Die Formen des Songs')}">${one(L('as learned', 'wie gelernt'), 'reached')}${formViews(id).map((v) => one(v.name, v.state, v.id === now)).join('')}</ol>`;
}

/**
 * After a visit that held: the next form opens, one at a time. One that is open already goes on, and one that rested
 * is woken. Changes the review, does not save. Returns what opened.
 */
export function openNext(r: Review, id: string, now: number): FormId | null {
  const song = findSong(baseId(id));
  if (song.id !== baseId(id)) return null;
  const mine = formsOf(song);
  const going = mine.map((f) => r.forms?.[f]).filter(isOpen);
  if (going.length) {
    for (const s of going) s.days = 0;
    return null;
  }
  const next = mine.find((f) => !r.forms?.[f]);
  if (!next) return null;
  r.forms = { ...r.forms, [next]: { opened: now } };
  return next;
}

/** The state of a form to write to; none for a song that is not on the shelf, or a form the song does not have. */
function state(id: string, f: FormId, now: number): FormState | null {
  const r = reviewOf(id);
  if (!r || !formsOf(findSong(baseId(id))).includes(f)) return null;
  r.forms ??= {};
  return (r.forms[f] ??= { opened: now });
}

/** The player takes a form up: one left out, or the next one before its time. What it had got to stays. */
export function takeUp(id: string, f: FormId, now = Date.now()): void {
  const s = state(id, f, now);
  if (!s || s.reached) return;
  delete s.skipped;
  s.opened = now;
  s.days = 0;
  store.save();
}

/** The player leaves a form out: the one after it opens at once, for the visit that opened this one is still good for it. */
export function skipForm(id: string, f: FormId, now = Date.now()): FormId | null {
  const s = state(id, f, now);
  if (!s || s.reached) return null;
  s.skipped = true;
  const next = openNext(reviewOf(id)!, id, now);
  store.save();
  return next;
}

/** Practice of a form begins: that takes it up, and counts a day once. */
export function practised(id: string, f: FormId, now = Date.now()): void {
  const s = state(id, f, now);
  if (!s) return;
  delete s.skipped;
  if (s.last === undefined || dayOf(s.last) !== dayOf(now)) s.days = (s.days ?? 0) + 1;
  s.last = now;
  store.save();
}

function reach(s: FormState, now: number): boolean {
  delete s.skipped;
  if (s.reached) return false;
  s.reached = now;
  return true;
}

/**
 * A round through the whole song held, at a tempo and with so many layers of the chart dark: what that proves.
 * `id` with the ending of grownId when it was played in the next pattern. Rounds of Dares count too: a form can be
 * reached before it opened. Returns the forms that are reached now for the first time.
 */
export function formHeld(id: string, how: { tempo: number; stage: number }, now = Date.now()): FormId[] {
  const out: FormId[] = [];
  const r = reviewOf(id);
  if (!r) return out;
  if (id !== baseId(id)) {
    const s = state(id, 'strum', now);
    if (s) {
      s.at = Math.max(s.at ?? 0, how.tempo);
      if (how.tempo >= 100) {
        // the whole song at full speed, in a harder pattern than the one it was learned in
        markGrownWhole(id, now);
        if (reach(s, now)) out.push('strum');
      }
    }
  }
  if (how.stage >= 1 && how.tempo >= MEMORY_TEMPO && (how.stage >= 3 || r.forms?.memory)) {
    const s = state(id, 'memory', now);
    if (s) {
      s.at = Math.max(s.at ?? 0, how.stage);
      if (how.stage >= 3 && reach(s, now)) out.push('memory');
    }
  }
  store.save();
  return out;
}

/** The song was sung and played to its end, and the chords were there. True when it is reached for the first time. */
export function formSung(id: string, now = Date.now()): boolean {
  const s = state(id, 'sung', now);
  if (!s) return false;
  const first = reach(s, now);
  store.save();
  return first;
}

/** The song as the player plays it now, by its id: in its next pattern once that was reached. What a visit and a warm-up play. */
export function playedId(id: string): string {
  const song = findSong(baseId(id));
  return song.id === baseId(id) && reviewOf(id)?.forms?.strum?.reached && nextPattern(song) ? grownId(id) : id;
}
/** Its title as it is announced: "Tom Dooley, with upstrokes". */
export function playedTitle(id: string): string {
  const song = findSong(baseId(id));
  return playedId(id) === baseId(id) ? song.title : `${song.title}, ${formName(song, 'strum')}`;
}

/** A visit this close to its day is left alone, and one that waits for its turn, so long: the song is to come from cold. */
const visitNear = (r: Review, now: number): boolean => dayOf(r.due) - dayOf(now) <= 1 && dayOf(r.due) - dayOf(now) >= -7;

/**
 * The form tonight's session works on, or null. The two that opened first take turns, the one practised longer ago
 * goes first. Not on a song that is visited tonight (`visit`) or was today, whose visit is near, or that slipped: its
 * visit comes first. While the session is open (`done` is false) a form practised today stays the day's form, so
 * that a session left half-way finds the same step again.
 */
export function growing(now: number, o: { done: boolean; visit?: string }): { id: string; form: FormId } | null {
  const on = new Set(allSongs().map((s) => s.id));
  const all = Object.entries(store.reviews).flatMap(([key, r]) => {
    const id = key.startsWith('guitar:') ? key.slice(7) : '';
    if (!r.forms || !on.has(id) || r.relearn || id === o.visit || (r.last !== undefined && dayOf(r.last) === dayOf(now)) || visitNear(r, now)) return [];
    const form = formsOf(findSong(id)).find((f) => isOpen(r.forms![f]));
    return form ? [{ id, form, s: r.forms[form]! }] : [];
  });
  const today = o.done ? undefined : all.find((x) => x.s.last !== undefined && dayOf(x.s.last) === dayOf(now));
  const pick =
    today ??
    all
      .filter((x) => (x.s.days ?? 0) < REST_AFTER)
      .sort((a, b) => a.s.opened - b.s.opened)
      .slice(0, GROWING_AT_ONCE)
      .sort((a, b) => (a.s.last ?? 0) - (b.s.last ?? 0) || a.s.opened - b.s.opened)[0];
  return pick ? { id: pick.id, form: pick.form } : null;
}

/** The rounds of one evening on a form: the whole song again and again, a step harder each time it holds. */
export interface Climb {
  form: 'strum' | 'memory';
  /** of the round to play: % of full speed, and layers of the chart that are dark */
  tempo: number;
  stage: number;
  rounds: number;
  /** rounds in a row that broke */
  fails: number;
  secs: number;
  /** the best that held tonight: the tempo (strum) or the layers (memory) */
  at?: number;
  over?: 'held' | 'fails' | 'enough';
  /** the five-minute session: fewer rounds */
  short: boolean;
}

/** The tempo of the first round in a new pattern: what the hand can do with it alone, against the song's, within bounds. */
export const firstTempo = (patternBpm: number, songBpm: number): number => Math.max(60, Math.min(90, 10 * Math.floor((10 * patternBpm) / songBpm)));
/** The clicks of a song in a minute at full speed. */
export const songBpm = (song: Song): number => 60 / (song.noteDur * song.beat);

/** Where tonight begins with a form: a step above what held before, or at the beginning. */
export function startClimb(id: string, form: 'strum' | 'memory', short = false): Climb {
  const song = findSong(baseId(id));
  const at = reviewOf(id)?.forms?.[form]?.at;
  const c = { form, rounds: 0, fails: 0, secs: 0, short };
  if (form === 'memory') return { ...c, tempo: MEMORY_TEMPO, stage: Math.min(3, (at ?? 0) + 1) };
  const pattern = nextPattern(song);
  const best = pattern ? (store.skills.get(strumKey(pattern))?.best ?? 60) : 60;
  return { ...c, tempo: at ? Math.min(100, 10 * Math.floor(at / 10) + 10) : firstTempo(best, songBpm(song)), stage: 0 };
}

/**
 * After a round. It held: faster, or darker; at the last step that is it. It broke: the same once more, then a step
 * back, and after three in a row the evening is over. No evening has more than six rounds, or about four and a half minutes of them.
 */
export function afterClimb(c: Climb, held: boolean, secs: number): Climb {
  const n: Climb = { ...c, rounds: c.rounds + 1, secs: c.secs + secs };
  const strum = c.form === 'strum';
  if (held) {
    n.fails = 0;
    n.at = Math.max(c.at ?? 0, strum ? c.tempo : c.stage);
    if (strum ? c.tempo >= 100 : c.stage >= 3) return { ...n, over: 'held' };
    if (strum) n.tempo = Math.min(100, c.tempo + 10);
    else n.stage = c.stage + 1;
  } else {
    n.fails = c.fails + 1;
    if (n.fails >= 3) return { ...n, over: 'fails' };
    if (n.fails === 2) {
      if (strum) n.tempo = Math.max(50, c.tempo - 10);
      else n.stage = Math.max(1, c.stage - 1);
    }
  }
  if (n.rounds >= (c.short ? 3 : 6) || n.secs >= (c.short ? 110 : 270)) n.over = 'enough';
  return n;
}
