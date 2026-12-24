# Songs

## What comes with the app

Every song and piece is in the public domain, in the USA and in the EU: traditional songs, spirituals, carols and hymns, the songs of Stephen Foster and James Lord Pierpont, and the music of Bach, Beethoven, Mozart, Grieg, Tchaikovsky, Dvořák, Joplin and others. Words come only with songs whose words are free of copyright too (seventy-five of the songs to sing, see [Voice](voice.md#words)); no other lyrics are stored.

| | How many | Levels (easy / moderate / demanding / hard) |
|---|---|---|
| Guitar songbook | 125 songs, 6 of them also in power chords | 38 / 40 / 28 / 19 |
| Guitar exercises | 13: four riffs, the minor pentatonic and three licks, five picking patterns | |
| Piano book | 200 pieces, a basic version of each piece of broken chords (38), a version for both hands of the pieces of chords (51) and one for both hands together of the tunes (91) | 29 / 45 / 79 / 47 |
| Songs to sing | 86, 75 of them with words, the other eleven in solfège | 10 / 24 / 34 / 18 |
| Winter and Christmas, counted in the three books above: 52 different songs, 10 of them with their words in German and in English | 63 for the guitar, 101 for the piano, 47 to sing | 21 / 20 / 13 / 9, 13 / 23 / 43 / 22 and 1 / 11 / 26 / 9 |

- **Guitar:** chords to strum, from two open chords on the beat (Skip to My Lou, Tom Dooley) over a pattern with upstrokes (Whiskey in the Jar, Loch Lomond) to barre chords (Wade in the Water, Jacob's Ladder); picking patterns over chords (Scarborough Fair, Greensleeves, The Water Is Wide, Danny Boy, Shenandoah, the Canon in D); and tunes on single strings (Greensleeves, the Bourrée in E minor, the Entertainer). Keys are chosen for the open chords of the guitar, or for barre chords on the harder levels.
- **Piano:** tunes for one hand, from Hot Cross Buns and Hänschen klein over Joy to the World to Für Elise; eighteen demanding pieces taken from published scores (the Rondo alla turca, Bach's first Invention, the Sonata facile, Paganini's 24th Caprice, Spring from the Four Seasons ...), the right hand's top voice; and every chord song of the songbook, struck or broken, in the key that lies best under the hand.
- **Voice:** the tunes of the piano book that a voice can sing: within an octave and a half, no leap wider than a sixth, not faster than a voice can follow. Each is moved into your range.

Tunes were compared note for note with published notation, chord charts with tune books, hymnals and published chord sheets, and every song's public-domain status was checked (see [How it listens](listening.md#how-the-songs-were-checked)).

Every song of strummed chords can be heard with its tune sung over the chords, except the exercise of four chords in A, which has none: the forty-four with syllables under their notes take it from there, five (When the Saints, Korobeiniki, Joy to the World, Away in a Manger, It Came Upon the Midnight Clear) from the piano book, the versions for power chords from the song they are made from, and the other twenty-eight are written in `src/music/tunes.ts`. Each of those was compared note for note with a public source named above it (the ABC collections on abcnotation.com: the Digital Tradition, Musica Viva, John Chambers, Paul Hardy, Colin Hume; the scores in Wikipedia's articles; Robert Ford's print of Loch Lomond of 1909 and a sheet of Jacob's Ladder of 1907), put into the key of its chords and laid over the chart bar for bar. The tests check that each one lies within its song, sounds in every bar, ends on a tone of the last chord, is no wider than a twelfth, and that at least 60 % of its notes on the beat are tones of the chord sounding then (the stepwise carols and hymns come lowest, God Rest Ye Merry at 66 %).

**Two parts.** 83 songs of chords can also be played as a melody on the guitar, and 77 on the piano: choose the part on the song's page. Where the app has no version of the tune of its own, it makes one from the tune sung over the chords, in the key of those chords, on the guitar in open position (up to the fifth fret). These versions are not in the list; the way to them is the song's page or **Play together**.

The list (**Songs**, or **Pieces** on the piano) is sorted easiest first, with a filter by level and kind and a search by title, author or chord. **Show** picks out your favourites (the star on each row; a starred song is offered when the next one is chosen, and a song you add yourself is starred by itself), the ones played lately (latest first), the ones that need work (begun, not done), the ones **playable now** (every chord rings for you already) and the ones **one chord short**; above the list stands the chord that would open most songs, with a way to learn it. The one you open goes into today's session.

## Winter and Christmas

**Show → Winter and Christmas** picks out the winter songs all year, every level, easiest first. They have a season besides, from 15 November to 15 January (`src/music/season.ts`):

- **A shelf at the top of the list:** a painted picture, three winter songs near your level, German and English ones, that take turns from day to day (the ones you starred or began come first), and the way to all of them. The same over the songs to sing.
- **Among the three to choose from** for the next song, at least one is a winter song, on every instrument. It takes the place of the last of the three that you have neither starred nor begun.

The rest of the year the app does not offer a winter song by itself; one that you starred or began stays.

**Words in two languages.** Where a winter song has its words in German and in English, you read and sing the ones of the language the app speaks. The switch **Deutsch / English** over the words (on the song's page, in the singing lesson and under **Sing and play**) shows the others; the app remembers it for that song, in all its versions. The verses, their order and their length are the same in both. The lists show what such a song is called in the other language, and the search finds it by both names. Every other song has its words in the language it is sung in, and no switch.

The songs are in `src/music/winter/`: `de.ts` for the German ones, `en.ts` for the English ones; `part.ts` says what goes where, `index.ts` puts both together. To add one:

1. The song goes into `songs` (chords, or a tune for the guitar) or `keys` (a tune for the piano, sung too where a voice can sing it), in the notation below, with its published source in a comment above it. Being in this folder makes it a winter song.
2. The words go into `sung` (a syllable for every note, by the id of the song to sing) and `words` (the verses over the chords), each as `{ de, en }` or with one of the two. With both, they have the same parts in the same order; the tests check that, and the syllables in both languages.
3. `over` lays the sung words over the chords (`ends: 4` where the tune ends on the third of the last chord and not on its root); `tunes` names the piano piece that has the tune of a song of chords without words; `names` says what a song with both languages is called in the other one; `children` lists the ones that are above all for children, which are offered last.

## The notation

Songs are written in `src/music/songbook.ts`, one line each, in the notations of `src/music/songwriting.ts`:

```ts
strummed(id, title, by, bpm, pattern, chart)   // chords strummed in a pattern
picked(id, title, by, bpm, pattern, chart)     // chords picked in a pattern
tune(id, title, by, bpm, beat, notes)          // a melody, one note at a time
```

- **Chart:** bars separated by spaces; `G,D` is one bar shared by two chords; `%` repeats the bar before; `[Verse]` names the part that starts there; `x2` plays the part so many times.
- **Strumming patterns:** `beat`, `half`, `folk`, `pop`, `waltz`, `lilt`, `six`, `roll`, `chug` (eight down, for power chords) (one character per half beat: D down, U up, `.` the hand passes without touching).
- **Picking patterns:** `roll`, `waltz`, `three`, `four`, `eight`, `travis` (b is the bass string of the chord, t the string the thumb alternates to, 1 2 3 the fingers).
- **Notes:** with their octave (`E4`, `F#3`, `Bb3`), `:2` makes one twice as long, `|` ends a bar; written as string and fret (`e/7`, `A/2+e/7` for two at once) a note stays where it is put.

From one line the app works out the song's level, its piano version and, for a tune, whether a voice can sing it.

## Adding a song

To the app, for everybody: add a line to `src/music/songbook.ts` and open a pull request that names the published source you compared it with (see [Contributing](../CONTRIBUTING.md)). The song must be in the public domain in the USA and the EU.

For yourself only: **Songs → Your own song** makes a chord progression of your own into a song (on the piano, a piece of chords); **Songs → Add a song from a tab** on the guitar, **Add a melody of your own** on the piano or with the voice. It is kept in your browser.

The exercises are in `src/music/exercises.ts`, the words of the songs to sing in `src/music/lyrics.ts` (one syllable per note, checked by the tests).

## Songs you keep for yourself

A song still under copyright can be kept on your own computer as part of the songbook: put a file into `src/music/private/` that exports `SONGS`, written with the same helpers. That folder is in `.gitignore`, so it is never committed; the app takes in whatever is there.

```ts
// src/music/private/songs.ts
import type { Song } from '../content';
import { strummed } from '../songwriting';

export const SONGS: Song[] = [strummed('my-song', 'My Song', 'Somebody', 100, 'beat', '[All] G C D G')];

/** optional: songs the piano book should leave to the guitar */
export const NOT_FOR_KEYS: string[] = [];

/** optional: the ids of the ones that are winter songs */
export const WINTER: string[] = [];
```
