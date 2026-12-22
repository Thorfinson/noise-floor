/**
 * Where the moving pictures of the hand are found: that every one that is drawn stands on the page "Technique to
 * watch", with a name and one sentence in both languages; that the handbook, the songs, the lessons and the finger
 * gym ask for the right one. How the pictures themselves behave is the business of their own tests.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const { asked, noted } = vi.hoisted(() => {
  // the screens hang a listener on the window when they are loaded: a stand-in will do here
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
  const asked = new Set<string>();
  /** the same module, but it is noted which picture was asked for, and with what */
  const noted = (name: string, m: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(m).map(([k, v]) => [
        k,
        typeof v === 'function' && /Clip$/.test(k) && !/^has/.test(k)
          ? (...a: unknown[]) => {
              asked.add(`${name}.${k}`);
              asked.add(`${name}.${k}(${a.map((x) => (typeof x === 'object' && x && 'lines' in x ? 'song' : JSON.stringify(x))).join(', ')})`);
              return (v as (...a: unknown[]) => unknown)(...a);
            }
          : v,
      ]),
    );
  return { asked, noted };
});
vi.mock('../src/hand/clips', async (real) => noted('clips', await real()));
vi.mock('../src/hand/body', async (real) => noted('body', await real()));
vi.mock('../src/hand/line', async (real) => noted('line', await real()));
vi.mock('../src/hand/pluck', async (real) => noted('pluck', await real()));
vi.mock('../src/hand/frettech', async (real) => noted('frettech', await real()));
vi.mock('../src/hand/pianoclips', async (real) => noted('pianoclips', await real()));
vi.mock('../src/hand/pianoline', async (real) => noted('pianoline', await real()));

import { setLang } from '../src/core/i18n';
import { allPieces, allSongs, findPiece, findSong } from '../src/music/content';
import { pieceMaterial, songMaterial } from '../src/music/material';
import { handbookOf, handsOf, pageOf } from '../src/screens/basics';
import { gymViews, handGroups, handTaste, lineName, linesToShow, pickOrder, songViews } from '../src/ui/handlist';
import { lineView, type HandView } from '../src/ui/handsheet';

const MODULES = { clips: () => import('../src/hand/clips'), body: () => import('../src/hand/body'), line: () => import('../src/hand/line'), pluck: () => import('../src/hand/pluck'), frettech: () => import('../src/hand/frettech'), pianoclips: () => import('../src/hand/pianoclips'), pianoline: () => import('../src/hand/pianoline') };
const open = async (views: HandView[]): Promise<string[]> => {
  asked.clear();
  for (const v of views) expect((await v.clip()).title, v.name).toMatch(/\S/);
  return [...asked];
};

afterEach(() => setLang('en'));

describe('Technique to watch', () => {
  it('has every picture there is: none is drawn that cannot be found', async () => {
    const called = await open((['guitar', 'piano'] as const).flatMap((i) => handGroups(i)).flatMap((g) => g.entries).flatMap((e) => e.views));
    for (const [name, load] of Object.entries(MODULES)) {
      const drawn = Object.entries(await load()).filter(([k, v]) => typeof v === 'function' && /Clip$/.test(k) && !/^has/.test(k));
      expect(drawn.length, name).toBeGreaterThan(0);
      for (const [k] of drawn) expect(called, `${name}.${k} stands nowhere`).toContain(`${name}.${k}`);
    }
  }, 60_000);

  it('says what each one shows in one sentence, in both languages', () => {
    const said: Record<string, string[]> = {};
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      for (const inst of ['guitar', 'piano'] as const) {
        const groups = handGroups(inst);
        const all = groups.flatMap((g) => g.entries);
        expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
        expect(groups.every((g) => g.title && g.about && g.entries.length)).toBe(true);
        for (const e of all) {
          expect(e.name, e.id).toMatch(/\S/);
          expect(e.views.length, e.id).toBeGreaterThan(0);
          expect(e.views.every((v) => v.name), e.id).toBe(true);
          expect(`${e.name} ${e.say}`, e.id).not.toMatch(/undefined|NaN/);
          if (e.id.startsWith('song-')) continue;
          expect(e.say, e.id).toMatch(/^[^.]+\.$/);
          expect(e.say.length, e.id).toBeLessThan(90);
          (said[`${inst} ${e.id}`] ??= []).push(e.say);
        }
      }
    }
    for (const [id, [en, de]] of Object.entries(said)) expect(de, id).not.toBe(en);
  });

  it('leads to places that exist', () => {
    const songs = new Set(allSongs().map((s) => s.id));
    const pieces = new Set(allPieces().map((p) => p.id));
    for (const inst of ['guitar', 'piano'] as const)
      for (const e of handGroups(inst).flatMap((g) => g.entries)) {
        const [, kind, id] = /^#\/(\w+)(?:\/(.+))?$/.exec(e.go?.href ?? '#/learn')!;
        if (kind === 'song') expect(songs, e.id).toContain(id);
        else if (kind === 'piano') expect(pieces, e.id).toContain(id);
        else expect(['learn', 'run', 'slur', 'strum', 'tuner', 'chords', 'chord', 'change'], e.id).toContain(kind);
      }
  });

  it('gives Learn three of them, the first from the player’s own song, and nothing to a voice', () => {
    for (const inst of ['guitar', 'piano'] as const) {
      expect(handTaste(inst)).toHaveLength(3);
      expect(handTaste(inst)[0].id).toMatch(/^song-/);
    }
    expect(handGroups('voice')).toEqual([]);
    expect(handTaste('voice')).toEqual([]);
  });
});

