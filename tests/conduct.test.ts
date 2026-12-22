/**
 * The band that follows the player: the way through a song the pieces come in, what a strike does to the harmony, the
 * bars the band plays on each chord, and, on the sound itself, that after every strike the band is on the chord that
 * was struck.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYERS, PITCHED, renderBand, renderBar, type BandMode } from '../src/audio/band';
import { BandEcho } from '../src/audio/echo';
import { AudioEngine } from '../src/audio/engine';
import { changesOf, fitsKey, Groove, grooveOf, ledLine, nextNew, pairFor, playedIn, wayOf, type GrooveEvent, type GrooveOptions, type Led } from '../src/game/groove';
import { NIGHT_RULES, nightLog, nightPick, nightRule, nightSeed, noteNight, seeded } from '../src/game/night';
import { SONGS } from '../src/music/content';
import { pianoChord } from '../src/music/theory';
import { SR } from './helpers';

const opts = (o: Partial<GrooveOptions> = {}): GrooveOptions => ({ chords: ['G', 'C', 'D'], order: ['G', 'C', 'G', 'D'], pairKey: (a, b) => [a, b].sort().join('>'), pairLabel: (a, b) => `${a} → ${b}`, weight: () => 1, rng: seeded(3), bpm: 60, beatsPerBar: 4, waves: 1, lat: 0, ...o });
/** Plays a run: every `every` beats the player takes a piece; what it was, and the leads that came of it. */
function played(o: Partial<GrooveOptions>, choose: (g: Groove, now: number) => string | null, every = 2): { g: Groove; leads: Led[]; struck: string[] } {
  const g = new Groove(opts(o));
  g.start(10);
  const leads: Led[] = [];
  const struck: string[] = [];
  for (let k = 0; k < 90 && g.state === 'playing'; k += every) {
    const now = 10 + k * g.beat + 0.2;
    g.update(now);
    const id = choose(g, now);
    if (!id || !g.chord(id, now - 0.2, now)) continue;
    struck.push(id);
    leads.push(...g.events.splice(0).filter((e): e is Extract<GrooveEvent, { type: 'lead' }> => e.type === 'lead').map((e) => e.to));
  }
  return { g, leads, struck };
}
const ringed = (g: Groove, now: number): string | null => g.next(now)?.chord ?? null;

describe('the way through a song', () => {
  it('playing the ringed piece each time plays the changes of the song', () => {
    for (const rule of [null, 'calm', 'pairs', 'spring', 'full'] as const) {
      const { struck } = played({ rule }, ringed);
      expect(struck.length, String(rule)).toBeGreaterThan(8);
      expect(struck.every((c, i) => c === ['G', 'C', 'G', 'D'][i % 4]), `${rule}: ${struck.join(' ')}`).toBe(true);
    }
    // the mixed night: the song still, a visitor after each of its chords
    const { struck } = played({ rule: 'mixed', extra: ['Am', 'E'] }, ringed);
    expect(struck.filter((_, i) => i % 2 === 0).every((c, i) => c === ['G', 'C', 'G', 'D'][i % 4])).toBe(true);
    expect(struck.filter((_, i) => i % 2 === 1).every((c) => ['Am', 'E'].includes(c))).toBe(true);
  });

  it('the bell pushes the ringed piece back, and the ring still goes through the song in its order', () => {
    const order = ['G', 'C', 'G', 'D', 'G', 'C', 'G', 'Em', 'D'];
    for (const rule of [null, 'calm', 'pairs', 'spring', 'full'] as const) {
      for (const every of [2, 3]) {
        const g = new Groove(opts({ rule, order, chords: ['G', 'C', 'D', 'Em'], waves: 3, barsPerWave: 16 }));
        g.perks.add('bell');
        g.wave = 1;
        g.start(10);
        let bells = 0;
        for (let k = 0; k < 90 && g.state === 'playing'; k++) {
          const now = 10 + k * g.beat + 0.2;
          const near = new Map(g.pieces.map((p) => [p.id, g.progress(p, now)]));
          g.update(now);
          const n = g.next(now);
          for (const e of g.events.splice(0)) {
            if (e.type !== 'bell') continue;
            bells++;
            // the piece it rang at is pushed back, and is still the first of all
            expect(n!.id).toBe(e.id);
            if (near.has(e.id)) expect(g.progress(n!, now)).toBeLessThan(near.get(e.id)!);
          }
          if (n && k % every === 0) g.chord(n.chord, now - 0.2, now);
        }
        expect(bells, String(rule)).toBeGreaterThan(2);
        expect(g.way.every((c, i) => c === order[i % order.length]), `${rule}: ${g.way.join(' ')}`).toBe(true);
      }
    }
  });

  it('holds for every song of the book the hand can play: its chords in its order, no other', () => {
    const open = ['Em', 'E', 'Am', 'A', 'C', 'G', 'D', 'Dm', 'F', 'E7', 'A7', 'D7', 'G7', 'B7'];
    let songs = 0;
    for (const s of SONGS) {
      if (!grooveOf(s)) continue;
      const { changes, starts } = changesOf(s);
      for (const at of starts) expect(at < changes.length, s.id).toBe(true);
      const way = wayOf(changes, starts[0], (c) => open.includes(c));
      if (new Set(way).size < 2) continue;
      songs++;
      expect(way.every((c, i) => changes.includes(c) && c !== way[(i + 1) % way.length]), `${s.id}: ${way.join(' ')}`).toBe(true);
      expect(new Set(way).size, s.id).toBeLessThanOrEqual(5);
    }
    expect(songs).toBeGreaterThan(20);
  });

  it('passes over a chord the hand does not know; a chord the ear takes for another is played as that', () => {
    expect(wayOf(['G', 'Bm', 'C', 'G'], 0, (c) => c !== 'Bm')).toEqual(['G', 'C']);
    expect(wayOf(['D', 'Dsus4', 'D', 'A'], 0, () => true)).toEqual(['D', 'A']);
    // from another beginning of the song on, round and round
    expect(wayOf(['G', 'C', 'G', 'D'], 1, () => true)).toEqual(['C', 'G', 'D', 'G']);
  });

  it('with one chord of the song known, its partner comes from the same key; with none, a pair of its own', () => {
    const pairs: [string, string][] = [['Em', 'Am'], ['Am', 'C'], ['C', 'G'], ['G', 'D'], ['D', 'Em'], ['Am', 'E'], ['C', 'D']];
    const knows = (ids: string[]) => (c: string): boolean => ids.includes(c);
    // G, C and D: Em is in the key, E is not
    expect(pairFor(['G', 'C', 'D'], knows(['G', 'E', 'Em']), pairs, ['Em', 'Am'])).toEqual(['G', 'Em']);
    expect(pairFor(['D', 'A7'], knows(['Em', 'Am']), pairs, ['Em', 'Am'])).toEqual(['Em', 'Am']);
    expect(fitsKey('Am', ['G', 'C', 'D'])).toBe(true);
    expect(fitsKey('E', ['G', 'C', 'D'])).toBe(false);
    expect(fitsKey('E', ['Am', 'Dm', 'E'])).toBe(true);
  });

  it('a changes run plays the weakest change there and back once more, the night does not', () => {
    const weak = (k: string): number => (k === 'D>G' ? 3 : 1);
    expect(new Groove(opts({ order: ['G', 'C', 'D'], weight: weak })).queue.slice(0, 5)).toEqual(['G', 'C', 'D', 'G', 'D']);
    expect(new Groove(opts({ order: ['G', 'C', 'D'] })).queue.slice(0, 5)).toEqual(['G', 'C', 'D', 'G', 'C']);
  });
});

