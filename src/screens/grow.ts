/**
 * A song of the shelf in its next form (the rules: src/music/forms.ts): the whole song with the band, round after
 * round, in the next strumming pattern or with the chart going dark, until it holds once; or sung (that is the
 * sing-and-play page, singalong.ts, in this place). A pattern the hand does not know yet is practised by itself first,
 * in the strumming trainer.
 *
 * #/grow/<song id>/<strum|memory|sung>, and the focus of an evening in a session. Nothing runs before the player gives
 * the sign, no evening goes on for ever, every round that held is kept at once, and the form can be left out here too.
 */
import { songSound } from '../audio/songsound';
import { engine } from '../audio/engine';
import { L } from '../core/i18n';
import { runHolds, type TakeResult } from '../core/playalong';
import { store, type FormId } from '../core/store';
import { tuneOf } from '../music/accompany';
import { baseId, findSong, grownId, nextPattern, shapeOf } from '../music/content';
import { afterClimb, comesThen, formHeld, formLine, formsOf, formViews, MEMORY_TEMPO, playedId, playedTitle, practised, skipForm, startClimb, takeUp, type Climb } from '../music/forms';
import { songMaterial } from '../music/material';
import { reviewKey } from '../music/review';
import { STRUM_PATTERNS, strumKey } from '../music/strums';
import { guitarA4 } from '../music/tuning';
import { $, esc, go as open, icon, keys, later, stopTimer, type Screen } from '../ui/dom';
import { withIntro } from './basics';
import { frame, nextStep, onLabel } from './frame';
import { roundPlayer } from './round';
import { singAlong } from './singalong';
import { strokes } from './songpage';
import { strumTrainer } from './strum';

/** Dead strums a round may have on top of what a whole song may (core/playalong.ts, runHolds). */
const DEAD = 2;

/** An address that leads nowhere says why, and leads on. */
function nowhere(root: HTMLElement, id: string, known: boolean): void {
  root.innerHTML = frame(
    L('A song grows', 'Ein Song wächst'),
    `<div class="head"><div class="say"><h1>${known ? L('This form opens once the song is on your shelf.', 'Diese Form öffnet sich, sobald der Song in deinem Regal steht.') : L('There is no such song here.', 'Diesen Song gibt es hier nicht.')}</h1><p class="sub"><a class="btn primary" id="go" href="#/songs${known ? '/' + encodeURIComponent(id) : ''}">${known ? L('To the song', 'Zum Song') : L('All songs', 'Alle Songs')}</a></p></div></div>`,
    '',
    undefined,
    ['#/songs', L('All songs', 'Alle Songs')],
  );
}

