# Architecture

A single-page app without a framework: TypeScript, Vite, SVG and canvas drawing, the Web Audio API. There is no server; the build is a set of static files.

## Layout of the code

```
src/main.ts      the router: a table of routes from the address (#/song/scarborough-fair/2) to screens, the main navigation
src/audio        hearing and sounding
  listener.ts      onsets, notes, chords, the string check, muted hits, pitch tracking for the voice
  fft.ts, peaks.ts, yin.ts   spectrum, peak picking, the YIN pitch estimator
  engine.ts        browser audio: the microphone, the metronome, sounds scheduled on the listener's clock (the backing),
                   the drone, recording what was heard, the practice instrument, the model voice
  synth.ts         synthesized guitar, piano and singing voice (for the practice instrument and the tests)
  backing.ts       the soft bass and chords under playing along
  wav.ts           reading and writing sound files, resampling for listening back
  partner.ts       the other part of a song, played by the app: its notes one by one, or as one sound
  songsound.ts     a song as it sounds, to hear before learning it: its tune sung over its strums, any speed, any lines
src/core         state and measures, without drawing
  skills.ts        measured skill: kinds, thresholds, levels, rusty, due again, the first value of a day, the course of days
  store.ts         settings, skills, history, reviews, favourites, practice time, the week, your plan and own songs (localStorage)
  takes.ts         the recordings of the player, kept in IndexedDB at 16 kHz
  days.ts          local days and weeks
  playalong.ts     playing along with the click: what was on time
  together.ts      playing with a partner: a clock that can follow the player, and how close the two were
  singing.ts       a sung note held, how steady a tone was, the range of a voice, moving a song into it
  i18n.ts          the two languages
  progressfile.ts  your progress in a file of your own choosing, written after every change, read when newer
src/music        what is played
  theory.ts        notes, chords, shapes on the guitar and on the keys
  content.ts       songs, pieces, finger patterns, scales
  songwriting.ts   the short notations songs are written in
  songbook.ts      the guitar's songs (and songs kept privately, from src/music/private)
  pianobook.ts     the piano book, the piano's fingering, songs moved to the keys
  falling.ts       a piece of the piano as bars that fall onto their keys: what is left out for the gaps, how much
                   keyboard and how much music fits, where the thread was lost
  voicebook.ts     the songs a voice can sing
  difficulty.ts    how hard a song or piece is, the current song, a chord's weight
  lines.ts         where every line of a song stands, what comes next, when the whole song holds
  choices.ts       which songs are offered next: what fits, what stretches, what is starred; the player's level
  review.ts        songs that come back at growing gaps, from cold; the repertoire
  forms.ts         a song on the shelf grows: its forms, when they open, what reaches them, whose turn it is
  exercises.ts     riffs, power-chord versions, the minor pentatonic and licks, picking patterns
  strums.ts        the strumming patterns of the trainer, and which one a song uses
  lyrics.ts        words of the songs to sing, one syllable per note; where a held note is sung twice
  winter/          the winter and Christmas songs: de.ts, en.ts, and index.ts that puts them together
  season.ts        which songs are winter songs, and when it is their time
  wordlang.ts      the language a song's words are shown in, where it has them in two
  harmony.ts       a second voice a third below a tune
  duet.ts          the two parts of a song and how they lie over each other; melodies made from the tune over the chords
  accompany.ts     a song's words over its chords bar by bar, the words under the notes of a tune, a song's tune (tuneOf)
  tunes.ts         the tunes of songs of chords that have no words, laid over their bars
  rhythms.ts       the rhythms to read, in note values, level by level
  tuning.ts        the capo and the tunings of the guitar; the A it is heard with
  path.ts          the learning path
  material.ts      what a lesson teaches: a song or piece as lines of steps with their clicks; the rung to practise a line on
  labels.ts        skills named as a person would say them; how much of a chord is clean yet
  import.ts        reading a text tab and note names
src/game         the rules of the games, without drawing or audio (testable on their own)
  run.ts           Noise Floor: waves, foes, hits, upgrades, the Mute
  stride.ts        Stepping stones: the walk and its stones
  gesture.ts       the muted-strings gesture that pauses a run
  turns.ts         what takes turns from day to day in the guitar's session: the encore, the kind of focus, the warm-up song
src/screens      one file per screen or family of screens; each is a function (root, params, ctx) => cleanup
  learn.ts         lessons on three rungs (wait, click, full speed), the loop, backing, performance, recordings, by ear,
                   both hands
  chordcheck.ts    the chord check, string by string, and the check at the end of a stage
  takepanel.ts     a take at full speed bar by bar, listening back, the player's own count of slips
  frame.ts         the page around a lesson-like screen, the step button, news of levels
  songpage.ts      a song's page before it is played (#/songs/<id>): hear it, what it asks, the way through it; in a
                   session, a song not begun yet heard first
  sing.ts          the voice's range, tones, held tones and songs (words, less help, a second voice)
  session.ts       the plan of the day, the short session, the summary
  ear.ts           by ear: motifs, chords, sung then played; intervals for the voice
  strum.ts         the strumming trainer; rhythm.ts reading rhythm; slur.ts hammer-on and pull-off
  round.ts         a round of a song with the band and the chart going dark, shared by dares.ts and grow.ts
  grow.ts          a song of the shelf in its next form (#/grow/<id>/<strum|memory|sung>), and the step of the session
  duo.ts           playing as a team: the player one part of a song, the app the other
  singalong.ts     sing and play: the chords over the words; check.ts the hearing check
  repertoire.ts    the repertoire and the recordings; trends.ts the course over weeks; habit.ts the week and the plan
  tools.ts         the tools page, the metronome, the drone, the chord library; compose.ts your own song, playing freely
src/ui           shared drawings (tab, note strip, staff, fretboard, chord box, keyboard, pitch lane), the piano's falling notes
                 (fall.ts what is on show at a moment, fallpaint.ts paints it on a canvas; the rules, without a screen,
                 are in src/music/falling.ts), the painted worlds of the games (scene, watch, trail), the winter picture
                 over the songs (winterscene), the practice instrument, DOM helpers
  handstage.ts     the stage a moving picture of the hand plays on: its clock, its sentences, its sound, its buttons
  handsheet.ts     where the stage is put while something is read or learned: a sheet over the page (openHand), or the
                   place of a still picture (handPlace)
  handplace.ts     the stage inside a practice screen, and the one place that fetches the drawing code (guitarHand, bodyHand,
                   lineHand, pluckHand, fretHand, pianoHand, phraseHand)
  handlist.ts      every moving picture there is, with its name, its sentence and its group; which line of a song is shown
  handstill.ts     the small still pictures on Technique to watch: one moment of a clip, drawn when it comes into view
src/hand         the moving pictures themselves: clips as pure functions of time, for the fretting hand, the body and the
                 strumming hand, and the hand at the piano; large, so only ever fetched with `await import(...)`
public           the icon, the web manifest and the service worker that keeps the app's own files for offline use (the build writes the list of
                 its version's files into it, so a new version is a new worker and the files of older ones are dropped)
```

