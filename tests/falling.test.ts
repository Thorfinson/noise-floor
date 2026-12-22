import { describe, expect, it } from 'vitest';
import { lineStarts } from '../src/audio/songsound';
import { allPieces, findPiece, stepKeys } from '../src/music/content';
import { barUnits, fallNames, fallScore, GAP_LEVELS, gapsOf, KEY_MIN, keyFit, lookAhead, lostAt, phraseOf, stepAt, wayTo, whiteKey, type FallScore } from '../src/music/falling';
import { pieceMaterial } from '../src/music/material';
import { whiteStep } from '../src/music/theory';
import { fallGeo, fallScene, restOf, type FallNow, type FallOptions } from '../src/ui/fall';

/** every piece there is, whole: the public ones, and whatever else this copy of the app holds */
const ALL = allPieces().map((p) => {
  const m = pieceMaterial(p);
  return { p, m, s: fallScore(m, m.lines.map((_, i) => i)) };
});
const en = (a: string): string => a;
const de = (_: string, b: string): string => b;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

describe('falling notes: a piece as bars', () => {
  it('begins its phrases where the take and the sound do, and has the steps of the lesson', () => {
    for (const { p, m, s } of ALL) {
      lineStarts(m).forEach((u, i) => expect(s.starts[i], p.id).toBeCloseTo(u, 6));
      expect(s.steps.length, p.id).toBe(m.lines.reduce((n, l) => n + l.steps.length, 0));
      expect(s.end, p.id).toBeCloseTo(m.lines.reduce((n, l) => n + l.units, 0), 6);
    }
  });

  it('gives every key that is struck one bar, with a finger, and no two bars on one key at a time', () => {
    for (const { p, m, s } of ALL) {
      expect(s.bars.length, p.id).toBe(m.lines.reduce((n, l) => n + l.steps.reduce((k, x) => k + stepKeys(x.key!).length, 0), 0));
      expect(s.bars.filter((b) => b.fg < 1 || b.fg > 5).length, p.id).toBe(0);
      const free = new Map<number, number>();
      for (const b of s.bars) {
        expect(b.at, `${p.id}, step ${b.step}`).toBeGreaterThanOrEqual((free.get(b.midi) ?? 0) - 1e-6);
        free.set(b.midi, b.at + b.len);
      }
    }
  });

  it('makes a bar as long as the staff writes the note, for the left hand too', () => {
    for (const { p, m, s } of ALL) {
      const written = m.lines.flatMap((l) => l.steps.map((x) => x.key!.len ?? 1));
      for (const b of s.bars) expect(near(b.len, written[b.step]), `${p.id}, step ${b.step}: ${b.len} for ${written[b.step]}`).toBe(true);
    }
  });

  it('marks a bar that is followed by another on the same key, so that a gap is left between them', () => {
    const s = fallScore(pieceMaterial(findPiece('ode-to-joy')), [0]);
    // E E F G: the first E is struck again at once, the second is not
    expect(s.bars.slice(0, 4).map((b) => b.tied)).toEqual([true, false, false, true]);
  });

  it('puts both hands of a moment into one step, and says which letter begins a hand', () => {
    const { s } = ALL.find((x) => x.p.id === 'mary-lamb~together')!;
    expect(s.both).toBe(true);
    const first = s.bars.filter((b) => b.step === 0);
    expect(new Set(first.map((b) => b.hand))).toEqual(new Set(['left', 'right']));
    expect(first.every((b) => b.first)).toBe(true);
    // one letter for each hand in each phrase
    for (const [i, u] of s.starts.entries()) for (const hand of ['left', 'right']) expect(s.bars.filter((b) => b.first && b.hand === hand && b.at >= u && b.at < (s.starts[i + 1] ?? s.end)).length).toBeLessThanOrEqual(1);
    // with one hand there is nothing to tell apart
    expect(ALL.find((x) => x.p.id === 'mary-lamb')!.s.bars.some((b) => b.first)).toBe(false);
  });

  it('strikes a chord as one step with a bar on each of its keys', () => {
    const chords = ALL.find((x) => x.p.kind === 'chords' && !x.p.hands)!;
    const n = chords.m.lines[0].steps[0].key!;
    expect(n.chord).toBeTruthy();
    expect(chords.s.bars.filter((b) => b.step === 0).map((b) => b.midi)).toEqual(stepKeys(n));
    expect(chords.s.chords[0].id).toBe(n.chord);
  });

  it('says that the hand moves from two white keys on, and announces a jump of more than four', () => {
    let moves = 0;
    for (const { p, s } of ALL)
      for (const b of s.bars) {
        if (b.moves) moves++;
        if (!b.leap) continue;
        expect(b.moves, p.id).toBe(true);
        expect(Math.abs(b.leap.by), p.id).toBeGreaterThan(4);
        // the way announced is the way there is
        expect(Math.abs(whiteStep(b.midi) - whiteStep(b.leap.from) - b.leap.by), p.id).toBeLessThanOrEqual(0.5);
      }
    expect(moves).toBeGreaterThan(0);
    // five fingers over five keys: nothing moves
    const five = fallScore({ count: 4, beat: 1, lines: [phraseOf([60, 62, 64, 65, 67].map((midi, i) => ({ midi, fg: i + 1 })), 'right')] }, [0]);
    expect(five.bars.some((b) => b.moves)).toBe(false);
  });

  it('knows which step sounds, and spells a black key as its chord does', () => {
    const s = fallScore(pieceMaterial(findPiece('ode-to-joy')), [0]);
    expect([-0.5, 0, 0.99, 1, 1.5].map((u) => stepAt(s, u))).toEqual([-1, 0, 0, 1, 1]);
    for (const { p, m, s: all } of ALL) {
      const names = fallNames(m);
      for (const b of all.bars) expect(names.get(b.midi), p.id).toBeTruthy();
    }
  });
});

