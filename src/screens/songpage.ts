/**
 * The page of a song or a piece, before anything is played: hear it first, what it asks of you, and the way
 * through it, from the first line to keeping it. Opened from the song list and the start page (#/songs/<id>);
 * the lesson is one click away. Nothing listens here: it is a page to read and to hear.
 */
import { chooseWeek, partsOfMaterial } from '../music/week';
import { barUnits, melodyWords, tuneOf, wholeTune } from '../music/accompany';
import { songSound, type SongSound } from '../audio/songsound';
import { dayMonth, L } from '../core/i18n';
import { store, type Instrument } from '../core/store';
import { fallView, type FallView } from '../ui/fall';
import { baseId, findPiece, findSong, flatSong, formParts, noteTimes, partLabel, partsOf, wholeSong, type Song } from '../music/content';
import { chordKey, finished, pieceProfile, songProfile } from '../music/difficulty';
import { byLine } from '../music/labels';
import { lineWords, pieceMaterial, songMaterial, type Material } from '../music/material';
import { begunAt, lineStates, nextOn, playedWhole, wholeRuns } from '../music/lines';
import { relDay, reviewKey } from '../music/review';
import { formAsks, formsOf, formName, formViews, skipForm, takeUp, type FormId, type FormView } from '../music/forms';
import { STRUM_PATTERNS, strumPatternOf } from '../music/strums';
import { CHORDS, noteName, pianoChord } from '../music/theory';
import { nameIn } from '../music/titles';
import { guitarA4 } from '../music/tuning';
import { $, $$, esc, go, icon, keys, type Screen } from '../ui/dom';
import { chordBox, LEARN } from '../ui/draw';
import { chordStill, chordViews, openHand, showMe } from '../ui/handsheet';
import { songViews } from '../ui/handlist';
import { duetOf, isMade, type Duet, type Role } from '../music/duet';
import { frame } from './frame';
import { bindWordSwitch, wordSwitch } from './wordswitch';

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Down and up strokes over their counts: the pattern of a strummed song as arrows. */
export function strokes(slots: string, count: string[], beat: number): string {
  const o: string[] = [];
  [...slots].forEach((c, i) => {
    const x = 26 + i * 40;
    const main = i % beat === 0;
    if (c === 'D') o.push(`<path d="M${x} 8 v44 m-10 -13 l10 14 l10 -14" stroke="currentColor" stroke-width="${main ? 5 : 4}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
    else if (c === 'U') o.push(`<path d="M${x} 56 v-44 m-10 13 l10 -14 l10 14" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>`);
    else o.push(`<circle cx="${x}" cy="32" r="3.5" fill="currentColor" opacity=".4"/>`);
    o.push(`<text x="${x}" y="86" font-size="${main ? 19 : 15}" font-weight="${main ? 700 : 400}" fill="currentColor" opacity="${main ? 1 : 0.55}" text-anchor="middle">${esc(count[i] ?? '')}</text>`);
  });
  return `<svg class="sp-strokes" viewBox="0 0 ${slots.length * 40 + 12} 96" role="img" aria-label="${esc(slots.replace(/D/g, '↓').replace(/U/g, '↑').replace(/\./g, '·'))}">${o.join('')}</svg>`;
}

/** Two bars of strums as the lesson writes them: one slash a strum, the chord over the bar it begins in. */
function slashes(a: string, b: string): string {
  const o: string[] = [];
  for (let j = 0; j < 4; j++) o.push(`<line x1="18" x2="292" y1="${30 + j * 12}" y2="${30 + j * 12}" stroke="currentColor" stroke-width="1" opacity=".35"/>`);
  [22, 157, 292].forEach((x) => o.push(`<line x1="${x}" x2="${x}" y1="30" y2="66" stroke="currentColor" stroke-width="1.4" opacity=".55"/>`));
  [a, b].forEach((c, k) => {
    o.push(`<text x="${52 + k * 135}" y="20" font-size="17" font-weight="700" fill="currentColor" text-anchor="middle">${esc(c)}</text>`);
    for (let i = 0; i < 3; i++) {
      const x = 52 + k * 135 + i * 38;
      o.push(`<line x1="${x - 5}" y1="64" x2="${x + 5}" y2="32" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`);
    }
  });
  return `<svg class="sp-slashes" viewBox="0 0 310 74" role="img" aria-label="${esc(L(`${a}, then ${b}: three strums each`, `${a}, dann ${b}: je drei Anschläge`))}">${o.join('')}</svg>`;
}

/**
 * The strumming of a song none of the trainer's patterns describes, read off its first full bar of strums:
 * a stroke on each strum, a dot where the hand passes without one, the counts under them.
 */
function ownPattern(song: Song): { name: string; about: string; slots: string; count: string[]; beat: number } | undefined {
  const bar = song.bars.find((b) => b.notes.length > 1 && b.notes.every((n) => n.strum));
  if (!bar) return undefined;
  const { at, total } = noteTimes(bar.notes);
  // half beats where a strum falls between the counts, whole beats otherwise
  const half = at.some((t) => t % 1 !== 0) ? 2 : 1;
  const slots = Array.from({ length: Math.round(total * half) }, (_, i) => {
    const k = at.findIndex((t) => Math.abs(t * half - i) < 1e-6);
    return k < 0 ? '.' : (bar.notes[k] as { up?: boolean }).up ? 'U' : 'D';
  }).join('');
  const count = Array.from({ length: slots.length }, (_, i) => (i % half === 0 ? String(i / half + 1) : '+'));
  const n = bar.notes.length;
  const ups = slots.includes('U');
  const beats = Math.round(total);
  return {
    name: ups ? L(`${n} strums to a bar, down and up`, `${n} Anschläge pro Takt, ab und auf`) : L(`${n} strums to a bar, all down`, `${n} Anschläge pro Takt, alle nach unten`),
    about: L(`Count along: ${count.filter((c) => c !== '+').join(' ')}, then again from 1. The first of each bar is a little stronger.`, `Zähl mit: ${count.filter((c) => c !== '+').join(' ')}, dann wieder ab 1. Der erste jedes Takts ist etwas kräftiger.`) + (beats === 3 ? L(' Three to a bar: a waltz.', ' Drei pro Takt: ein Walzer.') : ''),
    slots,
    count,
    beat: half,
  };
}

/** A chord picture as the lesson draws it, or the name alone on the piano. */
function chordPic(id: string, piano: boolean): string {
  if (piano) return `<b class="sp-chordname">${esc(pianoChord(id).name)}</b>`;
  const c = CHORDS[id];
  return c ? `<svg viewBox="0 0 240 210" role="img" aria-label="${esc(c.name)}">${chordBox(c, 40, 30, 150, LEARN, false, undefined, 34)}</svg>` : `<b class="sp-chordname">${esc(id)}</b>`;
}

/** Everything the page and the session's first hearing say about a song or a piece, worked out once. */
function about(id: string) {
  const inst: Instrument = store.settings.instrument === 'piano' ? 'piano' : 'guitar';
  const piano = inst === 'piano';
  const song = piano ? null : findSong(id);
  const piece = piano ? findPiece(id) : null;
  const m: Material = song ? songMaterial(song) : pieceMaterial(piece!);
  const title = song?.title ?? piece!.title;
  const by = song?.by ?? piece?.by ?? '';
  const profile = song ? songProfile(song) : pieceProfile(piece!);
  const strummed = !!song && profile.kind === 'strummed';
  const tune = song && strummed ? tuneOf(song) : null;
  const unitWord = (n: number): string => (piano ? L(n === 1 ? 'phrase' : 'phrases', n === 1 ? 'Phrase' : 'Phrasen') : L(n === 1 ? 'line' : 'lines', n === 1 ? 'Zeile' : 'Zeilen'));
  const Unit = piano ? L('Phrase', 'Phrase') : L('Line', 'Zeile');
  const chordName = (c: string): string => (piano ? pianoChord(c).name : (CHORDS[c]?.name ?? c));
  // the strumming: one of the trainer's patterns, or else what the song's first full bar does, strum by strum
  const trainer = song && strummed ? STRUM_PATTERNS().find((p) => p.id === strumPatternOf(song)) : undefined;
  const pattern: { name: string; about: string; slots: string; count: string[]; beat: number } | undefined = trainer ?? (song && strummed ? ownPattern(song) : undefined);

  // the whole song: its parts in the order of its form, each time round with its own words. What is heard when the
  // song is played; the lines below are its parts once each, as they are learned
  const parts = song ? formParts(song) : [];
  const whole = song && song.form?.length ? flatSong(song) : null;
  const wm = whole ? songMaterial(whole) : null;
  const wb = song ? wholeSong(song) : [];
  const wholeNotes = whole && tune ? wholeTune(song!) : null;
  const wholeStart: number[] = [];
  (whole ? barUnits(whole) : []).reduce((u, n) => (wholeStart.push(u), u + n), 0);
  const seconds = (wm ?? m).lines.reduce((s, l) => s + l.units, 0) * m.noteDur;

  // where each bar begins, in note units (the material's lines are whole bars of the song)
  const barStart: number[] = [];
  (song ? barUnits(song) : []).reduce((u, n) => (barStart.push(u), u + n), 0);
  // the words: a song of the book written out bar by bar (and every song read from a chord sheet) has them in its
  // bars; a song to sing along has them syllable by syllable from the voice book, to light up as they are sung
  const barWords = !!song?.bars.some((b) => b.words);
  const words = barWords ? song!.bars.map((b) => (b.words ? [b.words] : [])) : (tune?.words ?? null);
  const flat = words && !barWords ? words.flatMap((w, k) => w.map((s) => ({ s, k }))) : [];
  const aligned = !!tune && !barWords && flat.length === tune.melody.length;

  // a tune on the guitar has no chords to write out: its lines show their words, or else their notes by name
  const syl = song && !strummed && !words ? melodyWords(m.id, m.lines.reduce((n, l) => n + l.steps.length, 0)) : null;
  const tones: string[][] | null = song && !strummed && !words ? song.bars.map(() => []) : null;
  const over = tones && !syl ? duetOf(inst, m.id) : null;
  if (over?.chart.bars.some((b) => b.words)) {
    // the words are known bar by bar only: those of the bar of the chords each bar of the tune stands over
    barStart.forEach((u, b) => {
      const said = over.chart.bars[over.bars.findIndex((x) => Math.abs(x - u) < 0.03)]?.words;
      if (said) tones![b].push(said);
    });
  } else if (tones) m.lines.flatMap((l) => l.steps).forEach((st, i) => tones[st.bar]?.push(syl ? syl[i] : st.midis.length ? noteName(st.midis[0]).replace(/-?\d+$/, '') : (CHORDS[st.chord!]?.name ?? '')));

  // how far the player has come
  const lineState = lineStates(m).map((s) => ({ learned: s.learned, tempo: s.tempo, full: s.clicked }));
  const begun = begunAt(inst, m.id);

  // the song as lines: the chord where it changes, the words under it (every syllable to light up as it is sung)
  const cell = (b: number, first: boolean): string => {
    const c = m.chordOf(b);
    // with words, the chord stands where it changes; without, every bar is named (faint where it stays) so the line reads as a chart
    const change = !!c && (first || c !== m.chordOf(b - 1));
    const show = !!c && (change || !words);
    return `<div class="sp-bar"><span class="sp-c${change ? '' : ' same'}" data-bar="${b}">${show ? esc(chordName(c!)) : ''}</span><span class="sp-w" data-b="${b}">${sung(b, (words ?? tones)?.[b] ?? [])}</span></div>`;
  };
  /** The words of a bar as they are shown: whole words of a bar, or syllables that light up one by one. */
  const sung = (b: number, ws: string[]): string => {
    if (barWords) return ws.length ? `<s>${esc(ws[0].replace(/-$/, '‑'))}</s>` : '';
    const from = flat.findIndex((x) => x.k === b);
    return ws.map((w, i) => `<s data-n="${from + i}">${w === '_' ? '' : esc(w.endsWith('-') ? w.slice(0, -1) + '‑' : w + ' ')}</s>`).join('');
  };
  // a song of several parts says where each begins
  const named = !!song && partsOf(song).length > 1;
  const sheet = piano
    ? `${store.settings.pianoView === 'falling' ? `<div class="fall sp-fall" id="sp-fall" role="img" aria-label="${L('The notes fall onto their keys while the piece plays', 'Die Töne fallen auf ihre Tasten, während das Stück spielt')}"></div>` : ''}<div class="sp-phrases">${m.lines.map((_, li) => `<span class="sp-ph" data-line="${li}">${Unit} ${li + 1}</span>`).join('')}</div>`
    : m.lines.map((l, li) => `${named && song!.bars[l.bars[0]].part ? `<p class="sp-pt">${esc(partLabel(song!.bars[l.bars[0]].part!))}</p>` : ''}<div class="sp-line" data-line="${li}"><span class="sp-ln">${Unit} ${li + 1}</span>${l.bars.map((b, i) => cell(b, i === 0)).join('')}</div>`).join('');
  // the whole form as chips, in the order it is sung: one to click to read its words in the lines
  const rounds = `${parts.length > 1 ? `<div class="sp-form" role="group" aria-label="${L('The whole song', 'Der ganze Song')}">${parts.map((p, k) => `<button type="button" class="sp-fp${k === 0 ? ' sel' : ''}" data-k="${k}" aria-pressed="${k === 0}">${esc(p.label)}</button>`).join('')}</div>` : ''}`;
  const both = words || syl || over ? wordSwitch(id) : '';
  const formRow = both ? `<div class="sp-words">${rounds}${both}</div>` : rounds;
  const listenSub = tune ? L('The tune and the chords, as the song goes', 'Melodie und Akkorde, so wie der Song geht') : strummed ? L('The chords, as the song goes', 'Die Akkorde, so wie der Song geht') : L('As it is played', 'So, wie es gespielt wird');
  return { inst, piano, song, piece, m, title, by, profile, strummed, tune, Unit, unitWord, chordName, pattern, seconds, barStart, words, barWords, flat, aligned, lineState, begun, sheet, listenSub, parts, wm, wb, wholeNotes, wholeStart, formRow, sung, tones };
}
type About = ReturnType<typeof about>;

/** The controls of hearing it: play (P), the speed, and, where there is a tune, the tune and the chords each on or off. */
function controls(s: About, primary: boolean): string {
  return `<div class="sp-player">
    <button class="btn${primary ? ' primary' : ''} big" id="sp-play">${icon('play')}<span>${L('Play the song', 'Song abspielen')}</span> <kbd>P</kbd></button>
    <span class="sp-seg" role="group" aria-label="${L('Speed', 'Tempo')}"><button data-s="0.7" aria-pressed="false">${L('Slower', 'Langsamer')}</button><button data-s="1" aria-pressed="true">${L('As written', 'Wie notiert')}</button></span>
    ${s.tune ? `<label class="sp-tog"><input type="checkbox" id="sp-tune" checked> ${L('Tune', 'Melodie')}</label><label class="sp-tog"><input type="checkbox" id="sp-chords" checked> ${L('Chords', 'Akkorde')}</label>` : ''}
    <span class="sp-time" id="sp-time">0:00 / ${clock(s.seconds)}</span>
  </div>`;
}

/**
 * Plays the song in an audio context of its own (nothing listens while it does) and lights up the sheet as it goes.
 * "Play the song" plays the whole of it, every part as often as its form has it: the chip of the part being sung
 * lights up, and the lines show the words of that time round. A line asked for (lines) is played once, as learned.
 */
function player(root: HTMLElement, s: About, onHeard: () => void): { play: (lines?: [number, number]) => void; stop: () => void; close: () => void } {
  const { m, tune, piano, barStart, flat, aligned, wm, wb, parts, song, barWords } = s;
  let actx: AudioContext | null = null;
  let playing: { src: AudioBufferSourceNode; raf: number } | null = null;
  let shownLine: HTMLElement | null = null;
  // a piece for the piano: its notes fall while it plays; before that they stand with the first one in view
  const pic = root.querySelector<HTMLElement>('#sp-fall');
  const fall: FallView | null = pic && fallView(pic, { music: m, phrases: m.lines.map((_, i) => i), run: { lead: 2 * m.beat, tail: 0, loop: false }, fingers: store.settings.fallFingers, names: store.settings.noteNames !== 'off' });
  fall?.ready();
  const playBtn = $<HTMLButtonElement>('#sp-play', root);
  const speed = (): number => Number(root.querySelector('.sp-seg [aria-pressed="true"]')?.getAttribute('data-s')) || 1;
  /** which time round of each part the lines show now */
  const shown: Record<string, number> = {};
  /** The lines show the words of one time round of a part: a chip of the form. */
  const show = (k: number): void => {
    const p = parts[k];
    if (!p || !song) return;
    $$<HTMLButtonElement>('.sp-fp', root).forEach((b) => {
      const on = Number(b.dataset.k) === k;
      b.classList.toggle('sel', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (shown[p.part] === k) return;
    shown[p.part] = k;
    wb.slice(p.from, p.to).forEach((f) => {
      const cell = root.querySelector<HTMLElement>(`.sp-w[data-b="${f.index}"]`);
      if (cell) cell.innerHTML = s.sung(f.index, f.words ? [f.words] : []);
    });
  };
  const lightsOut = (): void => {
    $$('.sp-w s', root).forEach((el) => el.classList.remove('now', 'sung'));
    $$('.sp-c, .sp-ph, .sp-fp', root).forEach((el) => el.classList.remove('on'));
    $$('.sp-line', root).forEach((el) => el.classList.remove('cur'));
  };
  function stop(): void {
    if (!playing) return;
    cancelAnimationFrame(playing.raf);
    try {
      playing.src.stop();
    } catch {
      // already over
    }
    playing = null;
    lightsOut();
    playBtn.innerHTML = `${icon('play')}<span>${L('Play the song', 'Song abspielen')}</span> <kbd>P</kbd>`;
  }
  function play(lines?: [number, number]): void {
    if (playing) return stop();
    actx ??= new AudioContext();
    void actx.resume();
    const withTune = !tune || (root.querySelector<HTMLInputElement>('#sp-tune')?.checked ?? true);
    const withChords = !tune || (root.querySelector<HTMLInputElement>('#sp-chords')?.checked ?? true);
    // the whole song, or a line of it as it is learned
    const full = !lines && !!wm;
    const mat = full ? wm! : m;
    const melody = full ? s.wholeNotes : tune?.melody;
    const starts = full ? s.wholeStart : barStart;
    const sound: SongSound = songSound(mat, { sr: actx.sampleRate, speed: lines ? 1 : speed(), instrument: withChords, tune: withTune ? melody : null, lines, a4: guitarA4(), pianoA4: store.settings.pianoA4 });
    const buf = actx.createBuffer(1, sound.samples.length, actx.sampleRate);
    buf.getChannelData(0).set(sound.samples);
    const src = actx.createBufferSource();
    src.buffer = buf;
    src.connect(actx.destination);
    // the first bar is seen coming before it sounds
    const at = actx.currentTime + (fall ? 0.8 : 0.05);
    src.start(at);
    playing = { src, raf: 0 };
    playBtn.innerHTML = `${icon('pause')}<span>${L('Stop', 'Stopp')}</span> <kbd>P</kbd>`;
    const end = at + sound.samples.length / actx.sampleRate;
    // the picture is what is watched while it plays: all of it, bars and keys
    pic?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    fall?.follow(
      () => (playing && actx && actx.currentTime < end ? sound.from + (actx.currentTime - at - sound.t0) / sound.unit : null),
      () => fall.ready(),
    );
    const time = root.querySelector('#sp-time');
    const tick = (): void => {
      if (!playing || !actx) return;
      const now = actx.currentTime;
      const u = sound.from + (now - at - sound.t0) / sound.unit;
      if (time) time.textContent = `${clock(Math.max(0, now - at))} / ${clock(end - at)}`;
      if (piano) {
        let li = 0;
        while (li + 1 < sound.starts.length && sound.starts[li + 1] <= u) li++;
        $$('.sp-ph', root).forEach((p) => p.classList.toggle('on', u >= 0 && Number(p.dataset.line) === li));
      } else {
        let k = 0;
        while (k + 1 < starts.length && starts[k + 1] <= u) k++;
        // in the whole song, which bar of the song that is, and which time round of its part
        const b = full ? wb[k].index : k;
        if (full) {
          const chip = parts.findIndex((p) => k >= p.from && k < p.to);
          show(chip);
          $$('.sp-fp', root).forEach((el) => el.classList.toggle('on', u >= 0 && Number((el as HTMLElement).dataset.k) === chip));
        }
        $$('.sp-c', root).forEach((c) => c.classList.toggle('on', u >= 0 && Number(c.dataset.bar) === b));
        $$('.sp-line', root).forEach((l) => l.classList.toggle('cur', m.lines[Number(l.dataset.line)].bars.includes(b)));
        // in the session's short sheet the line being sung is kept in sight; the page itself is left where the player scrolled it
        const cur = root.querySelector<HTMLElement>('.sp-sheet.compact .sp-line.cur');
        if (cur && cur !== shownLine) {
          shownLine = cur;
          cur.scrollIntoView({ block: 'nearest' });
        }
        if (barWords && withTune) {
          // the words of a bar light up while it is played, those of the bars before it in the line stay read
          const line = m.lines.find((l) => l.bars.includes(b))?.bars ?? [];
          $$('.sp-w', root).forEach((w) => {
            const of = Number(w.dataset.b);
            w.querySelector('s')?.classList.toggle('now', u >= 0 && of === b);
            w.querySelector('s')?.classList.toggle('sung', u >= 0 && line.includes(of) && of < b);
          });
        } else if (aligned && withTune && !full) {
          let n = -1;
          while (n + 1 < tune!.melody.length && tune!.melody[n + 1].u <= u) n++;
          // a held syllable ("_") keeps the one before it lit
          let lit = n;
          while (lit > 0 && flat[lit].s === '_') lit--;
          $$('.sp-w s', root).forEach((el) => {
            const i = Number(el.dataset.n);
            el.classList.toggle('now', i === lit);
            el.classList.toggle('sung', i < lit);
          });
        }
      }
      if (now < end) playing.raf = requestAnimationFrame(tick);
      else {
        stop();
        show(0);
        if (!lines) onHeard();
      }
    };
    playing.raf = requestAnimationFrame(tick);
  }
  playBtn.onclick = () => play();
  $$<HTMLButtonElement>('.sp-seg button', root).forEach(
    (b) =>
      (b.onclick = () => {
        $$('.sp-seg button', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        if (playing) {
          stop();
          play();
        }
      }),
  );
  // a chip of the form shows the words of that time round in the lines
  $$<HTMLButtonElement>('.sp-fp', root).forEach((b) => (b.onclick = () => show(Number(b.dataset.k))));
  parts.forEach((p, k) => (shown[p.part] ??= k));
  return {
    play,
    stop,
    close: () => {
      stop();
      fall?.free();
      void actx?.close();
      actx = null;
    },
  };
}

/** How far a form that is open got, or what it asks. */
function formStands(v: FormView): string {
  if (v.state === 'reached') return L(`since ${dayMonth(v.reached!)}`, `seit dem ${dayMonth(v.reached!)}`);
  if (v.state === 'skipped') return L('left out', 'ausgelassen');
  if (v.state === 'next') return L('opens when a visit from cold holds', 'öffnet sich, wenn ein Besuch aus dem Stand hält');
  if (v.state === 'later') return '';
  const so = !v.at ? '' : v.id === 'strum' ? L(`held at ${v.at}% · `, `hielt bei ${v.at} % · `) : L(`${v.at} of 3 dark · `, `${v.at} von 3 dunkel · `);
  return so + formAsks(v.id);
}

/** A song of the guitar grows: on the shelf its forms, a row each, with what there is to do; before that one sentence. */
function formRows(song: Song): string {
  const all = formsOf(song);
  if (!all.length) return '';
  const review = store.reviews[reviewKey('guitar', song.id)];
  const views = formViews(song.id);
  const mark = { reached: '✓', open: '●', skipped: '–', next: '○', later: '○' };
  const row = (state: FormView['state'], name: string, small: string, buttons = ''): string => `<li class="grow-form" data-state="${state}"><i aria-hidden="true">${mark[state]}</i><p><b>${esc(name)}</b>${small ? ` · ${esc(small)}` : ''}</p>${buttons ? `<span class="row">${buttons}</span>` : ''}</li>`;
  const buttons = (v: FormView): string =>
    v.state === 'open'
      ? `<a class="btn quiet" href="#/grow/${encodeURIComponent(song.id)}/${v.id}">${L('Practise', 'Üben')}</a><button class="btn quiet" data-leave="${v.id}">${L('Leave out', 'Auslassen')}</button>`
      : v.state === 'next'
        ? `<button class="btn quiet" data-take="${v.id}">${L('Take it up now', 'Jetzt angehen')}</button>`
        : v.state === 'skipped'
          ? `<button class="btn quiet" data-take="${v.id}">${L('Take it up', 'Doch angehen')}</button>`
          : '';
  const names = all.map((f) => formName(song, f)).join(', ');
  const done = views.length > 0 && views.every((v) => v.state === 'reached' || v.state === 'skipped');
  return `<li class="${done ? 'ok' : ''}" id="sp-grow"><span class="dot">${done ? icon('check') : '5'}</span><h3>${L('Let it grow', 'Wachsen lassen')} <span>· ${L('one form at a time', 'eine Form nach der anderen')}</span></h3><div class="body">${
    review
      ? `<ul class="grow-forms">${row('reached', L('As learned', 'Wie gelernt'), L(`since ${dayMonth(review.since)}`, `seit dem ${dayMonth(review.since)}`))}${views.map((v) => row(v.state, v.name[0].toUpperCase() + v.name.slice(1), formStands(v), buttons(v))).join('')}</ul>`
      : `<p>${L(`On your shelf it goes on: ${names}.`, `Im Regal geht er weiter: ${names}.`)}</p>`
  }</div></li>`;
}

/** Which part of the song the player takes, where the app knows both: one tap to the other version, and playing them together. */
function partRow(d: Duet): string {
  const name: Record<Role, string> = { chords: L('Accompaniment', 'Begleitung'), melody: L('Melody', 'Melodie'), both: L('Both', 'Beides') };
  const theirs =
    d.partner.inst === 'piano'
      ? d.partner.part === 'melody'
        ? L('The app can play the melody with you, on the piano.', 'Die App kann dazu die Melodie auf dem Klavier spielen.')
        : L('The app can accompany you on the piano.', 'Die App kann dich dazu auf dem Klavier begleiten.')
      : d.partner.part === 'melody'
        ? L('The app can play the melody with you, on the guitar.', 'Die App kann dazu die Melodie auf der Gitarre spielen.')
        : L('The app can accompany you on the guitar.', 'Die App kann dich dazu auf der Gitarre begleiten.');
  return `<div class="sp-part"><span class="k">${L('You play', 'Du spielst')}</span><nav class="seg" aria-label="${L('Which part you play', 'Welche Stimme du spielst')}">${(['chords', 'melody', 'both'] as const)
    .filter((r) => d.ways[r])
    .map((r) => `<a href="#/songs/${encodeURIComponent(r === d.role ? d.id : d.ways[r]!)}"${r === d.role ? ' aria-current="true"' : ''}>${name[r]}</a>`)
    .join('')}</nav><a class="btn" href="#/duo/${encodeURIComponent(d.id)}">${L('Play together', 'Zusammen spielen')}${icon('right')}</a><span class="note">${theirs}</span></div>`;
}

export const songPage: Screen = (root, [idParam]) => {
  // a song in its next pattern has no page of its own
  const id = baseId(idParam ?? '');
  const s = about(id);
  const { inst, piano, m, title, by, profile, strummed, tune, Unit, unitWord, chordName, pattern, seconds, words, lineState, begun } = s;
  const done = finished(inst, m.id);
  const review = store.reviews[reviewKey(inst, m.id)];
  // where the way through it goes on, as the session would choose it
  const way = nextOn(m, partsOfMaterial(m));
  const proven = playedWhole(inst, m.id) > 0;
  const runs = wholeRuns(inst, m.id);

  const sayLine = (li: number): string => {
    const l = m.lines[li];
    if (s.barWords) {
      const t = lineWords(m, li);
      if (t) return esc(t);
    } else if (words || s.tones) {
      const t = l.bars.flatMap((b) => (words ?? s.tones)![b] ?? []).filter((w) => w && w !== '_').map((w) => (w.endsWith('-') ? w.slice(0, -1) : w + ' ')).join('').trim();
      if (t) return esc(t);
    }
    if (!piano) {
      const cs = l.bars.map((b) => m.chordOf(b)).filter((c): c is string => !!c);
      return cs.filter((c, i) => c !== cs[i - 1]).map((c) => esc(chordName(c))).join(' – ');
    }
    return '';
  };
  const what = !strummed
    ? piano
      ? L('You play it phrase by phrase, then the whole piece.', 'Du spielst es Phrase für Phrase, dann das ganze Stück.')
      : L('You play the tune, note by note, line by line.', 'Du spielst die Melodie, Ton für Ton, Zeile für Zeile.')
    : tune
      ? L('You strum the chords; the tune is what is sung over them.', 'Du schlägst die Akkorde an; die Melodie ist das, was darüber gesungen wird.')
      : L('You strum the chords, line by line.', 'Du schlägst die Akkorde an, Zeile für Zeile.');
  const search = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${by === 'Traditional' ? 'traditional song' : by}`.trim())}`;
  const recording = `<a href="${esc(search)}" target="_blank" rel="noopener noreferrer">${L('Find a recording', 'Eine Aufnahme suchen')} ↗</a>`;
  const known = (c: string): boolean => store.skills.level(chordKey(c, piano)) >= 1;
  const chords = profile.chords;
  // the next thing to do, as the lesson would choose it: a line not learned yet, the click, or the whole song
  const start = !begun
    ? L(`Start with ${Unit.toLowerCase()} 1`, `Mit ${Unit} 1 beginnen`)
    : way.kind === 'learn'
      ? L(`Go on with ${Unit.toLowerCase()} ${way.line + 1}`, `Weiter mit ${Unit} ${way.line + 1}`)
      : way.kind === 'click'
        ? L(`${Unit} ${way.line + 1} with the click`, `${Unit} ${way.line + 1} mit Klick`)
        : way.kind === 'whole' && way.tempo < 100
          ? L(`Play the whole ${piano ? 'piece' : 'song'} at ${way.tempo}%`, `${piano ? 'Das ganze Stück' : 'Den ganzen Song'} bei ${way.tempo} % spielen`)
          : piano
            ? L('Play the whole piece', 'Das ganze Stück spielen')
            : L('Play the whole song', 'Den ganzen Song spielen');
  /** every line in time (or the song on the shelf already) */
  const allIn = done || lineState.every((x) => x.full);
  const ways = [...new Set(partsOfMaterial(m).map((p) => partLabel(p.name)))];
  const lessonBase = `#/${piano ? 'piano' : 'song'}/${encodeURIComponent(m.id)}`;
  // the lesson opens at a line: #/song/<id>/<rung>/<line>, the line counted from 1
  const lesson = !begun ? lessonBase : way.kind === 'learn' ? `${lessonBase}/1/${way.line + 1}` : way.kind === 'click' ? `${lessonBase}/2/${way.line + 1}` : `${lessonBase}/3`;

  // any song can be made the song of the week from its page: one chosen among three, or one of the player's own.
  // Not one on the shelf: its way is through, and Today would only ask for the next one at once
  const isWeek = store.weeks.guitar?.id === m.id;
  const duet = duetOf(inst, m.id);
  const weekBtn = !piano && !isMade(m.id) && (isWeek || !review) ? (isWeek ? `<p class="note sp-week">${L('Your song of the week.', 'Dein Song der Woche.')}</p>` : `<p class="sp-week"><button class="btn quiet" id="sp-weekbtn">${L('Make it the song of the week', 'Als Song der Woche nehmen')}</button></p>`) : '';
  root.innerHTML = `<div class="page bare songp">
    <div><a class="btn quiet" href="#/songs">${icon('left')}${piano ? L('All pieces', 'Alle Stücke') : L('All songs', 'Alle Songs')}</a></div>
    <section class="paper sp-head">
      <p class="kick">${piano ? L('Piece', 'Stück') : L('Song', 'Song')}${by ? ` · ${esc(byLine(by, m.id))}` : ''}</p>
      <h1>${esc(duet && isMade(m.id) ? nameIn(duet.chart.id, duet.chart.title) : title)}</h1>${weekBtn}
      <p class="lede">${what} ${begun ? '' : L('Hear it once, then learn it a line at a time.', 'Hör ihn dir einmal an, dann lernst du ihn Zeile für Zeile.')}</p>
      ${duet ? partRow(duet) : ''}
      <div class="sp-facts"><span>${m.lines.length} ${unitWord(m.lines.length)}</span>${chords.length ? `<span>${L(`${chords.length} ${chords.length === 1 ? 'chord' : 'chords'}`, `${chords.length} ${chords.length === 1 ? 'Akkord' : 'Akkorde'}`)}: ${chords.map((c) => esc(chordName(c))).join(' ')}</span>` : ''}${pattern ? `<span>${esc(pattern.name)}</span>` : ''}<span>${s.wm ? L(`${clock(seconds)} with every verse`, `${clock(seconds)} mit allen Strophen`) : seconds < 90 ? L(`about ${Math.round(seconds / 5) * 5} seconds`, `etwa ${Math.round(seconds / 5) * 5} Sekunden`) : L(`about ${Math.round(seconds / 60)} minutes`, `etwa ${Math.round(seconds / 60)} Minuten`)}</span></div>
    </section>

    <section class="paper sp-listen" aria-labelledby="sp-hear">
      <div class="sectitle"><h2 id="sp-hear"><span class="spno">1</span>${L('Hear it first', 'Erst anhören')}</h2><span class="note">${s.listenSub}</span></div>
      ${controls(s, !begun)}
      ${s.formRow}
      <div class="sp-sheet" id="sp-sheet">${s.sheet}</div>
      <p class="sp-note">${
        strummed && !tune
          ? L(`The app has no tune for this song yet: you hear its chords alone. ${recording} opens a search on YouTube in a new tab.`, `Für diesen Song hat die App noch keine Melodie: Du hörst nur seine Akkorde. ${recording} öffnet eine Suche auf YouTube in einem neuen Tab.`)
          : words
            ? L(`The words show where each chord changes. Or hear the song sung by people: ${recording} (YouTube, in a new tab).`, `Der Text zeigt, wo jeder Akkord wechselt. Oder hör den Song von Menschen gesungen: ${recording} (YouTube, in einem neuen Tab).`)
            : L(`Or hear it played by people: ${recording} (YouTube, in a new tab).`, `Oder hör es von Menschen gespielt: ${recording} (YouTube, in einem neuen Tab).`)
      }</p>
    </section>

    <div class="sp-two">
      <section class="paper sp-asks" aria-labelledby="sp-asksh">
        <div class="sectitle"><h2 id="sp-asksh"><span class="spno">2</span>${L('What it asks of you', 'Was er von dir verlangt')}</h2><button type="button" class="hh-view" id="sp-watch">${icon('play')}<span>${L('Watch the hand', 'Der Hand zusehen')}</span></button></div>
        ${
          chords.length
            ? `<div class="sp-chords">${chords
                .map((c) => `<div class="sp-chord${known(c) ? '' : ' new'}">${chordViews(c, piano).length ? `<button type="button" class="handbtn" data-hand-chord="${esc(c)}" title="${esc(showMe(chordName(c)))}" aria-label="${esc(showMe(chordName(c)))}">${chordPic(c, piano)}<span class="hb-go" aria-hidden="true">${icon('play')}</span></button>` : chordPic(c, piano)}<b>${esc(chordName(c))}</b><small>${known(c) ? `${icon('check')}${L('you can play it', 'kannst du')}` : L('new for you', 'neu für dich')}</small>${known(c) ? '' : `<a href="#/${piano ? 'keys' : 'chord'}/${encodeURIComponent(c)}">${L(`Learn ${esc(chordName(c))} first`, `Erst ${esc(chordName(c))} lernen`)}</a>`}</div>`)
                .join('')}</div>`
            : `<p class="note">${piano ? L('Single keys, one hand: no chords to know first.', 'Einzelne Tasten, eine Hand: keine Akkorde vorab.') : L('Single notes: no chords to know first.', 'Einzeltöne: keine Akkorde vorab.')}</p>`
        }
        ${
          pattern
            ? `<div class="sp-blk">${strokes(pattern.slots, pattern.count, pattern.beat)}<div><h3>${esc(pattern.name)}</h3><p>${esc(pattern.about)}</p><button class="btn quiet" id="sp-strum">${icon('play')}${L(`Hear ${Unit.toLowerCase()} 1`, `${Unit} 1 anhören`)}</button></div></div>`
            : ''
        }
        ${strummed ? `<div class="sp-blk">${slashes(chordName(chords[0] ?? 'G'), chordName(chords[1] ?? chords[0] ?? 'C'))}<div><h3>${L('How a line is written', 'Wie eine Zeile notiert ist')}</h3><p>${L('Each slash is one strum. The chord name stands where the chord changes, and holds until the next one.', 'Jeder Strich ist ein Anschlag. Der Akkordname steht dort, wo der Akkord wechselt, und gilt bis zum nächsten.')}</p></div></div>` : ''}
      </section>

      <section class="paper sp-way" aria-labelledby="sp-wayh">
        <div class="sectitle"><h2 id="sp-wayh"><span class="spno">3</span>${L('Your way through it', 'Dein Weg hindurch')}</h2></div>
        <ol class="sp-steps">
          <li id="sp-heard"><span class="dot">1</span><h3>${L('Hear it', 'Anhören')} <span>· ${L('once is enough', 'einmal genügt')}</span></h3></li>
          <li class="${allIn ? 'ok' : 'cur'}"><span class="dot">${allIn ? icon('check') : '2'}</span><h3>${piano ? L('Phrase by phrase', 'Phrase für Phrase') : L('Line by line', 'Zeile für Zeile')}</h3><div class="body">
            <div class="sp-lines">${m.lines.map((_, li) => `<a class="sp-l" href="${lessonBase}/${lineState[li].learned ? 2 : 1}/${li + 1}" data-line="${li}"><b>${Unit} ${li + 1}</b><em>${sayLine(li)}</em><span class="sp-rp"><i class="${lineState[li].learned ? 'ok' : ''}">${lineState[li].learned ? icon('check') : '1'} ${L('Learn', 'Lernen')}</i><i class="${lineState[li].full ? 'ok' : ''}">2 ${lineState[li].learned && !lineState[li].full ? `${lineState[li].tempo} %` : L('Click', 'Klick')}</i></span></a>`).join('')}</div>
            <div class="sp-key"><p><i>1</i><span><b>${L('Learn', 'Lernen')}:</b> ${L('no clock. The app waits until it hears each strum, so you can look at your fingers.', 'ohne Uhr. Die App wartet, bis sie jeden Anschlag hört, so kannst du auf deine Finger schauen.')}</span></p><p><i>2</i><span><b>${L('With the click', 'Mit Klick')}:</b> ${L('the same line in time, slow at first, faster when it goes well.', 'dieselbe Zeile im Takt, erst langsam, schneller, wenn es gut geht.')}</span></p></div>
          </div></li>
          <li class="${proven ? 'ok' : allIn ? 'cur' : ''}"><span class="dot">${proven ? icon('check') : '3'}</span><h3>${piano ? L('The whole piece', 'Das ganze Stück') : L('The whole song', 'Der ganze Song')} <span>· ${L('start to end, full speed', 'von Anfang bis Ende, volles Tempo')}</span></h3><div class="body">${s.parts.length > 1 ? `<p>${esc(L(`Each part once, from start to end: ${ways.join(', ')}.`, `Jeder Teil einmal, von Anfang bis Ende: ${ways.join(', ')}.`))}</p>` : ''}<p>${
            proven
              ? L('Played from start to end at full speed.', 'Von Anfang bis Ende im vollen Tempo gespielt.')
              : done
                ? L('In your repertoire already, but never played from start to end here. The next visit is all of it.', 'Schon in deinem Repertoire, aber hier noch nie von Anfang bis Ende gespielt. Beim nächsten Besuch kommt alles dran.')
                : `${runs.held ? L(`It has held at ${runs.held}% so far. `, `Bei ${runs.held} % hat es schon gehalten. `) : ''}${L('Recorded, so you can listen back. Once it holds at full speed, it joins your repertoire: nine of ten right is enough.', 'Aufgenommen, damit du es dir anhören kannst. Hält es im vollen Tempo, kommt es in dein Repertoire: neun von zehn richtig genügen.')}`
          }</p>${duet ? `<p>${L(`Then with a partner, who takes the other part: <a href="#/duo/${encodeURIComponent(m.id)}">play together</a>.`, `Dann mit einem Partner, der die andere Stimme übernimmt: <a href="#/duo/${encodeURIComponent(m.id)}">zusammen spielen</a>.`)}</p>` : ''}</div></li>
          <li class="${review ? 'ok' : ''}"><span class="dot">${review ? icon('check') : '4'}</span><h3>${L('Keep it', 'Behalten')} <span>· ${review ? L(`next visit ${relDay(review.due)}`, `nächster Besuch ${relDay(review.due)}`) : L('it comes back in a few days', 'es kommt in ein paar Tagen wieder')}</span></h3><div class="body"><p>${L('Played from cold, without warming up, at growing gaps, so that it stays in your hands.', 'Aus dem Stand gespielt, ohne Aufwärmen, in wachsenden Abständen, damit es in deinen Händen bleibt.')}</p></div></li>
          ${s.song ? formRows(s.song) : ''}
        </ol>
        <div class="row"><a class="btn${begun ? ' primary' : ''} big" id="sp-start" href="${lesson}">${start}${icon('right')} <kbd>${L('Space', 'Leertaste')}</kbd></a></div>
        <p class="note">${L('Nothing starts before you play the first chord.', 'Nichts beginnt, bevor du den ersten Akkord spielst.')}</p>
      </section>
    </div>
  </div>`;

  root.querySelector<HTMLButtonElement>('#sp-weekbtn')?.addEventListener('click', () => {
    chooseWeek('guitar', m.id);
    go('/');
  });
  // a form is left out or taken up: only its list is drawn anew, the page stays where the player scrolled it
  const bindForms = (): void => {
    const list = root.querySelector('#sp-grow');
    if (!list || !s.song) return;
    const again = (): void => {
      list.outerHTML = formRows(s.song!);
      bindForms();
    };
    $$<HTMLButtonElement>('[data-leave]', list).forEach((b) => (b.onclick = () => (skipForm(m.id, b.dataset.leave as FormId), again())));
    $$<HTMLButtonElement>('[data-take]', list).forEach((b) => (b.onclick = () => (takeUp(m.id, b.dataset.take as FormId), again())));
  };
  bindForms();
  let heard = false;
  const p = player(root, s, () => {
    // heard once: the next thing to do is the first line, so the blue moves there
    if (heard) return;
    heard = true;
    $('#sp-play', root).classList.remove('primary');
    $('#sp-start', root).classList.add('primary');
    const h = $('#sp-heard', root);
    h.classList.add('ok');
    $('.dot', h).innerHTML = icon('check');
  });
  root.querySelector<HTMLButtonElement>('#sp-strum')?.addEventListener('click', () => {
    p.stop();
    p.play([0, 0]);
  });
  // a tap on a chord's picture shows the hand on it; the song that is playing stops for that
  let closeHand = (): void => undefined;
  $$<HTMLButtonElement>('[data-hand-chord]', root).forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.detail) b.blur();
        p.stop();
        const c = b.dataset.handChord!;
        closeHand = openHand(chordViews(c, piano), { title: chordName(c), still: chordStill(c, piano), back: piano ? L('Back to the piece', 'Zurück zum Stück') : L('Back to the song', 'Zurück zum Song') });
      }),
  );
  $<HTMLButtonElement>('#sp-watch', root).onclick = (e) => {
    if (e.detail) (e.currentTarget as HTMLElement).blur();
    p.stop();
    closeHand = openHand(songViews(m, pattern?.slots, profile.kind === 'picked'), { title: m.title, back: piano ? L('Back to the piece', 'Zurück zum Stück') : L('Back to the song', 'Zurück zum Song') });
  };
  // the words in the other language: the page is drawn again where it stands
  bindWordSwitch(root, id, () => {
    const y = scrollY;
    dispatchEvent(new HashChangeEvent('hashchange'));
    scrollTo(0, y);
  });
  const stopKeys = keys({
    p: () => p.play(),
    // Space: the next thing to do, as the blue button says it
    ' ': () => (heard || begun ? (location.hash = lesson) : p.play()),
  });
  return () => {
    closeHand();
    p.close();
    stopKeys();
  };
};

