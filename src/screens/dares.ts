/**
 * Dares (the rules are in src/game/dares.ts): the song of the week, played round after round with the band,
 * under the pressure the player chose. Lights out takes a layer of the chart after every round that holds,
 * climb makes it faster, called deals the chords anew and shows each a beat ahead, clean lets nothing slip,
 * one take allows no second chance and keeps the recording. The best run on a song is its record.
 *
 * #/dares/<song id>/<part>, the song of the week when none is given; with a part (counted from 0) a round is that
 * part. In a session it is one of the encores: on a part that sits in time, and Space leads on at the end.
 *
 * A round itself, the band and the chart, is src/screens/round.ts: the forms of a growing song play the same ones.
 * On a song of the shelf a round of the whole of it that holds in the dark is that song from memory (music/forms.ts).
 */
import { engine } from '../audio/engine';
import { L } from '../core/i18n';
import type { TakeResult } from '../core/playalong';
import { store } from '../core/store';
import { saveTake, TAKE_MAX } from '../core/takes';
import { afterRound, beats, DARES, DARK_STAGES, deal, describe, has, recordOf, roundHolds, seeded, startRun, type DareId, type DaresRun } from '../game/dares';
import { findSong, SONGS, type Song } from '../music/content';
import { formHeld } from '../music/forms';
import { songMaterial } from '../music/material';
import { partLabel, partsOfMaterial, weekOf } from '../music/week';
import { $, cap, esc, icon, keys, stopTimer, type Screen } from '../ui/dom';
import { setSimTarget } from '../ui/practice';
import { frame, nextStep, onLabel } from './frame';
import { barChord, roundBars, roundPlayer } from './round';

/** The dares chosen last time, so that the next run starts from them. */
let lastDares: DareId[] = ['dark'];

/** The key a song's record is kept under. */
export const daresKey = (id: string): string => `guitar:${id}`;
/** The id the recording of a run is kept under, beside the song's own takes. */
export const daresTakeId = (id: string): string => `${id}~dares`;

