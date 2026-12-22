/**
 * Singing. Four screens: finding the range of the voice, matching a tone the app plays, holding a tone
 * steadily, and singing a song, line by line, on the same three rungs as an instrument (the app waits for
 * each note, then with the click, then the whole song at full speed). What is sung is shown on the pitch
 * lane: the notes as bars, the voice as a line. A note counts when the voice has stayed near it for a
 * moment; the octave does not matter, so a low voice and a high one sing the same songs.
 */
import { engine } from '../audio/engine';
import { mixInto, voiceTone } from '../audio/synth';
import { L } from '../core/i18n';
import { TEMPOS } from '../core/playalong';
import { centsOff, fitTo, heldRange, Hold, median, PITCH_LAG, steadiness, type Frame } from '../core/singing';
import { store } from '../core/store';
import { noteTimes } from '../music/content';
import { FIRST_WHOLE, REVIEW_DAYS, reviewed, reviewKey, reviewLines, shelve, visitWhole } from '../music/review';
import { LYRICS, shown, sungWords } from '../music/lyrics';
import { secondVoice } from '../music/harmony';
import { saveTake, TAKE_MAX } from '../core/takes';
import { noteName } from '../music/theory';
import { findSongToSing, sungPhraseKey, type SongToSing } from '../music/voicebook';
import { $, cap, esc, hear, icon, keys, later, stopTimer, voiceEars, type Screen, type SessionCtx } from '../ui/dom';
import { Lane, type LaneLook, type LaneNote } from '../ui/lane';
import { setSimTarget } from '../ui/practice';
import { frame, levelNews, nextStep, playButton } from './frame';
import { byLine } from '../music/labels';
import { bindWordSwitch, wordSwitch } from './wordswitch';

export { voiceEars };

/** The voice's range: as measured, or until then one most voices can sing in, a man's an octave below a woman's. */
export function voiceRange(): [number, number] {
  const s = store.settings;
  return s.voiceLow && s.voiceHigh ? [s.voiceLow, s.voiceHigh] : [47, 67];
}
export const rangeMeasured = (): boolean => !!(store.settings.voiceLow && store.settings.voiceHigh);

/**
 * How many semitones a song is moved to lie in this voice: two semitones in from each end, where singing is
 * comfortable (the edges of a range are reached, not sung in), and a little above the middle rather than
 * below it, because an untrained voice tends to sit low.
 */
export function placeFor(s: SongToSing): number {
  const [low, high] = voiceRange();
  const room = high - low >= 12 ? 2 : 1;
  return fitTo(s.phrases.flat().map((n) => n.midi), low + room + 1, high - room);
}

/** "a little higher" and the like, for a voice that is near the note but not on it. */
export function direction(off: number): string {
  const a = Math.abs(off);
  if (a <= 15) return L('right on it', 'genau drauf');
  if (off < 0) return a < 60 ? L('a little higher', 'etwas höher') : a < 250 ? L('higher', 'höher') : L('much higher', 'viel höher');
  return a < 60 ? L('a little lower', 'etwas tiefer') : a < 250 ? L('lower', 'tiefer') : L('much lower', 'viel tiefer');
}

/** A tone the app sings for the player to hear: the voice of the practice instrument, without vibrato. */
export function model(midis: { midi: number; at: number; len: number }[], unit: number): Float32Array | null {
  const ctx = engine.ctx;
  if (!ctx) return null;
  const sr = ctx.sampleRate;
  const end = Math.max(...midis.map((m) => m.at + m.len)) * unit + 0.4;
  const out = new Float32Array(Math.ceil(end * sr));
  midis.forEach((m, i) => mixInto(out, voiceTone({ sr, midi: m.midi, dur: Math.max(0.25, m.len * unit - 0.04), vibrato: 8, scoop: 10, amp: 0.2, seed: i + 1 }), m.at * unit * sr));
  return out;
}

/**
 * The parts every singing screen shares: the listener set for a voice, the readings of the voice as frames,
 * and whether a model the app is singing is to be ignored (the microphone hears it too).
 */
export function voiceListener(root: HTMLElement, onFrame: (f: Frame) => void, onOnset?: (t: number) => void): { stop: () => void; quiet: (seconds: number) => void; listening: () => boolean } {
  let until = 0;
  // a reading an octave away from the one just before is the pitch tracker slipping, not the voice: a voice
  // cannot jump that far in a fiftieth of a second. Moved back, unless it stays there (then the voice did jump).
  let prev: Frame | null = null;
  let slipSince = -1;
  const stop = hear(
    root,
    {
      onPitch: (e) => {
        if (performance.now() < until) return;
        let midi = e.midi + e.cents / 100;
        if (prev && e.time - prev.t < 0.1) {
          const d = midi - prev.midi;
          const oct = Math.round(d / 12);
          if (oct && Math.abs(d - oct * 12) < 1.5) {
            if (slipSince < 0) slipSince = e.time;
            if (e.time - slipSince < 0.15) midi -= oct * 12;
            else slipSince = -1;
          } else slipSince = -1;
        } else slipSince = -1;
        const f = { t: e.time, midi };
        prev = f;
        onFrame(f);
      },
      onOnset: (e) => {
        if (performance.now() >= until) onOnset?.(e.time);
      },
    },
    voiceEars,
  );
  return {
    stop: () => {
      stop();
      if (engine.listener) engine.listener.pitchClarity = 0.8;
    },
    /** what is heard in the next so many seconds is the app's own voice */
    quiet: (seconds) => (until = performance.now() + seconds * 1000),
    listening: () => performance.now() >= until,
  };
}

const voiceSim = (midi: number | null): void => setSimTarget(midi === null ? null : { kind: 'note', midi, voice: true });

/* ───────────────────────── finding the range ───────────────────────── */

/**
 * Finding the range: a low note held, then a high one, both as far as is comfortable, never pressed. What
 * is held is kept as the voice's range; songs are moved into it.
 */