describe('falling notes: the way out of the bars', () => {
  it('leaves out more on every level, and all of them from memory', () => {
    for (const { p, s } of ALL) {
      const sizes = Array.from({ length: GAP_LEVELS }, (_, l) => gapsOf(s, l).size);
      expect(sizes[0], p.id).toBe(0);
      expect(sizes[1], p.id).toBeLessThanOrEqual(sizes[2]);
      expect(sizes[GAP_LEVELS - 1], p.id).toBe(s.steps.length);
    }
  });

  it('never leaves out where a phrase begins before the last level, nor a jump on the first two', () => {
    for (const { p, s } of ALL)
      for (const level of [1, 2, 3]) {
        const g = gapsOf(s, level);
        for (const u of s.starts) expect(g.has(s.steps.findIndex((x) => near(x.at, u))), `${p.id}, level ${level}`).toBe(false);
        if (level < 3) for (const b of s.bars) if (b.leap) expect(g.has(b.step), `${p.id}, level ${level}, step ${b.step}`).toBe(false);
      }
  });

  it('leaves the first of each bar on level three, and a chord struck again goes with the first of its kind', () => {
    const s = fallScore(pieceMaterial(findPiece('ode-to-joy')), [0]);
    const heavy = s.beats.filter((b) => b.strong).map((b) => b.u);
    const g = gapsOf(s, 3);
    s.steps.forEach((x, i) => expect(g.has(i)).toBe(!heavy.some((u) => near(u, x.at))));
    for (const { p, s: all } of ALL.filter((x) => x.p.kind === 'chords')) {
      const far = new Set(all.bars.filter((b) => b.leap).map((b) => b.step));
      const g1 = gapsOf(all, 1);
      all.steps.forEach((x, i) => {
        const y = all.steps[i + 1];
        if (y && y.phrase === x.phrase && y.unit === x.unit && !far.has(i) && !far.has(i + 1)) expect(g1.has(i), p.id).toBe(g1.has(i + 1));
      });
    }
  });
});