export const dares: Screen = (root, [idParam, partParam], ctx) => {
  if (store.settings.instrument !== 'guitar') {
    root.innerHTML = frame(L('Dares', 'Mutproben'), `<div class="head"><div class="say"><h1>${L('Dares is played on the guitar for now.', 'Mutproben werden vorerst auf der Gitarre gespielt.')}</h1><p class="sub">${L('Switch to the guitar at the top of the page.', 'Wechsle oben auf der Seite zur Gitarre.')}</p></div></div>`, '', undefined, ['#/nf', L('Games', 'Spiele')]);
    return () => undefined;
  }
  const id = idParam || weekOf('guitar')?.id || store.current.guitar || SONGS[0].id;
  const song: Song = findSong(id);
  const m = songMaterial(song);
  const parts = partsOfMaterial(m);
  const strummedOnly = m.lines.every((l) => l.steps.every((s) => !!s.chord));
  /** what a round can be: the whole song, or one of its parts */
  const choices = [{ label: L('The whole song', 'Der ganze Song'), lines: m.lines.map((_, k) => k) }, ...(parts.length > 1 ? parts.map((p) => ({ label: p.name === '1' ? L('First half', 'Erste Hälfte') : p.name === '2' ? L('Second half', 'Zweite Hälfte') : partLabel(p.name), lines: p.lines })) : [])];
  const secondsOf = (lines: number[], tempo: number): number => lines.reduce((s, k) => s + m.lines[k].units, 0) * ((m.noteDur * 100) / tempo);
  // the whole song when a round of it is not too long to play many times, otherwise its first part
  let choice = choices.length < 2 ? 0 : partParam ? Math.max(1, Math.min(parts.length, Number(partParam) + 1 || 1)) : secondsOf(choices[0].lines, 100) > 80 ? 1 : 0;
  let tempo = Math.max(50, Math.min(120, Math.round(Number(store.speeds['dares:' + id]) || 90)));
  const chosen = new Set<DareId>(lastDares.filter((d) => d !== 'called' || strummedOnly));

  let phase: 'pick' | 'count' | 'play' | 'between' | 'done' = 'pick';
  let run: DaresRun = startRun([...chosen], tempo);
  let timer = 0;
  let recording = false;
  let kept: { samples: Float32Array; sampleRate: number } | null = null;
  /** the song was held from memory in this run, for the first time */
  let byHeart = false;

  root.innerHTML = frame(
    `<b>${esc(song.title)}</b> · ${L('Dares', 'Mutproben')}`,
    `<div class="dares" id="dares">
       <div class="head"><div class="dares-big" id="drbig"></div><div class="say"><p class="eyebrow" id="drkick"></p><h1 id="drh1"></h1><p class="sub" id="drsub"></p></div></div>
       <div class="dares-pick" id="drpick"></div>
       <div class="dares-chart" id="drchart"><svg class="fit" id="drl0" preserveAspectRatio="xMidYMid meet"></svg><svg class="fit dares-next" id="drl1" preserveAspectRatio="xMidYMid meet"></svg></div>
       <div class="dares-end" id="drend" hidden></div>
     </div>`,
    `<div class="grp do"><button class="btn primary" id="drgo"></button><button class="btn" id="drlisten" hidden>${icon('play')}${L('Listen to the take', 'Take anhören')} <kbd>L</kbd></button>${nextStep(ctx)}</div>
     <div class="grp how" id="drhow"></div>
     <p class="auto" id="drauto"></p>`,
    ctx,
    ['#/nf', L('Games', 'Spiele')],
  );

  /** in a session: which step this is, before what the line says anyway */
  const step = ctx ? `${ctx.label} · ` : '';
  /** the session's way on beside the button of the moment; at the end that button is the way on itself */
  const onBeside = (on: boolean): void => {
    const nx = root.querySelector<HTMLElement>('#nextstep');
    if (nx) nx.hidden = !on;
  };

  // ───────────────────────── choosing the dares

  /** the rounds with the band; a strum starts the run while the dares are chosen */
  const rounds = roundPlayer(root, { big: $('#drbig', root), rows: [$<SVGSVGElement>('#drl0', root), $<SVGSVGElement>('#drl1', root)] }, song, m, () => {
    if (phase === 'pick' && performance.now() - pickAt > (ctx ? 1500 : 0)) startRun0();
  });

  /** when the dares came up to choose: in a session what still rings from the step before must not start the run */
  let pickAt = 0;
  function drawPick(): void {
    onBeside(true);
    $('#drkick', root).textContent = step + (ctx ? L('Dares', 'Mutproben') : L('Your song · tonight', 'Dein Song · heute'));
    $('#drh1', root).textContent = L(`${song.title}: what do you dare?`, `${song.title}: Was traust du dich?`);
    const rec = store.dares[daresKey(id)];
    $('#drsub', root).textContent = rec ? L(`Your record: ${describe(rec)}.`, `Dein Rekord: ${describe(rec)}.`) : ctx ? (store.settings.band === 'click' ? L('Round after round with the click. Choose what makes it harder, then play.', 'Runde um Runde mit dem Klick. Wähl, was es schwerer macht, dann spiel.') : L('Round after round with the band. Choose what makes it harder, then play.', 'Runde um Runde mit der Band. Wähl, was es schwerer macht, dann spiel.')) : L('No record yet on this song.', 'Auf diesem Song noch kein Rekord.');
    $('#drbig', root).innerHTML = '';
    $('#drpick', root).hidden = false;
    $('#drchart', root).hidden = true;
    $('#drend', root).hidden = true;
    $('#drpick', root).innerHTML = `<div class="dares-list" role="group" aria-label="${L('Dares', 'Mutproben')}">${DARES.map((d, i) => {
      const off = d.id === 'called' && !strummedOnly;
      return `<button class="dares-dare" data-dare="${d.id}" aria-pressed="${chosen.has(d.id)}"${off ? ' disabled' : ''}><span>${i + 1}</span><b>${d.name}</b><small>${off ? L('Only on songs of strummed chords.', 'Nur bei Songs aus Akkorden.') : d.text}</small></button>`;
    }).join('')}</div>`;
    root.querySelectorAll<HTMLButtonElement>('[data-dare]').forEach((b) => (b.onclick = () => toggleDare(b.dataset.dare as DareId)));
    $('#drgo', root).innerHTML = `${L('Play', 'Spielen')} <kbd>${L('Space', 'Leertaste')}</kbd>`;
    $('#drlisten', root).hidden = true;
    $('#drhow', root).innerHTML = `<span class="stepper"><button class="btn quiet" id="drslow" aria-label="${L('Slower', 'Langsamer')}">−</button><b id="drtempo">${tempo} %</b><button class="btn quiet" id="drfast" aria-label="${L('Faster', 'Schneller')}">+</button></span>${choices.length > 1 ? `<span class="ladder" role="group" aria-label="${L('What a round is', 'Was eine Runde ist')}">${choices.map((c, i) => `<button class="rung" data-choice="${i}" aria-pressed="${i === choice}"><b>${i === 0 ? '∞' : i}</b><span>${esc(c.label)}</span></button>`).join('')}</span>` : ''}`;
    $('#drslow', root).onclick = () => setTempo(tempo - 5);
    $('#drfast', root).onclick = () => setTempo(tempo + 5);
    root.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((b) => (b.onclick = () => setChoice(Number(b.dataset.choice))));
    $('#drauto', root).textContent = L(`A round: ${choices[choice].label.toLowerCase()}, about ${Math.round(secondsOf(choices[choice].lines, tempo))} seconds. Strum to start.`, `Eine Runde: ${choices[choice].label.replace(/^(Der|Erste|Zweite) /, (w) => w.toLowerCase())}, etwa ${Math.round(secondsOf(choices[choice].lines, tempo))} Sekunden. Schlag an, um zu starten.`);
    setSimTarget(null);
  }
  function toggleDare(d: DareId): void {
    if (phase !== 'pick' || (d === 'called' && !strummedOnly)) return;
    if (chosen.has(d)) chosen.delete(d);
    else chosen.add(d);
    drawPick();
  }
  function setTempo(t: number): void {
    if (phase !== 'pick') return;
    tempo = Math.max(50, Math.min(120, t));
    drawPick();
  }
  function setChoice(c: number): void {
    if (phase !== 'pick' || c < 0 || c >= choices.length) return;
    choice = c;
    drawPick();
  }

  // ───────────────────────── a round

  function startRun0(): void {
    lastDares = [...chosen];
    store.speeds['dares:' + id] = tempo;
    store.save();
    run = startRun([...chosen], tempo);
    onBeside(true);
    kept = null;
    byHeart = false;
    $('#drpick', root).hidden = true;
    $('#drchart', root).hidden = false;
    $('#drhow', root).innerHTML = `<span class="dares-chips">${run.dares.map((d) => `<span class="dares-chip">${DARES.find((x) => x.id === d)!.name}</span>`).join('') || `<span class="dares-chip off">${L('No dares', 'Keine Mutprobe')}</span>`}</span>`;
    if (has(run, 'onetake') && store.settings.recordTakes) {
      engine.record(TAKE_MAX);
      recording = true;
    }
    startRound();
  }

  function startRound(): void {
    phase = 'count';
    const lines = choices[choice].lines;
    let dealt: Map<number, string> | undefined;
    if (has(run, 'called')) {
      const bars = roundBars(m, lines);
      const d = deal(bars.map((b) => barChord(m, b.bar) ?? 'C'), seeded((Date.now() % 100000) + run.rounds * 31));
      dealt = new Map(bars.map((b, k) => [b.bar, d[k]]));
    }
    drawRound();
    const clean = has(run, 'clean');
    rounds.play({
      lines,
      tempo: run.tempo,
      stage: run.stage,
      dealt,
      onPlay: () => {
        phase = 'play';
        $('#drh1', root).textContent = '';
      },
      onSlip: (what) => {
        if (clean) breakRound(what === 'chord' ? L('A wrong chord: under clean that ends the round.', 'Ein falscher Akkord: Bei „Sauber“ beendet das die Runde.') : what === 'note' ? L('A wrong note: under clean that ends the round.', 'Ein falscher Ton: Bei „Sauber“ beendet das die Runde.') : L('A dead strum: under clean that ends the round.', 'Ein toter Anschlag: Bei „Sauber“ beendet das die Runde.'));
      },
      onEnd: (r, dead) => endRound(r, dead, null),
    });
  }

  function drawRound(): void {
    $('#drend', root).hidden = true;
    $('#drchart', root).hidden = false;
    $('#drchart', root).className = `dares-chart dark${run.stage}`;
    $('#drkick', root).textContent = step + L(`Round ${run.rounds + 1} · ${run.tempo} %`, `Runde ${run.rounds + 1} · ${run.tempo} %`) + (has(run, 'dark') ? L(` · lights out ${run.stage}/${DARK_STAGES}`, ` · Licht aus ${run.stage}/${DARK_STAGES}`) : '') + (recording ? L(' · recording', ' · Aufnahme') : '');
    $('#drh1', root).textContent = L('Count in…', 'Einzählen …');
    $('#drsub', root).textContent = run.held ? L(`${run.held} held so far.`, `${run.held} gehalten bisher.`) : L('Play it through with the band.', 'Spiel ihn mit der Band durch.');
    $('#drgo', root).innerHTML = `${L('Stop', 'Stopp')} <kbd>${L('Space', 'Leertaste')}</kbd>`;
    $('#drauto', root).textContent = has(run, 'clean') ? L('Clean: one wrong or dead strum ends the round.', 'Sauber: Ein falscher oder toter Anschlag beendet die Runde.') : L('A round holds with nine of ten right and hardly a stray sound.', 'Eine Runde hält mit neun von zehn richtig und kaum einem falschen Ton.');
  }

  /** Under clean the first slip is the end of the round. */
  function breakRound(why: string): void {
    const got = rounds.stop(0.3);
    if (got) endRound(got.r, got.dead, why);
  }

  /** The round is over, on time or broken early (clean): did it hold, and what comes next. */
  function endRound(r: TakeResult, dead: number, broke: string | null): void {
    const held = !broke && roundHolds(r, dead, has(run, 'clean'));
    const before = run;
    run = afterRound(run, held);
    if (held && choice === 0 && !has(before, 'called') && formHeld(id, { tempo: before.tempo, stage: before.stage }).includes('memory')) byHeart = true;
    phase = 'between';
    setSimTarget(null);
    if (run.over) return finish();
    $('#drh1', root).textContent = held ? L(`Round ${before.rounds + 1} held.`, `Runde ${before.rounds + 1} gehalten.`) : broke ?? L('That round broke.', 'Die Runde ist gebrochen.');
    const news: string[] = [];
    if (held && has(run, 'climb')) news.push(L(`+4 %, now ${run.tempo} %`, `+4 %, jetzt ${run.tempo} %`));
    if (held && has(run, 'dark') && run.stage > before.stage) news.push([L('the pictures go dark', 'die Griffbilder gehen aus'), L('the names go dark', 'die Namen gehen aus'), L('everything goes dark', 'alles geht aus')][run.stage - 1]);
    if (!held) news.push(L(`${r.hits} of ${r.total} right. Once more.`, `${r.hits} von ${r.total} richtig. Noch einmal.`));
    $('#drsub', root).textContent = cap(news.join(' · ')) + (news.length ? '.' : '');
    stopTimer(timer);
    timer = window.setTimeout(startRound, 2200);
  }

  /** The run is over: keep the take and the record, and say how it went. */
  function finish(): void {
    phase = 'done';
    stopTimer(timer);
    rounds.stop(0.8);
    setSimTarget(null);
    let tookIt = false;
    if (recording) {
      recording = false;
      const rec = engine.recorded();
      if (rec.samples.length > rec.sampleRate * 3 && run.held > 0) {
        kept = rec;
        tookIt = true;
        void saveTake('guitar', daresTakeId(id), rec.samples, rec.sampleRate, { t: Date.now(), secs: rec.samples.length / rec.sampleRate, tempo: run.bestTempo, bars: [] });
      }
    }
    const rec = recordOf(run, Date.now(), tookIt);
    const prev = store.dares[daresKey(id)];
    const isNew = beats(rec, prev);
    if (rec && isNew) {
      store.dares[daresKey(id)] = rec;
      store.save();
    }
    $('#drbig', root).innerHTML = '';
    $('#drchart', root).hidden = true;
    const end = $('#drend', root);
    end.hidden = false;
    $('#drkick', root).textContent = `${step}${song.title} · ${L(`${run.rounds} ${run.rounds === 1 ? 'round' : 'rounds'}`, `${run.rounds} ${run.rounds === 1 ? 'Runde' : 'Runden'}`)}`;
    $('#drh1', root).textContent = rec ? cap(describe(rec)) + '.' : L('Nothing held this time.', 'Diesmal hat nichts gehalten.');
    $('#drsub', root).textContent =
      run.end === 'dark' ? L('Held in the dark.', 'Im Dunkeln gehalten.') : run.end === 'broke' ? L('It broke, and one take means it ends there.', 'Es ist gebrochen, und ein Take heißt: Dort ist Schluss.') : run.end === 'fails' ? L('Three rounds in a row broke.', 'Drei Runden in Folge sind gebrochen.') : run.end === 'stopped' ? L('Stopped.', 'Angehalten.') : L('Through.', 'Durch.');
    end.innerHTML = `${isNew ? `<p><span class="dares-new">${L('New record', 'Neuer Rekord')}</span>${prev ? ` ${L(`Before: ${describe(prev)}.`, `Vorher: ${describe(prev)}.`)}` : ''}</p>` : prev ? `<p>${L(`Your record stays: ${describe(prev)}.`, `Dein Rekord bleibt: ${describe(prev)}.`)}</p>` : ''}${byHeart ? `<p id="drheart">${L('From memory: it held. The page of the song shows it.', 'Auswendig: Er hat gehalten. Es steht auf der Seite des Songs.')}</p>` : ''}${kept ? `<p class="dares-kept">${L('The take is kept: your first and your latest Dares take on this song are under', 'Der Take ist gespeichert: Dein erster und dein neuester Mutproben-Take auf diesem Song liegen unter')} ${ctx ? L('Recordings', 'Aufnahmen') : `<a href="#/takes/${encodeURIComponent(daresTakeId(id))}">${L('Recordings', 'Aufnahmen')}</a>`}.</p>` : ''}`;
    $('#drgo', root).innerHTML = `${ctx ? onLabel(ctx) : L('Again', 'Nochmal')} <kbd>${L('Space', 'Leertaste')}</kbd>`;
    onBeside(false);
    $('#drlisten', root).hidden = !kept;
    $('#drhow', root).innerHTML = `${ctx ? `<button class="btn" id="dragain">${L('Again', 'Nochmal')} <kbd>R</kbd></button>` : ''}<button class="btn quiet" id="drchange">${L('Change the dares', 'Mutproben ändern')}</button>${ctx ? '' : `<a class="btn quiet" href="#/songs/${encodeURIComponent(id)}">${L('To the song', 'Zum Song')}</a>`}`;
    if (ctx) $('#dragain', root).onclick = again;
    $('#drchange', root).onclick = () => {
      phase = 'pick';
      pickAt = performance.now();
      drawPick();
    };
    $('#drauto', root).textContent = '';
  }

  function stopRun(): void {
    if (phase === 'count' || phase === 'play' || phase === 'between') {
      stopTimer(timer);
      rounds.stop(0.8);
      run = { ...run, over: true, end: 'stopped' };
      finish();
    }
  }

  function again(): void {
    if (phase !== 'done') return;
    phase = 'pick';
    startRun0();
  }
  function go(): void {
    if (phase === 'pick') startRun0();
    else if (phase === 'done') ctx ? ctx.next() : again();
    else stopRun();
  }

  $('#drgo', root).onclick = go;
  const nx = root.querySelector<HTMLButtonElement>('#nextstep');
  if (nx && ctx) nx.onclick = ctx.next;
  $('#drlisten', root).onclick = () => kept && engine.demo(kept.samples);
  const stopKeys = keys({
    ' ': go,
    r: again,
    ...(ctx ? { ArrowRight: () => ctx.next() } : {}),
    l: () => kept && engine.demo(kept.samples),
    '-': () => setTempo(tempo - 5),
    '+': () => setTempo(tempo + 5),
    ...Object.fromEntries(DARES.map((d, i) => [String(i + 1), () => toggleDare(d.id)])),
  });
  pickAt = performance.now();
  drawPick();
  return () => {
    stopTimer(timer);
    rounds.close();
    if (recording) engine.recorded();
    stopKeys();
    engine.stopDemo();
    setSimTarget(null);
  };
};