describe('the rule of a night', () => {
  const DAY = 20809; // 22 December 2026
  it('is never the same two nights running, over 400 days, also when the mixed night becomes possible in between', () => {
    const plain = (id: string): boolean => id !== 'mixed';
    for (let d = DAY; d < DAY + 400; d++) {
      const all = nightRule(d).id;
      const without = nightRule(d, plain).id;
      expect(without, String(d)).not.toBe('mixed');
      // the same every time it is asked for, and what can be played changes a night only where it has to
      expect(nightRule(d).id).toBe(all);
      if (all !== 'mixed') expect(without).toBe(all);
      for (const next of [nightRule(d + 1).id, nightRule(d + 1, plain).id]) {
        expect(all, String(d)).not.toBe(next);
        expect(without, String(d)).not.toBe(next);
      }
    }
  });
  it('goes round: every rule comes once in five nights', () => {
    for (let d = DAY + 1; d < DAY + 400; d += 5) expect(new Set([0, 1, 2, 3, 4].map((k) => nightRule(d + k).id)).size, String(d)).toBe(NIGHT_RULES.length);
  });
  it('is kept with the night, so that the log says what was played', () => {
    const progress: Record<string, number> = {};
    noteNight(progress, DAY, { score: 100, level: 1, held: false, rule: 'pairs' });
    noteNight(progress, DAY - 1, { score: 100, level: 1, held: false });
    expect(nightLog(progress, DAY).map((e) => e.rule)).toEqual(['pairs', undefined]);
  });
});