export const voiceRangeTest: Screen = (root, _params, ctx) => {
  let phase: 'low' | 'high' | 'done' = 'low';
  let frames: Frame[] = [];
  let low = 0;
  let high = 0;
  /** which ends were really held: a skipped one is not a measurement */
  let heldLow = false;
  let heldHigh = false;
  let timer = 0;
  root.innerHTML = frame(
    `<b>${L('Your range', 'Dein Stimmumfang')}</b>`,
    `<div class="head"><div class="say"><p class="eyebrow" id="eb"></p><h1 id="h1" aria-live="polite"></h1><p class="sub" id="sub"></p></div></div>
     <canvas class="lane tall" id="lane" role="img" aria-label="${L('Pitch lane: one row for each note, low at the bottom; the dot is your voice', 'Tonhöhen-Spur: eine Zeile für jeden Ton, tief unten; der Punkt ist deine Stimme')}"></canvas>
     <div class="foot"><p class="fbk info" id="fbk"></p><p class="legend">${L('Sing on “ah”, at a comfortable loudness.', 'Sing auf „ah“, in angenehmer Lautstärke.')}</p></div>`,
    `<div class="grp"><button class="btn" id="again">${L('Start over', 'Von vorn')} <kbd>R</kbd></button><button class="btn" id="fwd"><span id="fwdl"></span> <kbd>→</kbd></button>${nextStep(ctx)}</div>`,
    ctx,
  );
  const lane = new Lane($<HTMLCanvasElement>('#lane', root));
  lane.setRange(38, 84);
  let voice: number | null = null;
  let lastT = -1;

  function draw(): void {
    const label = ctx ? ctx.label + ' · ' : '';
    $('#eb', root).textContent = `${label}${L('Your range', 'Dein Stimmumfang')} · ${phase === 'low' ? L('1 of 2: low', '1 von 2: tief') : phase === 'high' ? L('2 of 2: high', '2 von 2: hoch') : L('measured', 'gemessen')}`;
    if (phase === 'low') {
      $('#h1', root).innerHTML = L('Sing a <em>low</em> note and hold it.', 'Sing einen <em>tiefen</em> Ton und halte ihn.');
      $('#sub', root).textContent = L('Glide down on “ah” until it is low but still easy, and stay there for a second. No pressing, no growl.', 'Gleite auf „ah“ nach unten, bis es tief, aber noch leicht ist, und bleib eine Sekunde dort. Nicht drücken, nicht knurren.');
    } else if (phase === 'high') {
      $('#h1', root).innerHTML = L('Now a <em>high</em> note, and hold it.', 'Jetzt einen <em>hohen</em> Ton, und halte ihn.');
      $('#sub', root).textContent = L('Glide up until it is high but not strained. It may go light or into a thinner voice: that is fine. Hold it for a second.', 'Gleite nach oben, bis es hoch, aber nicht angestrengt ist. Die Stimme darf leicht und dünner werden: das ist gut so. Halte ihn eine Sekunde.');
    } else if (heldLow && heldHigh) {
      $('#h1', root).innerHTML = L(`From <em>${noteName(low)}</em> to <em>${noteName(high)}</em>.`, `Von <em>${noteName(low)}</em> bis <em>${noteName(high)}</em>.`);
      $('#sub', root).textContent = L(
        `${high - low} semitones. Songs are now set a little inside this range, so that their lowest and highest notes stay easy. The range grows with practice: measure it again in a few weeks.`,
        `${high - low} Halbtöne. Songs liegen jetzt etwas innerhalb dieses Umfangs, damit ihr tiefster und höchster Ton leicht bleiben. Der Umfang wächst mit dem Üben: miss ihn in ein paar Wochen noch einmal.`,
      );
    } else {
      $('#h1', root).innerHTML = L('Skipped: nothing measured.', 'Übersprungen: nichts gemessen.');
      $('#sub', root).textContent = rangeMeasured()
        ? L(`Your range stays as it was measured, from ${noteName(voiceRange()[0])} to ${noteName(voiceRange()[1])}.`, `Dein Umfang bleibt, wie er gemessen wurde: von ${noteName(voiceRange()[0])} bis ${noteName(voiceRange()[1])}.`)
        : L('Until your range is measured, songs are set for a voice in the middle. Find it here whenever you like.', 'Bis dein Umfang gemessen ist, liegen die Songs für eine mittlere Stimme. Du kannst ihn hier finden, wann immer du magst.');
    }
    $('#fwdl', root).textContent = phase === 'done' ? L('Once more', 'Nochmal') : L('Skip', 'Überspringen');
    // in the session the step's own button goes on; this one is not needed twice
    $('#fwd', root).hidden = phase === 'done' && !!ctx;
    voiceSim(phase === 'low' ? 45 : phase === 'high' ? 66 : null);
  }

  function paint(): void {
    const band: [number, number] | undefined = phase === 'done' ? [low, high] : phase === 'high' && low ? [low, low] : undefined;
    lane.draw({ look: () => 'up', at: null, trail: [], voice, tol: store.settings.voiceTol, hold: 0, band });
  }

  function onFrame(f: Frame): void {
    if (phase === 'done') return;
    voice = f.midi;
    lastT = f.t;
    frames.push(f);
    // what has been held for long enough: the lowest of it in the low part, the highest in the high part
    const r = heldRange(frames.filter((x) => x.t > f.t - 2.5), 0.7);
    if (r) {
      if (phase === 'low') {
        low = r.low;
        heldLow = true;
        phase = 'high';
        frames = [];
        say('good', `${icon('check')}${L(`Low: ${noteName(low)}.`, `Tief: ${noteName(low)}.`)}`);
      } else if (r.high >= low + 5) {
        high = r.high;
        heldHigh = true;
        finish();
      }
      draw();
    }
    paint();
  }

  function say(cls: string, html: string): void {
    const el = $('#fbk', root);
    el.className = 'fbk ' + cls;
    el.innerHTML = html;
  }

  function finish(): void {
    phase = 'done';
    // a range is a measurement only when both ends were held: a skipped end would be saved as the default,
    // and the range would count as measured (the session would never ask for it again)
    if (heldLow && heldHigh) {
      store.settings.voiceLow = low;
      store.settings.voiceHigh = high;
      store.save();
      say('good', `${icon('check')}${L('Saved. The songs follow your voice now.', 'Gespeichert. Die Songs richten sich jetzt nach deiner Stimme.')}`);
    } else {
      // the band on the lane shows the range the songs keep following
      [low, high] = voiceRange();
      say('info', L('Nothing was saved: a range is kept only when both notes were held.', 'Nichts wurde gespeichert: Ein Umfang wird nur behalten, wenn beide Töne gehalten wurden.'));
    }
    if (ctx) timer = later(5000, ctx.next, ctx.after);
  }

  function start(): void {
    stopTimer(timer);
    phase = 'low';
    frames = [];
    low = high = 0;
    heldLow = heldHigh = false;
    say('info', L('The app listens. Nothing is recorded.', 'Die App hört zu. Nichts wird aufgenommen.'));
    draw();
    paint();
  }

  const ear = voiceListener(root, onFrame);
  const fade = window.setInterval(() => {
    if (voice !== null && (engine.listener?.time ?? 0) - lastT > 0.25) {
      voice = null;
      paint();
    }
  }, 120);
  const forward = (): void => {
    if (phase === 'done') return ctx ? ctx.next() : start();
    if (phase === 'low') {
      // skipped: the range stays as it was
      phase = 'high';
      frames = [];
      low = low || voiceRange()[0];
      draw();
      return;
    }
    high = high || voiceRange()[1];
    finish();
    draw();
  };
  const stopKeys = keys({ r: start, ArrowRight: forward });
  $('#again', root).onclick = start;
  $('#fwd', root).onclick = forward;
  if (ctx) $('#nextstep', root).onclick = ctx.next;
  start();
  return () => {
    stopTimer(timer);
    clearInterval(fade);
    ear.stop();
    stopKeys();
    setSimTarget(null);
  };
};

/* ───────────────────────── matching a tone ───────────────────────── */

const ROUNDS = 5;

/**
 * Matching a tone: the app sings a note, the player sings it back and holds it. Five notes from the middle
 * of the voice. What is measured is how far off the notes that were found were, on average, in cents.
 */