describe('falling notes: dropped out', () => {
  const steps = Array.from({ length: 8 }, (_, i) => ({ at: i, len: 1 }));
  const st = (s: string): ('wait' | 'hit' | 'miss')[] => [...s].map((c) => (c === 'h' ? 'hit' : c === 'm' ? 'miss' : 'wait'));
  it('is so once a bar of music has gone by unplayed, and gives the step where that began', () => {
    expect(lostAt(st('hhmmmmww'), steps, 4)).toBe(2);
    expect(lostAt(st('hhmmmwww'), steps, 4)).toBe(-1);
    // one right in between, and the thread is there again
    expect(lostAt(st('mmmmhwww'), steps, 4)).toBe(-1);
    expect(lostAt(st('wwwwwwww'), steps, 4)).toBe(-1);
    // one long note is not yet a lost thread
    expect(lostAt(st('hm'), [{ at: 0, len: 4 }, { at: 4, len: 4 }], 4)).toBe(-1);
  });
});

describe('falling notes: the keyboard and the time in view', () => {
  it('shows all keys of a piece where they fit, and else a stretch that holds every phrase', () => {
    for (const { p, m } of ALL)
      for (const width of [360, 720, 890]) {
        const f = keyFit(m, width);
        m.lines.forEach((l, i) => {
          const at = l.steps.flatMap((x) => stepKeys(x.key!)).map(whiteStep);
          expect(Math.floor(Math.min(...at)), `${p.id} at ${width}, phrase ${i + 1}`).toBeGreaterThanOrEqual(f.from[i]);
          expect(Math.ceil(Math.max(...at)), `${p.id} at ${width}, phrase ${i + 1}`).toBeLessThan(f.from[i] + f.whites);
        });
        expect(f.key * f.whites, p.id).toBeLessThanOrEqual(width + 1e-6);
        if (f.whole) {
          expect(f.key, `${p.id} at ${width}`).toBeGreaterThanOrEqual(KEY_MIN);
          expect(new Set(f.from).size, p.id).toBe(1);
        }
      }
  });

  it('keeps the keys wide enough for a finger to be found on them beside the words of a window of 1280 by 600', () => {
    for (const { p, m } of ALL) expect(keyFit(m, 860).key, p.id).toBeGreaterThanOrEqual(KEY_MIN);
  });

  it('has two bars of music in view for most pieces, never less than one, and never more than three', () => {
    let two = 0;
    for (const { p, m } of ALL) {
      const bars = lookAhead(m, 290, 23) / barUnits(m);
      expect(bars, p.id).toBeGreaterThanOrEqual(1 - 1e-6);
      // more than two only where bars are so short that two of them would fall needlessly fast
      if (barUnits(m) >= 3 * m.beat) expect(bars, p.id).toBeLessThanOrEqual(2 + 1e-6);
      if (bars > 1.99) two++;
      expect(lookAhead(m, 700, 23) / barUnits(m), p.id).toBeLessThanOrEqual(3 + 1e-6);
    }
    expect(two / ALL.length).toBeGreaterThan(0.5);
  });

  it('counts white keys both ways', () => {
    for (let midi = 21; midi <= 108; midi++) if (Number.isInteger(whiteStep(midi))) expect(whiteKey(whiteStep(midi))).toBe(midi);
  });
});

describe('falling notes: the way to the right key, in words', () => {
  it('names a black key by its neighbours, and a white one by how far it is', () => {
    expect(wayTo(60, 66, en)).toBe('the black key between F and G');
    expect(wayTo(60, 66, de)).toBe('die schwarze Taste zwischen F und G');
    expect(wayTo(61, 60, en)).toBe('right beside it, on the left');
    expect(wayTo(60, 62, de)).toBe('gleich daneben, rechts');
    expect(wayTo(60, 67, en)).toBe('4 keys further right');
    expect(wayTo(67, 60, de)).toBe('4 Tasten weiter links');
  });
});

