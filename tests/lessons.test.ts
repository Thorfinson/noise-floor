import { afterEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { setLang } from '../src/core/i18n';
import { store } from '../src/core/store';
import { songChoices } from '../src/music/choices';
import { findSong } from '../src/music/content';
import { songsByDifficulty } from '../src/music/difficulty';
import { stageConfirmed } from '../src/screens/chordcheck';
import { nextAfter } from '../src/screens/session';

afterEach(() => {
  setLang('en');
  store.skills.data = {};
  store.reviews = {};
  store.lines = {};
  store.current = {};
});

/** Puts a song on the shelf, as a whole run that held does. */
const shelve = (id: string): void => void (store.reviews[`guitar:${id}`] = { since: 1, step: 0, due: 9e15, at: 0 });

describe('the check at the end of a stage', () => {
  const OPEN = ['Em', 'Am', 'E', 'A', 'D', 'C', 'G', 'Dm'];

  it('is passed when every chord it asks for has rung clean', () => {
    expect(stageConfirmed(OPEN, new Set(OPEN))).toBe(true);
    expect(stageConfirmed(OPEN, new Set(OPEN.slice(1)))).toBe(false);
  });

  it('counts a chord played again once, not once a pass', () => {
    // seven chords clean and the last one twice (R, or ← during the countdown) are still seven chords
    const passed = new Set<string>();
    for (const c of [...OPEN.slice(0, 7), 'G', 'G']) passed.add(c);
    expect(passed.size).toBe(7);
    expect(stageConfirmed(OPEN, passed)).toBe(false);
  });

  it('confirms nothing when it asks for no chord (the Em shown then is not asked for)', () => {
    expect(stageConfirmed([], new Set(['Em']))).toBe(false);
  });
});

describe('the summary of a session on a song that reached the shelf', () => {
  it('goes on with the first of the songs to choose from, never with a riff or a lick', () => {
    const id = songsByDifficulty()[0].id;
    shelve(id);
    const step = nextAfter('guitar', id);
    expect(step!.done.id).toBe(id);
    expect(step!.next.id).toBe(songChoices('guitar')[0].id);
    expect(findSong(step!.next.id).exercise).toBeFalsy();
  });

  it('still says which one was finished when that was an exercise the player chose', () => {
    const riff = songsByDifficulty().find((s) => s.exercise)!;
    shelve(riff.id);
    const step = nextAfter('guitar', riff.id);
    expect(step!.done.title).toBe(riff.title);
    expect(findSong(step!.next.id).exercise).toBeFalsy();
  });

  it('moves nothing while the song is not on the shelf', () => {
    expect(nextAfter('guitar', songsByDifficulty()[0].id)).toBeNull();
  });
});