export const grow: Screen = (root, [idParam = '', formParam], ctx) => {
  const id = baseId(idParam);
  const base = findSong(id);
  const form = formParam as FormId;
  const known = base.id === id;
  if (!known || store.settings.instrument !== 'guitar' || !formsOf(base).includes(form) || !store.reviews[reviewKey('guitar', id)]) {
    nowhere(root, id, known);
    return ctx ? keys({ ' ': ctx.next }) : keys({ ' ': () => open(known ? `/songs/${encodeURIComponent(id)}` : '/songs') });
  }
  if (form === 'sung') return singAlong(root, [playedId(id), 'form'], ctx);

  const song = findSong(form === 'strum' ? grownId(id) : playedId(id));
  const m = songMaterial(song);
  const pattern = form === 'strum' ? STRUM_PATTERNS().find((p) => p.id === nextPattern(base))! : null;
  /** the hand does not know the pattern yet: it comes by itself first (the same bound the song of the week has) */
  const patternFirst = !!pattern && store.skills.level(strumKey(pattern.id)) < 2;
  const lines = m.lines.map((_, k) => k);
  const seconds = m.lines.reduce((s, l) => s + l.units, 0) * m.noteDur;
  let climb: Climb = startClimb(id, form, !!ctx?.short);
  let phase: 'ready' | 'play' | 'between' | 'over' | 'left' = 'ready';
  /** the evening ended with the form reached */
  let holds = false;
  let timer = 0;
  /** until then a strum does not start it: the step before still rings, or the model is playing */
  let deafUntil = performance.now() + (ctx ? 1500 : 600);
  let inner: void | (() => void);

  root.innerHTML = frame(
    `<b>${esc(base.title)}</b> · ${L('grows', 'wächst')}`,
    `<div class="dares" id="grow">
       <div class="head"><div class="dares-big" id="grbig"></div><div class="say"><p class="eyebrow" id="grkick"></p><h1 id="grh1" aria-live="polite"></h1><p class="sub" id="grsub"></p><div id="grforms"></div></div></div>
       <div class="dares-chart" id="grchart"><svg class="fit" id="grl0" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${L('The line being played, read left to right', 'Die Zeile, die gespielt wird, von links nach rechts gelesen')}"></svg><svg class="fit dares-next" id="grl1" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg></div>
     </div>`,
    `<div class="grp do"><button class="btn primary" id="grgo"></button><button class="btn" id="grwhole" hidden>${L('Straight to the whole song', 'Gleich der ganze Song')}</button><button class="btn" id="grhear">${icon('play')}${L('Hear it', 'Anhören')} <kbd>H</kbd></button><button class="btn" id="gragain" hidden>${L('Again', 'Nochmal')} <kbd>R</kbd></button>${nextStep(ctx)}</div>
     <div class="grp how"><button class="btn quiet" id="grskip">${L('Leave this form out', 'Diese Form auslassen')}</button><a class="btn quiet" id="grsong" href="#/songs/${encodeURIComponent(id)}" hidden>${L('To the song', 'Zum Song')}</a></div>
     <p class="auto" id="grauto"></p>`,
    ctx,
    [`#/songs/${encodeURIComponent(id)}`, esc(base.title)],
  );
  const space = ` <kbd>${L('Space', 'Leertaste')}</kbd>`;
  const step = ctx ? `${ctx.label} · ` : '';
  const text = (sel: string, t: string): void => void ($(sel, root).textContent = t);
  const shown = (sel: string, on: boolean): void => {
    const el = root.querySelector<HTMLElement>(sel);
    if (el) el.hidden = !on;
  };

  const rounds = roundPlayer(root, { big: $('#grbig', root), rows: [$<SVGSVGElement>('#grl0', root), $<SVGSVGElement>('#grl1', root)] }, song, m, () => {
    if (performance.now() > deafUntil && phase === 'ready') go();
  });

  // ───────────────────────── before it starts

  function ready(): void {
    phase = 'ready';
    text('#grkick', step + L(`${base.title} grows`, `${base.title} wächst`));
    text('#grh1', form === 'memory' ? L('From memory', 'Auswendig') : pattern!.id === 'pop' ? L('A new strumming pattern', 'Ein neues Schlagmuster') : L('With upstrokes', 'Mit Aufschlägen'));
    text(
      '#grsub',
      form === 'memory'
        ? L(`The chart goes dark: first the pictures, then the names, then everything. Done when it holds in the dark at ${MEMORY_TEMPO}%.`, `Die Noten gehen aus: erst die Griffbilder, dann die Namen, dann alles. Geschafft, wenn er im Dunkeln bei ${MEMORY_TEMPO} % hält.`)
        : patternFirst
          ? L('First the pattern on its own, then the whole song with it.', 'Erst das Muster für sich, dann der ganze Song damit.')
          : climb.tempo < 100
            ? L(`The whole song with it, from ${climb.tempo}%. Done when it holds at full speed: nine of ten strums.`, `Der ganze Song damit, ab ${climb.tempo} %. Geschafft, wenn er im vollen Tempo hält: neun von zehn Anschlägen.`)
            : L('The whole song with it, at full speed. Done when it holds: nine of ten strums.', 'Der ganze Song damit, im vollen Tempo. Geschafft, wenn er hält: neun von zehn Anschlägen.'),
    );
    const big = $('#grbig', root);
    delete big.dataset.shown;
    big.innerHTML = pattern ? strokes(pattern.slots, pattern.count, pattern.beat) : '';
    $('#grforms', root).innerHTML = formLine(id, form);
    // before the start one line of the chart is enough: what the form looks like
    $('#grchart', root).className = `dares-chart first dark${climb.stage}`;
    shown('#grchart', true);
    rounds.show(lines, climb.stage);
    $('#grgo', root).innerHTML = `${patternFirst ? L('Start with the pattern', 'Mit dem Muster beginnen') : L('Play', 'Spielen')}${space}`;
    shown('#grwhole', patternFirst);
    shown('#grhear', true);
    shown('#gragain', false);
    shown('#grskip', formViews(id).find((v) => v.id === form)?.state !== 'reached');
    shown('#grsong', false);
    shown('#nextstep', true);
    text('#grauto', patternFirst ? '' : L(`Space or a strum starts it. Once through is about ${Math.round(seconds / 5) * 5} seconds.`, `Die Leertaste oder ein Anschlag startet. Einmal durch sind es etwa ${Math.round(seconds / 5) * 5} Sekunden.`));
  }

  /** The song as it sounds in this form, its first line: heard before it is asked for. */
  function hearIt(): void {
    if (phase !== 'ready' || !engine.ctx) return;
    const s = engine.demo(songSound(m, { sr: engine.ctx.sampleRate, speed: 0.85, instrument: true, tune: tuneOf(song)?.melody, lines: [0, 0], a4: guitarA4() }).samples);
    deafUntil = performance.now() + s * 1000 + 500;
  }

  /** Playing it takes the form up; in a session it is the day's practice of it. */
  const takesUp = (): void => {
    if (ctx) practised(id, form);
    else if (!formViews(id).some((v) => v.id === form && (v.state === 'open' || v.state === 'reached'))) takeUp(id, form);
  };

  function startPattern(): void {
    takesUp();
    engine.stopDemo();
    const chords = [...new Set(base.bars.map((b) => b.chord).filter((c): c is string => !!c).map((c) => shapeOf(c).id))];
    const params = [pattern!.id, store.skills.level(strumKey(pattern!.id)) >= 1 ? '2' : '0', ...(chords.length ? [chords[0], chords[1] ?? chords[0]] : [])];
    if (!ctx) return open('/strum/' + params.map(encodeURIComponent).join('/'));
    phase = 'left';
    close();
    inner = withIntro('strumming', strumTrainer)(root, params, ctx);
  }

  // ───────────────────────── the rounds

  function play(): void {
    if (phase === 'play' || phase === 'left') return;
    stopTimer(timer);
    engine.stopDemo();
    if (climb.over) climb = startClimb(id, form as 'strum' | 'memory', !!ctx?.short);
    if (!climb.rounds) takesUp();
    phase = 'play';
    const no = climb.rounds + 1;
    text('#grkick', step + (form === 'memory' ? L(`Round ${no} · ${climb.stage} of 3 dark · ${climb.tempo}%`, `Runde ${no} · ${climb.stage} von 3 dunkel · ${climb.tempo} %`) : L(`Round ${no} · ${climb.tempo}%`, `Runde ${no} · ${climb.tempo} %`)));
    text('#grh1', L('Count in…', 'Einzählen …'));
    text('#grsub', '');
    text('#grauto', '');
    $('#grforms', root).innerHTML = '';
    $('#grbig', root).innerHTML = '';
    $('#grchart', root).className = `dares-chart dark${climb.stage}`;
    shown('#grchart', true);
    $('#grgo', root).innerHTML = `${L('Stop', 'Stopp')}${space}`;
    for (const x of ['#grwhole', '#grhear', '#gragain', '#grskip', '#grsong']) shown(x, false);
    shown('#nextstep', true);
    rounds.play({ lines, tempo: climb.tempo, stage: climb.stage, onPlay: () => text('#grh1', ''), onEnd: ended });
  }

  function ended(r: TakeResult, dead: number): void {
    const held = runHolds(r) && dead <= DEAD;
    const was = climb;
    if (held) formHeld(song.id, { tempo: was.tempo, stage: was.stage });
    climb = afterClimb(was, held, (seconds * 100) / was.tempo);
    text('#grh1', held ? L('It holds.', 'Er hält.') : r.hits < r.total * 0.9 ? L(`${r.hits} of ${r.total}.`, `${r.hits} von ${r.total}.`) : L('Too many sounds between.', 'Zu viele Töne dazwischen.'));
    $('#grbig', root).innerHTML = '';
    if (climb.over) return over(held);
    phase = 'between';
    const dark = [L('Now the names go too.', 'Jetzt gehen auch die Namen.'), L('Now everything goes dark.', 'Jetzt geht alles aus.')][climb.stage - 2];
    text(
      '#grsub',
      form === 'memory'
        ? held ? dark : climb.stage < was.stage ? L('Once more, with a little more light.', 'Noch einmal, mit etwas mehr Licht.') : L('Once more.', 'Noch einmal.')
        : held ? L(`Now at ${climb.tempo}%.`, `Jetzt bei ${climb.tempo} %.`) : climb.tempo < was.tempo ? L(`Once more, at ${climb.tempo}%.`, `Noch einmal, bei ${climb.tempo} %.`) : L('Once more.', 'Noch einmal.'),
    );
    $('#grgo', root).innerHTML = `${L('Next round', 'Nächste Runde')}${space}`;
    timer = later(3500, play, L(`round ${climb.rounds + 1}`, `Runde ${climb.rounds + 1}`) + (form === 'strum' ? L(`, at ${climb.tempo}%`, `, bei ${climb.tempo} %`) : ''));
  }

  /** The evening with it is over: the form holds, or what held and where it goes on. */
  function over(held: boolean): void {
    phase = 'over';
    text('#grkick', step + L(`${base.title} · ${climb.rounds} ${climb.rounds === 1 ? 'round' : 'rounds'}`, `${base.title} · ${climb.rounds} ${climb.rounds === 1 ? 'Runde' : 'Runden'}`));
    holds = climb.over === 'held' && held;
    if (holds) {
      text('#grh1', L('It holds.', 'Er hält.'));
      const what = form === 'memory' ? L(`${base.title}, from memory.`, `${base.title}, auswendig.`) : L(`${playedTitle(id)}, at full speed. That is how it comes back from now on.`, `${playedTitle(id)}, im vollen Tempo. So kommt er ab jetzt wieder.`);
      text('#grsub', `${what} ${comesThen(id)}`);
    } else {
      text('#grh1', L('Enough for today.', 'Genug für heute.'));
      // where it goes on is asked of the rules themselves, not worked out a second time
      const next = startClimb(id, form as 'strum' | 'memory');
      const layer = (k: number): string => [L('with the pictures gone', 'ohne die Griffbilder'), L('with the names gone', 'ohne die Namen'), L('in the dark', 'im Dunkeln')][k - 1];
      const goesOn = form === 'memory' ? L(`Next time ${layer(next.stage)}.`, `Beim nächsten Mal ${layer(next.stage)}.`) : L(`Next time from ${next.tempo}%.`, `Beim nächsten Mal ab ${next.tempo} %.`);
      text('#grsub', `${climb.at ? (form === 'memory' ? L(`Held ${layer(climb.at)}.`, `Hielt ${layer(climb.at)}.`) : L(`Held at ${climb.at}%.`, `Hielt bei ${climb.at} %.`)) : L('It did not hold yet.', 'Er hielt noch nicht.')} ${goesOn}`);
    }
    $('#grforms', root).innerHTML = formLine(id, form);
    shown('#grchart', false);
    // in a session the button is the way on; elsewhere it leads to the song once it holds, and plays again before that
    $('#grgo', root).innerHTML = `${ctx ? onLabel(ctx) : holds ? L('To the song', 'Zum Song') : L('Again', 'Nochmal')}${space}`;
    shown('#nextstep', false);
    shown('#gragain', !!ctx || holds);
    shown('#grsong', !ctx && !holds);
    // a form that holds is the player's moment: nothing moves on by itself then
    if (ctx && !holds) timer = later(5000, ctx.next, ctx.after);
  }

  function go(): void {
    if (phase === 'ready') patternFirst ? startPattern() : play();
    else if (phase === 'between') play();
    else if (phase === 'over') ctx ? ctx.next() : holds ? open(`/songs/${encodeURIComponent(id)}`) : play();
    else if (phase === 'play') {
      // stopped by the player: the round does not count
      rounds.stop(0.5);
      ready();
    } else ctx?.next();
  }
  const again = (): void => {
    if (phase === 'over') play();
  };
  function skip(): void {
    if (phase !== 'ready' && phase !== 'over') return;
    stopTimer(timer);
    skipForm(id, form);
    if (!ctx) return open(`/songs/${encodeURIComponent(id)}`);
    phase = 'left';
    engine.stopDemo();
    text('#grh1', L('Left out.', 'Ausgelassen.'));
    text('#grsub', L('You find it on the page of the song, if you want it back.', 'Auf der Seite des Songs findest du sie wieder, wenn du sie doch willst.'));
    text('#grauto', '');
    $('#grbig', root).innerHTML = '';
    $('#grforms', root).innerHTML = formLine(id);
    shown('#grchart', false);
    for (const x of ['#grgo', '#grwhole', '#grhear', '#grskip']) shown(x, false);
    timer = later(2500, ctx.next, ctx.after);
  }

  $('#grgo', root).onclick = go;
  $('#grwhole', root).onclick = play;
  $('#grhear', root).onclick = hearIt;
  $('#gragain', root).onclick = again;
  $('#grskip', root).onclick = skip;
  if (ctx) $('#nextstep', root).onclick = ctx.next;
  const stopKeys = keys({ ' ': go, h: hearIt, r: again, ...(ctx ? { ArrowRight: () => ctx.next() } : {}) });
  let closed = false;
  function close(): void {
    if (closed) return;
    closed = true;
    stopTimer(timer);
    rounds.close();
    engine.stopDemo();
    stopKeys();
  }
  ready();
  return () => {
    close();
    inner?.();
  };
};
