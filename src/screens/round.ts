/**
 * A round of a song with the band, as Dares and the forms of a growing song play it: one bar counted in, some lines
 * from the first to the last at a tempo, the chart with so many of its layers dark, and at the end how many strums
 * were right. What a round is for, whether it held and what comes after it is the business of the screen around it.
 *
 * The chart is two rows, the line being played and the next one, read from left to right; over it the chord of the
 * moment as a picture while the light is on.
 */
import type { ChordEvent, NoteEvent, ThudEvent } from '../audio/listener';
import { engine } from '../audio/engine';
import { renderBand, type BandHandle, type BandMode } from '../audio/band';
import { L } from '../core/i18n';
import { Take, type TakeResult, type TakeStep } from '../core/playalong';
import { store } from '../core/store';
import { shapeOf, type Song } from '../music/content';
import type { Line, Material } from '../music/material';
import { strumPatternOf } from '../music/strums';
import { CHORDS, strumIs } from '../music/theory';
import { guitarA4 } from '../music/tuning';
import { esc, hear } from '../ui/dom';
import { chordBox, LEARN, playhead, tabLine, type Drawn, type StepLook } from '../ui/draw';
import { setSimTarget } from '../ui/practice';

/** What is played in one round, and who is told how it goes. */
export interface RoundSpec {
  /** the lines of the round, by number */
  lines: number[];
  /** % of full speed */
  tempo: number;
  /** layers of the chart that are dark (game/dares.ts): the pictures, the names, everything */
  stage: number;
  /** "called": the chord of each bar, dealt anew; shown a beat before it comes, and nowhere else */
  dealt?: Map<number, string>;
  /** the bar counted in is over */
  onPlay?: () => void;
  /** something wrong was played while the round runs */
  onSlip?: (what: 'chord' | 'note' | 'dead') => void;
  /** the round is over, on time */
  onEnd: (r: TakeResult, dead: number) => void;
}

export interface RoundPlayer {
  play: (spec: RoundSpec) => void;
  /** Ends the round that runs, the band fading out in so many seconds: how it went until now, or null when none runs. */
  stop: (fade: number) => { r: TakeResult; dead: number } | null;
  /** The chart before a round, or none: the first lines as they will be played. */
  show: (lines: number[], stage: number) => void;
  close: () => void;
}

/** A chord picture for the cue. */
const bigChord = (id: string | undefined, w: number): string => {
  const c = id ? CHORDS[shapeOf(id).id] : undefined;
  return c ? `<svg viewBox="0 0 240 210" width="${w}" role="img" aria-label="${esc(c.name)}">${chordBox(c, 40, 30, 150, LEARN, true, undefined, 34)}</svg>` : '';
};

/** Where each line begins, in note units from the start of the round. */
const startsOf = (lines: Line[]): number[] => lines.map((_, i) => lines.slice(0, i).reduce((s, x) => s + x.units, 0));

/** The bars of a round in order, with when each begins (note units into the round). */
export function roundBars(m: Material, which: number[]): { bar: number; u: number }[] {
  const lines = which.map((k) => m.lines[k]);
  const starts = startsOf(lines);
  const out: { bar: number; u: number }[] = [];
  lines.forEach((l, i) => l.steps.forEach((s) => !out.some((b) => b.bar === s.bar) && out.push({ bar: s.bar, u: starts[i] + s.at })));
  return out;
}

/** The chord a bar of the material is played with. */
export const barChord = (m: Material, bar: number): string | undefined => m.chordOf(bar) ?? m.lines.flatMap((l) => l.steps).find((s) => s.bar === bar && s.chord)?.chord;