describe('the chords of a run', () => {
  const song = SONGS.find((s) => s.id === 'amazing-grace-chords')!; // G, C, D and one bar of Em
  it('are those played in the song itself, besides those that ring', () => {
    const at = (keys: string[]): string[] => [...playedIn(song, (k) => (keys.includes(k) ? 1 : 0))].sort();
    expect(at([])).toEqual([]);
    expect(at(['bar:amazing-grace-chords:G', 'bar:amazing-grace-chords:D', 'bar:another:C'])).toEqual(['D', 'G']);
    // two chords in one bar: the second, which begins no bar of its own, counts with its bars
    const two = { ...song, id: 'two', bars: [{ chord: 'G', notes: [{ s: 0, f: 0, strum: 'G' }, { s: 0, f: 0, strum: 'C' }] }, { chord: 'D', notes: [{ s: 0, f: 0, strum: 'D' }] }] };
    expect([...playedIn(two, (k) => (k === 'bar:two:G' ? 1 : 0))].sort()).toEqual(['C', 'G']);
  });
  it('one known: the song\'s own next chord joins it, unless it is too hard to be met in a game', () => {
    const knows = (ids: string[]) => (c: string): boolean => ids.includes(c);
    const open = (c: string): boolean => c !== 'F';
    expect(nextNew(['G', 'C', 'G', 'D'], knows(['C']), open)).toBe('G');
    expect(nextNew(['G', 'C', 'G', 'D'], knows(['D']), open)).toBe('G');
    expect(nextNew(['C', 'F', 'C', 'G'], knows(['C']), open)).toBe('G');
    expect(nextNew(['C', 'F'], knows(['C']), open)).toBeNull();
    expect(nextNew(['G', 'C', 'G', 'D'], knows(['C', 'D']), open)).toBeNull();
    expect(nextNew(['G', 'C', 'G', 'D'], knows(['Em']), open)).toBeNull();
  });

  describe('as the screen lays them out', () => {
    const now = Date.UTC(2026, 11, 24, 12);
    const plan = async (skills: string[], id = 'amazing-grace-chords', night = true) => {
      const { store } = await import('../src/core/store');
      const { groovePlan } = await import('../src/screens/nightrun');
      store.settings.instrument = 'guitar';
      store.weeks = { guitar: { id, start: 20805 } };
      store.songs = [];
      store.skills.data = Object.fromEntries(skills.map((k) => [k, { level: 1, best: 10, last: now, tops: 0 }]));
      return groovePlan(night, now);
    };
    beforeEach(() => {
      // the screens hang a listener on the window when they are loaded
      vi.stubGlobal('addEventListener', () => undefined);
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    });
    it('a chord played in the week\'s song counts, though it never rang in the chord check', async () => {
      const p = await plan(['bar:amazing-grace-chords:G', 'bar:amazing-grace-chords:C']);
      expect(p.ofSong).toBe(true);
      expect([...p.chords].sort()).toEqual(['C', 'Em', 'G']);
      expect(p.fresh).toEqual(['Em']);
    });
    // 24 December 2026 is a mixed night
    it('the mixed night brings in only chords from outside the song, and only such as the hand has met', async () => {
      const ring = (...cs: string[]): string[] => cs.map((c) => 'chord:' + c);
      // Em and Am are taken for known from the first day on; here nobody has played them yet
      const first = await plan(ring('G', 'C'));
      expect(first.extra).toEqual([]);
      expect(first.rule!.id).not.toBe('mixed');
      expect((await plan(ring('G', 'C', 'Am'))).rule!.id).toBe('mixed');
      const { SONGS: songs } = await import('../src/music/content');
      let many = 0;
      for (const s of songs) {
        if (!grooveOf(s)) continue;
        const p = await plan(ring('Em', 'E', 'Am', 'A', 'C', 'G', 'D', 'Dm', 'F', 'E7', 'A7', 'D7', 'G7', 'B7'), s.id);
        const { changes } = changesOf(s);
        // a song with more chords than one run takes still has them
        if (p.ofSong && changes.some((c) => !p.chords.includes(c))) many++;
        if (p.ofSong) expect(p.extra.filter((c) => changes.includes(c)), s.id).toEqual([]);
      }
      expect(many).toBeGreaterThan(5);
    });
    it('a song whose chords the hand does not know: two chords back and forth, and it says so', async () => {
      const p = await plan(['chord:Em', 'chord:Am'], 'clementine');
      expect(p.ofSong).toBe(false);
      expect(p.chords.length).toBe(2);
      // no song, nothing to mix in from outside it
      expect(p.rule!.id).not.toBe('mixed');
    });
    it('with the click alone no rule of a night promises a band', async () => {
      const { ruleText } = await import('../src/screens/nightrun');
      const { store } = await import('../src/core/store');
      for (const lang of ['en', 'de'] as const) {
        store.settings.lang = lang;
        store.settings.band = 'click';
        for (const r of NIGHT_RULES) expect(ruleText(r), r.id).not.toMatch(/band|layer|schicht/i);
        store.settings.band = 'speakers';
        for (const r of NIGHT_RULES) expect(ruleText(r)).toBe(r.text);
      }
      store.settings.lang = '';
    });
    it('one chord known: the song\'s next one is there, named as new', async () => {
      const p = await plan(['chord:G'], 'clementine');
      expect(p.ofSong).toBe(true);
      expect(p.chords).toContain('G');
      expect(p.fresh.length).toBe(1);
      expect(p.chords).toContain(p.fresh[0]);
    });
  });
});

