import { afterEach, describe, expect, it, vi } from 'vitest';

// the session's screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});
import { DAY_MS, dayOf, dayStart, weekOf } from '../src/core/days';
import { Skills } from '../src/core/skills';
import { store } from '../src/core/store';
import { barKey, findSong, songLines } from '../src/music/content';
import { finished } from '../src/music/difficulty';
import { setLang } from '../src/core/i18n';
import { markWhole, playedWhole } from '../src/music/lines';
import { dueReviews, REVIEW_DAYS, repertoire, reviewed, reviewKey, reviewLines, shelfCount, shelfSaid, shelve, visitWhole } from '../src/music/review';
import { plan } from '../src/screens/session';

/** Every bar of a song played clean at full speed, on the day given. */
function measure(id: string, at: number): void {
  const s = findSong(id);
  for (let i = 0; i < s.bars.length; i++) for (let k = 0; k < 3; k++) store.skills.record(barKey(s, i), 100, at + k * 1000);
}
/** And the whole song played from start to end: it goes on the shelf. */
function master(id: string, at: number): void {
  measure(id, at);
  shelve('guitar', id, at);
}

afterEach(() => {
  setLang('en');
  store.skills.data = {};
  store.reviews = {};
  store.lines = {};
  store.current = {};
  store.progress = {};
  store.settings.instrument = 'guitar';
});

describe('what a skill keeps of its days', () => {
  it('keeps the first try of the last day apart from the best, and the best of each day as its course', () => {
    const s = new Skills();
    const d0 = Date.UTC(2026, 10, 2, 12);
    s.record('bar:x:G', 70, d0);
    s.record('bar:x:G', 85, d0 + 600000);
    expect(s.get('bar:x:G')!.cold).toEqual([dayOf(d0), 70]);
    expect(s.get('bar:x:G')!.h).toEqual([[dayOf(d0), 85]]);
    s.record('bar:x:G', 60, d0 + 2 * DAY_MS);
    // the next day's first try is cold again; the best stays
    expect(s.get('bar:x:G')!.cold).toEqual([dayOf(d0) + 2, 60]);
    expect(s.get('bar:x:G')!.best).toBe(85);
    expect(s.get('bar:x:G')!.h!.map((x) => x[1])).toEqual([85, 60]);
  });

  it('for a time that should fall, takes the lowest of the day as the day', () => {
    const s = new Skills();
    const d0 = Date.UTC(2026, 10, 2, 12);
    s.record('chord:G', 9, d0);
    s.record('chord:G', 6, d0 + 1000);
    expect(s.get('chord:G')!.h).toEqual([[dayOf(d0), 6]]);
    expect(s.get('chord:G')!.cold![1]).toBe(9);
  });

  it('comes due again after gaps that grow with the days it was measured on', () => {
    const s = new Skills();
    const d0 = Date.UTC(2026, 10, 2, 12);
    s.record('chord:Em', 10, d0);
    expect(s.due('chord:Em', d0 + 1 * DAY_MS)).toBe(false);
    expect(s.due('chord:Em', d0 + 2 * DAY_MS)).toBe(true);
    // measured on four days: the gap is now thirty days
    for (const k of [3, 6, 10]) s.record('chord:Em', 10, d0 + k * DAY_MS);
    expect(s.get('chord:Em')!.days).toBe(4);
    expect(s.due('chord:Em', d0 + 20 * DAY_MS)).toBe(false);
    expect(s.due('chord:Em', d0 + 41 * DAY_MS)).toBe(true);
  });
});