/** Plays rounds on a screen: el are the box of the chord picture and the two rows of the chart. onStrum: a chord that was heard clearly while no round runs. */
export function roundPlayer(root: HTMLElement, el: { big: HTMLElement; rows: [SVGSVGElement, SVGSVGElement] }, song: Song, m: Material, onStrum: () => void): RoundPlayer {
  const strummedOnly = m.lines.every((l) => l.steps.every((s) => !!s.chord));
  let spec: RoundSpec | null = null;
  let take: Take | null = null;
  let playing = false;
  let band: BandHandle | null = null;
  let raf = 0;
  let t0 = 0;
  let endT = 0;
  let dead = 0;
  let unitSec = 0;
  let lines: Line[] = [];
  let starts: number[] = [];
  let bars: { bar: number; u: number }[] = [];

  /** the chord of a bar this round: the dealt one under "called", otherwise the song's */
  const chordOfBar = (bar: number): string | undefined => spec?.dealt?.get(bar) ?? barChord(m, bar);

  function play(next: RoundSpec): void {
    stop(0.2);
    delete el.big.dataset.shown;
    spec = next;
    dead = 0;
    playing = false;
    lines = next.lines.map((k) => m.lines[k]);
    starts = startsOf(lines);
    bars = roundBars(m, next.lines);
    unitSec = (m.noteDur * 100) / next.tempo;
    const total = lines.reduce((s, l) => s + l.units, 0);
    // a bar counted in, then the round: as many clicks as the song counts in, three in three-four time, otherwise four
    const beat = m.beat * unitSec;
    const now = engine.now();
    for (let k = 0; k < m.count; k++) engine.tick(now + 0.3 + k * beat, k === 0, store.settings.click);
    t0 = now + 0.3 + m.count * beat;
    endT = t0 + total * unitSec;
    const steps: TakeStep[] = [];
    lines.forEach((l, i) =>
      l.steps.forEach((s) => {
        const chord = s.chord ? (next.dealt?.get(s.bar) ?? s.chord) : undefined;
        steps.push({ midis: s.midis, chord: chord ? shapeOf(chord).id : undefined, t: t0 + (starts[i] + s.at) * unitSec, bar: s.bar });
      }),
    );
    take = new Take(steps);
    startBand(total);
    const l = engine.listener;
    if (l) {
      const ids = [...new Set(steps.map((s) => s.chord).filter((c): c is string => !!c))];
      l.chordCandidates = ids.length ? ids : null;
      l.noteDetection = !strummedOnly;
    }
    shownLine = 0;
    drawLine(0, next.stage);
    tick();
  }

  function startBand(total: number): void {
    const mode = store.settings.band;
    const clicks: { u: number; accent: boolean }[] = [];
    const chords: { u: number; id: string }[] = [];
    const strums: number[] = [];
    lines.forEach((l, i) => {
      l.clicks.forEach((c) => clicks.push({ u: starts[i] + c.u, accent: c.accent }));
      l.steps.forEach((s) => {
        const c = s.chord ? (spec?.dealt?.get(s.bar) ?? s.chord) : chordOfBar(s.bar);
        if (c && chords[chords.length - 1]?.id !== c) chords.push({ u: starts[i] + s.at, id: c });
        strums.push(starts[i] + s.at);
      });
    });
    if (mode === 'click' || !engine.ctx || !chords.length) {
      for (const c of clicks) engine.tick(t0 + c.u * unitSec, c.accent, store.settings.click);
      return;
    }
    const bandMode: BandMode = mode === 'phones' ? 'phones' : 'speakers';
    const parts = renderBand({ chords, clicks, units: total, unit: unitSec, sr: engine.ctx.sampleRate, a4: guitarA4(), mode: bandMode, strums, feel: strumPatternOf(song) ?? undefined });
    band = engine.playBand(t0, parts, { drums: 1, bass: 1, keys: 0.8, lead: 0.5 }, { volume: store.settings.bandVolume });
  }

  // the chart, drawn as the dark leaves it
  const drawn: (Drawn | null)[] = [null, null];
  let shownLine = -1;
  function drawLine(cur: number, stage: number): void {
    const called = !!spec?.dealt;
    el.rows.forEach((svg, row) => {
      const l = lines[cur + row];
      // from the third layer on there is no look ahead at the next line
      if (!l || (row === 1 && stage >= 2)) {
        svg.innerHTML = '';
        drawn[row] = null;
        return;
      }
      let first = true;
      const name = (c: string): string => {
        if (called) return '';
        if (stage >= 3) return '';
        if (stage === 2) return first ? ((first = false), shapeOf(c).name) : '';
        return shapeOf(c).name;
      };
      const firstBar = l.bars[0];
      const look = (i: number): StepLook => {
        if (row === 1) return 'off';
        const s = l.steps[i];
        if (!s) return 'up';
        if (stage >= 3) return s.chord ? 'off' : 'hide';
        if (stage === 2 && !s.chord && s.bar !== firstBar) return 'hide';
        return 'up';
      };
      const shown = l.tab.map((b, k) => ({ ...b, chord: called || stage >= 3 || (stage === 2 && k > 0) ? undefined : b.chord }));
      const d = tabLine({ bars: shown, look, name, beat: m.beat }, LEARN, row === 0);
      svg.innerHTML = d.svg;
      svg.setAttribute('viewBox', `0 0 1180 ${d.height}`);
      drawn[row] = d;
    });
  }

  function show(which: number[], stage: number): void {
    spec = null;
    lines = which.map((k) => m.lines[k]);
    starts = startsOf(lines);
    drawLine(0, stage);
    playhead(el.rows[0], null);
  }

  function tick(): void {
    raf = requestAnimationFrame(tick);
    const now = engine.now();
    const tk = take;
    const sp = spec;
    if (!tk || !sp) return;
    if (!playing && now >= t0 - 0.05) {
      playing = true;
      sp.onPlay?.();
    }
    const u = (now - t0) / unitSec;
    let cur = 0;
    for (let i = 0; i < starts.length; i++) if (u >= starts[i] - 1e-6) cur = i;
    if (cur !== shownLine) {
      shownLine = cur;
      drawLine(cur, sp.stage);
    }
    playhead(el.rows[0], drawn[0] && u >= 0 ? drawn[0].x(u - starts[cur]) : null);
    // the chord of the moment: as a picture with all the light on, as a name when called, nothing in the dark
    const barNow = [...bars].reverse().find((b) => b.u <= Math.max(0, u) + 1e-6);
    const barNext = bars.find((b) => b.u > u + 1e-6);
    let cue = '';
    if (sp.dealt) {
      const nowC = barNow ? chordOfBar(barNow.bar) : undefined;
      const soon = barNext && barNext.u - u <= m.beat + 1e-6 ? chordOfBar(barNext.bar) : undefined;
      cue = `<b class="dares-call">${esc(nowC ? shapeOf(nowC).name : '')}</b>${soon ? `<span class="dares-soon">${L('next', 'dann')} <b>${esc(shapeOf(soon).name)}</b></span>` : ''}`;
    } else if (sp.stage === 0) {
      cue = bigChord(barNow ? chordOfBar(barNow.bar) : chordOfBar(bars[0]?.bar ?? 0), 170);
    }
    if (el.big.dataset.shown !== cue) {
      el.big.dataset.shown = cue;
      el.big.innerHTML = cue;
    }
    // the listener names a strum a fifth of a second late: steps are given up only when their report cannot come
    tk.advance(now - 0.25);
    const l = engine.listener;
    if (l && !strummedOnly) {
      const near = tk.near(now - 0.11).flatMap((s) => s.midis);
      l.expected = near.length ? near : null;
    }
    const st = tk.steps[tk.due(now)];
    setSimTarget(!st || !playing ? null : st.chord ? { kind: 'chord', id: st.chord } : { kind: 'note', midi: st.midis[0] });
    let s = -1;
    while (s + 1 < tk.steps.length && tk.steps[s + 1].t <= now) s++;
    root.dataset.step = String(s);
    if (now > endT + 0.4) {
      const r = stop(1.2)!;
      sp.onEnd(r.r, r.dead);
    }
  }

  function stop(fade: number): { r: TakeResult; dead: number } | null {
    cancelAnimationFrame(raf);
    band?.stop(fade);
    band = null;
    const tk = take;
    take = null;
    playing = false;
    if (!tk) return null;
    engine.clearTicks();
    playhead(el.rows[0], null);
    setSimTarget(null);
    return { r: tk.result(), dead };
  }

  /** while the round itself runs, from its first beat to its last */
  const within = (t: number): boolean => t >= t0 - 0.1 && t <= endT;

  const stopEars = hear(
    root,
    {
      onChord: (e: ChordEvent) => {
        const tk = take;
        if (!tk) {
          if (e.best && e.score > 0.7 && e.margin > 0.1) onStrum();
          return;
        }
        const want = tk.wanted(e.time);
        let hit: number | null = null;
        if (want?.chord && strumIs(e, want.chord)) hit = tk.chord(want.chord, e.time);
        else if (e.best && e.score > 0.6 && e.margin > 0.08) hit = tk.chord(e.best, e.time);
        if (hit === null && e.best && e.score > 0.6 && within(e.time)) spec?.onSlip?.('chord');
      },
      onNote: (e: NoteEvent) => {
        const tk = take;
        if (!tk || strummedOnly || !playing) return;
        if (tk.note(e.midi, e.time) === null && within(e.time)) spec?.onSlip?.('note');
      },
      onThud: (e: ThudEvent) => {
        if (!take || !playing || !e.hit || e.time < t0 || e.time > endT) return;
        dead++;
        spec?.onSlip?.('dead');
      },
    },
    (l) => {
      l.chordCandidates = [...new Set(m.lines.flatMap((x) => x.steps.map((s) => s.chord).filter((c): c is string => !!c)).map((c) => shapeOf(c).id))];
      l.noteDetection = !strummedOnly;
    },
  );

  return {
    play,
    stop,
    show,
    close: () => {
      stop(0.2);
      engine.clearTicks();
      stopEars();
      setSimTarget(null);
    },
  };
}