## Screens and the session

A screen is a function that fills a root element and returns what cleans it up. The router calls it with the parts of the address; the session calls the same screens one after the other with a `SessionCtx` (the step rail, a label, `next()`), so every exercise works both on its own and as a step of the day. Each step's `next()` goes on only once, and opening a step stops every pending `later()` move of the one before. `withIntro(name, screen)` shows the handbook pages a screen needs the first time it is opened. Work a screen waits for (the microphone, IndexedDB, a file) checks after each wait that the screen is still open.

**A song in its next pattern** has the id `<song>~strum`. It is not stored and in no list: `findSong` makes it from the song (`grownVersion` in `content.ts`), with the same bars, chords, words and length. `baseId` gives the song it belongs to, and every key (skills, visits, lines) is made from that, so nothing is ever kept under the name of the version. `lines.ts` writes no line records for it: its lines are not the ones the song was learned in. What a visit and a warm-up play is `playedId(id)`.

## The moving hand

A clip (`src/hand`) says what stands where at a time t, what is said and what sounds; the stage (`src/ui/handstage.ts`) plays it. While its sound is out the microphone rests, so nothing the speakers play is taken for the player. Pages do not touch the stage: they hand a list of `HandView`s (a name and a function that fetches the clip) to `openHand` or `handPlace`. The rules both keep: nothing moves or sounds before it is asked for, the button says what it shows, the still picture stays until the moving one is there and if it cannot be fetched. The sheet makes the page behind it inert, takes every key, and is a step in the history, so that Back closes it. A screen closes it in its clean-up. A lesson counts as "model playing" while the sheet is open, which stops its clock and its judging; what a page of the handbook can show is listed in `HANDS` in `basics.ts`.