describe('the player conducts', () => {
  it('the band has no chord before the first strike, then the one struck, from the beat of the strike on', () => {
    const g = new Groove(opts());
    g.start(10);
    g.update(12.2);
    expect(g.playing(12.2)).toBeNull();
    g.chord('G', 12, 12.2);
    expect(g.led).toEqual([{ chord: 'G', beat: 3, at: 13 }]);
    expect(g.playing(12.9)).toBeNull();
    expect(g.playing(13)).toBe('G');
  });

  it('taking another piece than the ringed one leads the band there, and the song goes on with what is left', () => {
    const g = new Groove(opts());
    g.start(10);
    g.update(12.2);
    expect(g.next(12.2)?.chord).toBe('G');
    g.chord('C', 12, 12.2);
    expect(g.playing(13)).toBe('C');
    expect(g.next(13)?.chord).toBe('G');
  });

  it('a miss and a piece at the lamp leave the harmony alone', () => {
    const g = new Groove(opts());
    g.start(10);
    g.update(12.2);
    g.chord('G', 12, 12.2);
    const led = [...g.led];
    g.chord('E', 14, 14.2);
    expect(g.misses).toBe(1);
    expect(g.led).toEqual(led);
    for (let t = 14.2; t < 60 && !g.landed; t += 0.1) g.update(t);
    expect(g.landed).toBe(1);
    expect(g.led).toEqual(led);
  });

  it('of two strikes on the same beat the later one is where the band goes', () => {
    const g = new Groove(opts());
    g.start(10);
    g.update(12.2);
    g.chord('G', 12, 12.2);
    g.chord('C', 12.5, 12.7);
    expect(g.led).toEqual([{ chord: 'C', beat: 3, at: 13 }]);
    expect(g.way).toEqual(['G', 'C']);
  });

  it('strumming on with the chord just struck takes no piece out of its turn; the ringed one it does take', () => {
    const g = new Groove(opts({ waves: 3 }));
    g.start(10);
    for (const p of ['G', 'C', 'G']) g.pieces.push({ id: 90 + g.pieces.length, chord: p, born: 10 + g.pieces.length, travel: 20, lane: 0, state: 'drift', firedAt: 0, strikeAt: 0, at: 0, inTime: false });
    g.pieces.splice(0, 1);
    // G, C, G on the water: the nearer G is struck, and strumming on leaves the other alone
    expect(g.chord('G', 13, 13.2)).toBe(true);
    expect(g.pieces.filter((p) => p.state === 'drift').map((p) => p.chord)).toEqual(['C', 'G']);
    expect(g.chord('G', 14, 14.2)).toBe(false);
    expect(g.misses).toBe(0);
    expect(g.chord('C', 15, 15.2)).toBe(true);
    expect(g.chord('G', 16, 16.2)).toBe(true);
  });

  it('the next wave begins on the chord the last one ended on; a pause moves everything on together', () => {
    const { g } = played({ waves: 2 }, ringed);
    expect(g.state).toBe('perk');
    const on = g.led[g.led.length - 1].chord;
    g.choosePerk(g.offered[0].id);
    g.startWave(200);
    expect(g.led).toEqual([{ chord: on, beat: 0, at: 200, held: true }]);
    g.resumed(5);
    expect(g.led[0].at).toBe(205);
    expect(g.t0).toBe(205);
  });

  it('on a full night nothing has been played until something was struck', () => {
    const g = new Groove(opts({ rule: 'full' }));
    g.start(10);
    expect(g.level).toBe(3);
    for (let t = 10; t < 200 && g.state === 'playing'; t += 0.25) g.update(t);
    expect(g.state).toBe('over');
    expect(g.bestLevel).toBe(0);
    expect(g.way).toEqual([]);
  });

  it('a night is the same all day: the order hangs on the song and the date, not on levels', () => {
    const order = (day: number): string[] => new Groove(opts({ rule: 'mixed', extra: ['Am', 'E', 'F'], rng: seeded(nightSeed(day)), order: wayOf(['G', 'C', 'G', 'D', 'Em', 'C'], nightPick(day, [0, 4]), () => true) })).queue.slice(0, 60);
    expect(order(20412)).toEqual(order(20412));
    expect(order(20413)).not.toEqual(order(20412));
  });
});

describe('the strip', () => {
  const led: Led[] = [{ chord: 'G', beat: 2, at: 0 }, { chord: 'C', beat: 5, at: 0 }];
  it('shows for each beat the chord the band was led to, nothing before the first strike and nothing ahead', () => {
    const { from, beats } = ledLine(led, 6.4, 4, 4);
    expect(from).toBe(0);
    expect(beats.length).toBe(16);
    expect(beats.slice(0, 8).map((b) => b.chord)).toEqual([null, null, 'G', 'G', 'G', 'C', 'C', null]);
    expect(beats.flatMap((b, i) => (b.struck ? [i] : []))).toEqual([2, 5]);
  });
  it('moves on in whole bars, with at least one bar behind and one ahead', () => {
    const at = (bar: number, n: number): number => ledLine(led, bar * 4 + 1, 4, n).from;
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((b) => at(b, 4))).toEqual([0, 0, 0, 2, 2, 4, 4, 6]);
    // a phone held upright: the bar before and the one that is played
    expect([0, 1, 2, 3].map((b) => at(b, 2))).toEqual([0, 0, 1, 2]);
    expect(ledLine(led, -1, 4, 4).beats.every((b) => !b.chord)).toBe(true);
  });
});