describe('the handbook', () => {
  it('shows moving what its pages describe, and has a page on slides, bends and vibrato', async () => {
    const has = async (page: string, ...clips: string[]): Promise<void> => {
      const called = await open(handsOf(page));
      for (const c of clips) expect(called, page).toContain(c);
    };
    await has('tune', 'pluck.pegClip');
    await has('pluck', 'pluck.fingersClip', 'pluck.pluckClip', 'pluck.alternateClip');
    await has('mute', 'pluck.palmMuteClip', 'pluck.chuckClip', 'frettech.dampClip');
    await has('bend', 'frettech.slideClip', 'frettech.bendClip', 'frettech.vibratoClip');
    await has('riff', 'frettech.shiftClip');
    await has('power', 'frettech.powerMoveClip');
    await has('pent', 'frettech.boxClip');
    await has('p-broken', 'pianoline.brokenClip');
    await has('p-together', 'pianoline.togetherClip');
    await has('p-black', 'pianoline.blackClip');
    await has('p-move', 'pianoclips.keyChangeClip', 'pianoline.moveClip');
    await has('p-hands', 'pianoline.phraseClip');
    expect(handbookOf('guitar').flatMap((c) => c.ids)).toContain('bend');
    expect(pageOf('bend')?.title).toBe('Slides, bends and vibrato');
    setLang('de');
    expect(pageOf('bend')?.title).toBe('Slides, Bendings und Vibrato');
  }, 30_000);
});

describe('a line of a song', () => {
  const riff = songMaterial(findSong('riff-low-e'));
  const grace = songMaterial(findSong('amazing-grace-chords'));
  const ode = pieceMaterial(findPiece('ode-to-joy'));

  it('is asked for by its place, from its start or from a step in it', async () => {
    expect(await open([lineView(riff, 1)])).toContain('line.lineClip(song, 1, {})');
    expect(await open([lineView(riff, 1, { from: 4 })])).toContain('line.lineClip(song, 1, {"from":4})');
    expect(await open([lineView(ode, 2)])).toContain('pianoline.phraseClip(song, 2, {})');
    expect([lineView(riff, 0).name, lineView(ode, 0).name]).toEqual(['This line', 'This phrase']);
    setLang('de');
    expect([lineView(riff, 0).name, lineView(ode, 0).name, lineName(riff, 1), lineName(ode, 1)]).toEqual(['Diese Zeile', 'Diese Phrase', 'Zeile 2', 'Phrase 2']);
  });
  it('that is not there says so instead of showing something else', async () => {
    await expect(lineView(riff, 99).clip()).rejects.toThrow();
  });
  it('is shown once when it comes again, and the one the player is at is never left out', () => {
    for (const m of [riff, grace, ode, ...allSongs().slice(0, 40).map(songMaterial)]) {
      const last = m.lines.length - 1;
      const li = linesToShow(m, last);
      expect(li, m.id).toContain(last);
      expect(li.length, m.id).toBeLessThanOrEqual(6);
      expect([...li].sort((a, b) => a - b), m.id).toEqual(li);
    }
  });
  it('comes with the other hand on the page of its song: strumming, or the order of thumb and fingers', async () => {
    expect(await open(songViews(grace, 'D.D.D.', false))).toEqual(expect.arrayContaining(['line.lineClip(song, 0, {})', 'body.strumClip(["D",".","D",".","D","."])']));
    const roll = songMaterial(findSong('pick-roll'));
    expect(pickOrder(roll)).toMatch(/^p[pima]+$/);
    expect(await open(songViews(roll, undefined, true))).toContain(`pluck.fingersClip("${pickOrder(roll)}")`);
    expect(pickOrder(grace)).toBe('');
    expect(songViews(riff, undefined, false)).toHaveLength(1);
  });
});

describe('the finger gym', () => {
  it('shows its patterns at the frets and keys they are played at', async () => {
    expect(await open(gymViews(false))).toEqual(expect.arrayContaining(['frettech.spiderClip([5,6,7,8])', 'frettech.spiderClip([8,7,6,5])', 'frettech.spiderClip([5,7,6,8])']));
    const keys = gymViews(true);
    expect(keys.map((v) => v.name)).toEqual(['Up', 'Down', 'Thirds', 'Broken chord', 'Left hand', 'Thumb under']);
    expect(await open(keys)).toEqual(expect.arrayContaining(['pianoline.phraseClip(song, 0, {})', 'pianoline.phraseClip(song, 4, {})', 'pianoclips.thumbUnderClip']));
  }, 30_000);
});