export const pitchMatch: Screen = (root, _params, ctx) => {
  const [low, high] = voiceRange();
  const mid = Math.round((low + high) / 2);
  let targets: number[] = [];
  let round = 0;
  let hold: Hold | null = null;
  let results: (number | null)[] = [];
  let tries = 0;
  let voice: number | null = null;
  let lastT = -1;
  let timer = 0;
  let state: 'listen' | 'sing' | 'done' = 'listen';
  const tol = store.settings.voiceTol;

  root.innerHTML = frame(
    `<b>${L('Match the tone', 'Töne treffen')}</b>`,
    `<div class="head"><div class="say"><p class="eyebrow" id="eb"></p><h1 id="h1" aria-live="polite"></h1><p class="sub" id="sub"></p></div></div>
     <canvas class="lane" id="lane" role="img" aria-label="${L('Pitch lane: the bar is the note to sing, the dot is your voice', 'Tonhöhen-Spur: der Balken ist der Ton zum Singen, der Punkt ist deine Stimme')}"></canvas>
     <div class="tiles" id="tiles" role="list" aria-label="${L('The notes of this round', 'Die Töne dieser Runde')}"></div>
     <div class="foot"><p class="fbk info" id="fbk"></p><p class="legend">${L('Sing on “ah”. Any octave counts.', 'Sing auf „ah“. Jede Oktave zählt.')}</p></div>`,
    `<div class="grp"><button class="btn" id="hearit">${L('Hear it again', 'Nochmal anhören')} <kbd>H</kbd></button><button class="btn" id="again">${L('Start over', 'Von vorn')} <kbd>R</kbd></button><button class="btn" id="fwd"><span id="fwdl"></span> <kbd>→</kbd></button>${nextStep(ctx)}</div>`,
    ctx,
  );
  const lane = new Lane($<HTMLCanvasElement>('#lane', root));

  function say(cls: string, html: string): void {
    const el = $('#fbk', root);
    el.className = 'fbk ' + cls;
    el.innerHTML = html;
  }

  function paint(): void {
    const t = engine.listener?.time ?? 0;
    lane.draw({ look: () => (state === 'done' ? 'done' : 'cur'), at: null, trail: [], voice: voice === null ? null : lane.fold(voice), dotAt: 0, hold: hold ? hold.progress(t) / hold.need : 0, tol });
  }

  function draw(): void {
    const target = targets[Math.min(round, ROUNDS - 1)];
    lane.set([{ midi: target, at: 0, len: 1 }], 1);
    $('#eb', root).textContent = `${ctx ? ctx.label + ' · ' : ''}${L('Match the tone', 'Töne treffen')} · ${state === 'done' ? L('done', 'fertig') : L(`note ${round + 1} of ${ROUNDS}`, `Ton ${round + 1} von ${ROUNDS}`)}`;
    if (state === 'listen') {
      $('#h1', root).innerHTML = L('Listen…', 'Hör zu…');
      $('#sub', root).textContent = L('The app sings a note. Then you.', 'Die App singt einen Ton. Dann du.');
    } else if (state === 'sing') {
      $('#h1', root).innerHTML = L(`Now you: sing <em>${noteName(target)}</em> and hold it.`, `Jetzt du: sing <em>${noteName(target)}</em> und halte ihn.`);
      $('#sub', root).textContent = L('Find the note, then stay on it until the ring around the dot is full.', 'Such den Ton und bleib darauf, bis der Ring um den Punkt voll ist.');
    } else {
      const found = results.filter((r): r is number => r !== null);
      const avg = found.length ? Math.round(found.reduce((a, b) => a + Math.abs(b), 0) / found.length) : 0;
      $('#h1', root).textContent = L(`${found.length} of ${ROUNDS} notes found.`, `${found.length} von ${ROUNDS} Tönen getroffen.`);
      $('#sub', root).textContent = found.length ? L(`On average ${avg} cent${avg === 1 ? '' : 's'} off. A hundred cents are a semitone; under twenty, hardly anyone hears a difference.`, `Im Schnitt ${avg} Cent daneben. Hundert Cent sind ein Halbton; unter zwanzig hört kaum jemand einen Unterschied.`) : '';
    }
    $('#tiles', root).innerHTML = targets
      .map((m, i) => {
        const r = results[i];
        const cls = i === round && state !== 'done' ? 'now' : r === undefined ? '' : r === null ? 'muted' : 'clean';
        const word = i === round && state !== 'done' ? L('now', 'jetzt') : r === undefined ? L('next', 'danach') : r === null ? L('next time', 'nächstes Mal') : `${r > 0 ? '+' : ''}${Math.round(r)} ct`;
        return `<div class="tile ${cls}" role="listitem"><b>${noteName(m).replace(/\d+$/, '')}</b><span>${word}</span></div>`;
      })
      .join('');
    $('#fwdl', root).textContent = state === 'done' ? L('Once more', 'Nochmal') : L('Skip this note', 'Diesen Ton überspringen');
    $('#fwd', root).hidden = state === 'done' && !!ctx;
    voiceSim(state === 'sing' ? target : null);
    paint();
  }

  function play(): void {
    const target = targets[round];
    state = 'listen';
    hold = null;
    draw();
    const sound = model([{ midi: target, at: 0, len: 1 }], 1.2);
    const secs = sound ? engine.demo(sound) : 0;
    ear.quiet(secs + 0.35);
    stopTimer(timer);
    timer = window.setTimeout(() => {
      state = 'sing';
      hold = new Hold(target, tol, 0.6);
      tries = 0;
      say('info', L('Your turn.', 'Du bist dran.'));
      draw();
    }, (secs + 0.35) * 1000);
  }

  function next(result: number | null): void {
    results[round] = result;
    round++;
    if (round >= ROUNDS) return finish();
    timer = window.setTimeout(play, 1300);
    draw();
  }

  function finish(): void {
    state = 'done';
    const found = results.filter((r): r is number => r !== null);
    const avg = found.length ? found.reduce((a, b) => a + Math.abs(b), 0) / found.length : Infinity;
    // a measurement when nearly all were found; otherwise only noted as tried
    let news = '';
    if (found.length >= ROUNDS - 1) news = levelNews([store.skills.record('pitch:match', avg, Date.now())]);
    else store.skills.record('pitch:match', Infinity, Date.now(), Math.round((found.length / ROUNDS) * 6));
    store.save();
    say('good', `${icon('check')}${news || L('Practised.', 'Geübt.')}`);
    draw();
    if (ctx) timer = later(5000, ctx.next, ctx.after);
  }

  function start(): void {
    stopTimer(timer);
    // five notes around the middle of the voice, none twice in a row, steps and small leaps
    targets = [];
    let m = mid;
    for (let i = 0; i < ROUNDS; i++) {
      const step = [-5, -4, -3, -2, 2, 3, 4, 5][Math.floor(Math.random() * 8)];
      m = Math.max(low + 2, Math.min(high - 2, m + (i ? step : 0)));
      targets.push(m);
    }
    round = 0;
    results = [];
    say('info', L('Listen first, then sing it back.', 'Erst zuhören, dann nachsingen.'));
    play();
  }

  function onFrame(f: Frame): void {
    voice = f.midi;
    lastT = f.t;
    if (state === 'sing' && hold) {
      const done = hold.push(f);
      const off = centsOff(f.midi, targets[round]);
      if (done) {
        say('good', `${icon('check')}${noteName(targets[round])}: ${Math.abs(done.cents) <= 15 ? L('right on it.', 'genau getroffen.') : L(`${Math.round(Math.abs(done.cents))} cents ${done.cents > 0 ? 'high' : 'low'}.`, `${Math.round(Math.abs(done.cents))} Cent zu ${done.cents > 0 ? 'hoch' : 'tief'}.`)}`);
        state = 'listen';
        next(done.cents);
      } else if (Math.abs(off) > tol) say('info', cap(direction(off)) + '.');
    }
    paint();
  }

  const ear = voiceListener(root, onFrame);
  const fade = window.setInterval(() => {
    if (voice !== null && (engine.listener?.time ?? 0) - lastT > 0.25) {
      voice = null;
      paint();
    }
  }, 120);
  const forward = (): void => {
    if (state === 'done') return ctx ? ctx.next() : start();
    stopTimer(timer);
    tries++;
    next(null);
  };
  const stopKeys = keys({ r: start, h: () => state !== 'done' && play(), ArrowRight: forward });
  $('#again', root).onclick = start;
  $('#hearit', root).onclick = () => state !== 'done' && play();
  $('#fwd', root).onclick = forward;
  if (ctx) $('#nextstep', root).onclick = ctx.next;
  start();
  return () => {
    stopTimer(timer);
    clearInterval(fade);
    engine.stopDemo();
    ear.stop();
    stopKeys();
    setSimTarget(null);
    void tries;
  };
};

/* ───────────────────────── holding a tone ───────────────────────── */

const HOLD_FOR = 5;

/**
 * Holding a tone: the app sings a note in the middle of the voice, the player holds it for five seconds.
 * What is measured is how steady it was: how far the voice wandered around its own middle, in cents.
 */
