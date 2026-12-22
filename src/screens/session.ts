/**
 * Today's session: the app leads. On the guitar: tune up, check the chord you are working on, a short
 * run of chord changes, then the song. On the piano: match the app to the piano's pitch, then what the
 * piece of the day needs (a short run for the fingers before a tune; its chords key by key and their
 * changes before a piece of chords), then the piece. With the voice: the range measured the first time,
 * afterwards a held tone to warm up; then tones sung back, a short game of sung patterns, and the song.
 * Each step moves on by itself when its goal is reached, and "Next step" is always there.
 */
import { dayOf } from '../core/days';
import { L } from '../core/i18n';
import { kindOf, type SkillRecord } from '../core/skills';
import { store, type Instrument } from '../core/store';
import { allPieces, allSongs, findSong, KEY_CHORDS, nextPattern, shapeOf, type Song } from '../music/content';
import { roleSaid, songChoices, type Choice } from '../music/choices';
import { formName, growing, playedTitle } from '../music/forms';
import { chordKey, chordWeight, currentPiece, currentSong, currentSongToSing, finished, pairKey, songProfile } from '../music/difficulty';
import { songsToSing, voiceProfile } from '../music/voicebook';
import { holdTone, pitchMatch, rangeMeasured, singLesson, voiceRangeTest } from './sing';
import { dueReviews, everything, visitWhole } from '../music/review';
import { LYRICS } from '../music/lyrics';
import { OPEN_CHORDS } from '../music/path';
import { chordName, CHORDS } from '../music/theory';
import { $, cap, esc, keys, stopAllLater, type Screen, type SessionCtx } from '../ui/dom';
import { cleanStrings, skillLabel } from '../music/labels';
import { pieceMaterial, songMaterial, type Material } from '../music/material';
import { pianoLesson, songLesson } from './learn';
import { chordCheck } from './chordcheck';
import { hearFirst } from './songpage';
import { withIntro } from './basics';
import { changeDrill } from './changes';
import { keyCheck } from './keys';
import { nfRun, weakestChange } from './nf';
import { tuner } from './tuner';
import { earTraining, motifSource } from './ear';
import { weekLine } from './habit';
import { strumTrainer } from './strum';
import { groove } from './groove';
import { groovePlan, nightRun } from './nightrun';
import { freestyle } from './freestyle';
import { dares } from './dares';
import { grow } from './grow';
import { SPOTS } from '../game/freestyle';
import { FOCUS_KINDS, focusOn, noteEncore, noteFocus, notedEncore, noteWarmed, otherEncore, pickEncore, pickFocus, pickWarm, SHELF, warmedBefore, warmedOn, type EncoreCan, type EncoreTurn, type FocusKind } from '../game/turns';
import { weekSummary } from './today';
import { arcOf, beginWeek, describe, doneToday, lineParam, nextLabel, partsInTime, partsOfMaterial, resumeAt, weekOf, type Arc } from '../music/week';
import { repertoire, reviewKey } from '../music/review';
import { STRUM_PATTERNS, strumKey, strumPatternOf } from '../music/strums';


/** The chords, in the shapes the app shows, that today's two lines of the song hold. */
export function songChords(): string[] {
  const m = songMaterial(currentSong());
  const line = Math.min(m.lines.length - 1, store.progress[m.id] ?? 0);
  // every chord that is held or strummed there, also the second one of a bar that two chords share
  const ids = [line, line + 1].flatMap((k) => [...(m.lines[k]?.bars ?? []).map((b) => m.chordOf(b)), ...(m.lines[k]?.steps ?? []).map((s) => s.chord)]);
  return [...new Set(ids.filter((c): c is string => !!c && !!CHORDS[c]).map((c) => shapeOf(c).id))];
}

/**
 * The hard chord to work on, if any: a barre chord that today's lines of the song need and that does not
 * ring yet, otherwise the first barre chord that is not solid (its small shape first).
 */
export function barreChord(): string | null {
  const small = store.settings.smallShapes;
  const ladder: [string, number][] = [...(small ? ([['F#m-easy', 2]] as [string, number][]) : []), ['F#m', 3], ['F', 3], ...(small ? ([['Bm-easy', 2]] as [string, number][]) : []), ['Bm', 3]];
  const needed = songChords().find((c) => chordWeight(c) >= 2 && store.skills.level('chord:' + c) < 1);
  return needed ?? ladder.find(([c, level]) => store.skills.level('chord:' + c) < level)?.[0] ?? null;
}

/** The chord to work on, for the chord check outside the session: the barre chord, otherwise the weakest. */
export function focusChord(): string {
  return barreChord() ?? [...new Set([...songChords(), ...OPEN_CHORDS])].reduce((a, b) => (store.skills.level('chord:' + b) < store.skills.level('chord:' + a) ? b : a));
}

/** Piano: the chords that today's two phrases of the piece are made of. */
export function pieceChords(): string[] {
  const m = pieceMaterial(currentPiece());
  const line = Math.min(m.lines.length - 1, store.progress[m.id] ?? 0);
  const ids = [line, line + 1].flatMap((k) => (m.lines[k]?.steps ?? []).map((s) => s.chord ?? s.over));
  return [...new Set(ids.filter((c): c is string => !!c))];
}

/**
 * Piano: the chords of today's chord check, at most three. First the ones today's phrases need and that
 * have not rung clean yet, then the six first chords that are new, then the ones that need it most.
 */
export function todaysKeyChords(now = Date.now()): string[] {
  const fresh = (c: string): boolean => store.skills.level(chordKey(c, true)) < 1;
  const out = pieceChords().filter(fresh);
  for (const c of KEY_CHORDS) if (fresh(c) && !out.includes(c)) out.push(c);
  const known = [...new Set([...pieceChords(), ...KEY_CHORDS])].filter((c) => !out.includes(c));
  const due = known.filter((c) => store.skills.due(chordKey(c, true), now)).sort((a, b) => (store.skills.get(chordKey(a, true))?.last ?? 0) - (store.skills.get(chordKey(b, true))?.last ?? 0));
  const again = known.filter((c) => !due.includes(c)).sort((a, b) => store.skills.weight(chordKey(b, true), now) - store.skills.weight(chordKey(a, true), now));
  return [...out, ...due, ...again].slice(0, 3);
}

export { dayOf, doneToday, resumeAt, songChoices };

/** Which instrument a skill belongs to, from its key: the piano's have "p." or are pieces of the piano book, the voice's are sung. */
export function instrumentOf(key: string): Instrument {
  const [kind, a = ''] = key.split(':');
  if (kind === 'pitch' || kind === 'tone' || kind === 'sing' || a.startsWith('v.') || a.endsWith('~voice')) return 'voice';
  if (a.startsWith('p.') || a.startsWith('piano') || (kind === 'scale' && !a.startsWith('v.')) || a.includes('~keys') || PIANO_IDS().has(a)) return 'piano';
  return 'guitar';
}
const PIANO_IDS = (): Set<string> => new Set(allPieces().map((p) => p.id));

/** The song or piece today's session works on. */
export const currentId = (inst: Instrument): string => (inst === 'voice' ? currentSongToSing().id : inst === 'piano' ? currentPiece().id : currentSong().id);