describe('songs that come back', () => {
  const id = 'tom-dooley';

  it('a song joins the list once, after a run through the whole of it, and is due three days later', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    // every chord of it clean at full speed is not the song: only the whole run puts it on the shelf
    measure(id, t);
    expect(finished('guitar', id)).toBe(false);
    expect(repertoire('guitar', t)).toEqual([]);
    expect(shelve('guitar', id, t)).toBe(true);
    expect(shelve('guitar', id, t)).toBe(false);
    expect(finished('guitar', id)).toBe(true);
    expect(dueReviews('guitar', t + 2 * DAY_MS)).toEqual([]);
    expect(dueReviews('guitar', t + 3 * DAY_MS + 5000).map((x) => x.id)).toEqual([id]);
  });

  it('a clean visit pushes the next one further out; one that falls apart brings it back the next day, with the click', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    master(id, t);
    const v1 = t + 3 * DAY_MS;
    reviewed('guitar', id, true, v1);
    // due from the start of the day so many days on
    expect(store.reviews[reviewKey('guitar', id)].due).toBe(dayStart(dayOf(v1) + REVIEW_DAYS[1]));
    const v2 = v1 + REVIEW_DAYS[1] * DAY_MS;
    reviewed('guitar', id, false, v2);
    expect(store.reviews[reviewKey('guitar', id)]).toMatchObject({ relearn: true, step: 0, due: dayStart(dayOf(v2) + 1) });
    // passed again after it slipped: back on the first gap, not further
    reviewed('guitar', id, true, v2 + DAY_MS);
    expect(store.reviews[reviewKey('guitar', id)]).toMatchObject({ relearn: false, step: 0, due: dayStart(dayOf(v2 + DAY_MS) + REVIEW_DAYS[0]) });
  });

  it('falls due by days: failed in the evening, it is back the next morning, in the session and the repertoire alike', () => {
    const evening = new Date(2026, 10, 10, 20).getTime();
    const morning = new Date(2026, 10, 11, 8).getTime();
    master(id, evening - 4 * DAY_MS);
    expect(reviewed('guitar', id, false, evening)).toMatch(/Next time it comes back with the click/);
    expect(dueReviews('guitar', new Date(2026, 10, 10, 23, 30).getTime())).toEqual([]);
    expect(dueReviews('guitar', morning).map((x) => x.id)).toEqual([id]);
    // a clean visit in the evening: due on the morning of its day, and said as so many days
    expect(reviewed('guitar', id, true, morning + 12 * 3600000)).toMatch(/in 3 days/);
    expect(dueReviews('guitar', new Date(2026, 10, 14, 7).getTime()).map((x) => x.id)).toEqual([id]);
    expect(repertoire('guitar', new Date(2026, 10, 14, 7).getTime())[0].freshness).toBe('due');
    // a due time of an older version, with an hour of the day in it, counts by its day too
    store.reviews[reviewKey('guitar', id)].due = new Date(2026, 10, 20, 21).getTime();
    expect(dueReviews('guitar', new Date(2026, 10, 20, 9).getTime()).map((x) => x.id)).toEqual([id]);
    expect(repertoire('guitar', new Date(2026, 10, 20, 9).getTime())[0].due).toBe(new Date(2026, 10, 20).getTime());
  });

  it('a skill measured in the evening is due again on the morning of its day', () => {
    const s = new Skills();
    s.record('chord:Am', 10, new Date(2026, 10, 10, 21).getTime());
    expect(s.due('chord:Am', new Date(2026, 10, 12, 7).getTime())).toBe(true);
    expect(s.due('chord:Am', new Date(2026, 10, 11, 23).getTime())).toBe(false);
  });

  it('the visits go round the song two lines at a time', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    master(id, t);
    const n = songLines(findSong(id)).length;
    expect(reviewLines('guitar', id)).toEqual(n > 1 ? [0, 1] : [0]);
    reviewed('guitar', id, true, t + 3 * DAY_MS);
    if (n > 2) expect(reviewLines('guitar', id)).toEqual([2, 3 % n]);
  });

  it("puts a due song into today's session as its warm-up, after tuning: a visit from cold", () => {
    const t = Date.now() - 4 * DAY_MS;
    master(id, t);
    const steps = plan();
    // the guitar warms up on it (the warm-up tunes first, then plays the visit); another instrument visits after its first step
    if (store.settings.instrument === 'guitar') expect(steps[0].kind).toBe('warm'), expect(steps[0].params).toEqual(['visit', id, '0']);
    else expect(steps[1].params).toEqual([id, 'review']);
  });

  it('lists the repertoire with its best, its last cold try and its freshness', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    master(id, t);
    const rep = repertoire('guitar', t + DAY_MS);
    expect(rep.map((x) => x.id)).toEqual([id]);
    expect(rep[0]).toMatchObject({ best: 100, cold: 100, freshness: 'fresh' });
    expect(repertoire('guitar', t + 4 * DAY_MS)[0].freshness).toBe('due');
  });

  it('takes a song that slipped before the ones that only wait, however long they have', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    master('skip-to-my-lou', t);
    master(id, t + 5 * DAY_MS);
    reviewed('guitar', id, false, t + 8 * DAY_MS);
    expect(dueReviews('guitar', t + 9 * DAY_MS).map((x) => x.id)).toEqual([id, 'skip-to-my-lou']);
  });

  it('a song from the old shelf is visited whole; when that does not hold nothing has slipped, and the whole song comes again', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    store.reviews[reviewKey('guitar', id)] = { since: t, step: 2, due: t, at: 0 };
    expect(visitWhole('guitar', id)).toBe(true);
    const said = reviewed('guitar', id, false, t, true);
    expect(said).toBe('The whole song comes again in 3 days.');
    expect(store.reviews[reviewKey('guitar', id)]).toMatchObject({ step: 2, due: dayStart(dayOf(t) + 3) });
    expect(store.reviews[reviewKey('guitar', id)].relearn).toBeFalsy();
    expect(visitWhole('guitar', id)).toBe(true);
    // played whole: from then on two lines a visit
    markWhole('guitar', id, songLines(findSong(id)).length, t + 3 * DAY_MS);
    expect(reviewed('guitar', id, true, t + 3 * DAY_MS, true)).toMatch(/^All of it, from cold\. It comes back in 90 days\. One of the next evenings/);
    expect(visitWhole('guitar', id)).toBe(false);
    expect(playedWhole('guitar', id)).toBe(t + 3 * DAY_MS);
  });

  it('a visit that slipped is two lines first; once that is passed the whole song is asked for again', () => {
    const t = Date.UTC(2026, 10, 2, 12);
    store.reviews[reviewKey('guitar', id)] = { since: t, step: 1, due: t, at: 0, relearn: true };
    expect(visitWhole('guitar', id)).toBe(false);
    reviewed('guitar', id, true, t);
    expect(visitWhole('guitar', id)).toBe(true);
  });

  it('counts the shelf the same everywhere: songs played whole, and those that wait for their first whole run', () => {
    expect(shelfSaid('guitar')).toBe('');
    const t = Date.UTC(2026, 10, 2, 12);
    store.reviews['guitar:skip-to-my-lou'] = { since: t, step: 0, due: t, at: 0 };
    expect(shelfSaid('guitar')).toBe('1 song waiting for its first whole run');
    master(id, t);
    expect(shelfCount('guitar')).toEqual({ whole: 1, waiting: 1 });
    expect(shelfSaid('guitar')).toBe('1 song you can play whole, 1 more waiting for its first whole run');
    setLang('de');
    expect(shelfSaid('guitar')).toBe('1 Song, den du ganz spielen kannst; 1 weiterer wartet auf seinen ersten ganzen Durchgang');
  });
});

describe('the week', () => {
  it('counts the days played in the week from Monday, sessions and practice time alike', () => {
    const monday = new Date(2026, 10, 9, 12).getTime(); // a Monday, where the test runs (in UTC it is not one everywhere)
    expect(weekOf(dayOf(monday))).toBe(dayOf(monday));
    const sessions = store.sessions;
    const practice = store.practice;
    store.sessions = [monday, monday + 2 * DAY_MS];
    store.practice = { [dayOf(monday + 3 * DAY_MS)]: 300, [dayOf(monday + 4 * DAY_MS)]: 20 };
    try {
      const w = store.week(monday + 5 * DAY_MS);
      expect(w.played).toEqual([true, false, true, true, false, false, false]);
      expect(w.count).toBe(3);
    } finally {
      store.sessions = sessions;
      store.practice = practice;
    }
  });
});