export const holdTone: Screen = (root, _params, ctx) => {
  const [low, high] = voiceRange();
  const target = Math.round((low + high) / 2) - 2;
  let frames: Frame[] = [];
  let startT = -1;
  let lastT = -1;
  let voice: number | null = null;
  let state: 'listen' | 'sing' | 'done' = 'listen';
  let timer = 0;
  let trail: { u: number; midi: number }[] = [];
  const tol = store.settings.voiceTol;
  /** in a session a hold too short to measure is tried again, up to three times, before the session goes on */
  let attempts = 0;

  root.innerHTML = frame(
    `<b>${L('Hold a tone', 'Einen Ton halten')}</b>`,
    `<div class="head"><div class="say"><p class="eyebrow" id="eb"></p><h1 id="h1" aria-live="polite"></h1><p class="sub" id="sub"></p></div></div>
     <canvas class="lane" id="lane" role="img" aria-label="${L('Pitch lane: the bar is the tone to hold, the line is your voice over five seconds', 'Tonhöhen-Spur: der Balken ist der Ton zum Halten, die Linie ist deine Stimme über fünf Sekunden')}"></canvas>
     <div class="foot"><p class="fbk info" id="fbk"></p><p class="legend">${L('Breathe in low, into the belly, before you start.', 'Atme vorher tief in den Bauch ein.')}</p></div>`,
    `<div class="grp"><button class="btn" id="hearit">${L('Hear it again', 'Nochmal anhören')} <kbd>H</kbd></button><button class="btn" id="again">${L('Once more', 'Nochmal')} <kbd>R</kbd></button>${nextStep(ctx)}</div>`,
    ctx,
  );
  const lane = new Lane($<HTMLCanvasElement>('#lane', root));
  lane.set([{ midi: target, at: 0, len: HOLD_FOR }], HOLD_FOR);

  function say(cls: string, html: string): void {
    const el = $('#fbk', root);
    el.className = 'fbk ' + cls;
    el.innerHTML = html;
  }

  function paint(): void {
    const now = engine.listener?.time ?? 0;
    const u = startT < 0 ? 0 : Math.min(HOLD_FOR, now - startT);
    lane.draw({ look: () => (state === 'done' ? 'done' : 'cur'), at: state === 'sing' && startT >= 0 ? u : null, trail, voice: voice === null ? null : lane.fold(voice), dotAt: 0, tol });
  }

  function draw(): void {
    $('#eb', root).textContent = `${ctx ? ctx.label + ' · ' : ''}${L('Hold a tone', 'Einen Ton halten')} · ${noteName(target)}`;
    $('#h1', root).innerHTML = state === 'listen' ? L('Listen…', 'Hör zu…') : state === 'sing' ? L(`Sing <em>${noteName(target)}</em> and hold it for ${HOLD_FOR} seconds.`, `Sing <em>${noteName(target)}</em> und halte ihn ${HOLD_FOR} Sekunden.`) : $('#h1', root).innerHTML;
    $('#sub', root).textContent = state === 'sing' ? L('Keep the line flat: the same loudness, the same vowel, steady breath.', 'Halte die Linie flach: gleiche Lautstärke, gleicher Vokal, ruhiger Atem.') : state === 'listen' ? L('The app sings the tone. Then you.', 'Die App singt den Ton. Dann du.') : $('#sub', root).textContent;
    voiceSim(state === 'sing' ? target : null);
    paint();
  }

  function play(): void {
    stopTimer(timer);
    state = 'listen';
    frames = [];
    trail = [];
    startT = -1;
    draw();
    const sound = model([{ midi: target, at: 0, len: 1 }], 1.4);
    const secs = sound ? engine.demo(sound) : 0;
    ear.quiet(secs + 0.35);
    timer = window.setTimeout(() => {
      state = 'sing';
      say('info', L('Your turn. The count starts when you are on the note.', 'Du bist dran. Gezählt wird, sobald du auf dem Ton bist.'));
      draw();
    }, (secs + 0.35) * 1000);
  }

  function finish(): void {
    state = 'done';
    // the first half second is finding the note: the rest is the hold
    const held = frames.filter((f) => f.t >= startT + 0.5);
    const { spread, cents } = steadiness(held, target);
    const news = held.length >= 20 ? levelNews([store.skills.record('tone:steady', spread, Date.now())]) : '';
    store.save();
    $('#h1', root).textContent = held.length >= 20 ? L(`Steady within ${Math.round(spread)} cents.`, `Ruhig innerhalb von ${Math.round(spread)} Cent.`) : L('Too short to measure.', 'Zu kurz zum Messen.');
    $('#sub', root).textContent =
      held.length >= 20
        ? L(
            `${Math.abs(cents) <= 15 ? 'Right on the note' : `On average ${Math.round(Math.abs(cents))} cents ${cents > 0 ? 'high' : 'low'}`}. A trained voice holds a tone within about ten cents; twenty-five is a good start.`,
            `${Math.abs(cents) <= 15 ? 'Genau auf dem Ton' : `Im Schnitt ${Math.round(Math.abs(cents))} Cent zu ${cents > 0 ? 'hoch' : 'tief'}`}. Eine geübte Stimme hält einen Ton auf etwa zehn Cent genau; fünfundzwanzig sind ein guter Anfang.`,
          )
        : L('The voice has to stay on the note for a few seconds. Breathe in first, then sing.', 'Die Stimme muss ein paar Sekunden auf dem Ton bleiben. Erst einatmen, dann singen.');
    say(held.length >= 20 ? 'good' : 'info', `${held.length >= 20 ? icon('check') : ''}${news}`);
    draw();
    attempts++;
    if (ctx) timer = held.length >= 20 || attempts >= 3 ? later(6000, ctx.next, ctx.after) : later(4000, play, L('the tone once more', 'der Ton noch einmal'));
  }

  function onFrame(f: Frame): void {
    voice = f.midi;
    lastT = f.t;
    if (state === 'sing') {
      if (startT < 0 && Math.abs(centsOff(f.midi, target)) <= tol) startT = f.t;
      if (startT >= 0) {
        frames.push(f);
        trail.push({ u: f.t - startT, midi: lane.fold(f.midi) });
        if (f.t - startT >= HOLD_FOR) finish();
      } else say('info', cap(direction(centsOff(f.midi, target))) + '.');
    }
    paint();
  }

  const ear = voiceListener(root, onFrame);
  const tick = window.setInterval(() => {
    const now = engine.listener?.time ?? 0;
    if (voice !== null && now - lastT > 0.25) voice = null;
    // a pause longer than a breath in the middle: the hold is over
    if (state === 'sing' && startT >= 0 && now - lastT > 0.6) finish();
    paint();
  }, 100);
  const stopKeys = keys({ r: play, h: play });
  $('#again', root).onclick = play;
  $('#hearit', root).onclick = play;
  if (ctx) $('#nextstep', root).onclick = ctx.next;
  play();
  return () => {
    stopTimer(timer);
    clearInterval(tick);
    engine.stopDemo();
    ear.stop();
    stopKeys();
    setSimTarget(null);
  };
};

/* ───────────────────────── singing a song ───────────────────────── */

interface SungLine {
  notes: LaneNote[];
  units: number;
  /** clicks, in units from the start of the line */
  clicks: { u: number; accent: boolean }[];
  phrase: number;
}

/** A song to sing, moved into the voice: its phrases as lines. */
function sungLines(s: SongToSing, shift: number): SungLine[] {
  return s.phrases.map((ph, k) => {
    const { at, total } = noteTimes(ph);
    const lead = s.leads?.[k] ?? 0;
    const bar = s.bar ?? 0;
    const clicks: SungLine['clicks'] = [];
    for (let c = lead % s.beat; c < total - 1e-6; c += s.beat) {
      const bars = bar > 0 ? (c - lead) / bar : -1;
      clicks.push({ u: c, accent: bar > 0 ? Math.abs(bars - Math.round(bars)) < 1e-6 : clicks.length === 0 });
    }
    // the words, where the song has words free to sing, otherwise its notes in solfège: one syllable under each note
    const words = sungWords(s.id, k, s.phrases).words;
    return { notes: ph.map((n, i) => ({ midi: n.midi + shift, at: at[i], len: n.len ?? 1, ...(words[i] ? { word: shown(words[i]) } : {}) })), units: total, clicks, phrase: k };
  });
}

const RUNGS = (): string[] => [L('Learn', 'Lernen'), L('With the click', 'Mit Klick'), L('Full speed', 'Volles Tempo')];

/**
 * A song, sung. Rung 1: the app waits for each note to be held. Rung 2: line by line with the click, a note
 * counting when the voice lay on it for most of its length. Rung 3: from this line to the end at full speed.
 */
