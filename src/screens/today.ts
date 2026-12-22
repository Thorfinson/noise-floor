/**
 * The start page around the song of the week (the guitar, and the piano once it has a week): the song as the
 * title, its parts showing what sits and what comes today, one button to play, the band as a switch, the
 * player's own recordings then and now, the shelf of songs played whole, and today's set of four steps.
 * Without a song of the week the page asks for one: three that suit, or one of the player's own.
 */
import { dayMonth, L } from '../core/i18n';
import { store, type Instrument } from '../core/store';
import { findPiece, findSong } from '../music/content';
import { repertoire, shelfSaid } from '../music/review';
import { roleSaid, songChoices, underWay, type Choice } from '../music/choices';
import { formsSaid, formViews, reachedSince } from '../music/forms';
import { songProfile } from '../music/difficulty';
import { byLine } from '../music/labels';
import { CHORDS, chordName } from '../music/theory';
import { arcOf, chooseWeek, comesNext, fromTomorrow, materialOf, needsChoice, nextLabel, offersNext, weekOf, type Arc } from '../music/week';
import { dayOf, dayStart } from '../core/days';
import { $, $$, cap, esc, go, icon, keys } from '../ui/dom';
import type { SkillRecord } from '../core/skills';
import { bindPlan, planCard, weekLine } from './habit';
import type { EncoreId } from '../game/turns';
import { doneToday, encoreInstead, FOCUS_NAMES, fullPlan, plan, resumeAt, setEncore, setPlanned, type Step } from './session';
import { stepPicture } from './home';
import { bindThenNow, stopKept, thenNowPair, thenNowRows } from './thennow';

/** Shows the page again after something it depends on has changed. */
const refresh = (): void => void dispatchEvent(new HashChangeEvent('hashchange'));
/** The set on show as a list to change: which steps the player keeps. Kept while the app is open. */
let editing = false;

/** Another encore instead of today's, as the button under it says it. */
const insteadLabel = (id: EncoreId): string => (id === 'free' ? L('Play Freestyle instead', 'Lieber Freestyle spielen') : id === 'dares' ? L('Play Dares instead', 'Lieber Mutproben spielen') : L("Play tonight's game instead", 'Lieber die Nacht von heute spielen'));

/**
 * A step as the list of the plan names it. What takes turns is left out or kept as a whole: the box beside it must
 * not carry the name of tonight's game or chord.
 */
function planned(st: Step): { title: string; detail: string } {
  if (!st.variant || st.variant === 'whole') return st;
  if (st.kind === 'warm') return { title: st.short, detail: L('A song you know, in the groove or from cold', 'Ein Song, den du kannst, im Groove oder aus dem Stand') };
  if (st.kind === 'encore') return { title: st.short, detail: L("Tonight's game, Freestyle or Dares, in turn", 'Die Nacht von heute, Freestyle oder Mutproben, reihum') };
  if (st.kind !== 'focus') return st;
  const [a, b, c, d, e] = (['chord', 'strum', 'grow', 'change', 'ear'] as const).map((k) => FOCUS_NAMES[k]());
  return { title: st.short, detail: cap(L(`${a}, ${b}, ${c}, ${d} or ${e}, in turn`, `${a}, ${b}, ${c}, ${d} oder ${e}, reihum`)) };
}

/** What a band choice is called on the switch. */
const BANDS = (): ['phones' | 'speakers' | 'click', string, string][] => [
  ['phones', L('Full band', 'Volle Band'), L('For headphones: drums, bass, organ and a lead', 'Für Kopfhörer: Schlagzeug, Bass, Orgel und eine Stimme')],
  ['speakers', L('Speaker band', 'Lautsprecher-Band'), L('Through speakers: a band that keeps out of what the microphone listens for', 'Über Lautsprecher: eine Band, die dem Mikrofon nicht in die Quere kommt')],
  ['click', L('Click', 'Klick'), L('The click alone', 'Nur der Klick')],
];

export const bandSwitch = (): string =>
  `<span class="wsong-band" role="group" aria-label="${L('What plays along', 'Was mitspielt')}">${BANDS()
    .map(([k, name, title]) => `<button type="button" data-band="${k}" aria-pressed="${store.settings.band === k}" title="${esc(title)}">${esc(name)}</button>`)
    .join('')}</span>`;

export function bindBandSwitch(root: HTMLElement, after = refresh): void {
  $$<HTMLButtonElement>('[data-band]', root).forEach(
    (b) =>
      (b.onclick = () => {
        store.settings.band = b.dataset.band as 'phones' | 'speakers' | 'click';
        store.save();
        after();
      }),
  );
}

/** What the hands know already of a part nobody has played yet: the chords of the one before it, or chords of the song played before. */
function knownFrom(a: Arc, part: number): string {
  const m = materialOf(a.inst, a.id);
  if (!m || part < 1) return '';
  const chords = (i: number): string[] | null => {
    const all = a.parts[i].lines.flatMap((k) => m.lines[k].steps.map((s) => s.chord));
    return all.every((c): c is string => !!c) ? [...new Set(all)] : null;
  };
  const here = chords(part);
  const before = a.parts.slice(0, part).map((_, i) => chords(i) ?? []);
  if (!here) return '';
  const was = a.parts[part - 1];
  if (here.every((c) => before[part - 1].includes(c))) return was.name === '1' ? L('the same chords as the first', 'dieselben Akkorde wie die erste') : L(`the same chords as ${was.said}`, `dieselben Akkorde wie ${was.said}`);
  return here.every((c) => before.flat().includes(c)) ? L('chords you know from the song already', 'Akkorde, die du aus dem Song schon kennst') : '';
}

