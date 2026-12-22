import { beforeEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { DAY_MS, dayOf } from '../src/core/days';
import { setLang } from '../src/core/i18n';
import { store } from '../src/core/store';
import { noteNight } from '../src/game/night';
import { noteEncore, noteFocus, noteWarmed, otherEncore, pickEncore, pickFocus, pickWarm, SHELF, type EncoreCan, type FocusKind } from '../src/game/turns';
import { findSong, SONGS } from '../src/music/content';
import { pairKey, songProfile } from '../src/music/difficulty';
import { clickedLine, playedLine } from '../src/music/lines';
import { songMaterial } from '../src/music/material';
import { repertoire, reviewed, shelve } from '../src/music/review';
import { strumKey, strumPatternOf } from '../src/music/strums';
import { arcOf, chooseWeek, partsInTime, partsOfMaterial } from '../src/music/week';
import { stepPicture } from '../src/screens/home';
import { groovePlan } from '../src/screens/nightrun';
import { encoreInstead, fullPlan, noteTurn, plan, shortPlan, weekPlan } from '../src/screens/session';

type Log = Record<string, number>;
const can = (parts: number[] = [], shelf: number[] = [], whole = false): EncoreCan => ({ spots: 2, parts, shelf, whole });
/** Random-looking numbers, the same every time. */
const random = (): (() => number) => {
  let s = 7;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
};

describe('the encore takes turns', () => {
  /** the encores of some days, each noted as it was offered */
  const days = (n: number, of: (d: number) => EncoreCan): string => {
    const p: Log = {};
    return Array.from({ length: n }, (_, d) => {
      const t = pickEncore(p, 100 + d, of(d));
      noteEncore(p, 100 + d, t);
      return t.id + t.at;
    }).join(' ');
  };

  it('begins with the night, then Freestyle, on its second spot from the third time on', () => {
    expect(days(8, () => can())).toBe('night0 free0 night0 free0 night0 free1 night0 free0');
  });

  it('brings Dares on the first day a part sits in time, on the last such part, then all three in turn', () => {
    expect(days(8, (d) => (d < 2 ? can() : can([0, 2])))).toBe('night0 free0 dares2 night0 free0 dares2 night0 free1');
  });

  it('takes a song of the shelf for Dares when no part sits in time, another one each time', () => {
    expect(days(9, () => can([], [2, 1]))).toBe(`night0 free0 dares${SHELF + 2} night0 free0 dares${SHELF + 1} night0 free1 dares${SHELF + 2}`);
  });

  it('plays no Dares on the song whose whole run is tonight: on the shelf instead, or not at all', () => {
    const p: Log = { 'encore:98': 1, 'encore:99': 2 };
    expect(pickEncore(p, 100, can([0]))).toEqual({ id: 'dares', at: 0 });
    expect(pickEncore(p, 100, can([0], [3], true))).toEqual({ id: 'dares', at: SHELF + 3 });
    expect(pickEncore(p, 100, can([0], [], true)).id).toBe('night');
  });

  it('is never the same twice running, with days off, swaps, extra nights and parts that come and go', () => {
    const p: Log = {};
    const rnd = random();
    let last = '';
    let d = 1;
    for (let i = 0; i < 6000; i++) {
      d += rnd() < 0.7 ? 1 : 1 + Math.floor(rnd() * 20);
      const c = can(rnd() < 0.5 ? [] : [0], rnd() < 0.5 ? [] : [0, 1], rnd() < 0.2);
      let t = pickEncore(p, d, c);
      if (t.id === last) throw new Error(`${last} again on day ${d}`);
      if (rnd() < 0.3) t = otherEncore(p, d, c)!;
      noteEncore(p, d, t);
      last = t.id;
      if (rnd() < 0.3) noteNight(p, d, { score: 1, level: 0, held: false });
    }
    // the log goes back a month
    expect(Object.keys(p).filter((k) => k.startsWith('encore:')).length).toBeLessThanOrEqual(30);
  });

  it('stays the same all day once it is settled, whatever comes into time', () => {
    const p: Log = { 'encore:99': 1 };
    const t = pickEncore(p, 100, can());
    expect(t.id).toBe('free');
    noteEncore(p, 100, t);
    expect(pickEncore(p, 100, can([0], [0]))).toEqual(t);
    // Dares settled on a part stays on it when the last line of the song came into time in between
    expect(pickEncore({ 'encore:100': 3 }, 100, can([0, 1], [], true))).toEqual({ id: 'dares', at: 0 });
  });

  it('does not take over the part of another song; without one in time it is another game', () => {
    const p: Log = { 'encore:100': 23 };
    expect(pickEncore(p, 100, can([0]))).toEqual({ id: 'dares', at: 0 });
    expect(pickEncore(p, 100, can()).id).toBe('night');
  });

  it('can be swapped: round the games that are open, and it stays swapped', () => {
    const p: Log = { 'encore:99': 1 };
    const ids = [0, 1, 2, 3].map(() => {
      const t = otherEncore(p, 100, can([0]))!;
      noteEncore(p, 100, t);
      return t.id;
    });
    expect(ids).toEqual(['dares', 'night', 'free', 'dares']);
  });

  it('reads an old save: a night played yesterday counts, and unknown numbers are passed over', () => {
    const p: Log = {};
    noteNight(p, 99, { score: 10, level: 1, held: false });
    expect(pickEncore(p, 100, can()).id).toBe('free');
    expect(pickEncore({ 'encore:100': 9, 'encore:99': 0, 'encore:98': 1 }, 100, can()).id).toBe('free');
  });
});

describe('the focus takes turns', () => {
  const days = (useful: FocusKind[], n: number): string => {
    const p: Log = {};
    return Array.from({ length: n }, (_, d) => {
      const k = pickFocus(p, 10 + d, useful);
      noteFocus(p, 10 + d, k);
      return k;
    }).join(' ');
  };

  it('has no kind three days running while another useful one waits', () => {
    expect(days(['change', 'ear'], 6)).toBe('change change ear change change ear');
    expect(days(['grow', 'change', 'ear'], 8)).toBe('grow change grow ear grow change grow ear');
    expect(days(['strum', 'change', 'ear'], 6)).toBe('strum strum change strum strum ear');
    expect(days(['ear'], 4)).toBe('ear ear ear ear');
  });

  it('stays the same all day', () => {
    const p: Log = { 'focus:9': 4, 'focus:8': 4, 'focus:10': 4 };
    expect(pickFocus(p, 10, ['change', 'ear'])).toBe('change');
    delete p['focus:10'];
    expect(pickFocus(p, 10, ['change', 'ear'])).toBe('ear');
  });
});

describe('the warm-up takes turns', () => {
  const songs = (...ids: string[]): { id: string; last: number }[] => ids.map((id) => ({ id, last: 0 }));
  const days = (own: string[], book: string[], n: number): string => {
    const p: Log = {};
    return Array.from({ length: n }, (_, d) => {
      const now = 5 * 3600000 + (100 + d) * DAY_MS;
      const s = pickWarm(p, dayOf(now), songs(...own), songs(...book), songs('week')[0]);
      noteWarmed(p, s.id, now);
      // an hour later it is the same one
      expect(pickWarm(p, dayOf(now), songs(...own), songs(...book), songs('week')[0]).id).toBe(s.id);
      return s.id;
    }).join(' ');
  };

  it('goes round the songs the player can play, and takes the book in between while they are few', () => {
    expect(days(['a', 'b', 'c'], [], 6)).toBe('a b c a b c');
    expect(days(['a', 'b'], ['x', 'y'], 6)).toBe('a b x a b y');
    expect(days(['a'], ['x', 'y', 'z'], 6)).toBe('a x y a z x');
    expect(days([], ['x', 'y'], 4)).toBe('x y x y');
  });

  it('repeats a song only when there is no other', () => {
    expect(days(['a'], [], 4)).toBe('a week a week');
    expect(days([], ['x'], 4)).toBe('x week x week');
    expect(days([], [], 3)).toBe('week week week');
  });
});

describe('the plan of the day', () => {
  const now = new Date(2026, 9, 5, 18).getTime();
  const day = dayOf(now);
  const id = 'amazing-grace-chords';
  const OPEN = ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm'];
  const ring = (chords: string[], t = now - DAY_MS): void => chords.forEach((c) => store.skills.record('chord:' + c, 20, t));
  const kinds = (at = now): (string | undefined)[] => weekPlan(at).map((s) => s.variant);
  const linesOf = (song: string, part: number): number[] => partsOfMaterial(songMaterial(findSong(song)))[part].lines;
  const inTime = (song: string, part: number, t = now): void => linesOf(song, part).forEach((k) => clickedLine(songMaterial(findSong(song)), k, true, 100, t));
  /** songs of the open chords, none of them this week's */
  const others = SONGS.filter((s) => !s.exercise && s.id !== id && songMaterial(s).lines.length >= 4 && s.bars.every((b) => b.notes.every((x) => x.strum))).slice(0, 4).map((s) => s.id);
  const shelved = (song: string, t: number): void => {
    shelve('guitar', song, t);
    store.reviews['guitar:' + song].due = t + 300 * DAY_MS;
  };

  beforeEach(() => {
    setLang('en');
    Object.assign(store, { reviews: {}, progress: {}, weeks: {}, current: {}, planOff: {}, lines: {}, favs: [], barre: null });
    store.skills.data = {};
    store.settings.instrument = 'guitar';
    chooseWeek('guitar', id, now);
  });

  it('writes nothing while it is only looked at', () => {
    ring(OPEN);
    const before = JSON.stringify(store.progress);
    plan(now);
    fullPlan(now);
    encoreInstead(arcOf('guitar', id, now)!, now);
    expect(JSON.stringify(store.progress)).toBe(before);
  });

  it('on a first day warms up on the song itself, shows up to two new chords, and ends on the night', () => {
    const steps = plan(now);
    expect(steps.map((s) => s.kind)).toEqual(['warm', 'focus', 'new', 'encore']);
    expect(steps.map((s) => s.variant)).toEqual(['groove', 'chord', undefined, 'night']);
    expect(steps[1].params).toHaveLength(2);
    expect(steps[1].title).toMatch(/^New chords: \S+ and \S+$/);
    ring(songProfile(findSong(id)).chords);
    expect(plan(now)[3].detail).toBe('You lead the band through Amazing Grace, chord by chord');
  });

  it('says the same of the night as the night itself: led through the song only where its pieces wear the chords of the song', () => {
    let song = 0;
    let none = 0;
    for (const rings of [[], ['G'], OPEN])
      for (const s of SONGS.filter((x) => songProfile(x).kind === 'strummed').slice(0, 15)) {
        store.skills.data = {};
        ring(rings);
        chooseWeek('guitar', s.id, now);
        store.progress = { [`encore:${day}`]: 1 };
        const night = groovePlan(true, now) as { chords: string[]; ofSong?: boolean };
        const own = night.ofSong ?? night.chords.every((c) => s.bars.some((b) => b.notes.some((n) => n.strum === c)));
        expect(weekPlan(now).at(-1)!.detail, `${s.id}, ${rings.length} chords ring`).toMatch(own ? /^You lead the band through / : /^Two chords, back and forth/);
        if (own) song++;
        else none++;
      }
    expect(song * none).toBeGreaterThan(0);
  });

  it('shows a chord never tried also after two days of new chords; one that was tried gives way on the third', () => {
    store.progress[`focus:${day - 1}`] = 1;
    store.progress[`focus:${day - 2}`] = 1;
    expect(kinds()[1]).toBe('chord');
    for (const c of songProfile(findSong(id)).chords) store.skills.record('chord:' + c, 20, now - DAY_MS, 4);
    expect(weekPlan(now)[1].variant).not.toBe('chord');
    delete store.progress[`focus:${day - 1}`];
    expect(weekPlan(now)[1].variant).toBe('chord');
    expect(weekPlan(now)[1].params).toHaveLength(1);
  });

  it('does not call a chord new that went clean in this very song, though it was never plucked string by string', () => {
    const chords = songProfile(findSong(id)).chords;
    const m = songMaterial(findSong(id));
    inTime(id, 0, now - DAY_MS);
    for (const b of new Set(linesOf(id, 0).flatMap((k) => m.lines[k].bars))) store.skills.record(m.skill(b), 100, now - DAY_MS);
    const met = new Set(linesOf(id, 0).flatMap((k) => m.lines[k].steps.map((s) => s.chord!)));
    // the others are new, these are not
    expect(weekPlan(now)[1].params).toEqual(chords.filter((c) => !met.has(c)).slice(0, 2));
    ring(chords.filter((c) => !met.has(c)));
    // then its changes are what is left to work on, and the five minutes begin with music
    expect(weekPlan(now)[1].variant).toBe('change');
    expect(shortPlan()[0].kind).toBe('warm');
    // the chord check has the last word: where it said that the chord does not ring, it is worked on
    store.skills.record('chord:' + chords[0], Infinity, now - DAY_MS, 3);
    expect(weekPlan(now)[1].params).toEqual([chords[0]]);
  });

  it('begins the five minutes with a chord never tried, tuned first, and otherwise with the warm-up', () => {
    const chords = songProfile(findSong(id)).chords;
    const five = shortPlan();
    expect(five.map((s) => s.kind)).toEqual(['focus', 'new']);
    expect(five[0].params).toEqual([chords[0]]);
    expect(five.reduce((n, s) => n + s.minutes, 0)).toBeLessThanOrEqual(6);
    ring(chords);
    expect(shortPlan().map((s) => s.kind)).toEqual(['warm', 'new']);
    // a player who has left everything else out has the encore once
    store.planOff = { guitar: ['warm', 'focus', 'new'] };
    expect(shortPlan()).toHaveLength(1);
  });

  it('drops a pattern of downstrokes once lines are in time, and takes the slowest change of the song', () => {
    ring(OPEN);
    /** a song with a pattern of the trainer, its chords all ringing, two changes or more in its first half */
    const strummed = (ups: boolean): string => {
      const s = SONGS.find((x) => !x.exercise && strumPatternOf(x) && x.bars.some((b) => b.notes.some((n) => n.up)) === ups && songMaterial(x).lines.length > 3 && new Set(linesOf(x.id, 0).flatMap((k) => songMaterial(x).lines[k].steps.map((st) => st.chord))).size > 2)!;
      ring(songProfile(s).chords);
      return s.id;
    };
    const down = strummed(false);
    chooseWeek('guitar', down, now);
    expect(kinds()[1]).toBe('strum');
    inTime(down, 0);
    const f = weekPlan(now)[1];
    expect(f.variant).toBe('change');
    // that one runs: the next slowest of the song, then the ear, and the drill again when the ear has had its days
    store.skills.record(pairKey(f.params[0], f.params[1], false), 35, now);
    expect(weekPlan(now)[1].params).not.toEqual(f.params);
    // a pattern with upstrokes is worked on however far the song has come, until it is there
    const up = strummed(true);
    chooseWeek('guitar', up, now);
    inTime(up, 0);
    const pattern = weekPlan(now)[1];
    expect(pattern.variant).toBe('strum');
    store.skills.record(strumKey(pattern.params[0]), 100, now);
    expect(weekPlan(now)[1].variant).not.toBe('strum');
  });

  it('offers Dares on the part that came into time last, on the shelf without one, and not on the night of the whole song', () => {
    ring(OPEN);
    store.progress[`encore:${day - 1}`] = 2;
    store.progress[`encore:${day - 2}`] = 1;
    expect(kinds()[3]).toBe('night');
    inTime(id, 0, now - DAY_MS);
    expect(partsInTime(arcOf('guitar', id, now)!)).toEqual([0]);
    expect(weekPlan(now)[3].params).toEqual([id, '0']);
    inTime(id, 1, now - DAY_MS);
    // every part is in time: tonight is the whole song
    expect(arcOf('guitar', id, now)!.next.kind).toBe('whole');
    expect(kinds()[3]).toBe('night');
    shelved(others[0], now - 9 * DAY_MS);
    shelved(others[1], now - 5 * DAY_MS);
    const e = weekPlan(now)[3];
    expect(e.variant).toBe('dares');
    expect(e.params).toEqual([repertoire('guitar', now).map((r) => r.id).filter((x) => x !== weekPlan(now)[0].params[1]).pop()]);
    // settled, it is the same after the warm-up has moved on the shelf
    noteTurn(e, now);
    noteTurn(weekPlan(now)[0], now);
    expect(weekPlan(now)[3].params).toEqual(e.params);
  });

  it('plays no Dares on a song the evening before its visit while the shelf has another', () => {
    ring(OPEN);
    others.slice(0, 3).forEach((s, i) => shelved(s, now - (9 - i) * DAY_MS));
    store.progress[`encore:${day - 1}`] = 2;
    store.progress[`encore:${day - 2}`] = 1;
    // the newest would be next, and it is not tonight's warm-up
    noteWarmed(store.progress, others[0], now - 3600000);
    expect(weekPlan(now)[3].params).toEqual([others[2]]);
    store.reviews['guitar:' + others[2]].due = now + DAY_MS;
    expect(weekPlan(now)[3].params).toEqual([others[1]]);
    // when every one of them is close, one of them all the same
    store.reviews['guitar:' + others[1]].due = now + DAY_MS;
    expect(weekPlan(now)[3].params).toEqual([others[2]]);
  });

  it('leaves the encore out, and notes nothing, when the player has left it out', () => {
    store.planOff = { guitar: ['encore'] };
    const steps = plan(now);
    expect(steps.map((s) => s.kind)).toEqual(['warm', 'focus', 'new']);
    steps.forEach((s) => noteTurn(s, now));
    expect(Object.keys(store.progress).some((k) => k.startsWith('encore:'))).toBe(false);
  });

  it('warms up on another song every evening, the same one all day', () => {
    ring(OPEN);
    for (const n of [0, 1, 2, 3, 4]) {
      store.reviews = {};
      store.progress = {};
      others.slice(0, n).forEach((s, i) => shelved(s, now - (20 - i) * DAY_MS));
      let last = '';
      const seen: string[] = [];
      for (let d = 0; d < 8; d++) {
        const t = now + d * DAY_MS;
        const w = weekPlan(t)[0];
        noteTurn(w, t);
        const again = weekPlan(t + 3600000)[0];
        expect([again.params, again.title]).toEqual([w.params, w.title]);
        expect(w.params[1], `shelf of ${n}, day ${d}`).not.toBe(last);
        last = w.params[1];
        seen.push(last);
        // a song from the book is four bars, said so
        if (w.variant === 'book') expect(w.title).toMatch(/four bars of/);
      }
      // what the player can play comes round, however short the shelf
      for (const s of others.slice(0, n)) expect(seen).toContain(s);
    }
  });

  it('visits a song that is due first, a slipped one before the others, and never the one of the evening before', () => {
    ring(OPEN);
    others.slice(0, 3).forEach((s, i) => shelved(s, now - (20 - i) * DAY_MS));
    store.reviews['guitar:' + others[0]].due = now - 3 * DAY_MS;
    Object.assign(store.reviews['guitar:' + others[1]], { due: now, relearn: true });
    let w = weekPlan(now)[0];
    expect(w.params).toEqual(['visit', others[1], '0']);
    noteTurn(w, now);
    reviewed('guitar', others[1], false, now);
    // the visit stays in the plan while the session is under way
    store.progress['session:guitar:day'] = day;
    store.progress['session:guitar:step'] = 2;
    expect(weekPlan(now)[0].params).toEqual(['visit', others[1], '0']);
    // slipped again: due tomorrow, but the other one that is due goes first
    w = weekPlan(now + DAY_MS)[0];
    expect(w.params).toEqual(['visit', others[0], '0']);
    noteTurn(w, now + DAY_MS);
    reviewed('guitar', others[0], true, now + DAY_MS);
    expect(weekPlan(now + 2 * DAY_MS)[0].params).toEqual(['visit', others[1], '0']);
  });

  it('keeps a visit out of the day it was made on, begun anew, and leaves a song alone the evening before its visit', () => {
    ring(OPEN);
    others.slice(0, 4).forEach((s, i) => shelved(s, now - (20 - i) * DAY_MS));
    const r = store.reviews['guitar:' + others[0]];
    r.due = now;
    noteTurn(weekPlan(now)[0], now);
    reviewed('guitar', others[0], true, now);
    expect(weekPlan(now)[0].params.slice(0, 2)).toEqual(['shelf', others[0]]);
    // others[1] has waited longest, but its visit is tomorrow
    store.reviews['guitar:' + others[1]].due = now + 2 * DAY_MS;
    expect(weekPlan(now + DAY_MS)[0].params[1]).toBe(others[2]);
  });

  it('is the whole song with the band once it is on the shelf; a game settled before stays', () => {
    ring(OPEN);
    shelved(id, now);
    const a = arcOf('guitar', id, now)!;
    expect(kinds().at(-1)).toBe('whole');
    expect(encoreInstead(a, now)).toBeNull();
    store.progress[`encore:${day}`] = 2;
    expect(kinds().at(-1)).toBe('free');
  });

  it('says what the band does: the full one, the drums, the click', () => {
    ring(OPEN);
    store.progress[`encore:${day}`] = 2;
    const band = store.settings.band;
    const said = (['phones', 'speakers', 'click'] as const).map((b) => {
      store.settings.band = b;
      return weekPlan(now).at(-1)!.detail;
    });
    store.settings.band = band;
    expect(said.map((x) => /over the (\w+)$/.exec(x)?.[1])).toEqual(['band', 'drums', 'click']);
    // and with the click alone there is no band to lead through the night
    store.progress[`encore:${day}`] = 1;
    store.settings.band = 'click';
    const night = weekPlan(now).at(-1)!.detail;
    store.settings.band = band;
    expect(night).toMatch(/click/);
    expect(night).not.toMatch(/band/);
  });

  it('borrows no four bars from the book that stay on one chord', () => {
    ring(OPEN);
    const seen = new Set<string>();
    for (let d = 0; d < 25; d++) {
      const w = weekPlan(now + d * DAY_MS)[0];
      noteTurn(w, now + d * DAY_MS);
      if (w.variant === 'book') seen.add(w.params[1]);
    }
    expect(seen.size).toBeGreaterThan(10);
    for (const s of seen) {
      const m = songMaterial(findSong(s));
      const bars = linesOf(s, 0).flatMap((k) => m.lines[k].bars).slice(0, 4);
      expect(new Set(m.lines.flatMap((l) => l.steps).filter((x) => bars.includes(x.bar)).map((x) => x.chord)).size, s).toBeGreaterThan(1);
    }
  });

  it('has a plan with a focus and an encore for every song of the book, in both languages, with a picture', () => {
    ring(OPEN);
    for (const s of SONGS) {
      chooseWeek('guitar', s.id, now);
      const m = songMaterial(s);
      m.lines.forEach((_, k) => playedLine(m, k, true, 60, now));
      setLang(s.id.length % 2 ? 'de' : 'en');
      const steps = weekPlan(now);
      expect(steps.map((x) => x.kind), s.id).toEqual(['warm', 'focus', 'new', 'encore']);
      for (const x of steps) {
        expect(x.title && x.detail && x.as, s.id).toBeTruthy();
        expect([x.title, x.detail, ...x.params].join(' '), s.id).not.toMatch(/undefined|NaN|null/);
      }
    }
    const all = ([['night', ['changes']], ['free', ['night']], ['dares', [id, '0']], ['ear', ['chords']], ['strum', ['folk', '0', 'G', 'C']], ['grow', [id, 'strum']], ['chord', ['G', 'C']], ['change', ['G', 'C']]] as [string, string[]][]).map(([variant, params]) => stepPicture({ kind: ['night', 'free', 'dares'].includes(variant) ? 'encore' : 'focus', variant, params } as never));
    expect(new Set(all).size).toBe(all.length);
  }, 20000);
});