/**
 * In a session: a song or piece not begun yet is heard first, on a screen of its own in the step's frame;
 * "Start with line 1" (or Space, once it has been heard) puts the lesson in the same place. A song begun
 * before goes straight to its lesson.
 */
export function hearFirst(lesson: Screen): Screen {
  const again: Screen = (root, params, ctx) => {
    const s = about(params[0]);
    if (!ctx || s.begun) return lesson(root, params, ctx);
    root.innerHTML = frame(
      `${esc(s.title)}`,
      `<div class="sp-pre">
        <div class="say"><p class="eyebrow">${esc(ctx.label)} · ${s.piano ? L('A new piece', 'Ein neues Stück') : L('A new song', 'Ein neuer Song')}</p><h1>${L(`Hear it first: <em>${esc(s.title)}</em>`, `Erst anhören: <em>${esc(s.title)}</em>`)}</h1><p class="sub">${s.listenSub}. ${L(`Then you learn it ${s.Unit.toLowerCase()} by ${s.Unit.toLowerCase()}.`, `Dann lernst du ihn ${s.Unit} für ${s.Unit}.`)}</p></div>
        ${controls(s, true)}
        ${s.formRow}
        <div class="sp-sheet compact">${s.sheet}</div>
      </div>`,
      `<div class="grp do"><button class="btn" id="sp-go">${L(`Start with ${s.Unit.toLowerCase()} 1`, `Mit ${s.Unit} 1 beginnen`)}${icon('right')} <kbd>${L('Space', 'Leertaste')}</kbd></button></div>`,
      ctx,
    );
    let heard = false;
    let inner: void | (() => void);
    const p = player(root, s, () => {
      heard = true;
      $('#sp-play', root).classList.remove('primary');
      $('#sp-go', root).classList.add('primary');
    });
    const go = (): void => {
      p.close();
      stopKeys();
      inner = lesson(root, params, ctx);
    };
    $('#sp-go', root).onclick = go;
    // the words in the other language: the same screen again
    bindWordSwitch(root, params[0], () => {
      p.close();
      stopKeys();
      inner = again(root, params, ctx);
    });
    const stopKeys = keys({ p: () => p.play(), ' ': () => (heard ? go() : p.play()) });
    return () => {
      p.close();
      stopKeys();
      inner?.();
    };
  };
  return again;
}
