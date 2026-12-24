/**
 * Playing as a team (#/duo/<version>): the player takes one part of a song, the app the other one on the other
 * instrument (music/duet.ts, audio/partner.ts). There is no click but the count-in: the partner is the time.
 *
 * Three ways to do it. Together: the song from start to end, and afterwards how far apart the two were. Alone for two
 * bars: the partner falls silent and comes back in time; whoever kept the time meets them there. You lead: the
 * partner follows the player's tempo (core/together.ts, SharedClock). And the parts can be swapped at any time.
 *
 * Measured only where the microphone hears the player alone: with the partner in headphones. Through speakers it was
 * tried with the listener told what the partner plays (audio/echo.ts): about a third of the strums and up to a third
 * of the notes went missing, so there the two simply play, and nothing is judged.
 */
import { engine } from '../audio/engine';
import type { ChordEvent, NoteEvent } from '../audio/listener';
import { eventSound, partnerEvents, partnerSound, type PartnerEvent } from '../audio/partner';
import { songSound } from '../audio/songsound';
import { L } from '../core/i18n';
import { Take, type TakeStep } from '../core/playalong';
import { store } from '../core/store';
import { led, RETURNED, returns, SharedClock, silences, together, type Met } from '../core/together';
import { findPiece, findSong, shapeOf } from '../music/content';
import { duetOf, duetSongs, type Duet, type Role } from '../music/duet';
import { begunAt, lineStates } from '../music/lines';
import { pieceMaterial, songMaterial, type Material, type Step } from '../music/material';
import { nameIn } from '../music/titles';
import { chordName, pianoChord, strumIs, transposed } from '../music/theory';
import { guitarA4 } from '../music/tuning';
import { $, $$, esc, go as open, hear, icon, keys, pianoEars, type Screen } from '../ui/dom';
import { chordBox, LEARN, noteStrip, playhead, tabLine, type Drawn, type StepLook } from '../ui/draw';
import { LANE, laneItems, laneSvg, paceSvg, PLUM, sideSvg, threadsSvg } from '../ui/duolane';
import { fallView, type FallView } from '../ui/fall';
import { barUnits } from '../music/falling';
import { setSimTarget } from '../ui/practice';
import { staffLine } from '../ui/staff';
import { frame } from './frame';

type Way = 'together' | 'alone' | 'lead';
const WAYS: Way[] = ['together', 'alone', 'lead'];
const wayName = (w: Way): { long: string; short: string } =>
  w === 'together'
    ? { long: L('Together', 'Zusammen'), short: L('Together', 'Zusammen') }
    : w === 'alone'
      ? { long: L('Two bars alone', 'Zwei Takte allein'), short: L('Alone', 'Allein') }
      : { long: L('You lead', 'Du führst'), short: L('Lead', 'Führen') };

export const partName = (r: Role): string => (r === 'melody' ? L('the melody', 'die Melodie') : r === 'chords' ? L('the chords', 'die Akkorde') : L('melody and bass', 'Melodie und Bass'));
const instName = (i: 'guitar' | 'piano'): string => (i === 'guitar' ? L('Guitar', 'Gitarre') : L('Piano', 'Klavier'));
/** Under what the closest run of a version is kept, in milliseconds. */
const bestKey = (d: Duet): string => `duo:${d.inst}:${d.id}`;
/** A song's name without the word for one of its parts: here it is the whole song. */
const title = (d: { chart: { id: string; title: string } }): string => nameIn(d.chart.id, d.chart.title).replace(/ \((Akkorde|chords)\)$/i, '');
/** One sound laid into another from sample `at` on, so loud. What would lie before its beginning is left out. */
function lay(dst: Float32Array, src: Float32Array, at: number, gain: number): void {
  const start = Math.round(at);
  for (let i = Math.max(0, -start); i < src.length && start + i < dst.length; i++) dst[start + i] += gain * src[i];
}
const pct = (x: number): number => Math.round(100 * x);