/** One sentence on where the song stands: what sits, and what today brings. Only what was played itself counts as learned. */
export function arcSentence(a: Arc): string {
  const n = a.next;
  if (n.kind === 'done') return L('It is on your shelf. Time for a new song.', 'Er steht im Regal. Zeit für einen neuen Song.');
  if (n.kind === 'whole') {
    if (n.tempo >= 100 && a.parts.every((p) => p.clicked === p.lines.length)) return L('Every part sits. Today: the whole song, with the band.', 'Alle Teile sitzen. Heute: der ganze Song, mit Band.');
    const full = L('full speed', 'volles Tempo');
    const at = n.tempo < 100 ? L(`at ${n.tempo}%`, `bei ${n.tempo} %`) : L('at full speed', 'im vollen Tempo');
    const was = a.last < 100 ? L(`At ${a.last}%`, `Bei ${a.last} %`) : L('At full speed', 'Im vollen Tempo');
    if (a.broke && n.tempo < a.last) return L(`${was} it broke. Today once more at ${n.tempo}%, then ${a.last < 100 ? `${a.last}%` : full}.`, `${was} ging es schief. Heute noch einmal bei ${n.tempo} %, dann ${a.last < 100 ? `${a.last} %` : full}.`);
    if (a.broke) return L(`${was} it did not hold yet. Today: the whole song once more.`, `${was} hielt er noch nicht. Heute: noch einmal der ganze Song.`);
    return a.held ? L(`It holds at ${a.held}%. Today: the whole song ${at}.`, `Er hält bei ${a.held} %. Heute: der ganze Song ${at}.`) : L(`Today: the whole song, start to end, ${at}.`, `Heute: der ganze Song, von Anfang bis Ende, ${at}.`);
  }
  const p = a.parts[n.part];
  const before = n.part > 0 ? a.parts[n.part - 1] : null;
  if (n.again) {
    const was = a.last < 100 ? L(`At ${a.last}%`, `Bei ${a.last} %`) : L('At full speed', 'Im vollen Tempo');
    return L(`${was} the whole song did not hold. Today: ${p.said}, line by line with the click. Next time all of it again.`, `${was} hielt der ganze Song nicht. Heute: ${p.said}, Zeile für Zeile mit Klick. Beim nächsten Mal wieder alles.`);
  }
  if (n.kind === 'click') {
    if (p.learned === p.lines.length) return L(`${p.label}: learned. Today in time, with the band.`, `${p.label}: gelernt. Heute im Takt, mit Band.`);
    const known = p.learned ? '' : knownFrom(a, n.part);
    return known ? L(`${p.label}: ${known}. Today straight in time, with the band.`, `${p.label}: ${known}. Heute gleich im Takt, mit Band.`) : L(`Today: ${p.said}, in time, with the band.`, `Heute: ${p.said}, im Takt, mit Band.`);
  }
  if (p.learned > 0) return L(`${p.label}: ${p.learned} of ${p.lines.length} lines ${p.learned === 1 ? 'sits' : 'sit'}. Today the next.`, `${p.label}: ${p.learned} von ${p.lines.length} Zeilen ${p.learned === 1 ? 'sitzt' : 'sitzen'}. Heute die nächste.`);
  if (before) {
    // only what is in time all through "runs with the band"; the rest comes along in the whole song
    if (before.clicked === before.lines.length) return L(`${cap(before.said)} runs with the band. Today: ${p.said}.`, `${cap(before.said)} läuft mit Band. Heute: ${p.said}.`);
    const it = before.name === '1' ? L('The first', 'Die erste') : cap(before.said);
    return L(`On to ${p.said}. ${it} comes back in the whole song.`, `Heute: ${p.said}. ${it} kommt im ganzen Song wieder.`);
  }
  return p.name === 'All' ? L('Today: the first lines, line by line.', 'Heute: die ersten Zeilen, Zeile für Zeile.') : L(`Today: ${p.said}, line by line.`, `Heute: ${p.said}, Zeile für Zeile.`);
}

/** After the third evening on the whole song: the next song beside it. Nothing is given up, the one under way keeps its place. */
const nextSongButton = (): string => `<a class="btn" id="nextsong" href="#/week">${L('Take the next song, this one stays under way', 'Nimm den nächsten Song, dieser läuft weiter')}</a>`;

/** Over the title: done for today, which day it is with the song, or since when, once that is more than a week. */
function daySaid(a: Arc, inst: Instrument, done: boolean, ahead: boolean): string {
  if (ahead) return L('done for today · from tomorrow', 'geschafft · ab morgen');
  if (done) return L('done for today', 'heute geschafft');
  if (a.day <= 7) return L(`day ${a.day} of your week with`, `Tag ${a.day} deiner Woche mit`);
  const since = dayMonth(dayStart(weekOf(inst)!.start));
  return inst === 'piano' ? L(`with this piece since ${since}`, `mit diesem Stück seit dem ${since}`) : L(`with this song since ${since}`, `mit diesem Song seit dem ${since}`);
}

/** A song that was chosen for tomorrow: when it begins, or goes on, and with what. */
function aheadSentence(a: Arc): string {
  const begun = a.runs > 0 || a.parts.some((p) => p.learned > 0);
  return `${begun ? L('It goes on tomorrow.', 'Morgen geht es weiter.') : L('It begins tomorrow.', 'Morgen geht es los.')} ${nextLabel(a)}.`;
}