describe('the bars the band plays on each chord', () => {
  it('are a bar long, without drums, on the notes of the chord, and begin afresh where the chord comes in', () => {
    for (const mode of ['phones', 'speakers'] as BandMode[]) {
      for (const [feel, beats, six] of [['folk', 4, false], ['pop', 4, false], ['chug', 4, false], ['waltz', 3, false], ['roll', 2, true], [undefined, 4, false]] as const) {
        for (const chord of ['G', 'Am', 'B7']) {
          const own = new Set(pianoChord(chord).midis.map((m) => m % 12));
          for (let from = 0; from < beats; from++) {
            const b = renderBar({ chord, from, beats, beat: 0.8, six, sr: SR, a4: 440, mode, feel });
            const what = `${mode} ${feel} ${chord} from ${from}`;
            expect(b.layers.drums.length, what).toBe(0);
            for (const l of PITCHED) expect(b.layers[l].length, what).toBe(Math.round(beats * 0.8 * SR));
            // the bass may go to the fifth, which B7 has as well: every note is the chord's
            for (const e of b.events) for (const m of e.midis) expect(own.has(m % 12), `${what}: ${e.layer} ${m}`).toBe(true);
            // under headphones with the strike, through speakers in the first gap after it
            expect(b.events[0].layer, what).toBe('bass');
            expect(b.events[0].t, what).toBeLessThan(mode === 'phones' ? 1e-3 : 0.41);
            // all three are heard in every bar
            expect(new Set(b.events.map((e) => e.layer)).size, what).toBe(3);
          }
        }
      }
    }
  });

  it('with the drums stay below the top, and are quick to make', () => {
    let worst = 0;
    for (const feel of ['folk', 'pop', 'chug']) {
      const clicks = Array.from({ length: 8 }, (_, k) => ({ u: 2 * k, accent: k % 4 === 0 }));
      const drums = renderBand({ chords: [], clicks, units: 16, unit: 0.33, sr: SR, a4: 440, mode: 'phones', feel, loop: true, only: ['drums'] }).layers.drums;
      for (const chord of ['G', 'E', 'F']) for (let from = 0; from < 4; from++) {
        const b = renderBar({ chord, from, beats: 4, beat: 0.66, sr: SR, a4: 440, mode: 'phones', feel });
        const n = b.layers.bass.length;
        const at = Math.round(from * 0.66 * SR);
        for (let i = 0; i < drums.length; i++) {
          const k = (((i - at) % n) + n) % n;
          worst = Math.max(worst, Math.abs(drums[i] + b.layers.bass[k] + b.layers.keys[k] + b.layers.lead[k]));
        }
      }
    }
    expect(worst * 0.9).toBeLessThan(1);
    const t0 = performance.now();
    for (let i = 0; i < 8; i++) renderBar({ chord: 'G', from: i % 4, beats: 4, beat: 0.9, sr: SR, a4: 440, mode: 'phones', feel: 'folk' });
    // about 15 ms each here; a strike leaves 120 ms
    expect((performance.now() - t0) / 8).toBeLessThan(100);
  });

  it('leave every other band as it was', () => {
    const o = { chords: [{ u: 0, id: 'G' }, { u: 8, id: 'C' }], clicks: [0, 2, 4, 6, 8, 10, 12, 14].map((u, k) => ({ u, accent: k % 4 === 0 })), units: 16, unit: 0.3, sr: SR, a4: 440, mode: 'phones' as const, feel: 'folk' };
    const whole = renderBand(o);
    for (const l of LAYERS) expect(whole.layers[l].length).toBe(whole.layers.drums.length);
    expect(whole.events.filter((e) => e.layer === 'bass').map((e) => +(e.t / 0.3).toFixed(2))).toEqual([0, 4, 7, 8, 12]);
  });
});