export const duo: Screen = (root, [id, how]) => {
  const inst = store.settings.instrument === 'piano' ? 'piano' : 'guitar';
  const d = id ? duetOf(inst, id) : null;
  if (!d) return chooser(root);
  const piano = inst === 'piano';
  const m: Material = piano ? pieceMaterial(findPiece(d.id)) : songMaterial(findSong(d.id));
  const starts: number[] = [];
  m.lines.reduce((u, l) => (starts.push(u), u + l.units), 0);
  // the lines in which both parts have something to play
  const lines = m.lines.map((_, i) => i).filter((i) => starts[i] + m.lines[i].units > d.from + 1e-6 && starts[i] < d.to - 1e-6);
  const first = lines[0];
  const u0 = starts[first];
  const u1 = starts[lines[lines.length - 1]] + m.lines[lines[lines.length - 1]].units;
  const steps: Step[] = [];
  const su: number[] = [];
  const base: number[] = [];
  for (const li of lines) {
    base.push(steps.length);
    for (const s of m.lines[li].steps) {
      steps.push(s);
      su.push(starts[li] + s.at);
    }
  }
  const upbeat = m.lines[first].clicks[0]?.u ?? 0;
  /** note units before the first line in which the partner may begin already: the count-in */
  const lead = m.count * m.beat - upbeat;
  const bars = d.bars.filter((b) => b > u0 - 1e-6 && b < u1 - 1e-6);
  const bar = bars.length > 1 ? bars[1] - bars[0] : 4 * m.beat;
  const falls = piano && store.settings.pianoView === 'falling';
  const melody = d.partner.part === 'melody';
  /** the chords' names in the key they sound in */
  const named = d.chords.map((c) => {
    const x = d.shift ? transposed(c.id, d.shift) : c.id;
    return { u: c.u, name: d.partner.inst === 'piano' ? pianoChord(x).name : chordName(x, false) };
  });

  let way: Way = WAYS.includes(how as Way) ? (how as Way) : 'together';
  let state: 'ready' | 'runs' | 'over' = 'ready';
  let tempo = lineStates(m).every((l) => l.clicked) ? 100 : 80;
  let click = false;
  let clock = new SharedClock(0, m.noteDur);
  let take: Take | null = null;
  let latency = 0;
  let rests: [number, number][] = [];
  let events: PartnerEvent[] = [];
  /** in "You lead": the next of the partner's events to be given out */
  let given = 0;
  let raf = 0;
  let shown = '';
  let recFrom = -1;
  /** what the partner played in the run, on the listener's clock, for hearing both together afterwards */
  let played: { at: number; samples: Float32Array }[] = [];
  let kept: { samples: Float32Array; rate: number } | null = null;
  /** the app plays both parts, or the recording: nothing is listened to meanwhile */
  let sounds = 0;
  let model: { at: number; unit: number } | null = null;
  let fall: FallView | null = null;
  const drawn: (Drawn | null)[] = [null, null];

  const phones = (): boolean => store.settings.partnerEars === 'phones';
  /** Is the player measured? With the practice instrument alone nothing passes the speakers either. */
  const measured = (): boolean => phones() || !engine.micOn;
  const partner = instName(d.partner.inst);
  const other: Role = d.role === 'chords' ? 'melody' : 'chords';
  const otherId = d.ways[other]!;

  root.innerHTML = frame(
    `<b>${L('Playing together', 'Zusammen spielen')}</b> · ${esc(title(d))}`,
    `<div class="head">
       ${piano ? '' : `<svg id="cbox" class="chordfig" viewBox="0 0 230 210" role="img" aria-label="${L('The chord to hold', 'Der Akkord zum Halten')}" hidden></svg>`}
       <div class="say"><p class="eyebrow" id="eb"></p><h1 id="h1" aria-live="polite"></h1><p class="sub" id="sub"></p><p class="fbk info" id="fbk" aria-live="polite"></p></div>
       <div class="duo-ears" id="ears"><p class="k">${L('Your partner plays through', 'Dein Partner spielt über')}</p><span class="seg" role="group" aria-label="${L('How you hear your partner', 'Wie du deinen Partner hörst')}"><button type="button" data-ears="phones">${L('Headphones', 'Kopfhörer')}</button><button type="button" data-ears="speakers">${L('Speakers', 'Lautsprecher')}</button></span><p class="note" id="earsay"></p></div>
     </div>
     <svg class="fit" id="rowA" viewBox="0 0 1180 260" role="img" aria-label="${L('Both parts of this line, your partner’s above yours', 'Beide Stimmen dieser Zeile, die deines Partners über deiner')}"></svg>
     <svg class="fit" id="rowB" viewBox="0 0 1180 260" role="img" aria-label="${L('What comes next', 'Was danach kommt')}"></svg>
     ${piano ? `<div class="duo-side" id="side" aria-hidden="true"><b>${partner}</b><svg></svg></div><div class="fall" id="fall" role="img" aria-label="${L('Your notes fall onto their keys; your partner’s come down beside them', 'Deine Töne fallen auf ihre Tasten; die deines Partners kommen daneben herunter')}"></div>` : ''}
     <div class="duo-end" id="end" hidden></div>
     <div class="foot"><p class="legend" id="legend"></p></div>`,
    `<div class="grp do"><button class="btn primary" id="go"><span></span> <kbd>${L('Space', 'Leertaste')}</kbd></button><button class="btn" id="hearit">${icon('play')}<span></span> <kbd>H</kbd></button></div>
     <div class="grp move"><button class="btn quiet" id="swap" title="${L(`Swap: you play ${partName(other)}`, `Tauschen: Du spielst ${partName(other)}`)}">${L('Swap parts', 'Stimmen tauschen')} <kbd>S</kbd></button></div>
     <div class="grp how"><span class="stepper"><button class="btn quiet" id="slower" aria-label="${L('Slower by 5%', 'Um 5 % langsamer')}">−</button><b id="tempo"></b><button class="btn quiet" id="faster" aria-label="${L('Faster by 5%', 'Um 5 % schneller')}">+</button></span></div>
     <div class="ladder slrungs" role="group" aria-label="${L('What you practise', 'Was du übst')}">${WAYS.map((w, i) => `<button class="rung" data-way="${w}" aria-pressed="false"><b>${i + 1}</b><span class="sll">${wayName(w).long}</span><span class="sls">${wayName(w).short}</span></button>`).join('')}</div>
     <details class="more" id="more"><summary class="btn quiet">${L('More', 'Mehr')}</summary><div class="morepanel">
       <p class="k">${L('Your partner', 'Dein Partner')}</p>
       <label class="row">${L('How loud', 'Wie laut')} <input type="range" id="loud" min="0.1" max="1" step="0.05" value="${store.settings.bandVolume || 0.8}"></label>
       <div class="row"><button class="btn quiet tog" id="click" aria-pressed="false">${L('A click under it', 'Ein Klick darunter')} <kbd>C</kbd></button></div>
     </div></details>`,
    undefined,
    [`#/songs/${encodeURIComponent(d.id)}`, `<span class="sltitle">${esc(title(d))}</span>`],
  );
  const stage = $('.stage', root);
  stage.classList.add('duo');
  const rowA = $<SVGSVGElement>('#rowA', root);
  const rowB = $<SVGSVGElement>('#rowB', root);
  const rows = [rowA, rowB];
  const say = (cls: string, text: string): void => {
    const el = $('#fbk', root);
    el.className = `fbk ${cls}`;
    el.innerHTML = text;
  };

  /** What the partner plays, from the count-in to the end, for the way chosen. */
  const plan = (): void => {
    rests = way === 'alone' ? silences(bars, u1) : [];
    events = partnerEvents(d, { from: u0 - lead, to: u1, beat: m.beat, rests });
  };
  let items = laneItems([], melody, named);

  function drawLine(li: number, look: (i: number) => StepLook): Drawn {
    const l = m.lines[li];
    if (!piano) return tabLine({ bars: l.tab, look, name: (c) => shapeOf(c).name, beat: m.beat }, LEARN, true);
    const notes = l.steps.map((s) => s.key!);
    return store.settings.pianoView === 'staff' ? staffLine(notes, look, LEARN, { names: store.settings.noteNames !== 'off', fingers: true }) : noteStrip(notes, look, LEARN);
  }
  /** One line of both parts: the partner's lane, and under it what the player plays. */
  function system(row: SVGSVGElement, k: number | null, look: (i: number) => StepLook): Drawn | null {
    if (k === null || k >= lines.length) {
      row.innerHTML = '';
      row.toggleAttribute('hidden', lines.length < 2);
      return null;
    }
    row.removeAttribute('hidden');
    const li = lines[k];
    const dr = drawLine(li, (i) => look(base[k] + i));
    row.innerHTML = `${laneSvg(items, { u0: starts[li], u1: starts[li] + m.lines[li].units, x: dr.x, label: partner, rests, p: LEARN })}<g transform="translate(0 ${LANE - 6})">${dr.svg}</g>`;
    row.setAttribute('viewBox', `0 0 1180 ${dr.height + LANE - 6}`);
    return dr;
  }

  /** Where the partner's column stands: the same scale and the same line as the falling notes beside it. */
  let sideScale = '';
  function side(at: number): void {
    const box = root.querySelector<HTMLElement>('#side');
    const f = root.querySelector<HTMLElement>('#fall');
    if (!box || !f || !falls) return;
    const line = Number(f.dataset.line) || 300;
    const perUnit = line / ((Number(f.dataset.bars) || 2) * barUnits(m));
    const w = box.clientWidth || 100;
    const svg = $<SVGSVGElement>('svg', box);
    const key = `${line}|${perUnit.toFixed(3)}|${w}|${way}`;
    if (key !== sideScale) {
      sideScale = key;
      svg.setAttribute('viewBox', `0 0 ${w} ${box.clientHeight || 400}`);
      svg.innerHTML = `<clipPath id="duoclip"><rect x="0" y="-40" width="${w}" height="${line + 41}"/></clipPath><g clip-path="url(#duoclip)"><g>${sideSvg(items.map((it) => ({ ...it, u: it.u - u0 })), { w, perUnit, rests: rests.map(([a, b]) => [a - u0, b - u0]), to: u1 - u0 })}</g></g><path d="M4 ${line}H${w - 4}" stroke="${PLUM}" stroke-width="3" stroke-linecap="round" opacity=".6"/>`;
    }
    // the falling notes stand still until the count has come near them: so does the column
    const real = f.dataset.at === undefined ? at : Number(f.dataset.at);
    svg.querySelector('g > g')!.setAttribute('transform', `translate(0 ${(line + real * perUnit).toFixed(1)})`);
  }

  /** The picture at a moment of the music (note units), with how every step looks. */
  function draw(u: number, look: (i: number) => StepLook, key: string): void {
    let k = 0;
    while (k + 1 < lines.length && u >= starts[lines[k + 1]] - 1e-6) k++;
    if (falls) {
      if (key !== shown) fall?.paint({ look, marks: true });
      if (state === 'ready' && !model) fall?.ready();
      else fall?.move(u - u0);
      side(u - u0);
    } else {
      if (`${k}|${key}` !== shown)
        for (const r of [0, 1]) {
          const kk = k % 2 === r ? k : k + 1;
          drawn[r] = system(rows[r], kk, look);
          rows[r].style.opacity = kk === k ? '1' : '0.45';
          rows[r].classList.toggle('next', kk !== k);
        }
      const here = drawn[k % 2];
      const x = here && u > u0 - 1.5 && (state === 'runs' || model) ? here.x(u - starts[lines[k]]) : null;
      playhead(rows[k % 2], x);
      playhead(rows[1 - (k % 2)], null);
      rows.forEach((row, r) => {
        const ph = row.querySelector('.ph2');
        const on = r === k % 2 && x !== null;
        ph?.setAttribute('opacity', on ? '1' : '0');
        if (on) ph?.setAttribute('transform', `translate(${x} 0)`);
      });
    }
    // what the partner has played stands full, what is to come pale
    $$('.dab', root).forEach((g) => g.classList.toggle('on', (state === 'runs' || !!model) && items[Number((g as HTMLElement).dataset.i)].u <= u + 0.02));
    shown = falls ? key : `${k}|${key}`;
  }

  /** The chord to hold, as a picture, and the words over the music. */
  function cue(i: number, counting: number): void {
    const s = steps[Math.max(0, i)] as Step | undefined;
    const box = root.querySelector('#cbox');
    const c = s?.chord && !piano ? shapeOf(s.chord) : null;
    if (box) {
      box.toggleAttribute('hidden', !c);
      if (c) box.innerHTML = `<text x="4" y="24" class="lbl" fill="${LEARN.muted}">${L('hold', 'halten')}</text><text x="4" y="64" class="cn" style="font-size:${c.name.length > 4 ? 22 : 36}px" fill="${LEARN.text}">${c.name}</text>${chordBox(c, 62, 34, 150, LEARN, true, undefined, 30)}`;
    }
    const u = su[Math.max(0, i)];
    const alone = rests.find(([a, b]) => u >= a - 1e-6 && u < b - 1e-6);
    const chord = s ? (s.chord ? (s.both ? '' : piano ? pianoChord(s.chord).name : shapeOf(s.chord).name) : '') : '';
    const next = s?.chord && !s.both ? steps.slice(Math.max(0, i)).find((x) => x.chord !== s.chord)?.chord : undefined;
    const h1 = $('#h1', root);
    if (counting > 0) h1.innerHTML = L(`Get ready: <em>${counting}</em>`, `Mach dich bereit: <em>${counting}</em>`);
    else if (alone) h1.innerHTML = L('You alone. Keep the time.', 'Du allein. Halt das Tempo.');
    else h1.innerHTML = chord ? `<em>${esc(chord)}</em>${next ? L(` · then ${esc(piano ? pianoChord(next).name : shapeOf(next).name)}`, ` · dann ${esc(piano ? pianoChord(next).name : shapeOf(next).name)}`) : ''}` : way === 'lead' ? L('You lead.', 'Du führst.') : L('Listen, and play with it.', 'Hör hin, und spiel mit.');
  }

  const WHAT = (): { h: string; sub: string } =>
    way === 'together'
      ? { h: L('Play it together.', 'Spielt zusammen.'), sub: L('No click after the count-in: your partner is the time.', 'Nach dem Einzählen kein Klick mehr: Dein Partner ist das Tempo.') }
      : way === 'alone'
        ? { h: L('Carry on alone.', 'Spiel allein weiter.'), sub: L('After every four bars your partner is silent for two. Keep the time, and you meet again on the first beat.', 'Nach je vier Takten schweigt dein Partner für zwei. Hältst du das Tempo, trefft ihr euch auf der Eins wieder.') }
        : { h: L('You lead.', 'Du führst.'), sub: L('Your partner follows your tempo. Slow down at the end, and they slow down with you.', 'Dein Partner folgt deinem Tempo. Werd zum Schluss langsamer, und er wird es mit dir.') };

  function dock(): void {
    $('#go span', root).textContent = state === 'runs' ? L('Stop', 'Stopp') : state === 'over' ? L('Once more', 'Noch einmal') : L('Start', 'Starten');
    $('#hearit span', root).textContent = sounds ? L('Stop', 'Stopp') : state === 'over' && kept ? L('Hear the two of you', 'Euch beide anhören') : L('Hear both parts', 'Beide Stimmen anhören');
    $('#hearit svg', root).outerHTML = icon(sounds ? 'pause' : 'play');
    $('#hearit', root).toggleAttribute('disabled', state === 'runs');
    $('#tempo', root).textContent = `${tempo}%`;
    $('#click', root).setAttribute('aria-pressed', String(click));
    $$<HTMLButtonElement>('[data-way]', root).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.way === way));
      // the partner can only follow what the microphone hears
      b.disabled = b.dataset.way === 'lead' && !measured();
      b.title = b.disabled ? L('Needs headphones: your partner follows what the microphone hears of you.', 'Braucht Kopfhörer: Dein Partner folgt dem, was das Mikrofon von dir hört.') : '';
    });
    $$('[data-ears]', root).forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.ears === (store.settings.partnerEars || 'speakers'))));
    $('#ears', root).hidden = state === 'runs';
    $('#earsay', root).textContent = !engine.micOn
      ? L('The practice instrument is measured either way.', 'Das Übungsinstrument wird in jedem Fall gemessen.')
      : phones()
        ? L('The microphone hears you alone, so the app can tell how close you two are.', 'Das Mikrofon hört nur dich. So kann die App sagen, wie nah ihr beieinander seid.')
        : L('You play together, and nothing is measured: the microphone cannot tell the two of you apart well enough.', 'Ihr spielt zusammen, und nichts wird gemessen: Das Mikrofon kann euch beide nicht sicher genug auseinanderhalten.');
  }

  /** Nothing runs: the parts on show, what it is about, and the start. */
  function ready(): void {
    halt();
    state = 'ready';
    way = way === 'lead' && !measured() ? 'together' : way;
    plan();
    items = laneItems(events, melody, named);
    shown = '';
    sideScale = '';
    $('#end', root).hidden = true;
    stage.classList.toggle('falls', falls);
    stage.classList.toggle('lines', !falls);
    rows.forEach((r) => r.toggleAttribute('hidden', falls));
    if (falls && !fall) fall = fallView($('#fall', root), { music: m, phrases: lines, run: { lead, tail: 2 * m.beat, loop: false }, fingers: store.settings.fallFingers, names: store.settings.noteNames !== 'off' });
    draw(u0, (i) => (i === 0 ? 'cur' : 'up'), 'ready');
    const best = store.progress[bestKey(d!)];
    $('#eb', root).textContent = L(`You: ${instName(inst).toLowerCase()}, ${partName(d!.role)} · Your partner: ${partner.toLowerCase()}, ${partName(d!.partner.part)}`, `Du: ${instName(inst)}, ${partName(d!.role)} · Dein Partner: ${partner}, ${partName(d!.partner.part)}`);
    cue(0, 0);
    $('#h1', root).textContent = WHAT().h;
    // a tune with an upbeat begins before the first bar
    $('#sub', root).textContent = WHAT().sub + (events[0]?.u < u0 - 1e-6 ? L(' They begin during the count-in, with the upbeat.', ' Er beginnt schon beim Einzählen, mit dem Auftakt.') : '');
    $('#legend', root).innerHTML = begunAt(inst, d!.id)
      ? ''
      : L(`You have not learned ${partName(d!.role)} yet: <a href="#/songs/${encodeURIComponent(d!.id)}">line by line</a> first, then together.`, `Du hast ${partName(d!.role)} noch nicht gelernt: erst <a href="#/songs/${encodeURIComponent(d!.id)}">Zeile für Zeile</a>, dann zusammen.`);
    say('info', best && way === 'together' && measured() ? L(`Your closest so far: ${best} ms apart.`, `Bisher am nächsten: ${best} ms auseinander.`) : '');
    dock();
  }

  /** Whatever sounds or runs ends. */
  function halt(): void {
    cancelAnimationFrame(raf);
    engine.clearTicks();
    engine.stopDemo();
    if (recFrom >= 0) engine.recorded();
    recFrom = -1;
    sounds = 0;
    model = null;
    take = null;
    setSimTarget(null);
    if (engine.listener) engine.listener.expected = null;
    delete root.dataset.step;
  }

  function start(): void {
    if (!engine.ctx) return;
    halt();
    $('#end', root).hidden = true;
    stage.classList.toggle('falls', falls);
    stage.classList.toggle('lines', !falls);
    rows.forEach((r) => r.toggleAttribute('hidden', falls));
    plan();
    items = laneItems(events, melody, named);
    kept = null;
    played = [];
    shown = '';
    sideScale = '';
    given = 0;
    const unit = (m.noteDur * 100) / tempo;
    const sr = engine.ctx.sampleRate;
    // the partner is made before the clock is set: it takes a moment, and nothing may begin late for it
    const steady = way === 'lead' ? null : partnerSound(events, { from: u0 - lead, to: u1, unit, sr, a4: guitarA4At() });
    const begin = engine.now() + 0.35;
    clock = new SharedClock(begin + (lead - u0) * unit, unit);
    latency = engine.micOn ? engine.speakerLatency() : 0;
    const vol = Math.max(0.35, store.settings.click);
    const low = store.settings.clickSound === 'click';
    for (let k = 0; k < m.count; k++) engine.tick(clock.at(u0 + upbeat + (k - m.count) * m.beat), k === 0, vol, low);
    if (click && way !== 'lead') for (const li of lines) for (const c of m.lines[li].clicks) engine.tick(clock.at(starts[li] + c.u), c.accent, vol * 0.6, low);
    if (steady) {
      engine.playAt(clock.at(u0 - lead), steady, loud());
      played.push({ at: clock.at(u0 - lead), samples: steady });
    }
    if (measured()) take = new Take(steps.map((s, i): TakeStep => ({ midis: s.midis, chord: s.chord, t: clock.at(su[i]) + latency, bar: s.bar })));
    if (engine.micOn && phones() && store.settings.recordTakes) {
      recFrom = engine.now();
      engine.record(600);
    }
    state = 'runs';
    say('info', '');
    $('#sub', root).textContent = '';
    $('#legend', root).textContent = '';
    dock();
    raf = requestAnimationFrame(tick);
  }
  const loud = (): number => store.settings.bandVolume || 0.8;
  const guitarA4At = (): number => (piano ? store.settings.pianoA4 : guitarA4());

  /** The player's note at step i, heard at t: in "You lead" the clock and everything still to come follow it. */
  function met(i: number | null, t: number): void {
    if (i === null || way !== 'lead' || !take) return;
    clock.follow(su[i], t - latency, m.beat);
    take.steps.forEach((s, k) => take!.state[k] === 'wait' && (s.t = clock.at(su[k]) + latency));
  }

  function tick(): void {
    raf = requestAnimationFrame(tick);
    const now = engine.now();
    if (model) {
      const u = u0 + (now - model.at) / model.unit;
      let i = -1;
      while (i + 1 < su.length && su[i + 1] <= u + 1e-6) i++;
      draw(u, (k) => (k === i ? 'cur' : k < i ? 'done' : 'up'), `m${i}`);
      if (now > sounds) ready();
      return;
    }
    // a partner who follows is given out note by note, just ahead of the moment
    if (way === 'lead')
      while (given < events.length && clock.at(events[given].u) < now + 0.12) {
        const e = events[given++];
        const at = Math.max(now, clock.at(e.u));
        const x = eventSound(e, { unit: clock.unit, sr: engine.ctx!.sampleRate, a4: guitarA4At() });
        engine.playAt(at, x, loud());
        played.push({ at, samples: x });
      }
    const u = clock.place(now);
    const t0 = clock.at(u0 + upbeat);
    const counting = now < t0 - 0.02 ? Math.max(1, Math.ceil((t0 - now) / (m.beat * clock.unit) - 0.02)) : 0;
    const all = take ? take.advance(now - 0.3) : true;
    let i = 0;
    while (i + 1 < su.length && su[i + 1] <= u + 0.35) i++;
    const due = take ? take.due(now) : i;
    const key = `${take?.version ?? i}|${due}|${counting > m.count ? 0 : counting}`;
    const look = (k: number): StepLook => (take ? (take.state[k] === 'hit' ? 'done' : take.state[k] === 'miss' ? 'miss' : k === due ? 'cur' : 'up') : k === due ? 'cur' : k < due ? 'done' : 'up');
    if (!shown.endsWith(key)) {
      cue(due < 0 ? steps.length - 1 : due, counting > m.count ? m.count : counting);
      const s = due >= 0 ? steps[due] : null;
      setSimTarget(!s ? null : s.chord ? { kind: 'chord', id: s.chord, piano } : { kind: 'note', midi: s.midis[0], piano, string: s.tab?.s });
    }
    draw(u, look, key);
    if (take && engine.listener) {
      const near = take.near(now - 0.11).flatMap((s) => s.midis);
      engine.listener.expected = near.length ? near : null;
      let s = -1;
      while (s + 1 < take.steps.length && take.steps[s + 1].t <= now) s++;
      root.dataset.step = String(s);
    }
    if (now > clock.at(u1) + 0.35 && all) over();
  }

  /** The run is through: what it was like, and what comes next. */
  function over(): void {
    const tk = take;
    const rec = recFrom >= 0 ? engine.recorded() : null;
    const from = recFrom;
    recFrom = -1;
    cancelAnimationFrame(raf);
    setSimTarget(null);
    delete root.dataset.step;
    take = null;
    state = 'over';
    if (rec && rec.samples.length > rec.sampleRate) kept = { samples: both(rec, from), rate: rec.sampleRate };
    root.querySelector('#cbox')?.setAttribute('hidden', '');
    const swap = L(`Swap parts (S), and you take ${partName(other)}.`, `Tauscht die Stimmen (S), dann übernimmst du ${partName(other)}.`);
    $('#legend', root).textContent = '';
    if (!tk) {
      // nothing was measured: nothing is claimed
      draw(u1, () => 'up', 'over');
      $('#h1', root).textContent = L('Through to the end.', 'Bis zum Schluss.');
      $('#sub', root).textContent = L('Did it sound like one? With headphones the app can tell you how close you were.', 'Klang es wie aus einem Guss? Mit Kopfhörern kann dir die App sagen, wie nah ihr beieinander wart.');
      say('info', swap);
      return dock();
    }
    const notes: Met[] = su.map((u, i) => ({ u, off: tk.offsets[i] }));
    const r = together(notes);
    const ms = (x: number): number => Math.round(1000 * Math.abs(x));
    const h1 = $('#h1', root);
    const sub = $('#sub', root);
    const heard = L(`${r.met} of ${r.total} came in time.`, `${r.met} von ${r.total} kamen rechtzeitig.`);
    let picture = threadsSvg(notes, { from: u0, to: u1, bars: d!.bars, rests, lean: r.lean, p: LEARN });
    let good = false;
    if (r.close === null) {
      h1.textContent = L('Too little to go by.', 'Zu wenig, um etwas zu sagen.');
      sub.textContent = L(`${heard} Try it slower (−), or with a click under it (C).`, `${heard} Versuch es langsamer (−) oder mit einem Klick darunter (C).`);
    } else if (way === 'lead') {
      const p = led(clock.pace);
      if (p) {
        picture = paceSvg(clock.pace, { from: u0, to: u1, bars: d!.bars, p: LEARN });
        const steadyRun = p.fast - p.slow < 0.06;
        good = true;
        h1.textContent = L('Your partner went with you.', 'Dein Partner ging mit.');
        sub.textContent = steadyRun
          ? L(`You led evenly: between ${pct(p.slow)} and ${pct(p.fast)}% of the tempo you began with.`, `Du hast gleichmäßig geführt: zwischen ${pct(p.slow)} und ${pct(p.fast)} % des Anfangstempos.`)
          : L(`You took the tempo between ${pct(p.slow)} and ${pct(p.fast)}% of where you began, and ended at ${pct(p.end)}%. Was that how you meant it?`, `Du hast das Tempo zwischen ${pct(p.slow)} und ${pct(p.fast)} % des Anfangs genommen und bei ${pct(p.end)} % aufgehört. War das so gewollt?`);
      }
    } else if (way === 'alone' && rests.length) {
      const back = returns(notes, rests, bar);
      const ok = back.filter((b) => b.off !== null && Math.abs(b.off) <= RETURNED);
      good = ok.length === back.length;
      h1.textContent = good ? L('You kept the time.', 'Du hast das Tempo gehalten.') : L(`You met again ${ok.length} of ${back.length} times.`, `Ihr habt euch ${ok.length} von ${back.length} Mal wiedergetroffen.`);
      sub.textContent = back
        .map((b, i) => {
          const no = L(`Return ${i + 1}`, `Rückkehr ${i + 1}`);
          if (b.off === null) return L(`${no}: more than a fifth of a second off`, `${no}: mehr als eine Fünftelsekunde daneben`);
          return ms(b.off) < 15 ? L(`${no}: right on`, `${no}: genau`) : L(`${no}: ${ms(b.off)} ms ${b.off > 0 ? 'behind' : 'ahead'}`, `${no}: ${ms(b.off)} ms ${b.off > 0 ? 'dahinter' : 'voraus'}`);
        })
        .join(' · ');
    } else {
      good = r.close !== 'loose';
      h1.textContent = r.close === 'tight' ? L('Like one.', 'Wie aus einem Guss.') : r.close === 'close' ? L('Together.', 'Zusammen.') : L('Loosely together.', 'Lose beieinander.');
      sub.textContent = L(`Typically ${ms(r.apart)} ms apart. Duos who know a piece well play 30 to 50 ms apart.`, `Meist ${ms(r.apart)} ms auseinander. Eingespielte Duos liegen bei 30 bis 50 ms.`);
      const key = bestKey(d!);
      const was = store.progress[key];
      if (r.met >= 0.8 * r.total && (!was || ms(r.apart) < was)) {
        store.progress[key] = Math.max(1, ms(r.apart));
        store.save();
        if (was) sub.textContent += L(' Your closest so far.', ' So nah wart ihr noch nie.');
      }
    }
    say(good ? 'good' : 'info', `${good ? icon('check') : ''}${r.close === null ? '' : `${heard} `}${swap}`);
    stage.classList.remove('falls', 'lines');
    rows.forEach((x) => x.setAttribute('hidden', ''));
    $('#end', root).innerHTML = picture;
    $('#end', root).hidden = false;
    dock();
  }

  /** The recording of the player with the partner's part laid under it, as the player heard it. */
  function both(rec: { samples: Float32Array; sampleRate: number }, from: number): Float32Array {
    const out = new Float32Array(rec.samples);
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    // a quiet microphone is brought up to the partner's loudness
    const by = peak > 1e-3 ? Math.min(12, 0.55 / peak) : 0;
    for (let i = 0; i < out.length; i++) out[i] *= by;
    for (const p of played) lay(out, p.samples, (p.at - from + latency) * rec.sampleRate, 0.8);
    let top = 0;
    for (const v of out) top = Math.max(top, Math.abs(v));
    if (top > 0.95) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / top;
    return out;
  }

  /** H: after a run the two of them as recorded; before one both parts as they should sound. */
  function hearIt(): void {
    if (state === 'runs' || !engine.ctx) return;
    if (sounds) {
      const was = state;
      engine.stopDemo();
      sounds = 0;
      if (was === 'over') return dock();
      return ready();
    }
    const sr = engine.ctx.sampleRate;
    if (state === 'over' && kept) {
      const secs = engine.demo(kept.samples);
      sounds = engine.now() + secs + 0.3;
      dock();
      const wait = (): void => {
        if (!sounds || state !== 'over') return;
        if (engine.now() < sounds) return void (raf = requestAnimationFrame(wait));
        sounds = 0;
        dock();
      };
      raf = requestAnimationFrame(wait);
      return;
    }
    if (state === 'over') ready();
    const unit = (m.noteDur * 100) / tempo;
    const mine = songSound(m, { sr, speed: tempo / 100, instrument: true, lines: [first, lines[lines.length - 1]], a4: guitarA4(), pianoA4: store.settings.pianoA4 });
    const theirs = partnerSound(events, { from: u0 - lead, to: u1, unit, sr, a4: guitarA4At() });
    // only as much of the count-in as the partner's upbeat needs
    const begins = Math.min(u0, events[0]?.u ?? u0);
    const pre = (u0 - begins) * unit + 0.1;
    const out = new Float32Array(Math.ceil(Math.max(pre * sr + mine.samples.length, theirs.length)));
    lay(out, mine.samples, (pre - mine.t0) * sr, 0.7);
    const cut = Math.max(0, Math.round((lead * unit - pre) * sr));
    lay(out, theirs.subarray(cut), 0, 0.8);
    const at = engine.now();
    const secs = engine.demo(out);
    model = { at: at + pre, unit };
    sounds = at + secs - 1;
    shown = '';
    dock();
    raf = requestAnimationFrame(tick);
  }

  const stopHear = hear(
    root,
    {
      onNote: (e: NoteEvent) => {
        if (!take || sounds || take.nearest(e.time)?.chord) return;
        met(take.note(e.midi, e.time), e.time);
      },
      onChord: (e: ChordEvent) => {
        if (!take || sounds) return;
        const want = take.wanted(e.time)?.chord;
        if (want && strumIs(e, want, piano)) met(take.chord(want, e.time), e.time);
        else if (e.best && e.score > 0.7 && e.margin > 0.1) met(take.chord(e.best, e.time), e.time);
      },
    },
    (l) => {
      if (piano) pianoEars(l);
      const chords = [...new Set(steps.map((s) => s.chord).filter((c): c is string => !!c))];
      l.chordCandidates = chords.length ? chords : null;
      if (chords.length && steps.every((s) => s.chord)) l.noteDetection = false;
    },
  );

  const toggle = (): void => {
    if (state === 'runs') {
      ready();
      say('info', L('Stopped.', 'Angehalten.'));
    } else start();
  };
  const setTempo = (by: number): void => {
    if (state === 'runs') return;
    tempo = Math.max(50, Math.min(120, tempo + 5 * by));
    ready();
  };
  const pick = (w: Way): void => {
    if (w === 'lead' && !measured()) return;
    way = w;
    ready();
  };
  const swapParts = (): void => open(`/duo/${encodeURIComponent(otherId)}/${way}`);
  const ears = (x: 'phones' | 'speakers'): void => {
    store.settings.partnerEars = x;
    store.save();
    ready();
  };
  const setClick = (): void => {
    click = !click;
    dock();
  };
  $('#go', root).onclick = toggle;
  $('#hearit', root).onclick = hearIt;
  $('#swap', root).onclick = swapParts;
  $('#slower', root).onclick = () => setTempo(-1);
  $('#faster', root).onclick = () => setTempo(1);
  $('#click', root).onclick = setClick;
  $<HTMLInputElement>('#loud', root).oninput = (e) => {
    store.settings.bandVolume = Number((e.target as HTMLInputElement).value);
    store.save();
  };
  $$<HTMLButtonElement>('[data-way]', root).forEach((b) => (b.onclick = () => pick(b.dataset.way as Way)));
  $$<HTMLButtonElement>('[data-ears]', root).forEach((b) => (b.onclick = () => ears(b.dataset.ears as 'phones' | 'speakers')));
  const stopKeys = keys({
    ' ': toggle,
    r: () => start(),
    h: hearIt,
    s: swapParts,
    c: setClick,
    '-': () => setTempo(-1),
    '+': () => setTempo(1),
    '=': () => setTempo(1),
    '1': () => pick('together'),
    '2': () => pick('alone'),
    '3': () => pick('lead'),
  });
  const onSize = (): void => {
    sideScale = '';
    if (state === 'ready' && falls) requestAnimationFrame(() => side(0));
  };
  addEventListener('resize', onSize);
  // who has set the band for headphones wears them
  if (!store.settings.partnerEars) store.settings.partnerEars = store.settings.band === 'phones' ? 'phones' : 'speakers';
  ready();
  return () => {
    halt();
    removeEventListener('resize', onSize);
    fall?.free();
    stopHear();
    stopKeys();
  };
};