/** The song in its parts: what sits (in time), what is today, and the whole song with its recording at the end. `ahead`: it begins tomorrow. */
export function formStrip(a: Arc, ahead = false): string {
  const n = a.next;
  const day = ahead ? L('tomorrow', 'morgen') : L('today', 'heute');
  const cell = (cls: string, title: string, sub: string): string => `<li class="${cls}"><b>${esc(title)}</b><span>${esc(sub)}</span></li>`;
  const parts = a.parts.map((p, i) => {
    const today = (n.kind === 'learn' || n.kind === 'click') && n.part === i;
    // a part that is in time but broke in the whole song is today's once more
    const again = today && n.kind === 'click' && !!n.again;
    const sits = p.clicked === p.lines.length && !again;
    const sub = sits ? L('in time ✓', 'im Takt ✓') : again ? (ahead ? L('tomorrow, once more', 'morgen noch einmal') : L('today, once more', 'heute noch einmal')) : today ? day : p.learned === p.lines.length ? L('learned', 'gelernt') : p.learned ? L(`${p.learned} of ${p.lines.length} lines`, `${p.learned} von ${p.lines.length} Zeilen`) : L(`${p.lines.length} ${p.lines.length === 1 ? 'line' : 'lines'}`, `${p.lines.length} ${p.lines.length === 1 ? 'Zeile' : 'Zeilen'}`);
    return cell(sits ? 'sits' : today ? 'today' : '', p.label, sub);
  });
  const whole = cell(a.whole ? 'sits' : n.kind === 'whole' ? 'today' : 'ahead', L('Whole song', 'Ganzer Song'), a.whole ? L('on the shelf ✓', 'im Regal ✓') : n.kind === 'whole' ? (n.tempo < 100 ? L(`${day} at ${n.tempo}%`, `${day} bei ${n.tempo} %`) : L(`${day}, recorded`, `${day}, aufgenommen`)) : a.held ? L(`held at ${a.held}%`, `hielt bei ${a.held} %`) : L('then recorded', 'dann aufgenommen'));
  return `<ol class="wsong-form" aria-label="${L('The song in its parts', 'Der Song in Teilen')}">${parts.join('')}${whole}</ol>`;
}

/** The songs on the shelf as spines, a mark at the foot for every form a song can have, the song of the week as an empty place at the end (none once it stands there itself). */
function shelf(inst: Instrument, weekTitle: string): string {
  const items = repertoire(inst).slice(-7);
  const hues = ['#7d4a5e', '#2f5d6b', '#b9792a', '#4c5a8a', '#6b7d4a', '#8a4c4c', '#4a6b6b'];
  const spines = items
    .map((r, i) => {
      const forms = inst === 'guitar' ? formViews(r.id) : [];
      const said = forms.length ? `${r.title}: ${formsSaid(r.id)}` : r.title;
      const marks = forms.length ? `<i class="wsong-marks" aria-hidden="true">${forms.map((f) => `<s${f.state === 'reached' ? ' class="on"' : ''}></s>`).join('')}</i>` : '';
      return `<a class="wsong-spine${marks ? ' grows' : ''}" href="#/songs/${encodeURIComponent(r.id)}" style="--c:${hues[i % hues.length]};--h:${58 + ((i * 7) % 14) + (marks ? 14 : 0)}px" title="${esc(said)}" aria-label="${esc(said)}"><span>${esc(r.title)}</span>${marks}</a>`;
    })
    .join('');
  return `<div class="wsong-shelf" aria-label="${L('Your shelf', 'Dein Regal')}">${spines}${weekTitle ? `<span class="wsong-spine empty" style="--h:56px" title="${esc(weekTitle)}"><span>${esc(weekTitle)}</span></span>` : ''}</div>`;
}

/** The chords of a song as chips. */
const chips = (ids: string[], piano = false): string => `<span class="chips2">${ids.slice(0, 5).map((c) => `<b class="chipn">${esc(chordName(c, piano))}</b>`).join('')}</span>`;

/** The star of a song: filled when it is on. A starred song is offered when the next one is chosen. */
const starButton = (inst: Instrument, id: string, title: string): string => {
  const on = store.isFav(inst, id);
  return `<button class="btn quiet star" type="button" data-fav="${esc(id)}" aria-pressed="${on}" aria-label="${esc(L(`Favourite: ${title}`, `Favorit: ${title}`))}">${on ? '★' : '☆'}</button>`;
};

/**
 * Asks for the next song: three that suit the player now, each with what it is offered for and what it asks, under
 * them the one that was begun and has come furthest, and the way to bring one's own. Used on the start page when
 * there is none, and on its own page (#/week) to change it. `shown`: the songs passed over with "Three others".
 * `done`: the song that has just reached the shelf, said over the question.
 */