export const singLesson: Screen = (root, [id, rung], ctx) => {
  const song = findSongToSing(id);
  // an address to a song that is not there (an own song deleted since) shows the first one, but does not
  // make it the song the session works on
  if (song.id === id) {
    if (!ctx && store.current.voice !== song.id) {
      store.current.voice = song.id;
      store.save();
    }
    store.opened('voice', song.id);
  }
  const shift = placeFor(song);
  const tune = sungLines(song, shift);
  /** the second voice: a third below every note, in the key of the song */
  const below = secondVoice(tune.flatMap((l) => l.notes.map((n) => n.midi)));
  const voiced = tune.map((l, k) => ({ ...l, notes: l.notes.map((n, i) => ({ ...n, midi: below[tune.slice(0, k).reduce((s, x) => s + x.notes.length, 0) + i] })) }));
  /** sung as the second voice while the app sings the tune: only with the click, and not measured as the tune */
  let harmony = false;
  /** how much help: 0 the model and the line, 1 the line only, 2 neither, only the first note */
  let help = Math.max(0, Math.min(2, store.settings.voiceHelp | 0));
  let lines = tune;
  const n = lines.length;
  const tol = store.settings.voiceTol;
  let line = Math.min(n - 1, store.progress[song.id] ?? 0);
  const level = (k: number): number => store.skills.level(sungPhraseKey(song, k));
  /**
   * A visit to an old song: two phrases from cold at full speed; after one that slipped, with the click at 85%.
   * One that was never sung whole is sung whole: first at 85%, and if that holds once more at full speed.
   */
  let review: { lines: number[]; relearn: boolean; whole: boolean; at?: number } | null =
    rung !== 'review' ? null : visitWhole('voice', song.id) ? { lines: lines.map((_, k) => k), relearn: false, whole: true, at: FIRST_WHOLE } : { lines: reviewLines('voice', song.id), relearn: !!store.reviews[reviewKey('voice', song.id)]?.relearn, whole: false };
  if (review) line = review.lines[0];
  let stage = review ? (review.relearn ? 1 : 2) : rung === '1' ? 0 : rung === '2' ? 1 : rung === '3' ? 2 : level(line) < 1 ? 0 : lines.every((_, k) => level(k) >= 3) ? 2 : 1;
  // the whole song starts at its first phrase; the arrows choose a later one
  if (stage === 2 && !review) line = 0;
  let tempo = review?.relearn ? 85 : stage === 1 ? (TEMPOS.find((t) => t >= 50 && t > (store.skills.get(sungPhraseKey(song, line))?.best ?? 0)) ?? 100) : 50;
  let mode: { stop: () => void; frame: (f: Frame) => void; onset: (t: number) => void; toggle: () => void; reword: () => void } | null = null;
  let linesDone = 0;
  /**
   * In a session a phrase is sung until it sits (at most a few tries), then the next one that does not sit;
   * the step ends when every phrase sits, or after enough phrases for one day. A phrase that will not sit
   * today rests until tomorrow: never a trap. Outside a session the singer chooses.
   */
  const tries = { line: -1, n: 0 };
  const clickTries = { line: -1, n: 0 };
  /** with the click, in a session: the phrases sung clean in this step */
  const cleanToday = new Set<number>();
  const rested = new Set<number>();
  let wholeTakes = 0;
  const TRIES = 4;
  const ENOUGH = ctx?.short ? 6 : 12;
  /** the next phrase after this one (round the song) for which `open` holds */
  const nextOpen = (li: number, open: (k: number) => boolean): number | undefined => {
    const ks = lines.map((_, k) => k);
    return [...ks.slice(li + 1), ...ks.slice(0, li)].find(open);
  };
  const phraseNo = (k: number): string => L(`phrase ${k + 1}`, `Phrase ${k + 1}`);
  const restedSaid = (): string => {
    const ks = [...rested].sort((a, b) => a - b);
    return L(`The other phrases sit; ${ks.map(phraseNo).join(' and ')} ${ks.length > 1 ? 'come' : 'comes'} again tomorrow.`, `Die anderen Phrasen sitzen; ${ks.map(phraseNo).join(' und ')} ${ks.length > 1 ? 'kommen' : 'kommt'} morgen wieder.`);
  };
  let voice: number | null = null;
  let lastT = -1;

  root.innerHTML = frame(
    '',
    `<div class="head">
       <div class="say"><p class="eyebrow" id="eb"></p><h1 id="h1" aria-live="polite"></h1><p class="sub" id="sub"></p></div>${wordSwitch(song.id)}
     </div>
     <canvas class="lane" id="lane" role="img" aria-label="${L('Pitch lane, read left to right: each bar is a note to sing, higher bars are higher notes; the line is your voice', 'Tonhöhen-Spur, von links nach rechts zu lesen: jeder Balken ist ein Ton zum Singen, höhere Balken sind höhere Töne; die Linie ist deine Stimme')}"></canvas>
     <div class="foot"><p class="fbk info" id="fbk"></p><p class="legend">${LYRICS[song.id] ? L('Sing the words, or on “la”. Any octave counts.', 'Sing den Text oder auf „la“. Jede Oktave zählt.') : L('No words: sing the names of the notes, do re mi (a tune in minor sits on la), or on “la”. Any octave counts.', 'Ohne Text: Sing die Namen der Töne, do re mi (eine Melodie in Moll steht auf la), oder auf „la“. Jede Oktave zählt.')}</p></div>`,
    `<div class="grp do"><button class="btn" id="again">${L('Again', 'Nochmal')} <kbd>R</kbd></button><button class="btn" id="hearit">${L('Hear it', 'Anhören')} <kbd>H</kbd></button></div>
     <div class="grp move"><button class="btn quiet" id="prev" title="${L('The phrase before (←)', 'Die Phrase davor (←)')}">${icon('left')}<span class="t">${L('Previous', 'Zurück')}</span> <kbd>←</kbd></button><button class="btn quiet" id="next" title="${L('The next phrase (→)', 'Die nächste Phrase (→)')}"><span class="t">${L('Next', 'Weiter')}</span> <kbd>→</kbd>${icon('right')}</button>${nextStep(ctx)}</div>
     <div class="grp how" id="tempobox" hidden><span class="stepper"><button class="btn quiet" id="slower" title="${L('Slower (−)', 'Langsamer (−)')}" aria-label="${L('Slower', 'Langsamer')}">−</button><b id="tempo"></b><button class="btn quiet" id="faster" title="${L('Faster (+)', 'Schneller (+)')}" aria-label="${L('Faster', 'Schneller')}">+</button></span><button class="btn" id="pause"><span>${L('Pause', 'Pause')}</span> <kbd>${L('Space', 'Leertaste')}</kbd></button></div>
     <div class="ladder" role="group" aria-label="${L('How to practise', 'Wie üben')}">${RUNGS().map((r, i) => `<button class="rung" id="st${i}" aria-pressed="false" title="${r}"><b>${i + 1}</b><span>${r}<small id="st${i}s"></small></span></button>`).join('')}</div>
     <details class="more" id="more"><summary class="btn quiet">${L('More', 'Mehr')}</summary><div class="morepanel">
       <p class="k">${L('How much help', 'Wie viel Hilfe')}</p><div class="row"><button class="btn quiet" id="helpbtn"></button></div><p class="note">${L('Less help, step by step: first the model and the line, then the line only, then neither; once a phrase sits. What you sang is shown afterwards.', 'Weniger Hilfe, Schritt für Schritt: erst Vorbild und Linie, dann nur die Linie, dann keins von beidem; sobald eine Phrase sitzt. Was du gesungen hast, siehst du danach.')}</p>
       <p class="k">${L('A second voice', 'Eine zweite Stimme')}</p><div class="row"><button class="btn quiet tog" id="harmbtn" aria-pressed="false">${L('Sing a third below', 'Eine Terz darunter singen')} <kbd>T</kbd></button></div><p class="note">${L('The app sings the tune, you the voice a third below it, with the click. Headphones only: through speakers the microphone would hear the app instead of you.', 'Die App singt die Melodie, du die Stimme eine Terz darunter, mit Klick. Nur mit Kopfhörern: Über Lautsprecher würde das Mikrofon die App statt dich hören.')}</p>
     </div></details>
     <p class="auto" id="auto"></p>`,
    ctx,
    ['#/songs', L('Songs', 'Songs')],
  );
  const lane = new Lane($<HTMLCanvasElement>('#lane', root));
  const say = (cls: string, html: string): void => {
    const el = $('#fbk', root);
    el.className = 'fbk ' + cls;
    el.innerHTML = html;
  };
  const where = (li: number): void => {
    $('#where', root).innerHTML = `<b>${esc(song.title)}</b>${song.by ? ` · ${esc(byLine(song.by))}` : ''} · ${L(`phrase ${li + 1} of ${n}`, `Phrase ${li + 1} von ${n}`)}`;
  };

  /** "Hear it": the line sung by the app, a little slower than full speed. */
  let modelUntil = 0;
  function hearIt(): void {
    if (stage !== 0 && help === 0 && !harmony) return;
    const l = lines[line];
    const unit = song.noteDur / 0.75;
    // with less help the model gives the first note only: where to start
    const sound = model(help > 0 ? l.notes.slice(0, 1).map((n) => ({ ...n, at: 0 })) : l.notes, unit);
    if (!sound) return;
    const secs = engine.demo(sound);
    ear.quiet(secs + 0.3);
    modelUntil = performance.now() + (secs + 0.3) * 1000;
    say('info', help > 0 ? L('The first note: the rest is yours.', 'Der erste Ton: Der Rest ist deins.') : L(`Listen: this is how the phrase goes.`, `Hör zu: so geht die Phrase.`));
    window.setTimeout(() => performance.now() >= modelUntil - 50 && say('info', L('Now you.', 'Jetzt du.')), (secs + 0.3) * 1000);
  }

  /** Rung 1: the app waits until each note has been held. */
  function waitMode(): typeof mode {
    const l = lines[line];
    let at = 0;
    let hold = new Hold(l.notes[0].midi, tol, 0.25);
    /** the note before was the same: a new one has to begin (a new syllable, a breath) before this one counts */
    let fresh = true;
    const times: number[] = [];
    let slips = 0;
    let wrongSince = -1;
    let timer = 0;
    lane.set(l.notes, l.units);
    $('#tempobox', root).hidden = true;
    $('#hearit', root).hidden = false;
    $('#auto', root).hidden = false;
    $('#auto', root).textContent = L('Waits until it hears each note held. No rush.', 'Wartet, bis es jeden Ton gehalten hört. Keine Eile.');

    function draw(): void {
      const done = at >= l.notes.length;
      const cur = l.notes[Math.min(at, l.notes.length - 1)];
      where(line);
      $('#eb', root).textContent = `${ctx ? `${ctx.label} · ${song.title} · ` : ''}${L(`Phrase ${line + 1} of ${n} · the app waits for you`, `Phrase ${line + 1} von ${n} · die App wartet auf dich`)}`;
      $('#h1', root).innerHTML = done ? L('Phrase done.', 'Phrase geschafft.') : L(`Sing <em>${noteName(cur.midi)}</em>${cur.word ? `: “${esc(cur.word)}”` : ''}.`, `Sing <em>${noteName(cur.midi)}</em>${cur.word ? `: „${esc(cur.word)}“` : ''}.`);
      const prev = at > 0 ? l.notes[at - 1] : null;
      $('#sub', root).textContent = done
        ? ''
        : !fresh
          ? L('The same note again: a new “la” on it.', 'Derselbe Ton noch einmal: ein neues „la“ darauf.')
          : prev
            ? cur.midi === prev.midi
              ? ''
              : L(`${Math.abs(cur.midi - prev.midi)} semitone${Math.abs(cur.midi - prev.midi) === 1 ? '' : 's'} ${cur.midi > prev.midi ? 'up' : 'down'} from the last.`, `${Math.abs(cur.midi - prev.midi)} Halbt${Math.abs(cur.midi - prev.midi) === 1 ? 'on' : 'öne'} ${cur.midi > prev.midi ? 'höher' : 'tiefer'} als der letzte.`)
            : L('The first note. “Hear it” sings the phrase for you.', 'Der erste Ton. „Anhören“ singt dir die Phrase vor.');
      voiceSim(done ? null : cur.midi);
      paint();
    }
    function paint(): void {
      const now = engine.listener?.time ?? 0;
      lane.draw({ look: (i) => (i < at ? 'done' : i === at ? 'cur' : 'up'), at: null, trail: [], voice: voice === null ? null : lane.fold(voice), dotAt: Math.min(at, l.notes.length - 1), hold: fresh ? hold.progress(now) / hold.need : 0, tol, hide: (i) => help >= 2 && i >= at && i > 0, blind: help >= 2 });
    }
    function finish(): void {
      const written = (l.notes[l.notes.length - 1].at - l.notes[0].at) * song.noteDur;
      const took = times[times.length - 1] - times[0];
      const speed = took > 0 && written > 0 ? (written / took) * 100 : 0;
      const news = !slips && speed > 0 ? levelNews([store.skills.record(sungPhraseKey(song, line), speed, Date.now())]) : '';
      linesDone++;
      let leave = false;
      let target = line + 1;
      let then = L('Next phrase in a moment.', 'Gleich die nächste Phrase.');
      if (ctx) {
        // the phrase sits: sung without a slip, at half speed or more
        const sitsNow = !slips && level(line) >= 1;
        tries.n = tries.line === line ? tries.n + 1 : 1;
        tries.line = line;
        const open = nextOpen(line, (k) => level(k) < 1 && !rested.has(k));
        if (linesDone >= ENOUGH) {
          leave = true;
          then = L('Enough for today: it will be there tomorrow.', 'Genug für heute: Morgen ist es noch da.');
        } else if (sitsNow && open === undefined) {
          leave = true;
          then = rested.size ? restedSaid() : L('Every phrase of the song sits.', 'Jede Phrase des Songs sitzt.');
        } else if (sitsNow) {
          target = open!;
          then = L(`Phrase ${line + 1} sits. Now ${phraseNo(target)}.`, `Phrase ${line + 1} sitzt. Jetzt ${phraseNo(target)}.`);
        } else if (tries.n >= TRIES) {
          rested.add(line);
          if (open === undefined) {
            leave = true;
            then = L('This phrase needs more time: tomorrow it starts here.', 'Diese Phrase braucht noch Zeit: Morgen geht es hier weiter.');
          } else {
            target = open;
            then = L(`This phrase rests until tomorrow. Now ${phraseNo(target)}.`, `Diese Phrase ruht bis morgen. Jetzt ${phraseNo(target)}.`);
          }
        } else {
          target = line;
          then = slips ? L('The same phrase again, until it sits.', 'Noch einmal dieselbe Phrase, bis sie sitzt.') : L('Clean. Once more, a little more flowing.', 'Sauber. Noch einmal, etwas flüssiger.');
        }
        store.progress[song.id] = leave ? (open ?? line) : target;
      } else store.progress[song.id] = (line + 1) % n;
      store.save();
      say('good', `${icon('check')}${speed ? L(`${Math.round(speed)}% of full speed, `, `${Math.round(speed)}% vom vollen Tempo, `) : ''}${slips ? L(`${slips} ${slips === 1 ? 'slip' : 'slips'}`, `${slips} ${slips === 1 ? 'Patzer' : 'Patzer'}`) : L('no slips', 'keine Patzer')}.${news} ${then}`);
      draw();
      timer = later(2800, () => (leave ? ctx!.next() : go(target)), leave ? ctx!.after : target === line ? L('the same phrase again', 'noch einmal dieselbe Phrase') : phraseNo(((target % n) + n) % n));
    }
    say('info', L('Read left to right. A higher bar is a higher note.', 'Von links nach rechts lesen. Ein höherer Balken ist ein höherer Ton.'));
    draw();
    return {
      stop: () => stopTimer(timer),
      toggle: () => undefined,
      reword: draw,
      onset: () => {
        fresh = true;
      },
      frame: (f) => {
        if (at >= l.notes.length) return;
        const cur = l.notes[at];
        if (!fresh) {
          // a breath or a new syllable on the same note: a gap in the voice, or a clear onset
          if (f.t - lastT > 0.09) fresh = true;
          else return paint();
        }
        const held = hold.push(f);
        if (held) {
          times[at] = held.from;
          at++;
          wrongSince = -1;
          if (at >= l.notes.length) return finish();
          const next = l.notes[at];
          fresh = centsOff(next.midi, cur.midi) !== 0;
          hold = new Hold(next.midi, tol, 0.25);
          say('good', `${icon('check')}${noteName(cur.midi)}: ${L('right.', 'richtig.')}`);
          draw();
          return;
        }
        const off = centsOff(f.midi, cur.midi);
        // still on the note just sung, on the way to this one: that is waiting, not a slip
        const before = at > 0 ? l.notes[at - 1].midi : null;
        if (before !== null && Math.abs(centsOff(f.midi, before)) <= tol) {
          wrongSince = -1;
          return paint();
        }
        if (Math.abs(off) > tol) {
          if (wrongSince < 0) wrongSince = f.t;
          // held clearly elsewhere for a moment: a slip, and which way to go
          if (f.t - wrongSince > 0.5) {
            if (f.t - wrongSince < 0.55) slips++;
            say('bad', L(`You are on ${noteName(Math.round(lane.fold(f.midi)))}. This one is ${noteName(cur.midi)}: ${direction(off)}.`, `Du bist auf ${noteName(Math.round(lane.fold(f.midi)))}. Dieser ist ${noteName(cur.midi)}: ${direction(off)}.`));
          }
        } else wrongSince = -1;
        paint();
      },
    };
  }

  /** in a session, with the click: the phrase to go on with after this take (-1: the next, or the same again) */
  let clickTo = -1;
  /** Rungs 2 and 3: with the click. A note counts when the voice lay on it for most of its length. */
  function clickMode(): typeof mode {
    const whole = stage === 2 && (!review || review.whole);
    if (stage === 2) tempo = review?.at ?? 100;
    /** the song has just gone on the shelf, in a session: nothing moves on by itself, Space goes to the next step */
    let rests = false;
    const idxs = review ? review.lines : whole ? lines.map((_, i) => i).slice(line) : [line];
    // the lines one after the other, as one
    let u0 = 0;
    const notes: (LaneNote & { line: number })[] = [];
    const clicks: { u: number; accent: boolean }[] = [];
    for (const li of idxs) {
      for (const nt of lines[li].notes) notes.push({ ...nt, at: nt.at + u0, line: li });
      for (const c of lines[li].clicks) clicks.push({ u: c.u + u0, accent: c.accent });
      u0 += lines[li].units;
    }
    const units = u0;
    const count = song.count ?? 4;
    let raf = 0;
    let timer = 0;
    let unit = 1;
    let t0 = 0;
    let latency = 0;
    let running = false;
    let recFrom = -1;
    let heard: Frame[] = [];
    let trail: { u: number; midi: number }[] = [];
    const state: ('up' | 'done' | 'close' | 'miss')[] = notes.map(() => 'up');
    lane.set(notes, units);
    $('#tempobox', root).hidden = false;
    $<HTMLButtonElement>('#slower', root).disabled = whole || !!review;
    $<HTMLButtonElement>('#faster', root).disabled = whole || !!review;
    $('#auto', root).hidden = true;
    $('#hearit', root).hidden = true;

    function begin(): void {
      cancel();
      if (stage === 2) tempo = review?.at ?? 100;
      unit = (song.noteDur * 100) / tempo;
      const beat = song.beat * unit;
      const start = engine.now() + 0.5;
      const upbeat = lines[idxs[0]].clicks[0]?.u ?? 0;
      t0 = start + count * beat - upbeat * unit;
      // what the microphone hears arrives late, and a pitch is named a moment after that
      latency = (engine.micOn ? (store.settings.latency >= 0 ? store.settings.latency : engine.latencyEstimate()) : 0) + PITCH_LAG;
      const vol = store.settings.click;
      const low = store.settings.clickSound === 'click';
      for (let k = 0; k < count; k++) engine.tick(start + k * beat, k === 0, vol, low);
      for (const c of clicks) engine.tick(t0 + c.u * unit, c.accent, vol, low);
      // the second voice: the app sings the tune at the same time, through the speakers (headphones!)
      if (harmony) {
        const melody = model(idxs.flatMap((li, k) => tune[li].notes.map((nt) => ({ ...nt, at: nt.at + idxs.slice(0, k).reduce((s, x) => s + tune[x].units, 0) }))), unit);
        if (melody) engine.playAt(t0, melody, 0.55);
      }
      recFrom = whole && engine.micOn && store.settings.recordTakes ? engine.now() : -1;
      if (recFrom >= 0) engine.record(TAKE_MAX);
      heard = [];
      trail = [];
      state.fill('up');
      running = true;
      $('#tempo', root).textContent = `${tempo}%`;
      playButton(root, 'runs');
      say('info', review?.whole ? L('An old song, all of it this time: it was never sung from start to end here.', 'Ein alter Song, diesmal ganz: Von Anfang bis Ende wurde er hier noch nie gesungen.') : review ? L('An old song, from cold: two phrases, no run-up. Whatever comes out is fine; it shows what has stayed.', 'Ein alter Song, aus dem Stand: zwei Phrasen, ohne Anlauf. Was herauskommt, ist in Ordnung; es zeigt, was geblieben ist.') : whole ? L('Sing each note as the line reaches it, from here to the end.', 'Sing jeden Ton, wenn die Linie ihn erreicht, von hier bis zum Ende.') : L('Sing each note as the line reaches it.', 'Sing jeden Ton, wenn die Linie ihn erreicht.'));
      raf = requestAnimationFrame(tick);
    }
    function cancel(): void {
      cancelAnimationFrame(raf);
      stopTimer(timer);
      engine.clearTicks();
      running = false;
      if (recFrom >= 0) engine.recorded();
      recFrom = -1;
    }
    /**
     * How note i was sung: one pitch for the note, the middle of what was heard in it, leaving out the first
     * fifth of a second (the voice slides into a note) and the last tenth (it leaves for the next). On it within
     * the tolerance; close within twice it (shown, not counted against the singer); otherwise missed.
     */
    function judge(i: number): 'done' | 'close' | 'miss' {
      const nt = notes[i];
      const len = nt.len * unit;
      const a = t0 + nt.at * unit + Math.min(0.2, len * 0.3) + latency;
      const b = t0 + nt.at * unit + len - Math.min(0.1, len * 0.15) + latency;
      const inside = heard.filter((f) => f.t >= a && f.t <= b);
      if (inside.length < 2) return 'miss';
      const off = Math.abs(median(inside.map((f) => centsOff(f.midi, nt.midi))));
      return off <= tol ? 'done' : off <= 2 * tol ? 'close' : 'miss';
    }
    /** where the picture was last drawn, for drawing it again as it stands */
    let drawn: [number, number] = [-1, 0];
    function paint(cur: number, u: number): void {
      drawn = [cur, u];
      lane.draw({ look: (i) => (state[i] === 'up' ? (i === cur ? 'cur' : 'up') : state[i]), at: u, trail, voice: voice === null ? null : lane.fold(voice), tol, hide: (i) => help >= 2 && state[i] === 'up' && i > 0, blind: help >= 2 });
    }
    function tick(): void {
      raf = requestAnimationFrame(tick);
      const now = engine.now();
      const u = (now - t0) / unit;
      // notes whose time is over (and whose readings have arrived) are judged
      notes.forEach((nt, i) => {
        if (state[i] === 'up' && now > t0 + (nt.at + nt.len) * unit + latency + 0.15) state[i] = judge(i);
      });
      const cur = notes.findIndex((nt) => u < nt.at + nt.len);
      const li = cur >= 0 ? notes[cur].line : idxs[idxs.length - 1];
      where(li);
      $('#eb', root).textContent = `${ctx ? `${ctx.label} · ${song.title} · ` : ''}${review?.whole ? L(`Sung again from cold · all of it · ${tempo}%`, `Wiederholen aus dem Stand · alles · ${tempo}%`) : review ? L(`Sung again from cold · phrases ${idxs.map((x) => x + 1).join(' and ')} · ${tempo}%`, `Wiederholen aus dem Stand · Phrasen ${idxs.map((x) => x + 1).join(' und ')} · ${tempo}%`) : whole ? L('Full speed, to the end', 'Volles Tempo, bis zum Ende') : L(`Phrase ${line + 1} of ${n} · with the click at ${tempo}%`, `Phrase ${line + 1} von ${n} · mit Klick bei ${tempo}%`)}`;
      $('#h1', root).innerHTML = u < 0 ? L(`Get ready: <em>${Math.min(count, Math.ceil(-u / song.beat))}</em>`, `Mach dich bereit: <em>${Math.min(count, Math.ceil(-u / song.beat))}</em>`) : cur >= 0 ? `<em>${noteName(notes[cur].midi)}</em>` : '';
      $('#sub', root).textContent = '';
      voiceSim(cur >= 0 && u > notes[cur].at - 0.2 ? notes[cur].midi : null);
      root.dataset.step = String(notes.filter((nt) => now >= t0 + nt.at * unit).length - 1);
      paint(cur, u);
      if (now > t0 + units * unit + latency + 0.3 && state.every((s) => s !== 'up')) done();
    }
    function done(): void {
      // the voice, recorded at full speed: taken before cancel(), which throws away what is being recorded
      const recStart = recFrom;
      const rec = recStart >= 0 ? engine.recorded() : null;
      recFrom = -1;
      cancel();
      delete root.dataset.step;
      const hits = state.filter((s) => s === 'done').length;
      const close = state.filter((s) => s === 'close').length;
      const changes = [];
      const now = Date.now();
      // kept to listen to, beside the first recording of the song
      if (rec && rec.samples.length > rec.sampleRate) {
        const bars = idxs.map((li, k) => {
          const from = t0 + idxs.slice(0, k).reduce((s, x) => s + lines[x].units, 0) * unit - recStart;
          const mine = notes.map((nt, i) => (nt.line === li ? i : -1)).filter((i) => i >= 0);
          return { bar: li, from: Math.max(0, from), to: from + lines[li].units * unit, clean: mine.every((i) => state[i] === 'done') };
        });
        void saveTake('voice', song.id, rec.samples, rec.sampleRate, { t: now, secs: rec.samples.length / rec.sampleRate, tempo, bars });
      }
      // the second voice is practice of its own: the tune's phrases are not measured by it
      if (harmony) changes.push(store.skills.record('ear:v.harmony', Math.round((100 * hits) / Math.max(1, notes.length)), now));
      else for (const li of idxs) {
        const mine = notes.map((nt, i) => (nt.line === li ? i : -1)).filter((i) => i >= 0);
        if (mine.every((i) => state[i] === 'done')) changes.push(store.skills.record(sungPhraseKey(song, li), tempo, now));
      }
      const clean = hits === notes.length;
      /** a whole song, or a visit, is judged as a run: nine notes of ten on pitch */
      const held = hits >= Math.ceil(0.9 * notes.length);
      const shelf = whole && held && idxs[0] === 0 && !harmony && tempo >= 100;
      rests = !!ctx && shelf;
      let then: string;
      let leave = false;
      const visit = !!review;
      if (review?.whole && held && !shelf) {
        review.at = 100;
        then = L('The whole song holds. One more go at full speed: press Space when you are ready.', 'Der ganze Song hält. Noch ein Durchgang im vollen Tempo: Drück die Leertaste, wenn du bereit bist.');
      } else if (review) {
        then = reviewed('voice', song.id, held, now, review.whole);
        leave = !!ctx && !rests;
        review = null;
      } else if (whole) {
        store.progress[song.id] = 0;
        wholeTakes++;
        // in a session a take that was not clean gets a second go, then it is tomorrow's
        leave = !!ctx && !shelf && wholeTakes >= 2;
        then = shelf ? L('That is the whole song at full speed.', 'Das war der ganze Song im vollen Tempo.') : leave ? L('The next go is tomorrow.', 'Der nächste Versuch ist morgen.') : ctx ? L('One more go: press Space when you are ready.', 'Noch ein Versuch: Drück die Leertaste, wenn du bereit bist.') : L('Press R or Space to sing it again.', 'Drück R oder die Leertaste, um ihn nochmal zu singen.');
      } else if (clean) {
        linesDone++;
        clickTries.n = 0;
        store.progress[song.id] = (line + 1) % n;
        if (line === n - 1 && tempo < 100) tempo = TEMPOS[TEMPOS.indexOf(tempo) + 1] ?? 100;
        if (ctx) {
          // every phrase once clean with the click, then the step is done
          cleanToday.add(line);
          const open = nextOpen(line, (k) => !cleanToday.has(k) && !rested.has(k));
          leave = open === undefined || linesDone >= ENOUGH;
          if (!leave) clickTo = open!;
          then = leave ? (open !== undefined ? L('Enough for today: it will be there tomorrow.', 'Genug für heute: Morgen ist es noch da.') : rested.size ? restedSaid() : L('Every phrase went clean with the click.', 'Jede Phrase lief sauber mit Klick.')) : L(`Clean. Now ${phraseNo(open!)}.`, `Sauber. Jetzt ${phraseNo(open!)}.`);
          store.progress[song.id] = open ?? line;
        } else then = L('Next phrase.', 'Nächste Phrase.');
      } else {
        if (hits + close < 0.6 * notes.length && tempo > TEMPOS[0]) tempo = TEMPOS[Math.max(0, TEMPOS.indexOf(tempo) - 1)];
        then = L('Once more.', 'Nochmal.');
        if (ctx) {
          clickTries.n = clickTries.line === line ? clickTries.n + 1 : 1;
          clickTries.line = line;
          if (clickTries.n >= 2 * TRIES) {
            rested.add(line);
            const open = nextOpen(line, (k) => !cleanToday.has(k) && !rested.has(k));
            if (open === undefined) {
              leave = true;
              then = L('This phrase needs more time: tomorrow it starts here.', 'Diese Phrase braucht noch Zeit: Morgen geht es hier weiter.');
            } else {
              clickTo = open;
              then = L(`This phrase rests until tomorrow. Now ${phraseNo(open)}.`, `Diese Phrase ruht bis morgen. Jetzt ${phraseNo(open)}.`);
            }
          }
        }
      }
      if (shelf && shelve('voice', song.id, now)) then += L(` New in your repertoire: it comes back in ${REVIEW_DAYS[0]} days, from cold.`, ` Neu in deinem Repertoire: Er kommt in ${REVIEW_DAYS[0]} Tagen wieder, aus dem Stand.`);
      store.save();
      const near = close ? L(` ${close} close (amber): nearly there.`, ` ${close} knapp daneben (gelb): fast.`) : '';
      say(clean ? 'good' : 'info', `${clean ? icon('check') : ''}${L(`${hits} of ${notes.length} notes on pitch at ${tempo}%.`, `${hits} von ${notes.length} Tönen getroffen bei ${tempo}%.`)}${near}${levelNews(changes)} ${then}`);
      $('#h1', root).textContent = clean ? L('Clean.', 'Sauber.') : L(`${hits} of ${notes.length}.`, `${hits} von ${notes.length}.`);
      if (rests) {
        $('#pause', root).hidden = true;
        const next = $('#nextstep', root);
        next.classList.add('primary');
        if (!next.querySelector('kbd')) next.insertAdjacentHTML('beforeend', ` <kbd>${L('Space', 'Leertaste')}</kbd>`);
        next.scrollIntoView({ block: 'nearest', inline: 'center' });
      } else if (leave) timer = later(3200, ctx!.next, ctx!.after);
      else if (visit) playButton(root, review ? 'waits' : 'idle', 'Start');
      else if (!whole) {
        // in a session the next phrase is the next one not yet clean; outside it, simply the next
        const to = clickTo >= 0 ? clickTo : clean ? line + 1 : line;
        clickTo = -1;
        timer = later(2600, () => go(to), to === line ? L('the same phrase again', 'noch einmal dieselbe Phrase') : phraseNo(((to % n) + n) % n));
      } else playButton(root, 'waits', 'Start');
    }
    begin();
    return {
      stop: cancel,
      toggle: () => {
        if (running) {
          cancel();
          $('#h1', root).textContent = L('Paused.', 'Pausiert.');
          $('#pause span', root).textContent = L('Play', 'Start');
        } else if (rests) ctx!.next();
        else begin();
      },
      reword: () => {
        const words = idxs.flatMap((li) => lines[li].notes.map((nt) => nt.word));
        notes.forEach((nt, i) => (nt.word = words[i]));
        if (!running) paint(...drawn);
      },
      onset: () => undefined,
      frame: (f) => {
        if (!running) return;
        heard.push(f);
        trail.push({ u: (f.t - latency - t0) / unit, midi: lane.fold(f.midi) });
      },
    };
  }

  function setStage(s: number): void {
    mode?.stop();
    stage = s;
    $('#pause', root).hidden = false;
    $('#pause', root).classList.remove('primary');
    root.querySelector('#nextstep')?.classList.remove('primary');
    root.querySelector('#nextstep kbd')?.remove();
    RUNGS().forEach((_, i) => $('#st' + i, root).setAttribute('aria-pressed', String(i === s)));
    $('#st0s', root).textContent = L('waits for you', 'wartet auf dich');
    $('#st1s', root).textContent = L(`phrase by phrase, ${tempo}%`, `Phrase für Phrase, ${tempo}%`);
    $('#st2s', root).textContent = L('start to end', 'von Anfang bis Ende');
    mode = s === 0 ? waitMode() : clickMode();
  }
  function go(li: number): void {
    engine.stopDemo();
    review = null;
    line = (li + n) % n;
    setStage(stage);
  }
  /** R: the phrase once more; in a visit to all of an old song the visit. */
  function onceMore(): void {
    if (!review?.whole) return go(line);
    engine.stopDemo();
    setStage(stage);
  }
  function pick(s: number): void {
    review = null;
    // the whole song is sung from its first phrase; the arrows choose a later one to start at
    if (s === 2) line = 0;
    setStage(s);
  }
  /** What the switches say. */
  function extras(): void {
    $('#helpbtn', root).innerHTML = `${[L('Help: the model and the line', 'Hilfe: Vorbild und Linie'), L('Help: the line only', 'Hilfe: nur die Linie'), L('Help: neither, the first note only', 'Hilfe: keine, nur der erste Ton')][help]} <kbd>L</kbd>`;
    $('#harmbtn', root).setAttribute('aria-pressed', String(harmony));
  }
  function setHelp(h: number): void {
    help = h;
    store.settings.voiceHelp = h;
    store.save();
    extras();
    say('info', [L('The model and the line: everything there is.', 'Vorbild und Linie: alles, was es gibt.'), L('The line only: H gives the first note, the rest is yours.', 'Nur die Linie: H gibt den ersten Ton, der Rest ist deins.'), L('Neither: H gives the first note; the line and your voice show once it is sung.', 'Keins von beidem: H gibt den ersten Ton; die Linie und deine Stimme erscheinen, wenn gesungen ist.')][h]);
    setStage(stage);
  }
  /** T: the second voice, with the click; or back to the tune. */
  function toggleHarmony(): void {
    harmony = !harmony;
    lines = harmony ? voiced : tune;
    review = null;
    extras();
    say('info', harmony ? L('The second voice: the app sings the tune, you a third below it. Headphones only.', 'Die zweite Stimme: Die App singt die Melodie, du eine Terz darunter. Nur mit Kopfhörern.') : L('Back to the tune.', 'Zurück zur Melodie.'));
    setStage(harmony && stage === 0 ? 1 : stage);
  }
  function setTempo(step: number): void {
    if (stage !== 1) return;
    tempo = TEMPOS[Math.max(0, Math.min(TEMPOS.length - 1, TEMPOS.indexOf(tempo) + step))];
    setStage(1);
  }

  const ear = voiceListener(
    root,
    (f) => {
      voice = f.midi;
      mode?.frame(f);
      lastT = f.t;
    },
    (t) => mode?.onset(t),
  );
  const fade = window.setInterval(() => {
    if (voice !== null && (engine.listener?.time ?? 0) - lastT > 0.25) voice = null;
  }, 120);
  const stopKeys = keys({
    ArrowLeft: () => go(line - 1),
    ArrowRight: () => go(line + 1),
    r: onceMore,
    h: hearIt,
    '1': () => pick(0),
    '2': () => pick(1),
    '3': () => pick(2),
    l: () => setHelp((help + 1) % 3),
    t: toggleHarmony,
    '-': () => setTempo(-1),
    '+': () => setTempo(1),
    '=': () => setTempo(1),
    ' ': () => mode?.toggle(),
  });
  $('#prev', root).onclick = () => go(line - 1);
  $('#next', root).onclick = () => go(line + 1);
  $('#again', root).onclick = onceMore;
  $('#hearit', root).onclick = hearIt;
  $('#slower', root).onclick = () => setTempo(-1);
  $('#faster', root).onclick = () => setTempo(1);
  $('#pause', root).onclick = () => mode?.toggle();
  RUNGS().forEach((_, i) => ($('#st' + i, root).onclick = () => pick(i)));
  if (ctx) $('#nextstep', root).onclick = ctx.next;
  $('#helpbtn', root).onclick = () => setHelp((help + 1) % 3);
  $('#harmbtn', root).onclick = toggleHarmony;
  // the words in the other language, under the same notes: nothing starts or stops for them
  bindWordSwitch(root, song.id, () => {
    sungLines(song, shift).forEach((l, k) => l.notes.forEach((x, i) => (tune[k].notes[i].word = voiced[k].notes[i].word = x.word)));
    mode?.reword();
  });
  extras();
  setStage(stage);
  return () => {
    mode?.stop();
    clearInterval(fade);
    engine.stopDemo();
    ear.stop();
    stopKeys();
    setSimTarget(null);
  };
};

export type { LaneLook, SessionCtx };