describe('what goes out of the speakers', () => {
  it('after every strike beat the band is on the struck chord, sample for sample, until the next strum is heard', () => {
    let strikes = 0;
    for (const mode of ['phones', 'speakers'] as BandMode[]) {
      const pick = seeded(11);
      // now the ringed piece, now another
      const g = new Groove(opts({ bpm: 96, barsPerWave: 10 }));
      g.start(1);
      const drums = renderBand({ chords: [], clicks: [0, 2, 4, 6].map((u, k) => ({ u, accent: !k })), units: 8, unit: g.beat / 2, sr: SR, a4: 440, mode, loop: true, only: ['drums'] });
      const echo = new BandEcho(drums, { drums: 0, bass: 1, keys: 1, lead: 1 }, 1, SR);
      const bars = new Map<string, ReturnType<typeof renderBar>>();
      for (let k = 0; k < 60 && g.state === 'playing'; k += 2) {
        const now = 1 + k * g.beat + 0.2;
        g.update(now);
        const d = g.drifting();
        const p = pick() < 0.5 ? g.next(now) : d[Math.floor(pick() * d.length)];
        if (!p || !g.chord(p.chord, now - 0.2, now)) continue;
        strikes++;
        const to = g.led[g.led.length - 1];
        const from = to.beat % 4;
        const key = `${p.chord}:${from}`;
        if (!bars.has(key)) bars.set(key, renderBar({ chord: p.chord, from, beats: 4, beat: g.beat, sr: SR, a4: 440, mode, feel: 'folk' }));
        const bar = bars.get(key)!;
        echo.turn((to.at - 1) * SR, bar, (Math.min(now + 0.12, to.at + 0.025) - 1) * SR, {}, 0);
        // from the strike to the next strum's report: one beat at least
        const i0 = Math.ceil((to.at + 0.026) * SR);
        const n = Math.floor(1.1 * g.beat * SR);
        const out = new Float32Array(n);
        echo.add(i0, n, out);
        const at0 = SR + Math.round((to.at - 1) * SR);
        const len = bar.layers.bass.length;
        let off = 0;
        for (let i = 0; i < n; i++) {
          const j = (i0 + i - at0) % len;
          off = Math.max(off, Math.abs(out[i] - bar.layers.bass[j] - bar.layers.keys[j] - bar.layers.lead[j]));
        }
        expect(off, `${mode}: ${p.chord} on beat ${to.beat}`).toBeLessThan(1e-5);
      }
    }
    expect(strikes).toBeGreaterThan(30);
  });

  it('a turn moves along when the listener finds the band arriving later, and lands louder for a moment', () => {
    const drums = renderBand({ chords: [], clicks: [{ u: 0, accent: true }, { u: 2, accent: false }], units: 4, unit: 0.3, sr: SR, a4: 440, mode: 'speakers', loop: true, only: ['drums'] });
    const bar = renderBar({ chord: 'G', from: 0, beats: 2, beat: 0.6, sr: SR, a4: 440, mode: 'speakers' });
    const e = new BandEcho(drums, { drums: 0, bass: 0, keys: 0, lead: 0 }, 1, SR);
    e.turn(SR, bar, SR, { bass: 0.9 }, 0.5 * SR);
    const at = 2 * SR + Math.round((bar.events[0].t + 0.02) * SR);
    const a = new Float32Array(400);
    expect(e.add(at, 400, a)).toBe(true);
    e.start += 700;
    const b = new Float32Array(400);
    e.add(at + 700, 400, b);
    expect([...a]).toEqual([...b]);
    // struck again on the same beat: of the turn before nothing is left, also where the beat is no whole sample
    const twice = new BandEcho(drums, { drums: 0, bass: 1, keys: 1, lead: 1 }, 1, SR);
    const once = new BandEcho(drums, { drums: 0, bass: 1, keys: 1, lead: 1 }, 1, SR);
    const loud = { ...bar, layers: { ...bar.layers, bass: new Float32Array(bar.layers.bass.length).fill(0.5) } };
    twice.turn(SR + 0.4, loud, SR + 0.4, {}, 0);
    for (const x of [twice, once]) x.turn(SR + 0.4, bar, 1.025 * SR, {}, 0);
    const [p, q] = [twice, once].map((x) => {
      const o = new Float32Array(400);
      x.add(2 * SR, 400, o);
      return o;
    });
    expect([...p]).toEqual([...q]);
    // the landing is over: with every layer at nothing the band is silent
    const c = new Float32Array(400);
    e.add(at + 700 + Math.round(1.2 * SR), 400, c);
    expect(c.every((v) => v === 0)).toBe(true);
    // the first note of the turn is one of the band's for a listener that knows nothing of the speakers yet
    expect(e.begins(at - 0.05 * SR + 700, at + 700)).toBe(true);
    // a round later that note is silent, and a strum of the player's there is not taken for it
    const round = bar.layers.bass.length;
    expect(e.begins(at - 0.05 * SR + 700 + round, at + 700 + round)).toBe(false);
    e.setGain('bass', 1, 1, 4 * SR, 0.1 * SR);
    expect(e.begins(at - 0.05 * SR + 700 + 2 * round, at + 700 + 2 * round)).toBe(true);
    e.setGain('bass', 0, 1, 4.2 * SR, 0.1 * SR);
    expect(e.begins(at - 0.05 * SR + 700 + 3 * round, at + 700 + 3 * round)).toBe(false);
  });
});

// ───────────────────────── the engine's own nodes, rendered: a stand-in for the browser's audio that makes sound

