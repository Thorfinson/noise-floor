/**
 * What the pages offer to show of the hand: that behind every button there is a picture, for every chord, every change
 * of the songbook and every page of the handbook, in both languages; and the setting for it in an old save.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { setLang } from '../src/core/i18n';
import { Store } from '../src/core/store';
import { KEY_CHORDS, KEY_CHORDS_ON, songLines, SONGS } from '../src/music/content';
import { barreStrings, CHORDS } from '../src/music/theory';
import { handbookOf, handsOf, pageOf } from '../src/screens/basics';
import { changeView, chordStill, chordViews, type HandView } from '../src/ui/handsheet';

afterEach(() => setLang('en'));

/** The picture is there, it lasts, and everything it says is said. */
async function whole(v: HandView, of: string): Promise<void> {
  expect(v.name, of).toBeTruthy();
  const c = await v.clip();
  expect(c.length, of).toBeGreaterThan(2);
  expect(c.length, of).toBeLessThan(40);
  for (const s of [c.title, c.alt]) expect(s, of).toMatch(/\S/);
  for (const s of [v.name, c.title, c.alt]) expect(s, of).not.toMatch(/undefined|NaN/);
}

describe('the chord on a sheet', () => {
  it('builds every guitar chord the app knows; one with a barre shows that too', async () => {
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      for (const [id, c] of Object.entries(CHORDS)) {
        const views = chordViews(id, false);
        expect(views.length, id).toBe(barreStrings(c).length > 1 ? 2 : 1);
        for (const v of views) await whole(v, `${id} ${lang}`);
        expect(chordStill(id, false), id).toContain('<svg');
      }
    }
  });
  it('offers nothing for a chord the guitar has no shape for', () => {
    expect(chordViews('no such chord', false)).toEqual([]);
  });
  it('lays the hand on every piano chord', async () => {
    // those of the lessons, and those the songs bring along when they are played on the keys
    const sung = SONGS.flatMap((s) => s.bars.flatMap((b) => [b.chord, ...b.notes.map((n) => n.strum)])).filter((c): c is string => !!c);
    for (const id of new Set([...KEY_CHORDS, ...KEY_CHORDS_ON, ...sung])) {
      const [v, ...more] = chordViews(id, true);
      expect(more, id).toEqual([]);
      await whole(v, id);
      expect(chordStill(id, true), id).toContain('<svg');
    }
  });
  it('shows every change the songs ask for', async () => {
    const pairs = new Set<string>();
    for (const s of SONGS) {
      const row = songLines(s).flat().map((i) => s.bars[i]).flatMap((b) => [b.chord, ...b.notes.map((n) => n.strum)]).filter((c): c is string => !!c && !!CHORDS[c]);
      row.forEach((c, i) => i && c !== row[i - 1] && pairs.add(`${row[i - 1]}>${c}`));
    }
    expect(pairs.size).toBeGreaterThan(20);
    for (const p of pairs) {
      const [from, to] = p.split('>');
      await whole(changeView(from, to), p);
    }
  });
});

describe('the pages of the handbook', () => {
  it('have a picture behind every button, in both languages', async () => {
    for (const lang of ['en', 'de'] as const) {
      setLang(lang);
      for (const inst of ['guitar', 'piano'] as const) {
        const shown = handbookOf(inst).flatMap((c) => c.ids).filter((id) => handsOf(id).length);
        expect(shown.length, inst).toBeGreaterThanOrEqual(5);
        for (const id of shown) {
          expect(pageOf(id), id).toBeTruthy();
          const names = handsOf(id).map((v) => v.name);
          expect(new Set(names).size, id).toBe(names.length);
          for (const v of handsOf(id)) await whole(v, `${id}: ${v.name}`);
        }
      }
    }
  });
  it('show what a page is about where the movement is the point', () => {
    for (const id of ['hold', 'press', 'chord', 'diagram', 'strum', 'slur', 'barre', 'p-sit', 'p-joined', 'p-thumb', 'p-move']) expect(handsOf(id).length, id).toBeGreaterThan(0);
    expect(handsOf('beat')).toEqual([]);
  });
});

describe('the setting for the hand', () => {
  const saved = (settings: Record<string, unknown>): Store => {
    const text = JSON.stringify({ songs: {}, sessions: [1000], settings });
    return new Store({ getItem: (k: string) => (k === 'noise-floor/v1' ? text : null), setItem: () => undefined });
  };
  it('is "with the hand" for a new player and for a save from before it', () => {
    expect(new Store({ getItem: () => null, setItem: () => undefined }).settings.hands).toBe('hand');
    const old = saved({ a4: 436, leftHanded: true });
    expect(old.settings).toMatchObject({ a4: 436, leftHanded: true, hands: 'hand' });
  });
  it('keeps "dots only", and nothing else', () => {
    expect(saved({ hands: 'dots' }).settings.hands).toBe('dots');
    expect(saved({ hands: 'feet' }).settings.hands).toBe('hand');
  });
});