/** The next songs as buttons, the one chosen pressed: the player picks, or leaves the app's proposal. */
export function chooseRow(choices: Choice[], chosen: string): string {
  if (choices.length < 2) return '';
  return `<div class="choose" role="group" aria-label="${L('Choose the next song', 'Den nächsten Song wählen')}"><p class="k">${L('Or choose it yourself', 'Oder wähl ihn selbst')}</p><div class="cards3">${choices
    .map((c, i) => `<button class="pick" data-choose="${esc(c.id)}" aria-pressed="${c.id === chosen}"><b>${esc(c.title)}</b><small>${esc(roleSaid(c, i))}</small><small>${esc(c.why)}</small></button>`)
    .join('')}</div></div>`;
}

/** Makes the choice buttons choose: the song becomes the one the session works on. */
export function bindChoose(root: HTMLElement, inst: Instrument, then: (c: { id: string; title: string }) => void): void {
  root.querySelectorAll<HTMLButtonElement>('[data-choose]').forEach(
    (b) =>
      (b.onclick = () => {
        store.current[inst] = b.dataset.choose!;
        // a piece taken on #/week would keep its place before the one chosen here
        delete store.weeks[inst];
        store.save();
        root.querySelectorAll('[data-choose]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        then({ id: b.dataset.choose!, title: b.querySelector('b')?.textContent ?? '' });
      }),
  );
}

/** Has work on this song begun: has any of its bars or phrases been measured? */
export const begun = (id: string): boolean => Object.keys(store.skills.data).some((k) => k.startsWith(`bar:${id}:`));

/** What a song to sing asks for, in a few words: as the guitar's songs and the piano's pieces are described. */
export const describeSung = (id: string): string => {
  const s = songsToSing().find((x) => x.id === id) ?? currentSongToSing();
  const p = voiceProfile(s);
  return LYRICS[s.id] ? L(`${p.reasons.slice(0, 2).join(', ')}; with its words`, `${p.reasons.slice(0, 2).join(', ')}; mit Text`) : L(`${p.reasons.slice(0, 2).join(', ')}; sung in solfège`, `${p.reasons.slice(0, 2).join(', ')}; in Solmisation gesungen`);
};

/**
 * The step of chord changes: the change that is furthest from 30 a minute is first made without a clock
 * and measured over one calm minute; then comes the game. When every known change is at 30, the game alone.
 */
const changesStep: Screen = (root, params, ctx) => {
  const pair = weakestChange(params[0] === 'kchanges');
  if (!pair || !ctx) return nfRun(root, params, ctx);
  // the game starts once, however often the drill says it is done
  let inGame = false;
  let stop: void | (() => void) = changeDrill(root, pair, {
    ...ctx,
    after: L('the game with your changes', 'das Spiel mit deinen Wechseln'),
    next: () => {
      if (inGame) return;
      inGame = true;
      stop?.();
      document.body.dataset.mode = 'nf';
      stop = nfRun(root, params, ctx);
    },
  });
  document.body.dataset.mode = 'learn';
  return () => stop?.();
};

export interface Step {
  /** what the step is, the same every day (tune, chords, changes, ear, strum, song, ...): the player's plan leaves steps out by it */
  kind: string;
  short: string;
  /** as the step before announces it: "the chord check" */
  as: string;
  title: string;
  detail: string;
  minutes: number;
  mode: 'learn' | 'nf';
  screen: Screen;
  params: string[];
  /** which of its kind it is today, where a kind takes turns: the focus (a chord, a change ...), the encore (the night, Freestyle ...), the warm-up */
  variant?: string;
  /** the encore's turn, as it is written down when the session opens (game/turns.ts) */
  turn?: EncoreTurn;
}

/**
 * A visit to an old song, when one is due: two lines from cold. It comes early in the session, before the
 * hands have warmed up on today's song, because what counts is what has stayed.
 */
export function visitStep(inst: Instrument, now = Date.now()): Step | null {
  // a visit made earlier today stays in today's plan, so that the steps keep their numbers when the session goes on
  const today = (): ReturnType<typeof dueReviews>[number] | undefined => {
    if (doneToday(inst, now)) return undefined;
    const hit = Object.entries(store.reviews).find(([k, r]) => k.startsWith(inst + ':') && r.last && dayOf(r.last) === dayOf(now));
    if (!hit) return undefined;
    const id = hit[0].slice(inst.length + 1);
    const title = (inst === 'voice' ? songsToSing() : inst === 'piano' ? allPieces() : allSongs()).find((x) => x.id === id)?.title;
    return title ? { id, title, review: hit[1] } : undefined;
  };
  const due = dueReviews(inst, now)[0] ?? today();
  if (!due) return null;
  const screen = inst === 'voice' ? withIntro('sing', singLesson) : inst === 'piano' ? withIntro('piano', pianoLesson) : withIntro('song', songLesson);
  const unit = inst === 'guitar' ? L('lines', 'Zeilen') : L('phrases', 'Phrasen');
  return {
    kind: 'visit', short: L('Again', 'Wiederholen'),
    as: L(`${due.title}, from cold`, `${due.title}, aus dem Stand`),
    title: L(`Again from cold: ${due.title}`, `Wiederholen aus dem Stand: ${due.title}`),
    detail: visitWhole(inst, due.id) ? (inst === 'voice' ? L('All of it, first at 85%: it was never sung from start to end here', 'Alles, erst bei 85 %: hier noch nie von Anfang bis Ende gesungen') : L('All of it, first at 85%: it was never played from start to end here', 'Alles, erst bei 85 %: hier noch nie von Anfang bis Ende gespielt')) : due.review.relearn ? L(`Two ${unit} with the click at 85%: last time they slipped`, `Zwei ${unit} mit Klick bei 85 %: Letztes Mal sind sie verrutscht`) : L(`Two ${unit} at full speed, no run-up: what has stayed`, `Zwei ${unit} im vollen Tempo, ohne Anlauf: was geblieben ist`),
    minutes: 2,
    mode: 'learn',
    screen,
    params: [due.id, 'review'],
  };
}

/**
 * The plan as the player has made it theirs: the steps they left out are left out, every day until they
 * bring them back (and never all of them). Self-regulation grows from the app planning to the player planning.
 */
export function plan(now = Date.now()): Step[] {
  const all = fullPlan(now);
  const off = store.planOff[store.settings.instrument] ?? [];
  const kept = all.filter((st) => !off.includes(st.kind));
  return kept.length ? kept : all;
}

/** Leaves a kind of step out of the plan, or brings it back. */
export function setPlanned(kind: string, on: boolean): void {
  const inst = store.settings.instrument;
  const off = new Set(store.planOff[inst] ?? []);
  if (on) off.delete(kind);
  else off.add(kind);
  store.planOff[inst] = [...off];
  store.save();
}

/** The plan with a visit to an old song after the first step, when one is due: every step the app would choose. */
export function fullPlan(now = Date.now()): Step[] {
  const steps = basePlan(now);
  // the guitar's warm-up takes a due visit in already
  if (store.settings.instrument === 'guitar') return steps;
  const visit = visitStep(store.settings.instrument, now);
  if (!visit) return steps;
  // on a day with a visit to an old song, the ear has the day off: one thing more at a time, not two
  const rest = steps.slice(1).filter((s) => s.screen !== earStepScreen || store.settings.instrument === 'voice');
  return [steps[0], visit, ...rest];
}

/**
 * By ear, before the song: three motifs from it to play back (or, for a song of strummed chords, three of the
 * chords the player knows to tell apart), so that its sound comes before its signs.
 */
function earStep(piano: boolean): Step {
  const src = motifSource(piano);
  const own = src.title === (piano ? currentPiece().title : currentSong().title);
  const kind = own ? 'motif' : 'chords';
  return {
    kind: 'ear', short: L('By ear', 'Gehör'),
    as: L('playing back by ear', 'das Nachspielen nach Gehör'),
    title: kind === 'motif' ? L(`By ear: three motifs from ${src.title}`, `Nach Gehör: drei Motive aus ${src.title}`) : L('By ear: which chord?', 'Nach Gehör: welcher Akkord?'),
    detail: kind === 'motif' ? L('Hear, play back; the notes only when you ask', 'Hören, nachspielen; die Töne erst auf Wunsch') : L('Three chords you know, told apart by their sound', 'Drei Akkorde, die du kennst, an ihrem Klang unterschieden'),
    minutes: 2,
    mode: 'learn',
    screen: earStepScreen,
    params: [kind],
  };
}
/** The ear's step, one screen for every session, so that a plan can tell it from the others. */
const earStepScreen = withIntro('ear', earTraining);

/**
 * The strumming hand on its own, before a song whose pattern is new: on muted strings, on one chord, with the
 * change. Only once the song's chords ring: a new chord never comes together with a new pattern.
 */
export function strumStep(song: Song): Step | null {
  const id = strumPatternOf(song);
  if (!id || store.skills.level(strumKey(id)) >= 2) return null;
  const chords = [...new Set(song.bars.map((b) => b.chord).filter((c): c is string => !!c).map((c) => shapeOf(c).id))];
  if (!chords.length || chords.some((c) => store.skills.level('chord:' + c) < 1)) return null;
  const pattern = STRUM_PATTERNS().find((p) => p.id === id)!;
  const stageNo = store.skills.level(strumKey(id)) >= 1 ? '2' : '0';
  return {
    kind: 'strum', short: L('Strumming', 'Anschlag'),
    as: L(`the strumming pattern of ${song.title}`, `das Schlagmuster von ${song.title}`),
    title: L(`Strumming: ${pattern.name.toLowerCase()}`, `Schlagmuster: ${pattern.name}`),
    detail: L(`The pattern of ${song.title}, first on muted strings, then with its chords`, `Das Muster von ${song.title}, erst abgedämpft, dann mit seinen Akkorden`),
    minutes: 3,
    mode: 'learn',
    screen: withIntro('strumming', strumTrainer),
    params: [id, stageNo, chords[0], chords[1] ?? chords[0]],
  };
}

/**
 * Warming up: the guitar tuned in passing (pluck each string once; only a string that is off asks for more),
 * then music straight away: a visit to an old song when one is due, otherwise a song from the shelf, the song of
 * the week, or four bars of a song from the book, in the groove with the band. Nothing in it is a test of the
 * day's new material.
 */
const warmUp: Screen = (root, [kind, id, part], ctx) => {
  if (!ctx) return groove(root, [id, 'free', part ?? '0']);
  let stop: void | (() => void);
  let tuned = false;
  const then = (): void => {
    if (tuned) return;
    tuned = true;
    stop?.();
    document.body.dataset.mode = 'learn';
    // a visit is measured (what has stayed is the point of it); a song from the shelf or this week's song is
    // played in the groove, unscored: the warm-up is music, not a test
    stop = kind === 'visit' ? withIntro('song', songLesson)(root, [id, 'review'], ctx) : groove(root, [id, 'warm', part ?? '0', ...(kind === 'book' ? ['4'] : [])], ctx);
  };
  stop = tuner(root, ['quick'], { ...ctx, after: kind === 'groove' ? L('the warm-up with the band', 'das Einspielen mit Band') : kind === 'book' ? (store.settings.band === 'click' ? L('four bars with the click', 'vier Takte mit Klick') : L('four bars with the band', 'vier Takte mit Band')) : L('a song you know', 'ein Song, den du kannst'), next: then });
  return () => stop?.();
};

/** The five-minute session when something else takes the warm-up's place: tuned in passing, as the warm-up does, then that. */
const tunedFirst = (screen: Screen, what: () => string): Screen => (root, params, ctx) => {
  if (!ctx) return screen(root, params);
  let stop: void | (() => void);
  let tuned = false;
  stop = tuner(root, ['quick'], {
    ...ctx,
    after: what(),
    next: () => {
      if (tuned) return;
      tuned = true;
      stop?.();
      stop = screen(root, params, ctx);
    },
  });
  return () => stop?.();
};
const tunedChord = tunedFirst(withIntro('chord', chordCheck), () => L('the new chord', 'der neue Griff'));
const tunedGrow = tunedFirst(grow, () => L('a song that grows', 'ein Song, der wächst'));

/** The change of the week's song that needs it most, measured with one calm minute: no game after it here. */
const focusChange: Screen = (root, params, ctx) => changeDrill(root, params, ctx);

/** The chords of some lines of the material in the order they come, each change once: [from, to]. */
function changesIn(m: Material, lines: number[]): [string, string][] {
  const seq: string[] = [];
  for (const k of lines) for (const st of m.lines[k]?.steps ?? []) if (st.chord && seq[seq.length - 1] !== shapeOf(st.chord).id) seq.push(shapeOf(st.chord).id);
  const out: [string, string][] = [];
  for (let i = 1; i < seq.length; i++) if (!out.some(([a, b]) => a === seq[i - 1] && b === seq[i])) out.push([seq[i - 1], seq[i]]);
  return out;
}

/**
 * A song of the shelf in the form that is growing (music/forms.ts), as a focus: in the next strumming pattern, from
 * memory, or sung. Not the song tonight's visit is for (`visit`): two lines of it from cold are enough of it.
 */
export function growStep(now = Date.now(), visit?: string): Step | null {
  const g = store.settings.instrument === 'guitar' ? growing(now, { done: doneToday('guitar', now), visit }) : null;
  if (!g) return null;
  const song = findSong(g.id);
  const how = formName(song, g.form);
  const pattern = STRUM_PATTERNS().find((p) => p.id === nextPattern(song));
  const alone = !!pattern && store.skills.level(strumKey(pattern.id)) < 2;
  const detail =
    g.form === 'sung' ? L('You play the chords and sing the words', 'Du spielst die Akkorde und singst den Text')
    : g.form === 'memory' ? L('The whole song with the band, and the chart goes dark', 'Der ganze Song mit Band, und die Noten gehen aus')
    : alone ? L('The pattern first, then the whole song with it', 'Erst das Muster, dann der ganze Song damit')
    : L('The whole song with the band, a little faster each round', 'Der ganze Song mit Band, jede Runde etwas schneller');
  return {
    kind: 'focus', variant: 'grow', short: L('Focus', 'Fokus'),
    as: `${song.title}, ${how}`,
    title: L(`${song.title} grows: ${how}`, `${song.title} wächst: ${how}`),
    detail, minutes: 4, mode: 'learn', screen: grow, params: [g.id, g.form],
  };
}

/** What each kind of focus is, as the list of the plan names them. */
export const FOCUS_NAMES: Record<FocusKind, () => string> = {
  chord: () => L('a new chord', 'ein neuer Griff'),
  strum: () => L('the pattern', 'das Schlagmuster'),
  grow: () => L('a song that grows', 'ein Song, der wächst'),
  change: () => L('a change', 'ein Wechsel'),
  ear: () => L('your ear', 'dein Gehör'),
};

/**
 * The one thing to work on today, from the song of the week. First the chords of tonight's part that the hand
 * has never tried, up to two of them: the next step asks for them a few minutes later. Otherwise what is useful
 * takes turns (game/turns.ts, pickFocus), the most pressing first: a chord that does not ring yet, the song's
 * strumming pattern while it is new, an old song that grows, its slowest change, the ear. Each with its reason, said
 * in the step's title. `visit`: the old song the warm-up visits tonight.
 */
export function focusStep(song: Song, a: Arc, now = Date.now(), visit?: string): Step {
  const m = songMaterial(song);
  const next = a.next.kind === 'learn' || a.next.kind === 'click' ? a.next : null;
  const part = next ? a.parts[next.part] : null;
  const all = m.lines.map((_, k) => k);
  // the line that is played next comes first: its chords are the ones needed tonight
  const lines = part ? [...part.lines.filter((k) => k >= next!.line), ...part.lines.filter((k) => k < next!.line)] : all;
  // the part within a sentence: "the first half"; German names it, "Erste Hälfte"
  const where = part ? L('the ' + part.label.toLowerCase().replace(/^the /, ''), part.label) : song.title;
  const chordsHere = [...new Set(lines.flatMap((k) => m.lines[k].steps.map((st) => st.chord).filter((c): c is string => !!c)).map((c) => shapeOf(c).id))].filter((c) => CHORDS[c]);
  // a chord that never had its check but went clean in this very song is no new one: the night counts it as known too
  const played = new Set(m.lines.flatMap((l) => l.steps).flatMap((st) => (st.chord && store.skills.level(m.skill(st.bar)) >= 1 ? [shapeOf(st.chord).id] : [])));
  const checked = (c: string): boolean => !!store.skills.get('chord:' + c);
  const rings = (c: string): boolean => (checked(c) ? store.skills.level('chord:' + c) >= 1 : played.has(c));
  const untried = chordsHere.filter((c) => !checked(c) && !played.has(c)).slice(0, 2);
  // new things are introduced before they are asked for: this one does not wait for its turn
  if (untried.length) return chordFocus(untried, where);
  const useful: Step[] = [];
  const fresh = chordsHere.find((c) => !rings(c));
  if (fresh) useful.push(chordFocus([fresh], where));
  // a pattern of downstrokes alone is what every song begins with: once lines sit in time, the hand has it
  const strum = strumStep(song);
  const ups = !!STRUM_PATTERNS().find((p) => p.id === strum?.params[0])?.slots.includes('U');
  if (strum && (ups || !a.parts.some((p) => p.clicked > 0))) useful.push({ ...strum, kind: 'focus', variant: 'strum', short: L('Focus', 'Fokus') });
  // an old song in its next form: also what breaks up the drill
  const grows = growStep(now, visit);
  if (grows) useful.push(grows);
  // the slowest change between chords that ring: of tonight's part, and once those run, of the whole song
  const rate = (p: [string, string]): number => store.skills.get(pairKey(p[0], p[1], false))?.best ?? 0;
  const slowest = (ks: number[]): [string, string] | null => changesIn(m, ks).filter(([p, q]) => rings(p) && rings(q)).reduce<[string, string] | null>((x, y) => (x && rate(x) <= rate(y) ? x : y), null);
  const here = slowest(part ? part.lines : all);
  const worst = here && rate(here) < 30 ? here : slowest(all);
  const drill = worst ? changeFocus(worst, worst === here ? where : song.title, rate(worst)) : null;
  if (drill && rate(worst!) < 30) useful.push(drill);
  // the ear is always useful, and has its turn when the hands have what the song asks
  useful.push({ ...earStep(false), kind: 'focus', variant: 'ear', short: L('Focus', 'Fokus') });
  // at thirty changes a minute a song runs; up to sixty the drill still helps, but the ear goes first
  if (drill && rate(worst!) >= 30 && rate(worst!) < 60) useful.push(drill);
  const kind = pickFocus(store.progress, dayOf(now), useful.map((s) => s.variant as FocusKind));
  return useful.find((s) => s.variant === kind)!;
}

/** One chord or two, string by string. */
function chordFocus(ids: string[], where: string): Step {
  const names = ids.map((c) => CHORDS[c].name);
  const said = names.join(L(' and ', ' und '));
  const two = ids.length > 1;
  return {
    kind: 'focus', variant: 'chord', short: L('Focus', 'Fokus'),
    as: two ? L(`the new chords ${said}`, `die neuen Griffe ${said}`) : L(`the new chord ${said}`, `der neue Griff ${said}`),
    title: two ? L(`New chords: ${said}`, `Neue Griffe: ${said}`) : L(`New chord: ${said}`, `Neuer Griff: ${said}`),
    detail: L(`${cap(where)} needs ${two ? 'them' : 'it'}. String by string, no clock`, `Aus: ${where}. Saite für Saite, ohne Uhr`),
    minutes: two ? 4 : 3, mode: 'learn', screen: withIntro('chord', chordCheck), params: ids,
  };
}

function changeFocus(pair: [string, string], where: string, was: number): Step {
  const [p, q] = pair.map((c) => CHORDS[c].name);
  return {
    kind: 'focus', variant: 'change', short: L('Focus', 'Fokus'),
    as: L(`the change ${p} → ${q}`, `der Wechsel ${p} → ${q}`),
    title: L(`Focus: ${p} → ${q}`, `Fokus: ${p} → ${q}`),
    detail: was ? L(`From ${where}. Last time ${(60 / was).toFixed(1)} s a change`, `Aus: ${where}. Zuletzt ${(60 / was).toFixed(1).replace('.', ',')} s pro Wechsel`) : L(`From ${where}. Once without a clock, then one calm minute`, `Aus: ${where}. Einmal ohne Uhr, dann eine ruhige Minute`),
    minutes: 3, mode: 'learn', screen: withIntro('change', focusChange), params: pair,
  };
}

/** The game the encore plays: tonight's night, the same all day, with this week's chords. */
const encoreRun: Screen = (root, _params, ctx) => nightRun(root, [], ctx);

/**
 * Dares on a song of the shelf needs one that holds; the newest first. Not the one tonight warms up on while there is
 * another, and rather one whose visit is not close: tomorrow it is to come from cold.
 */
function daresShelf(id: string, warm: string, now: number): number[] {
  const all = repertoire('guitar', now).flatMap((r, place) => (r.id !== id && r.freshness !== 'slipped' ? [{ id: r.id, place, due: dayOf(r.due) }] : [])).reverse();
  const others = all.filter((r) => r.id !== warm);
  const quiet = others.filter((r) => r.due > dayOf(now) + 1);
  return (quiet.length ? quiet : others.length ? others : all).map((r) => r.place);
}

/** What the encore can be today, with the song of the week as it stands. */
const encoreCan = (a: Arc, now: number, warm = warmSong(a.id, a, now).id): EncoreCan => ({ spots: SPOTS.length, parts: partsInTime(a), whole: a.next.kind === 'whole' || a.next.kind === 'done', shelf: daresShelf(a.id, warm, now) });

/** Is tonight's night played on the chords of this week's song? The night itself is asked, so that its card and its page never differ. */
function nightOfSong(song: Song, now: number): boolean {
  const own = new Set(song.bars.flatMap((b) => [b.chord, ...b.notes.map((n) => n.strum)]));
  const tonight = groovePlan(true, now);
  return tonight.song.id === song.id && tonight.chords.length > 1 && tonight.chords.every((c) => own.has(c));
}

/** What the night's card says. With the click alone there is no band to lead. */
function nightDetail(song: Song, now: number): string {
  const click = store.settings.band === 'click';
  if (!nightOfSong(song, now)) return click ? L('Two chords, back and forth, to the click', 'Zwei Akkorde, hin und her, zum Klick') : L('Two chords, back and forth, and the band goes with you', 'Zwei Akkorde, hin und her, und die Band geht mit');
  // without what the songbook adds in brackets, as in Amazing Grace (chords)
  const name = song.title.replace(/ \([^()]*\)$/, '');
  return click ? L(`Through ${name}, chord by chord, to the click`, `Durch ${name}, Akkord für Akkord, zum Klick`) : L(`You lead the band through ${name}, chord by chord`, `Du führst die Band durch ${name}, Akkord für Akkord`);
}

/** The encore of the day: the game whose turn it is, and the whole song with the band on the day it is on the shelf already. */
function encoreStep(song: Song, a: Arc, now: number, warm: string): Step {
  const base = { kind: 'encore', short: L('Encore', 'Zugabe') };
  const can = encoreCan(a, now, warm);
  if (a.next.kind === 'done' && !notedEncore(store.progress, dayOf(now), can))
    return { ...base, variant: 'whole', as: L('the encore', 'die Zugabe'), title: L(`Encore: ${song.title} with the band`, `Zugabe: ${song.title} mit Band`), detail: L('Start to end, recorded', 'Von vorn bis hinten, aufgenommen'), minutes: 3, mode: 'learn', screen: songLesson, params: [song.id, '3'] };
  const turn = pickEncore(store.progress, dayOf(now), can);
  if (turn.id === 'free') {
    // through speakers the band keeps to the drums there, and with the click alone there is none
    const band = store.settings.band;
    const detail = band === 'phones' ? L('Ninety seconds: your own solo over the band', 'Neunzig Sekunden: dein eigenes Solo zur Band') : band === 'speakers' ? L('Ninety seconds: your own solo over the drums', 'Neunzig Sekunden: dein eigenes Solo zum Schlagzeug') : L('Ninety seconds: your own solo over the click', 'Neunzig Sekunden: dein eigenes Solo zum Klick');
    return { ...base, variant: 'free', turn, as: L('the encore, Freestyle', 'die Zugabe, Freestyle'), title: L('Encore: Freestyle', 'Zugabe: Freestyle'), detail, minutes: 3, mode: 'nf', screen: withIntro('free', freestyle), params: [SPOTS[turn.at].id] };
  }
  if (turn.id === 'dares') {
    const old = turn.at >= SHELF ? repertoire('guitar', now)[turn.at - SHELF] : null;
    const what = old ? old.title : a.parts[turn.at].label;
    return { ...base, variant: 'dares', turn, as: L('the encore, Dares', 'die Zugabe, Mutproben'), title: L('Encore: Dares', 'Zugabe: Mutproben'), detail: L(`${what}: round after round, under pressure you choose`, `${what}: Runde um Runde, den Druck wählst du`), minutes: 4, mode: 'learn', screen: dares, params: old ? [old.id] : [song.id, String(turn.at)] };
  }
  return { ...base, variant: 'night', turn, as: L('the encore', 'die Zugabe'), title: L("Encore: tonight's game", 'Zugabe: die Nacht von heute'), detail: nightDetail(song, now), minutes: 4, mode: 'nf', screen: withIntro('run', encoreRun), params: ['changes'] };
}

/** The game the player can have as today's encore instead, or null: none other is open, or the encore is the whole song. */
export function encoreInstead(a: Arc, now = Date.now()): EncoreTurn | null {
  const can = encoreCan(a, now);
  if (a.next.kind === 'done' && !notedEncore(store.progress, dayOf(now), can)) return null;
  return otherEncore(store.progress, dayOf(now), can);
}

/** Makes a game today's encore. */
export function setEncore(t: EncoreTurn, now = Date.now()): void {
  noteEncore(store.progress, dayOf(now), t);
  store.save();
}

/** Writes down what a session has opened, so that the days after it bring something else (game/turns.ts). */
export function noteTurn(st: Step, now = Date.now()): void {
  if (st.kind === 'warm' && st.params[1]) noteWarmed(store.progress, st.params[1], now);
  else if (st.kind === 'focus' && FOCUS_KINDS.includes(st.variant as FocusKind)) noteFocus(store.progress, dayOf(now), st.variant as FocusKind);
  else if (st.turn) noteEncore(store.progress, dayOf(now), st.turn);
  else return;
  store.save();
}

/** Below this many songs of the player's own to warm up on, the book helps out. */
const FEW = 3;

/**
 * Songs of the book to warm up on while the shelf is short: strummed, every chord of them rings. Those with a star
 * come first, then those with the most chords of this week's song: what the hands warm up on is what they need.
 */
function bookSongs(song: Song): { id: string; title: string; last: number }[] {
  const week = new Set(songProfile(song).chords);
  return allSongs()
    .filter((s) => !s.exercise && s.id !== song.id && !store.reviews[reviewKey('guitar', s.id)])
    // four bars of one chord warm nobody up: there has to be a change in them
    .filter((s) => new Set(s.bars.slice(0, 4).flatMap((b) => b.notes.map((n) => n.strum))).size > 1)
    .map((s) => ({ s, p: songProfile(s) }))
    .filter(({ p }) => p.kind === 'strummed' && p.chords.length > 1 && p.chords.every((c) => store.skills.level('chord:' + c) >= 1))
    .map(({ s, p }) => ({ id: s.id, title: s.title, last: 0, rank: (store.isFav('guitar', s.id) ? 100 : 0) + p.chords.filter((c) => week.has(c)).length }))
    .sort((x, y) => y.rank - x.rank);
}

/**
 * The song today's session warms up on. A visit that is due comes first, one that slipped before the others.
 * Otherwise the songs on the shelf take turns in the groove, and this week's song with them as soon as a part of it
 * is learned; while they are few, songs of the book whose chords ring come in between, four bars of them. Never the
 * song of the evening before while there is another one (game/turns.ts, pickWarm).
 */
function warmSong(id: string, a: Arc, now: number): { kind: 'visit' | 'shelf' | 'groove' | 'book'; id: string; title: string; part: number } {
  const day = dayOf(now);
  const p = store.progress;
  const had = warmedOn(p, day);
  const shelf = repertoire('guitar', now).filter((r) => r.id !== id);
  // a visit made at the first step stays in the plan while the session is under way; begun anew it is not measured again
  const visited = shelf.find((r) => r.id === had && dayOf(store.reviews[reviewKey('guitar', r.id)]?.last ?? 0) === day);
  const due = dueReviews('guitar', now).filter((r) => r.id !== id).sort((x, y) => Number(!!y.review.relearn) - Number(!!x.review.relearn));
  const before = warmedBefore(p, day)[0];
  const visit = visited && resumeAt('guitar', now) > 0 ? visited : due.find((r) => (had ? r.id === had : r.id !== before));
  if (visit) return { kind: 'visit', id: visit.id, title: visit.title, part: 0 };
  const learned = a.parts.flatMap((x, i) => (x.learned === x.lines.length ? [i] : []));
  // a song whose visit is due tomorrow is left alone tonight: it is to come from cold
  const own: { id: string; title: string; last: number }[] = shelf.filter((r) => dayOf(r.due) > day + 1);
  const week = { id, title: a.title, last: 0 };
  if (learned.length && own.length < FEW) own.push(week);
  const s = pickWarm(p, day, own, own.length < FEW ? bookSongs(findSong(id)) : [], week);
  // the parts take turns as well: counted in rounds of the songs, or two songs in turn would keep to one part each
  const round = Math.floor(day / Math.max(FEW, own.length));
  if (s.id === id) return { kind: 'groove', id, title: s.title, part: learned.length ? learned[round % learned.length] : 0 };
  if (!own.includes(s)) return { kind: 'book', id: s.id, title: s.title, part: 0 };
  return { kind: 'shelf', id: s.id, title: s.title, part: round % partsOfMaterial(songMaterial(findSong(s.id))).length };
}

/** The guitar's day around the song of the week: warm up, one focus, the next part of the song, an encore. */
export function weekPlan(now = Date.now()): Step[] {
  const id = weekOf('guitar')?.id ?? currentSong().id;
  const arc = arcOf('guitar', id, now)!;
  // shelved in the session that is still open: its step stays in the plan, so that the steps keep their numbers
  const today = arc.next.kind === 'done' && !doneToday('guitar', now) && resumeAt('guitar', now) > 0 && dayOf(store.reviews[`guitar:${id}`].since) === dayOf(now);
  const a = today ? { ...arc, next: { kind: 'whole' as const, tempo: 100 } } : arc;
  const song = findSong(id);
  const steps: Step[] = [];
  // 1. warm up: a visit when one is due, else a song in the groove, another one than the evening before
  const warm = warmSong(id, a, now);
  // an old song that has grown is played as it is now, and named so
  const name = playedTitle(warm.id);
  const named = name === warm.title ? name : `${name},`;
  const [warmTitle, warmDetail] =
    warm.kind === 'visit'
      ? [L(`Warm up: ${name}, from cold`, `Einspielen: ${name}, aus dem Stand`), visitWhole('guitar', warm.id) ? L('Tune, then all of it, start to end: it was never played whole here', 'Stimmen, dann alles, von Anfang bis Ende: hier noch nie ganz gespielt') : L('Tune, then two lines you know, from cold, with the band', 'Stimmen, dann zwei Zeilen, die du kannst, aus dem Stand, mit Band')]
      : warm.kind === 'book'
        ? [L(`Warm up: four bars of ${warm.title}`, `Einspielen: vier Takte aus ${warm.title}`), L('Tune, then chords you know in another song, with the band, nothing measured', 'Stimmen, dann Akkorde, die du kannst, in einem anderen Song, mit Band, nichts gemessen')]
        : [L(`Warm up: ${named} in the groove`, `Einspielen: ${named} im Groove`), warm.kind === 'shelf' ? L('Tune, then a song you know, with the band, nothing measured', 'Stimmen, dann ein Song, den du kannst, mit Band, nichts gemessen') : L('Tune, then three rounds with the band, nothing measured', 'Stimmen, dann drei Runden mit Band, nichts gemessen')];
  steps.push({
    kind: 'warm', short: L('Warm up', 'Einspielen'),
    as: L('the warm-up', 'das Einspielen'),
    title: warmTitle, detail: warmDetail,
    minutes: warm.kind === 'groove' || warm.kind === 'book' ? 2 : 3, mode: 'learn', screen: warmUp,
    params: [warm.kind, warm.id, String(warm.part)], variant: warm.kind,
  });
  // 2. the focus of the day, from the part that comes next
  steps.push(focusStep(song, a, now, warm.kind === 'visit' ? warm.id : undefined));
  // 3. the next part of the song of the week, on its rung
  const n = a.next;
  if (n.kind !== 'done') {
    const said = n.kind === 'whole' ? L('the whole song', 'der ganze Song') : a.parts[n.part].label;
    steps.push({
      kind: 'new', short: L('New', 'Neu'),
      as: `${song.title}: ${said}`,
      title: `${song.title}: ${said}`,
      detail: nextLabel(a),
      minutes: 4, mode: 'learn', screen: hearFirst(withIntro('song', songLesson)),
      params: n.kind === 'whole' ? [id, '3'] : [id, n.kind === 'learn' ? '1' : '2', lineParam(n.line)],
    });
  }
  // 4. the encore: a game, each in its turn (the whole song once it is on the shelf)
  steps.push(encoreStep(song, a, now, warm.id));
  // 5. the barre chord, when it is a project of the player's: last and optional
  const b = store.barre;
  if (b && CHORDS[b.chord]) {
    const day = Math.max(1, dayOf(now) - b.start + 1);
    if (day <= 30)
      steps.push({ kind: 'barre', short: L('Barre', 'Barré'), as: L('the barre project, if you like', 'das Barré-Projekt, wenn du magst'), title: L(`Barre project: ${CHORDS[b.chord].name}, day ${day} of 30`, `Barré-Projekt: ${CHORDS[b.chord].name}, Tag ${day} von 30`), detail: L('Two minutes, if you like', 'Zwei Minuten, wenn du magst'), minutes: 2, mode: 'learn', screen: withIntro('chord', chordCheck), params: [b.chord, 'stay'] });
  }
  return steps;
}

function basePlan(now: number): Step[] {
  if (store.settings.instrument === 'guitar') return weekPlan(now);
  if (store.settings.instrument === 'voice') {
    const song = currentSongToSing();
    // the first time the range is found, so that everything after it lies in the voice; later a held tone warms it up
    const first: Step = rangeMeasured()
      ? { kind: 'warm', short: L('Warm up', 'Einsingen'), as: L('a held tone to warm up', 'ein gehaltener Ton zum Einsingen'), title: L('Hold a tone', 'Einen Ton halten'), detail: L('Five seconds on one note, as steady as you can', 'Fünf Sekunden auf einem Ton, so ruhig wie möglich'), minutes: 1, mode: 'learn', screen: withIntro('hold', holdTone), params: [] }
      : { kind: 'range', short: L('Range', 'Umfang'), as: L('finding your range', 'das Finden deines Umfangs'), title: L('Find your range', 'Deinen Umfang finden'), detail: L('A low note and a high one, both comfortable', 'Ein tiefer und ein hoher Ton, beide bequem'), minutes: 2, mode: 'learn', screen: withIntro('range', voiceRangeTest), params: [] };
    const match: Step = { kind: 'match', short: L('Tones', 'Töne'), as: L('matching tones', 'das Töne-Treffen'), title: L('Match the tone', 'Töne treffen'), detail: L('Five notes: listen, then sing each back', 'Fünf Töne: zuhören, dann jeden nachsingen'), minutes: 2, mode: 'learn', screen: withIntro('match', pitchMatch), params: [] };
    const intervals: Step = { kind: 'intervals', short: L('Intervals', 'Intervalle'), as: L('intervals', 'die Intervalle'), title: L('Intervals by ear', 'Intervalle nach Gehör'), detail: L('Four distances: hear the first note, sing the second', 'Vier Abstände: den ersten Ton hören, den zweiten singen'), minutes: 2, mode: 'learn', screen: withIntro('ear', earTraining), params: ['interval'] };
    const gym: Step = { kind: 'gym', short: L('Patterns', 'Muster'), as: L('a short game of sung patterns', 'ein kurzes Spiel mit gesungenen Mustern'), title: L('Voice gym', 'Stimmtraining'), detail: L('Steps, thirds and do-mi-sol, in keys that suit your voice', 'Schritte, Terzen und Do-mi-sol, in Tonarten, die zu deiner Stimme passen'), minutes: 3, mode: 'nf', screen: withIntro('run', nfRun), params: ['sing'] };
    const lesson: Step = { kind: 'song', short: L('Song', 'Song'), as: song.title, title: song.title, detail: describeSung(song.id), minutes: 4, mode: 'learn', screen: withIntro('sing', singLesson), params: [song.id] };
    return [first, match, intervals, gym, lesson];
  }
  if (store.settings.instrument === 'piano') {
    const piece = currentPiece();
    const pitch: Step = { kind: 'pitch', short: L('Pitch', 'Tonhöhe'), as: L('the pitch of the piano', 'die Tonhöhe des Klaviers'), title: L('Match the app to your piano', 'Die App auf dein Klavier einstellen'), detail: L('Play one A and hold it', 'Spiel ein A und halte es'), minutes: 1, mode: 'learn', screen: withIntro('tuner', tuner), params: ['piano'] };
    const gym: Step = { kind: 'fingers', short: L('Fingers', 'Finger'), as: L('a short game for the fingers', 'ein kurzes Spiel für die Finger'), title: L('Finger gym', 'Fingertraining'), detail: L('A short game for even fingers, counted in', 'Ein kurzes Spiel für gleichmäßige Finger, mit Einzählen'), minutes: 3, mode: 'nf', screen: withIntro('run', nfRun), params: ['keys'] };
    const lesson: Step = { kind: 'song', short: L('Piece', 'Stück'), as: piece.title, title: piece.title, detail: describe(pieceMaterial(piece)), minutes: 5, mode: 'learn', screen: hearFirst(withIntro('piano', pianoLesson)), params: [piece.id] };
    // a tune needs the fingers warm; chords need to be found first, and then the way from one to the next
    if ((piece.kind ?? 'melody') === 'melody') return [pitch, gym, earStep(true), lesson];
    const chords = todaysKeyChords();
    const check: Step = { kind: 'chords', short: L('Chords', 'Akkorde'), as: L('the chord check', 'der Akkord-Check'), title: L(`Chord check: ${chords.map((c) => chordName(c, true)).join(', ')}`, `Akkord-Check: ${chords.map((c) => chordName(c, true)).join(', ')}`), detail: L('Key by key, then all at once; no clock', 'Taste für Taste, dann alle zugleich; ohne Uhr'), minutes: 3, mode: 'learn', screen: withIntro('keys', keyCheck), params: chords };
    const changes: Step = { kind: 'changes', short: L('Changes', 'Wechsel'), as: L('the chord changes', 'die Akkordwechsel'), title: L('Chord changes', 'Akkordwechsel'), detail: L('One change without a clock, one calm minute, then a short game', 'Ein Wechsel ohne Uhr, eine ruhige Minute, dann ein kurzes Spiel'), minutes: 4, mode: 'nf', screen: withIntro('change', changesStep), params: ['kchanges'] };
    return piece.kind === 'chords' ? [pitch, check, changes, earStep(true), lesson] : [pitch, check, gym, earStep(true), lesson];
  }
  // the guitar's day is the week's (weekPlan, above)
  return weekPlan(now);
}

const fmt = (key: string, v: number): string => {
  const kind = kindOf(key);
  if (!isFinite(v) || !v) return '';
  if (kind === 'chord') return L(`${v.toFixed(1)} s for ${key.startsWith('chord:p.') ? 'the whole chord' : 'all strings'}`, `${v.toFixed(1)} s für ${key.startsWith('chord:p.') ? 'den ganzen Akkord' : 'alle Saiten'}`);
  if (kind === 'scale') return L(`${v.toFixed(1)} s for the scale`, `${v.toFixed(1)} s für die Tonleiter`);
  if (kind === 'pair') return L(`${Math.round(v)} changes a minute`, `${Math.round(v)} Wechsel pro Minute`);
  if (kind === 'finger') return `${Math.round(v)} bpm`;
  if (kind === 'pitch') return L(`${Math.round(v)} cents off on average`, `im Schnitt ${Math.round(v)} Cent daneben`);
  if (kind === 'tone') return L(`steady within ${Math.round(v)} cents`, `ruhig innerhalb von ${Math.round(v)} Cent`);
  if (kind === 'sing') return L(`${Math.round(v)} notes a minute on pitch`, `${Math.round(v)} Töne pro Minute getroffen`);
  return L(`${Math.round(v)}% of full speed`, `${Math.round(v)} % des vollen Tempos`);
};

/**
 * After a session on a song that is now on the shelf: the one to go on with, the first of the songs to choose from.
 * Null while the song is not on the shelf, or when nothing is left.
 */
export function nextAfter(inst: Instrument, id: string): { done: { id: string; title: string }; next: { id: string; title: string } } | null {
  if (!finished(inst, id)) return null;
  const done = everything(inst).find((x) => x.id === id);
  const next = songChoices(inst, 1)[0];
  return done && next ? { done: { id, title: done.title }, next: { id: next.id, title: next.title } } : null;
}

/**
 * Five minutes: the first step (tuning, the piano's pitch, a held tone) and the song. Counts as fully as the
 * whole session: on a busy day, a little is what keeps the habit. On the guitar a chord of tonight's part that the
 * hand has never tried takes the warm-up's place: the song asks for it a minute later. And every second evening an old
 * song that grows does, unless a visit is due: whoever only ever has five minutes would never get to it.
 */
export function shortPlan(): Step[] {
  let all = plan();
  const chord = all.find((s) => s.variant === 'chord' && !store.skills.get('chord:' + s.params[0]));
  if (chord && all.some((s) => s.kind === 'new')) all = [{ ...chordFocus(chord.params.slice(0, 1), findSong(currentId('guitar')).title), minutes: 2, screen: tunedChord }, ...all.filter((s) => s.kind === 'new')];
  else if (store.settings.instrument === 'guitar' && all[0].variant !== 'visit') {
    const now = Date.now();
    const evening = Math.max(-1, ...store.sessions.map(dayOf).filter((d) => d < dayOf(now)));
    const grows = focusOn(store.progress, evening) === 'grow' ? null : growStep(now);
    if (grows && all.some((s) => s.kind === 'new')) all = [{ ...grows, screen: tunedGrow }, ...all.filter((s) => s.kind === 'new')];
  }
  const id = currentId(store.settings.instrument);
  const song = all.find((s) => s.kind === 'new') ?? all.find((s) => s.params.length === 1 && s.params[0] === id) ?? all[all.length - 1];
  return [...new Set([all[0], song])].map((s) => (s === song ? { ...s, minutes: Math.min(s.minutes, 4) } : s));
}

export const session: Screen = (root, [how]) => {
  const inst = store.settings.instrument;
  const short = how === 'short';
  // a song chosen for tomorrow after a day that was done: played today, it begins today
  beginWeek(inst);
  const began = Date.now();
  /** remembers the step reached, so that leaving by mistake costs nothing */
  const mark = (step: number): void => {
    // a short session is not resumed as the long one: its steps are others
    if (short) return;
    store.progress[`session:${inst}:day`] = dayOf(Date.now());
    store.progress[`session:${inst}:step`] = step;
    store.save();
  };
  // begun anew before it is planned: a visit made earlier today is then a song in the groove, not measured twice
  if (how === 'new') {
    mark(0);
    history.replaceState(null, '', '#/session');
  }
  const steps = short ? shortPlan() : plan();
  const before: Record<string, SkillRecord> = JSON.parse(JSON.stringify(store.skills.data));
  /** where the song of the week stood when the session began, for what the end says changed */
  const arcBefore = inst === 'guitar' ? arcOf(inst, weekOf(inst)?.id ?? currentSong().id) : null;
  // today's encore is settled when the session opens: a part that comes into time in step 3 does not change it any more
  const encore = steps.find((s) => s.kind === 'encore');
  if (encore) noteTurn(encore, began);
  let i = short ? 0 : Math.min(resumeAt(inst), steps.length - 1);
  let cleanup: void | (() => void);
  let stopKeys: () => void = () => undefined;

  const rail = (at: number): string =>
    `<ol class="rail" aria-label="${L("Today's steps", 'Heutige Schritte')}">${steps.map((s, k) => `<li data-n="${k + 1}" class="${k < at ? 'done' : k === at ? 'cur' : ''}"${k === at ? ' aria-current="step"' : ''}><span>${esc(s.short)}</span></li>`).join('')}</ol>`;

  function show(): void {
    // nothing the step before had planned moves on any more, as when the router opens another screen
    stopAllLater();
    cleanup?.();
    cleanup = undefined;
    scrollTo(0, 0);
    if (i >= steps.length) {
      summary();
      return;
    }
    const step = steps[i];
    document.body.dataset.mode = step.mode;
    // on the evening the session began on, also when it runs past midnight: the next evening is to bring something else
    noteTurn(step, began);
    // a step goes on once: "Next step" pressed while its own move was pending, or a late callback of it,
    // must not skip the step after it
    let gone = false;
    const ctx: SessionCtx = {
      rail: rail(i),
      label: L(`Step ${i + 1} of ${steps.length}`, `Schritt ${i + 1} von ${steps.length}`),
      next: () => {
        if (gone) return;
        gone = true;
        i++;
        mark(i < steps.length ? i : 0);
        show();
      },
      after: steps[i + 1]?.as ?? L('the summary', 'die Zusammenfassung'),
      short,
    };
    cleanup = step.screen(root, step.params, ctx);
  }

  function summary(): void {
    document.body.dataset.mode = 'learn';
    const now = Date.now();
    store.sessions.push(now);
    // the start page says so until tomorrow: done for today, and what was measured
    store.progress[`session:${inst}:done`] = dayOf(now);
    // a finished song makes room for the next one
    const id = currentId(inst);
    let moved = '';
    let choices: Choice[] = [];
    const step = nextAfter(inst, id);
    if (step) {
      store.current[inst] = step.next.id;
      if (inst !== 'guitar') delete store.weeks[inst];
      moved = L(`${step.done.title} is at full speed. Next: ${step.next.title}.`, `${step.done.title} läuft im vollen Tempo. Als Nächstes: ${step.next.title}.`);
      choices = songChoices(inst);
    }
    store.save();
    // the guitar's day ends on the song of the week: what changed, then and now, and tomorrow
    if (inst === 'guitar') {
      stopKeys();
      const mins = Math.max(1, Math.round((now - began) / 60000));
      stopKeys = weekSummary(root, { inst, before: arcBefore, skillsBefore: before, minutes: mins, now });
      return;
    }
    const rows = Object.keys(store.skills.data)
      .map((key) => {
        const was = before[key];
        const is = store.skills.data[key];
        const levelUp = is.level > (was?.level ?? 0);
        const better = !was || is.best !== was.best || (is.strings ?? 0) > (was.strings ?? 0);
        if (!levelUp && !better) return '';
        const checked = kindOf(key) === 'chord' || kindOf(key) === 'scale' || kindOf(key) === 'pitch';
        const value = checked && is.level === 0 ? (kindOf(key) === 'chord' ? L(`${cleanStrings(key, is.strings ?? 0)} clean`, `${cleanStrings(key, is.strings ?? 0)} sauber`) : kindOf(key) === 'pitch' ? L('not every note found yet', 'noch nicht jeder Ton getroffen') : key.startsWith('scale:v.') ? L('not every note held yet', 'noch nicht jeder Ton gehalten') : L('not every key rang yet', 'noch nicht jede Taste hat geklungen')) : fmt(key, is.best);
        return `<li><span class="k2">${esc(skillLabel(key))}</span><span>${value}</span><span class="tag ${levelUp ? 'up' : ''}">${levelUp ? L(`level ${was?.level ?? 0} → ${is.level}`, `Stufe ${was?.level ?? 0} → ${is.level}`) : was ? L('best yet', 'neuer Bestwert') : L('first time', 'zum ersten Mal')}</span></li>`;
      })
      .filter(Boolean)
      .join('');
    const weakest = Object.keys(store.skills.data).sort((a, b) => store.skills.weight(b, now) - store.skills.weight(a, now))[0];
    const mins = Math.max(1, Math.round((now - began) / 60000));
    root.innerHTML = `<div class="page mid">
      <div><p class="kick">${weekLine(now)}</p>
        <h1>${L(`Done. ${mins} ${mins === 1 ? 'minute' : 'minutes'}.`, `Fertig. ${mins} ${mins === 1 ? 'Minute' : 'Minuten'}.`)}</h1></div>
      ${rows ? `<ul class="res">${rows}</ul>` : `<p class="note">${L('Nothing was measured this time. That is fine: the steps are still there tomorrow.', 'Diesmal wurde nichts gemessen. Das ist in Ordnung: Die Schritte sind morgen noch da.')}</p>`}
      ${moved ? `<p class="note"><b id="moved">${esc(moved)}</b></p>${chooseRow(choices, store.current[inst] ?? '')}` : weakest ? `<p class="note">${L(`<b>Tomorrow</b> comes back to ${esc(skillLabel(weakest))}.`, `<b>Morgen</b> geht es wieder um ${esc(skillLabel(weakest))}.`)}</p>` : ''}
      <div class="row"><a class="btn primary big" href="#/">${L('Finish', 'Abschließen')} <kbd>${L('Space', 'Leertaste')}</kbd></a><a class="btn big" href="#/nf">${L('Keep playing: a game', 'Weiterspielen: ein Spiel')}</a></div>
    </div>`;
    stopKeys();
    stopKeys = keys({ ' ': () => (location.hash = '/') });
    bindChoose(root, inst, (c) => ($('#moved', root).textContent = L(`Next: ${c.title}.`, `Als Nächstes: ${c.title}.`)));
    $('.btn.primary', root).focus();
  }

  show();
  return () => {
    cleanup?.();
    stopKeys();
  };
};