/** A gain's value over time, as the browser works it out from what was scheduled. */
class Param {
  private events: { t: number; v: number; ramp: boolean }[] = [];
  constructor(private readonly ctx: Stage, private base: number) {}
  get value(): number {
    return this.at(this.ctx.currentTime);
  }
  set value(v: number) {
    this.setValueAtTime(v, this.ctx.currentTime);
  }
  private put(t: number, v: number, ramp: boolean): void {
    const k = this.events.findIndex((e) => e.t > t);
    this.events.splice(k < 0 ? this.events.length : k, 0, { t, v, ramp });
  }
  setValueAtTime(v: number, t: number): void {
    this.put(t, v, false);
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.put(t, v, true);
  }
  cancelScheduledValues(t: number): void {
    this.events = this.events.filter((e) => e.t < t);
  }
  at(t: number): number {
    let v = this.base;
    let from = 0;
    for (const e of this.events) {
      if (e.t > t) return e.ramp ? v + ((e.v - v) * (t - from)) / (e.t - from) : v;
      v = e.v;
      from = e.t;
    }
    return v;
  }
}
class Knot {
  to: Knot[] = [];
  connect(n: Knot): Knot {
    this.to.push(n);
    return n;
  }
  /** what a sample that enters here at t is worth at the loudspeaker */
  through(t: number): number {
    return this.to.reduce((a, n) => a + n.through(t), 0);
  }
}
class Out extends Knot {
  through(): number {
    return 1;
  }
}
class Vol extends Knot {
  gain: Param;
  constructor(ctx: Stage) {
    super();
    this.gain = new Param(ctx, 1);
  }
  through(t: number): number {
    const g = this.gain.at(t);
    return g ? g * super.through(t) : 0;
  }
}
class Source extends Knot {
  buffer: { data: Float32Array } | null = null;
  loop = false;
  onended: (() => void) | null = null;
  from = Infinity;
  into = 0;
  until = Infinity;
  start(t: number, into = 0): void {
    this.from = t;
    this.into = into;
  }
  stop(t: number): void {
    this.until = t;
  }
}
class Stage {
  state = 'running';
  sampleRate = SR;
  currentTime = 0;
  destination = new Out();
  heard: number[] = [];
  private sources: Source[] = [];
  vols: Vol[] = [];
  createGain(): Vol {
    const v = new Vol(this);
    this.vols.push(v);
    return v;
  }
  createBufferSource(): Source {
    const s = new Source();
    this.sources.push(s);
    return s;
  }
  createBuffer(_: number, n: number): { data: Float32Array; getChannelData: () => Float32Array } {
    const data = new Float32Array(n);
    return { data, getChannelData: () => data };
  }
  /** plays on to a moment */
  playTo(t: number): void {
    for (let i = this.heard.length; i < Math.round(t * SR); i++) {
      const now = i / SR;
      let v = 0;
      for (const s of this.sources) {
        if (now < s.from - 1e-9 || now >= s.until || !s.buffer) continue;
        const k = Math.round((now - s.from + s.into) * SR);
        const x = s.loop ? s.buffer.data[k % s.buffer.data.length] : (s.buffer.data[k] ?? 0);
        if (x) v += x * s.through(now);
      }
      this.heard.push(v);
    }
    this.currentTime = t;
  }
}
/** An engine on this stage, its listener's clock the same as the stage's. */
function onStage(mic = false): { e: AudioEngine; stage: Stage; bands: BandEcho[] } {
  const e = new AudioEngine();
  const stage = new Stage();
  const listener = { sr: SR, time: 0, bands: [] as BandEcho[], coupling: null };
  Object.assign(e, { ctx: stage, micOn: mic, listener, offset: 0 });
  return { e, stage, bands: listener.bands };
}
const drumsOf = (mode: BandMode, beat: number, silent = false): ReturnType<typeof renderBand> => {
  const d = renderBand({ chords: [], clicks: [0, 2, 4, 6].map((u, k) => ({ u, accent: !k })), units: 8, unit: beat / 2, sr: SR, a4: 440, mode, loop: true, only: ['drums'] });
  if (silent) d.layers.drums.fill(0);
  return d;
};
const mixOf = (b: ReturnType<typeof renderBar>, i: number): number => PITCHED.reduce((a, l) => a + b.layers[l][((i % b.layers[l].length) + b.layers[l].length) % b.layers[l].length], 0);