/** The songs to play in two parts: the ones the player knows first. */
function chooser(root: HTMLElement): void {
  const inst = store.settings.instrument === 'piano' ? 'piano' : 'guitar';
  const other = inst === 'piano' ? 'guitar' : 'piano';
  const songs = duetSongs(inst).map((s) => {
    const chords = begunAt(inst, s.ways.chords!);
    const melody = begunAt(inst, s.ways.melody!);
    const best = [s.ways.chords!, s.ways.melody!].map((v) => store.progress[`duo:${inst}:${v}`] ?? 0);
    return { ...s, chords, melody, best };
  });
  const known = songs.filter((s) => s.chords || s.melody);
  const rest = songs.filter((s) => !s.chords && !s.melody);
  const row = (s: (typeof songs)[number]): string => {
    const part = (role: 'chords' | 'melody', i: number): string => `<a class="btn" href="#/duo/${encodeURIComponent(s.ways[role]!)}">${role === 'chords' ? L('You: the chords', 'Du: die Akkorde') : L('You: the melody', 'Du: die Melodie')}${s.best[i] ? ` <small>${s.best[i]} ms</small>` : ''}</a>`;
    return `<li><div><b>${esc(title(s))}</b><small>${esc([s.chords ? L('chords begun', 'Akkorde begonnen') : '', s.melody ? L('melody begun', 'Melodie begonnen') : ''].filter(Boolean).join(' · '))}</small></div><span></span><span></span><span class="row">${part('chords', 0)}${part('melody', 1)}</span></li>`;
  };
  root.innerHTML = `<div class="page duo-list"><div><p class="kick">${L('Playing together', 'Zusammen spielen')}</p><h1>${L('One plays the tune, one the chords.', 'Einer spielt die Melodie, einer die Akkorde.')}</h1>
    <p class="lede">${L(`You take one part on the ${instName(inst).toLowerCase()}, the app the other one on the ${instName(other).toLowerCase()}. Then you swap.`, `Du nimmst eine Stimme auf ${inst === 'piano' ? 'dem Klavier' : 'der Gitarre'}, die App die andere auf ${other === 'piano' ? 'dem Klavier' : 'der Gitarre'}. Dann tauscht ihr.`)}</p></div>
    ${known.length ? `<section class="paper"><h2>${L('Songs you know', 'Songs, die du kennst')}</h2><ul class="lib">${known.map(row).join('')}</ul></section>` : ''}
    <section class="paper"><h2>${known.length ? L('All the others', 'Alle anderen') : L('The songs', 'Die Songs')}</h2><ul class="lib">${rest.map(row).join('')}</ul></section></div>`;
}