export function chooseView(inst: Instrument, opts: { first?: boolean; done?: string; shown?: string[] } = {}): string {
  const shown = opts.shown ?? [];
  const piano = inst === 'piano';
  let way = underWay(inst);
  let out = [...shown, ...(way ? [way.id] : [])];
  let choices = songChoices(inst, 3, out);
  // the last one there is stands among the cards, not under an empty page
  if (way && !choices.length) {
    way = null;
    out = shown;
    choices = songChoices(inst, 3, out);
  }
  const more = shown.length > 0 || songChoices(inst, 1, [...out, ...choices.map((c) => c.id)]).length > 0;
  const card = (c: Choice, i: number): string => {
    const x = piano ? findPiece(c.id) : findSong(c.id);
    const ids = piano ? [] : songProfile(findSong(c.id)).chords;
    const by = c.by ? byLine(c.by, c.id) : '';
    // where a starred song would stand: said until there is one
    const hint =
      c.role === 'other' && i === 2 && !shown.length && !choices.some((k) => k.star) && !(way && store.isFav(inst, way.id))
        ? `<p class="note">${piano ? L('A star ☆ in <a href="#/songs">the list of pieces</a> puts a piece here.', 'Ein Stern ☆ in <a href="#/songs">der Stückliste</a> holt ein Stück hierher.') : L('A star ☆ in <a href="#/songs">the song list</a> puts a song here.', 'Ein Stern ☆ in <a href="#/songs">der Songliste</a> holt einen Song hierher.')}</p>`
        : '';
    return `<article class="wsong-pick${i === 0 ? ' first' : ''}"><div class="wsong-pickhead">${ids.length ? chips(ids) : ''}${starButton(inst, x.of ?? c.id, c.title)}</div><div class="wsong-pickbody"><p class="kick">${esc(roleSaid(c, i))}</p><h3>${esc(c.title)}</h3>${by ? `<p class="by">${esc(by)}</p>` : ''}<p class="why">${esc(c.why)}</p><div class="row"><button class="btn${i === 0 ? ' primary' : ''}" data-week="${esc(c.id)}">${piano ? L('This one', 'Dieses') : L('This one', 'Diesen')}${i === 0 ? ` <kbd>${L('Space', 'Leertaste')}</kbd>` : ''}</button><a class="btn quiet" data-hear href="#/songs/${encodeURIComponent(c.id)}">${L('Listen', 'Reinhören')}</a></div>${hint}</div></article>`;
  };
  const none = !choices.length;
  const kick = opts.done ? esc(opts.done) : opts.first ? L('Start here', 'Fang hier an') : piano ? L('Your next piece', 'Dein nächstes Stück') : L('Your next song', 'Dein nächster Song');
  const ask = none
    ? piano ? L('Every piece of the book is on your shelf.', 'Alle Stücke des Buchs stehen in deinem Regal.') : L('Every song of the book is on your shelf.', 'Alle Songs des Buchs stehen in deinem Regal.')
    : piano ? L('Which piece next?', 'Welches Stück als Nächstes?') : L('Which song next?', 'Welcher Song als Nächstes?');
  const lede = none
    ? piano ? L('Bring one of your own: type its notes.', 'Bring ein eigenes mit: Tipp seine Töne ein.') : L('Bring one of your own: paste its chord sheet.', 'Bring einen eigenen mit: Füg sein Akkordblatt ein.')
    : piano ? L('Three evenings if it runs, longer if it needs them. At the end you play it whole.', 'Drei Abende, wenn es läuft, sonst länger. Am Ende spielst du es ganz.') : L('Three evenings if it runs, longer if it needs them. At the end you play it whole and record it.', 'Drei Abende, wenn es läuft, sonst länger. Am Ende spielst du ihn ganz und nimmst ihn auf.');
  const space = ` <kbd>${L('Space', 'Leertaste')}</kbd>`;
  return `<section class="paper herosheet wsong-choose">
      <p class="kick">${kick}</p>
      <div class="wsong-ask"><h1>${ask}</h1>${more && !none ? `<button class="btn quiet" type="button" id="others">${L('Three others', 'Drei andere')}</button>` : ''}
        <p class="lede">${lede}</p></div>
    </section>
    ${none ? '' : `<div class="wsong-picks">${choices.map(card).join('')}</div>`}
    ${way ? `<section class="paper wsong-own wsong-way"><p><span class="note">${L('Under way:', 'Schon unterwegs:')}</span> <b>${esc(way.title)}</b>, ${esc(way.said)}.</p><div class="row"><button class="btn" type="button" data-goon="${esc(way.id)}">${L('Go on', 'Weitermachen')}</button></div></section>` : ''}
    ${opts.first && !Object.keys(store.skills.data).some((k) => k.startsWith('chord:') && !k.startsWith('chord:p.')) ? `<section class="paper wsong-own"><div><h2>${L('Played before?', 'Schon mal gespielt?')}</h2><p class="note">${L('Strum the chords you know: what rings is skipped from then on.', 'Schlag die Akkorde an, die du kannst: Was klingt, wird ab dann übersprungen.')}</p></div><div class="row"><a class="btn" href="#/placement">${L('Play what you know', 'Vorspielen, was du kannst')}</a></div></section>` : ''}
    ${
      piano
        ? `<section class="paper wsong-own"><div><h2>${L('Or your own melody', 'Oder deine eigene Melodie')}</h2><p class="note">${L('Type its notes by name. It stays on this computer.', 'Tipp ihre Töne mit Namen ein. Sie bleibt auf diesem Computer.')}</p></div><div class="row"><a class="btn${none ? ' primary' : ''}" href="#/import/notes/next">${L('Type a melody', 'Melodie eintippen')}${none ? space : ''}</a><a class="btn quiet" href="#/songs">${L('All pieces', 'Alle Stücke')}</a></div></section>`
        : `<section class="paper wsong-own"><div><h2>${L('Or your own song', 'Oder dein eigener Song')}</h2><p class="note">${L('Paste the chords over the words, as song sites show them. It stays on this computer.', 'Füg die Akkorde über dem Text ein, so wie Songseiten sie zeigen. Er bleibt auf diesem Computer.')}</p></div><div class="row"><a class="btn${none ? ' primary' : ''}" href="#/import/sheet/next">${L('Paste a chord sheet', 'Akkordblatt einfügen')}${none ? space : ''}</a><a class="btn quiet" href="#/songs">${L('All songs', 'Alle Songs')}</a></div></section>`
    }`;
}