describe('falling notes: what is on show', () => {
  const m = pieceMaterial(findPiece('ode-to-joy'));
  const o: FallOptions = { music: m, phrases: [0], fingers: true, names: true };
  const g = fallGeo(o, 890, 410);
  const s: FallScore = fallScore(m, [0]);
  const at = (k: number, more: Partial<FallNow['paint']> = {}): FallNow => ({ at: s.steps[k].at, paint: { look: (i) => (i < k ? 'done' : i === k ? 'cur' : 'up'), ...more } });

  it('has the line at least 290 pixels down in the room of a small window', () => expect(g.line).toBeGreaterThanOrEqual(290));

  it('lights the key asked for, dashes the one after it, and shows the bars that are in view', () => {
    const x = fallScene(s, g, o, at(3));
    expect([...x.keys].filter(([, k]) => k.ring).map(([midi]) => midi)).toEqual(s.steps[3].keys);
    // the same key twice running: it is lit, not dashed
    expect([...x.keys].filter(([, k]) => k.next).map(([midi]) => midi)).toEqual(s.steps[4].keys.filter((k) => !s.steps[3].keys.includes(k)));
    const first = Math.min(...x.bars.map((b) => b.step));
    expect(first).toBeGreaterThanOrEqual(2);
    expect(x.bars.filter((b) => !b.again).length).toBe(s.bars.filter((b) => b.at <= s.steps[3].at + g.view && b.at + b.len >= s.steps[3].at - 1e-6).length);
  });

  it('gives nothing away by ear: no bar, no lit key, no chord, one mark for a note', () => {
    const x = fallScene(s, g, o, at(0, { hidden: true }));
    expect(x.bars).toEqual([]);
    expect(x.keys.size).toBe(0);
    expect(x.leaps).toEqual([]);
    expect(x.gaps.length).toBeGreaterThan(0);
    expect(new Set(x.gaps.map((h) => h.at)).size).toBe(x.gaps.length);
    // no wall of stripes: small marks
    expect(x.gaps.some((h) => h.band)).toBe(false);
  });

  it('leaves a gap where a bar is left out, without lighting its key, and shows the bar once it was found or missed', () => {
    const gaps = gapsOf(s, 1);
    const k = [...gaps][0];
    const x = fallScene(s, g, o, at(k, { gaps }));
    expect(x.keys.size).toBe(0);
    expect(x.gaps.find((h) => h.now)?.step).toBe(k);
    expect(x.bars.some((b) => gaps.has(b.step) && b.look === 'up')).toBe(false);
    const after = fallScene(s, g, o, { at: s.steps[k].at, paint: { look: (i) => (i <= k ? 'done' : i === k + 1 ? 'cur' : 'up'), gaps } });
    expect(after.bars.some((b) => b.step === k)).toBe(true);
  });

  it('stands before a take with all of the first bar in view', () => {
    const rest = restOf(g, s, { lead: 4 * m.beat, tail: 0, loop: false });
    expect(rest).toBeGreaterThan(0);
    expect(rest).toBeLessThanOrEqual(4 * m.beat);
    expect(s.steps[0].at + s.steps[0].len + rest).toBeLessThan(g.view);
  });

  it('shows the next round of a loop just where it will begin', () => {
    const run = { lead: 4 * m.beat, tail: 0, loop: true };
    const x = fallScene(s, g, { ...o, run }, { at: s.end - m.beat, paint: { look: () => 'done' } });
    const again = x.bars.filter((b) => b.again);
    if (restOf(g, s, run) + m.beat < g.view - 0.5) expect(again.length).toBeGreaterThan(0);
    for (const b of again) expect(b.at - (s.end + restOf(g, s, run))).toBeCloseTo(s.steps[b.step].at, 6);
  });

  it('draws the arrow from a wrong key to the right one', () => {
    const x = fallScene(s, g, o, { ...at(0), heard: 60 });
    expect(x.point).toEqual({ from: 60, to: s.steps[0].keys[0] });
  });
});