What there is to watch is listed once, in `src/ui/handlist.ts`: `SHOW` has the single pictures by name, `handGroups` puts them into the groups of `#/watch` (`src/screens/watch.ts`), and the handbook, the exercises and Learn take theirs from the same list. A new clip is added there, with a name and one sentence in both languages; `tests/watch.test.ts` fails for a clip that no list knows. The line of a song is `lineView` in `handsheet.ts`: any line of any material, from any step on. A song that has only chords and no drawing for its line falls back to its first chord.

## The listener

The microphone signal arrives in slices of 128 samples. The listener keeps a short spectrum history and works on three levels:

1. **Onsets:** at every onset it compares the sound just after with the sound just before, so strings that still ring do not confuse it.
2. **What was played:** which note's harmonics explain what appeared (notes), which of the chords the app is waiting for fits (chords, with the benefit of the doubt for the expected ones), whether a string rang, buzzed or was dead (the string check).
3. **Pitch tracking** for the voice and the tuner: YIN every 21 ms, a pitch with its cents and a measure of how clear it was.

Screens tell the listener what they are waiting for (`expected`, `chordCandidates`, the string to check); it reports events (`onNote`, `onChord`, `onString`, `onPitch`, `onOnset`, `onThud`). Thresholds were set against recordings of real instruments and singers: see [How it listens](listening.md).

## The two languages

Every text is written as `L(english, german)` and chosen at the moment it is shown (`src/core/i18n.ts`). Texts kept in constants are functions or getters, so that they follow a change of language without a reload. The language is a setting; at first it follows the browser. Numbers and dates are formatted with `num()` and `dayMonth()`.

## State

`store.ts` keeps everything in one object in `localStorage` under `noise-floor/v1`: settings, skills (`chord:Am`, `pair:Em>Am`, `bar:<song>:<bar>`, `pitch:match`, `ear:motif`, `beat:strum-folk` ...) with their best value, first value of the last day and best value of each day, best scores, recent runs, sessions, progress through songs, what the guitar's session has had on which day (`encore:<day>` and `focus:<day>`, a month back, and `warmed:guitar:<song>`; `src/game/turns.ts` reads from them what comes next), the songs that come back (`reviews`, with the forms each has grown into in `forms`), favourites, recently opened songs, minutes played per day, the plan, the player's own count of slips, the index of recordings, your own songs and pieces. A backup is that object as a file. The recordings themselves are in IndexedDB (`noise-floor-takes`), outside the backup.

What is read back (from `localStorage`, a backup or the progress file) is checked field by field: what cannot be used is left out, and the saved text it came from is kept aside under `noise-floor/v1-unreadable`. A restore keeps this computer's own `latency`, `deviceId`, `uiScale` and index of recordings. Tabs keep each other up to date through the `storage` event, and the progress file is never written while a newer one waits to be loaded.

## Drawing

Lessons and diagrams are SVG built as strings. The games and the pitch lane are canvas: what does not move is painted once and kept, what moves is drawn every frame. The palette is defined once (`src/ui/draw.ts`, `src/styles.css`); nothing switches between light and dark.