/**
 * What "Three others" had passed over when one of the three on show was opened to listen to: whoever comes back
 * finds the same three, not the first ones. It holds until another song is taken.
 */
let left: { inst: Instrument; week?: string; shown: string[] } | null = null;

/** Puts the question on the page and makes it work: one is taken, starred, or three others are shown. Returns its cleanup. */
function askWeek(root: HTMLElement, inst: Instrument, opts: { first?: boolean; done?: string }, then: () => void): () => void {
  let shown: string[] = left && left.inst === inst && left.week === store.weeks[inst]?.id ? left.shown : [];
  left = null;
  let off = (): void => undefined;
  const pick = (id: string): void => {
    chooseWeek(inst, id);
    then();
  };
  const paint = (): void => {
    off();
    root.innerHTML = `<div class="page bare todayp">${chooseView(inst, { ...opts, shown })}</div>`;
    const cards = $$<HTMLButtonElement>('[data-week]', root);
    cards.forEach((b) => (b.onclick = () => pick(b.dataset.week!)));
    $$<HTMLButtonElement>('[data-goon]', root).forEach((b) => (b.onclick = () => pick(b.dataset.goon!)));
    $$('[data-hear]', root).forEach((a) => (a.onclick = () => void (left = { inst, week: store.weeks[inst]?.id, shown })));
    $$<HTMLButtonElement>('[data-fav]', root).forEach(
      (b) =>
        (b.onclick = (e) => {
          const on = store.toggleFav(inst, b.dataset.fav!);
          store.save();
          b.setAttribute('aria-pressed', String(on));
          b.textContent = on ? '★' : '☆';
          // clicked with the mouse it gives the focus back: Space still takes the first song
          if (e.detail) b.blur();
        }),
    );
    const others = root.querySelector<HTMLButtonElement>('#others');
    if (others)
      others.onclick = () => {
        const way = root.querySelector<HTMLElement>('[data-goon]')?.dataset.goon;
        const next = [...shown, ...cards.map((b) => b.dataset.week!)];
        // through the whole book: from the beginning again
        shown = songChoices(inst, 1, way ? [...next, way] : next).length ? next : [];
        paint();
        // the new first one, so that Space takes it and it is read out
        root.querySelector<HTMLButtonElement>('[data-week]')?.focus();
      };
    off = keys({ ' ': () => (cards[0] ? pick(cards[0].dataset.week!) : go(inst === 'piano' ? '/import/notes/next' : '/import/sheet/next')) });
  };
  paint();
  return () => off();
}

/** #/week: choose another song. */
export const weekPage = (root: HTMLElement): (() => void) => {
  const inst = store.settings.instrument === 'piano' ? 'piano' : 'guitar';
  return askWeek(root, inst, {}, () => go('/'));
};