describe('what the engine sends to the speakers', () => {
  const made = new Map<string, ReturnType<typeof renderBar>>();
  const bar = (chord: string, from: number, mode: BandMode = 'phones'): ReturnType<typeof renderBar> => {
    const key = `${chord}:${from}:${mode}`;
    if (!made.has(key)) made.set(key, renderBar({ chord, from, beats: 4, beat: 0.5, sr: SR, a4: 440, mode, feel: 'folk' }));
    return made.get(key)!;
  };
  const ALL = { drums: 1, bass: 1, keys: 1, lead: 1 };

  it('the bar of the struck chord from the beat of the strike on, the old chord gone, and no click between', () => {
    const { e, stage } = onStage();
    const h = e.playBand(1, drumsOf('phones', 0.5, true), ALL, { loop: true, volume: 1 });
    const turns: [string, number][] = [['G', 2], ['C', 7], ['D', 9], ['G', 14]];
    let inside = 0;
    for (const [c, beat] of turns) {
      stage.playTo(1 + beat * 0.5 - 0.3);
      h.turn(1 + beat * 0.5, bar(c, beat % 4), { hush: true });
      const b = bar(c, beat % 4);
      for (let i = 0; i < b.layers.bass.length; i++) inside = Math.max(inside, Math.abs(mixOf(b, i) - mixOf(b, i - 1)));
    }
    stage.playTo(10);
    turns.forEach(([c, beat], k) => {
      const at = Math.round((1 + beat * 0.5) * SR);
      // to the report of the next strum, 0.3 s before its beat
      const end = k + 1 < turns.length ? Math.round((1 + turns[k + 1][1] * 0.5 - 0.3) * SR) : 10 * SR;
      let off = 0;
      for (let i = at + Math.ceil(0.026 * SR); i < end; i++) off = Math.max(off, Math.abs(stage.heard[i] - mixOf(bar(c, beat % 4), i - at)));
      expect(off, `${c} on beat ${beat}`).toBeLessThan(1e-5);
      // before the beat the old chord dies away under the player's strum: no louder than a third, and no hole
      if (!k) return;
      const [c0, beat0] = turns[k - 1];
      const at0 = Math.round((1 + beat0 * 0.5) * SR);
      for (let i = at - Math.floor(0.17 * SR); i < at; i++) expect(Math.abs(stage.heard[i])).toBeLessThanOrEqual(0.351 * Math.abs(mixOf(bar(c0, beat0 % 4), i - at0)) + 1e-9);
      const rms = (from: number, n: number): number => Math.sqrt(stage.heard.slice(from, from + n).reduce((a, v) => a + v * v, 0) / n);
      expect(rms(at - Math.floor(0.17 * SR), Math.floor(0.05 * SR)), `${c} on beat ${beat}`).toBeGreaterThan(1e-3);
    });
    let step = 0;
    for (let i = 1; i < stage.heard.length; i++) step = Math.max(step, Math.abs(stage.heard[i] - stage.heard[i - 1]));
    expect(step).toBeLessThanOrEqual(1.2 * inside);
  });

  it('through speakers the old chord is gone well before the beat: nothing of it lies under the next strum', () => {
    const { e, stage } = onStage();
    const h = e.playBand(1, drumsOf('speakers', 0.5, true), ALL, { loop: true, volume: 1 });
    stage.playTo(1.2);
    h.turn(1.5, bar('G', 1, 'speakers'), { hush: true });
    stage.playTo(3.2);
    h.turn(3.5, bar('C', 1, 'speakers'), { hush: true });
    stage.playTo(4);
    expect(Math.max(...stage.heard.slice(Math.round(3.33 * SR), Math.round(3.5 * SR)).map(Math.abs))).toBeLessThan(1e-6);
  });

  it('a bar is shut until its moment: a browser that begins the sound a sample early makes no click of it', () => {
    const { e, stage } = onStage();
    const h = e.playBand(1, drumsOf('phones', 0.5, true), ALL, { loop: true, volume: 1 });
    stage.playTo(1.2);
    h.setGain('bass', 0);
    const before = stage.vols.length;
    h.turn(1.5, bar('D', 1), { hush: true, stab: { bass: 0.9 }, stabFor: 1 });
    const gates = stage.vols.slice(before);
    // one for each layer, and one for the landing of the bass
    expect(gates.length).toBe(PITCHED.length + 1);
    for (const g of gates) for (const t of [1.2, 1.4, 1.5 - 1 / SR]) expect(g.gain.at(t)).toBe(0);
  });

  it('lands on the chord with bass and organ also when the chain has not brought them in, for two beats', () => {
    const { e, stage } = onStage();
    const h = e.playBand(1, drumsOf('phones', 0.5, true), { drums: 1 }, { loop: true, volume: 1 });
    stage.playTo(1.7);
    const b = bar('G', 2);
    h.turn(2, b, { stab: { bass: 0.9, keys: 0.8 }, stabFor: 1 });
    stage.playTo(5);
    const want = (i: number): number => 0.9 * b.layers.bass[i] + 0.8 * b.layers.keys[i];
    for (let i = Math.ceil(0.01 * SR); i < 0.79 * SR; i += 7) expect(Math.abs(stage.heard[2 * SR + i] - want(i))).toBeLessThan(1e-5);
    expect(Math.max(...stage.heard.slice(3.01 * SR).map(Math.abs))).toBeLessThan(1e-6);
  });

  it('of two turns on one beat the later is heard; one whose moment has passed comes in where the bar would be by now', () => {
    const { e, stage } = onStage();
    const h = e.playBand(1, drumsOf('phones', 0.5, true), ALL, { loop: true, volume: 1 });
    stage.playTo(1.5);
    h.turn(2, bar('G', 2), {});
    stage.playTo(1.6);
    h.turn(2, bar('C', 2), {});
    stage.playTo(3);
    for (let i = Math.ceil(0.01 * SR); i < SR; i += 5) expect(Math.abs(stage.heard[2 * SR + i] - mixOf(bar('C', 2), i))).toBeLessThan(1e-5);
    // struck on the second beat of the bar that is past: the pause is over, the band goes on in its place
    h.turn(2.5, bar('D', 3), {});
    stage.playTo(4);
    for (let i = Math.ceil(0.03 * SR); i < 0.9 * SR; i += 5) expect(Math.abs(stage.heard[3 * SR + i] - mixOf(bar('D', 3), i + 0.5 * SR))).toBeLessThan(1e-5);
  });

  it('is what the listener is told, with the microphone on and the band in the room; under headphones it is told nothing', () => {
    const { e, stage, bands } = onStage(true);
    const parts = drumsOf('speakers', 0.5);
    const h = e.playBand(1, parts, { drums: 1, bass: 1, keys: 0, lead: 0 }, { loop: true, volume: 0.7 });
    expect(bands.length).toBe(1);
    const late = bands[0].start - SR;
    for (const [c, beat] of [['G', 2], ['C', 5], ['D', 8]] as const) {
      stage.playTo(1 + beat * 0.5 - 0.3);
      h.turn(1 + beat * 0.5, bar(c, beat % 4, 'speakers'), { hush: true, stab: { bass: 0.9, keys: 0.8 }, stabFor: 1 });
      stage.playTo(1 + beat * 0.5 + 0.7);
      const i0 = Math.round((1 + beat * 0.5 + 0.03) * SR);
      const n = Math.round(0.6 * SR);
      const told = new Float32Array(n);
      expect(bands[0].add(i0 + late, n, told)).toBe(true);
      let off = 0;
      for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(told[i] - stage.heard[i0 + i]));
      expect(off, `${c} on beat ${beat}`).toBeLessThan(1e-3);
    }
    const quiet = onStage(true);
    quiet.e.playBand(1, drumsOf('phones', 0.5), ALL, { loop: true });
    expect(quiet.bands.length).toBe(0);
  });
});