/** The start page of an instrument with a week. Returns its cleanup. */
export function weekHome(root: HTMLElement, inst: Instrument, now = Date.now()): () => void {
  if (needsChoice(inst, now)) {
    const done = arcOf(inst);
    const first = !store.sessions.length;
    return askWeek(root, inst, { first, done: done?.whole ? L(`${done.title} is on your shelf`, `${done.title} steht in deinem Regal`) : undefined }, refresh);
  }
  const a = arcOf(inst, undefined, now)!;
  // chosen on a day that was done: its first day is tomorrow, and the page shows tomorrow's steps, none of them done
  const ahead = fromTomorrow(inst, now);
  const day = ahead ? dayStart(dayOf(now) + 1) : now;
  const steps: Step[] = plan(day);
  const at = ahead ? 0 : Math.min(resumeAt(inst, now), steps.length - 1);
  const done = doneToday(inst, now) && !at && !ahead;
  // on the shelf, and tonight's session is still open: the next song is asked for once it is through
  const waits = a.next.kind === 'done' && at > 0;
  // the song's own step is behind the player this evening: what is said about it is the next evening's
  const behind = !ahead && (done || steps.slice(0, at).some((x) => x.kind === 'new'));
  /** the game the player can have as the encore instead, until the day's session is through */
  const instead = inst === 'guitar' && !done && !ahead ? encoreInstead(a, now) : null;
  /** once the song's step is behind the player the strip shows tomorrow's evening, as the sentence over it does */
  const strip = (behind && arcOf(inst, a.id, dayStart(dayOf(now) + 1))) || a;
  const minutes = steps.reduce((s, st) => s + st.minutes, 0);
  const weekday = new Date(now).toLocaleDateString(L('en', 'de'), { weekday: 'long' });
  const pair = thenNowPair(inst, a.id);
  const freePart = a.next.kind === 'learn' || a.next.kind === 'click' ? Math.max(0, a.next.part - (a.next.kind === 'learn' ? 1 : 0)) : 0;
  const free = inst === 'guitar' ? `#/groove/${encodeURIComponent(a.id)}/free/${freePart}` : '#/songs';
  root.innerHTML = `<div class="page bare todayp">
    <div class="wsong-top">
      <section class="paper herosheet wsong-hero">
        <p class="kick">${esc(weekday)} · ${esc(daySaid(a, inst, done, ahead))}</p>
        <h1>${esc(a.title)}</h1>
        <p class="lede">${esc(ahead ? aheadSentence(a) : waits ? L('It is on your shelf.', 'Er steht in deinem Regal.') : behind ? `${L('Next time:', 'Beim nächsten Mal:')} ${comesNext(inst, a.id, now)}.` : arcSentence(a))}</p>
        ${formStrip(strip, ahead || behind)}
        <div class="row heroacts">${
          ahead
            ? `<a class="btn primary big" id="go" href="#/songs/${encodeURIComponent(a.id)}">${L('Listen to it', 'Hör ihn dir an')} <kbd>${L('Space', 'Leertaste')}</kbd></a><a class="btn quiet big" id="startnow" href="#/session/new">${L('Start now', 'Jetzt schon anfangen')}</a>`
            : done
            ? `<a class="btn primary big" id="go" href="${free}">${L('Keep playing, with the band', 'Weiterspielen, mit Band')} <kbd>${L('Space', 'Leertaste')}</kbd></a><a class="btn big" href="#/session/new">${L('Another round', 'Noch eine Runde')}</a>`
            : `<a class="btn primary big" id="go" href="#/session">${waits ? esc(L(`Go on: ${steps[at].as}`, `Weiter: ${steps[at].as}`)) : at ? L(`Go on at step ${at + 1}`, `Weiter mit Schritt ${at + 1}`) : L('Play', 'Spielen')} <kbd>${L('Space', 'Leertaste')}</kbd></a>${at ? `<a class="btn big" id="anew" href="#/session/new">${L('From the start', 'Von vorn')}</a>` : `<a class="btn big" id="short" href="#/session/short">${L('Only 5 minutes', 'Nur 5 Minuten')}</a>`}`
        }${!ahead && offersNext(a) ? nextSongButton() : ''}</div>
        <div class="wsong-bandrow">${inst === 'guitar' ? bandSwitch() : ''}<span class="weekrow">${weekLine(now)}</span></div>
      </section>
      <section class="paper wsong-listen">
        <p class="kick">${L('Listen', 'Hör mal')}</p>
        ${pair ? `<h2>${L('Then and now', 'Damals und jetzt')}</h2>${thenNowRows(inst, pair, now)}` : `<h2>${L('Your sound', 'Dein Klang')}</h2><p class="note">${L('From your first line with the click on, the app keeps your first take and your latest. Here you hear them side by side.', 'Ab deiner ersten Zeile mit Klick behält die App deine erste und deine letzte Aufnahme. Hier hörst du sie nebeneinander.')}</p>`}
        <p class="note wsong-shelfsaid">${(() => {
          const said = shelfSaid(inst);
          return said ? L(`Your shelf: ${said}.`, `Dein Regal: ${said}.`) : L('Your shelf: the songs you can play whole will stand here.', 'Dein Regal: Hier stehen die Songs, die du ganz spielen kannst.');
        })()}</p>
        ${shelf(inst, a.whole ? '' : a.title)}
      </section>
    </div>
    <section class="paper routesheet" aria-labelledby="seth">
      <div class="sectitle"><h2 id="seth">${ahead ? L(`Tomorrow · ${minutes} minutes`, `Morgen · ${minutes} Minuten`) : done ? L('Today', 'Heute') : L(`Today · ${minutes} minutes`, `Heute · ${minutes} Minuten`)}</h2><span class="row">${editing || at ? '' : `<button class="btn quiet" id="editplan">${L('Change the plan', 'Plan ändern')}</button>`}<a href="#/week">${L('Another song', 'Anderer Song')}</a></span></div>
      ${
        editing && !at
          ? `<ol class="plan editing" aria-label="${L('The steps of your plan', 'Die Schritte deines Plans')}">${fullPlan(day)
              .map((st) => {
                const on = !(store.planOff[inst] ?? []).includes(st.kind);
                return `<li class="${on ? '' : 'off'}"><label class="pl"><input type="checkbox" data-kind="${esc(st.kind)}"${on ? ' checked' : ''}><div><b>${esc(planned(st).title)}</b><small>${esc(planned(st).detail)}</small></div></label><span class="t">${st.minutes} min</span></li>`;
              })
              .join('')}</ol>
            <p class="note">${L('Leave out what you do not need: the plan stays so every day until you bring a step back.', 'Lass weg, was du nicht brauchst: Der Plan bleibt jeden Tag so, bis du einen Schritt zurückholst.')}</p>
            <div class="row"><button class="btn" id="plandone">${L('Done', 'Fertig')}</button></div>`
          : `<ol class="plan route" aria-label="${ahead ? L("Tomorrow's steps", 'Die Schritte von morgen') : L("Today's steps", 'Heutige Schritte')}">${steps.map((st, i) => `<li class="${done || i < at ? 'done' : i === at && !ahead ? 'cur' : ''}"><span class="n">${done || i < at ? icon('check') : i + 1}</span><span class="pic" aria-hidden="true">${stepPicture(st)}</span><div><b>${esc(st.title)}</b><small>${esc(st.detail)}</small>${instead && st.kind === 'encore' && i >= at ? `<button class="linkbtn" id="encswap">${insteadLabel(instead.id)}</button>` : ''}</div><span class="t">${st.minutes} min</span></li>`).join('')}</ol>${!at && (store.planOff[inst] ?? []).length ? `<p class="note planrow">${L(`${(store.planOff[inst] ?? []).length} left out by you`, `${(store.planOff[inst] ?? []).length} von dir weggelassen`)}</p>` : ''}`
      }
      <p class="note wsong-after">${ahead ? '' : `${L('Then:', 'Danach:')} <a href="${free}">${L('play on freely, with the band', 'frei weiterspielen, mit Band')}</a>`}${!store.barre && inst === 'guitar' ? `${ahead ? '' : ' · '}<button class="linkbtn" id="barrego">${L('Start the barre project (30 days, 2 minutes)', 'Barré-Projekt starten (30 Tage, 2 Minuten)')}</button>` : ''}</p>
    </section>
  </div>`;
  bindBandSwitch(root);
  bindThenNow(root);
  // the player's own plan: steps left out or brought back
  const edit = root.querySelector<HTMLButtonElement>('#editplan');
  if (edit)
    edit.onclick = () => {
      editing = true;
      refresh();
    };
  const pd = root.querySelector<HTMLButtonElement>('#plandone');
  if (pd)
    pd.onclick = () => {
      editing = false;
      refresh();
    };
  $$<HTMLInputElement>('.plan.editing input[data-kind]', root).forEach(
    (b) =>
      (b.onchange = () => {
        setPlanned(b.dataset.kind!, b.checked);
        refresh();
      }),
  );
  const sw = root.querySelector<HTMLButtonElement>('#encswap');
  if (sw && instead)
    sw.onclick = () => {
      setEncore(instead);
      // the page is made anew, which goes to its top: on a phone the steps are further down
      const y = scrollY;
      refresh();
      scrollTo(0, y);
    };
  const bg = root.querySelector<HTMLButtonElement>('#barrego');
  if (bg)
    bg.onclick = () => {
      // the small shape first where the app shows small shapes: the way to the full barre goes through it
      const chord = store.settings.smallShapes && CHORDS['F#m-easy'] ? 'F#m-easy' : 'F#m';
      store.barre = { chord, start: dayOf(now), rings: {} };
      store.save();
      refresh();
    };
  const goNow = (): void => go(ahead ? `/songs/${encodeURIComponent(a.id)}` : done ? free.slice(1) : '/session');
  const stopKeys = keys({ ' ': goNow, Enter: goNow });
  return () => {
    stopKeys();
    stopKept();
  };
}

/**
 * The end of a day with the song of the week: one sentence for what changed (the chorus sits, the song is on
 * the shelf), the first and the latest recording to hear side by side, up to three things that got better as
 * sentences, and what tomorrow brings. Then play on freely with the band, or finish.
 */
export function weekSummary(root: HTMLElement, o: { inst: Instrument; before: Arc | null; skillsBefore: Record<string, SkillRecord>; minutes: number; now: number }): () => void {
  const a = arcOf(o.inst, o.before?.id, o.now);
  if (!a) return () => undefined;
  const b = o.before;
  // the headline: the biggest step the song made today
  let head = L('Well played.', 'Gut gespielt.');
  if (a.whole && b && !b.whole) head = L(`${a.title} is on your shelf.`, `${a.title} steht in deinem Regal.`);
  else if (b && a.held > b.held) head = L(`The whole song holds at ${a.held}%.`, `Der ganze Song hält bei ${a.held} %.`);
  else if (b && a.runs === 1 && !b.runs) head = L('The whole song, for the first time.', 'Der ganze Song, zum ersten Mal.');
  else if (b && a.runs > b.runs) head = L('The whole song, start to end.', 'Der ganze Song, von Anfang bis Ende.');
  else if (b)
    for (let i = a.parts.length - 1; i >= 0; i--) {
      const p = a.parts[i];
      const was = b.parts[i];
      if (!was) continue;
      if (p.clicked === p.lines.length && was.clicked < was.lines.length) {
        head = L(`${cap(p.said)} runs in time.`, `${cap(p.said)} läuft im Takt.`);
        break;
      }
      // only a part something of was played today; of that one the lines count as the lesson counted them
      if (p.learned > was.learned && p.sits === p.lines.length && was.sits < was.lines.length) {
        head = L(`${cap(p.said)} sits.`, `${cap(p.said)} sitzt.`);
        break;
      }
      if (p.learned > was.learned) {
        head = L(`${p.label}: ${p.sits} of ${p.lines.length} lines ${p.sits === 1 ? 'sits' : 'sit'}.`, `${p.label}: ${p.sits} von ${p.lines.length} Zeilen ${p.sits === 1 ? 'sitzt' : 'sitzen'}.`);
        break;
      }
    }
  // what got better, as sentences: an old song that has grown first, then changes in seconds, chords that ring now, lines faster
  const grown = o.inst === 'guitar' ? reachedSince(o.now - o.minutes * 60000 - 60000) : [];
  if (grown.length && head === L('Well played.', 'Gut gespielt.')) head = L(`${grown[0].title} has grown.`, `${grown[0].title} ist gewachsen.`);
  const gains: { big: string; say: string }[] = grown.map((g) => ({
    big: cap(g.name),
    say: g.form === 'strum' ? L(`${g.title}, whole, at full speed`, `${g.title}, ganz, im vollen Tempo`) : g.form === 'memory' ? L(`${g.title}, in the dark`, `${g.title}, im Dunkeln`) : L(`${g.title}, words and chords`, `${g.title}, Text und Akkorde`),
  }));
  for (const [key, is] of Object.entries(store.skills.data)) {
    const was = o.skillsBefore[key];
    if (was && was.best === is.best && was.level === is.level && (was.strings ?? 0) === (is.strings ?? 0)) continue;
    const [kind, x, y] = key.split(':');
    if (kind === 'pair' && !x.startsWith('p.') && y === undefined) {
      const [p, q] = x.split('>');
      if (!CHORDS[p] || !CHORDS[q] || !is.best) continue;
      const now = (60 / is.best).toFixed(1);
      const then = was?.best ? (60 / was.best).toFixed(1) : '';
      gains.push({ big: then && then !== now ? `${then} → ${now} s` : `${now} s`, say: L(`the change ${CHORDS[p].name} → ${CHORDS[q].name}`, `der Wechsel ${CHORDS[p].name} → ${CHORDS[q].name}`) });
    } else if (kind === 'chord' && !x.startsWith('p.') && CHORDS[x]) {
      if (is.level >= 1 && (!was || was.level < 1)) gains.push({ big: CHORDS[x].name, say: L('rings on every string now', 'klingt jetzt auf jeder Saite') });
      else if ((is.strings ?? 0) > (was?.strings ?? 0)) gains.push({ big: L(`${is.strings} of 6`, `${is.strings} von 6`), say: L(`strings of ${CHORDS[x].name} ring`, `Saiten von ${CHORDS[x].name} klingen`) });
    }
  }
  for (let i = 0; i < a.parts.length; i++) {
    const p = a.parts[i];
    const was = b?.parts[i];
    if (was && p.learned > was.learned) gains.push({ big: L(`${p.sits} of ${p.lines.length}`, `${p.sits} von ${p.lines.length}`), say: L(`lines sit: ${p.label.toLowerCase()}`, `Zeilen sitzen: ${p.label}`) });
  }
  // what comes next is said in one place (music/week.ts): the lesson's last line has said the same
  const tomorrow = `${comesNext(o.inst, a.id, o.now)}.`;
  const pair = thenNowPair(o.inst, a.id);
  const freePart = a.next.kind === 'learn' || a.next.kind === 'click' ? a.next.part : 0;
  const free = `#/groove/${encodeURIComponent(a.id)}/free/${freePart}`;
  root.innerHTML = `<div class="page bare todayp wsong-endp"><section class="paper wsong-end">
      <p class="kick">${L(`${o.minutes} ${o.minutes === 1 ? 'minute' : 'minutes'} played`, `${o.minutes} ${o.minutes === 1 ? 'Minute' : 'Minuten'} gespielt`)} <span class="weekrow">${weekLine(o.now)}</span></p>
      <h1 id="endh1">${esc(head)}</h1>
      ${pair ? `<p class="lede">${L('Listen to where you started.', 'Hör dir an, wo du angefangen hast.')}</p>${thenNowRows(o.inst, pair, o.now)}` : ''}
      ${gains.length ? `<div class="wsong-gains">${gains.slice(0, 3).map((g) => `<div><b>${esc(g.big)}</b><span>${esc(g.say)}</span></div>`).join('')}</div>` : `<p class="note">${L('Nothing new was measured today. Playing counts all the same: the week goes on tomorrow.', 'Heute wurde nichts Neues gemessen. Gespielt ist trotzdem gespielt: Die Woche geht morgen weiter.')}</p>`}
      ${store.plan ? '' : planCard()}
      <div class="wsong-tomorrow"><p><b>${L('Tomorrow:', 'Morgen:')}</b> ${esc(tomorrow)}</p><div class="row"><a class="btn primary" id="free" href="${o.inst === 'guitar' ? free : '#/songs'}">${L('Play on freely, with the band', 'Weiterspielen, frei mit Band')} <kbd>${L('Space', 'Leertaste')}</kbd></a>${offersNext(a) ? nextSongButton() : ''}<a class="btn" id="finish" href="#/">${L('Finish', 'Fertig')}</a></div></div>
    </section></div>`;
  bindThenNow(root);
  bindPlan(root, () => {
    const card = root.querySelector('#plancard');
    if (card) card.outerHTML = planCard();
  });
  const stopKeys = keys({ ' ': () => go(free.slice(1)), Escape: () => go('/') });
  $('#free', root).focus();
  return () => {
    stopKeys();
    stopKept();
  };
}

/** The barre project's course: the most strings that rang on each of its days, as a row of small bars. */
export function barreCard(now = Date.now()): string {
  const b = store.barre;
  if (!b || !CHORDS[b.chord]) return '';
  const day = Math.max(1, dayOf(now) - b.start + 1);
  const days = Array.from({ length: Math.min(30, Math.max(day, 7)) }, (_, i) => b.rings[String(b.start + i)] ?? 0);
  const best = Math.max(0, ...days);
  return `<div class="plancard barrecard"><p class="k">${L(`Barre project · day ${Math.min(day, 30)} of 30`, `Barré-Projekt · Tag ${Math.min(day, 30)} von 30`)}</p><p class="said">${esc(CHORDS[b.chord].name)}: ${best ? L(`up to ${best} of 6 strings ring`, `bis zu ${best} von 6 Saiten klingen`) : L('not played yet', 'noch nicht gespielt')}</p><div class="barre-days" aria-hidden="true">${days.map((r, i) => `<i style="--r:${r}" class="${i + 1 === day ? 'today' : ''}"></i>`).join('')}</div></div>`;
}
