# Games

Learning is calm; the games are not. Runs drill what you already know; new songs are learned in a lesson first.

## Noise Floor, at the lighthouse

![A finger run at the lighthouse, at dusk](images/lighthouse.jpg)

You keep the light. Noise comes in over the sea toward the lamp as blots of ink on the wing, each with a phrase on a slip of paper; the phrase of the nearest is shown large underneath (tab, chord shapes, keys or a tune to sing), read left to right. Every right note is a line of light from the lamp, the last one bursts the piece; a piece that reaches the lamp dims it, and three of those put it out. A wrong note only breaks your chain.

| | Runs |
|---|---|
| Guitar | finger gym (spider, reverse and skip patterns at the fifth fret), chord changes, song run |
| Piano | finger gym (five-finger patterns in C, G and F position, both hands; shown as falling notes in the console), chord changes, piece run |
| Voice | voice gym (sung patterns in keys that suit your voice), song run |

- Every run starts with a page that says what it is and shows what it will ask for. It starts on your signal (Space, or a chord from the instrument), counts to four with the first phrase on show, and only then does anything move.
- The first wave sends one piece at a time, and the speed follows you: up when pieces are gone early, down when they get close to the lamp, so a run stays at the edge of what goes well. Phrases you are slow on come back more often.
- Six waves, with an upgrade to pick after each (longer chains, heavy air, a spare wick, clean sweep, even timing, ringing notes, quick changes). The evening goes on from wave to wave: rose evening, amber, dusk, night with the moon, a storm, the darkest hour under northern lights.
- At the end comes **the Mute**, a black disc with a ring of seals: a barre chord string by string on the guitar, a scale key by key on the piano, a scale sung up with the voice, without a clock. A run that was won ends in the dawn. Then a debrief: what the run made you play, and how it went against the run before.
- Inside the session a run is short: two waves, no Mute.

## Tonight's night, and the changes run

On the guitar the chord changes are played on a groove, and the player leads the band (`src/game/groove.ts`, `src/game/night.ts`, `src/screens/nightrun.ts`, `#/night` and `#/run/changes`). Each piece wears one chord; strum it, and from the beat of the strike on the band plays that chord, until the next strike. Before the first strike there are only the drums.

- **The ring** is on the oldest piece, and the pieces come in the order of the song's changes: take the ringed one each time and the band plays your song of the week, take another and you lead it elsewhere. A chord counts as yours when it rings in the chord check or was clean in this very song. Where you know only one chord of the song, its next one joins it, marked as new and shown with its shape before the start; where that is a barre, or you know none, there are two chords to go back and forth between, and the page says so.
- **The strip** at the bottom is tab read left to right: one slash a beat, bold and named where you struck, light where the band holds the chord, and a line where the band is now.
- **The band** grows with a chain of clean hits: bass at 4, organ at 8, fiddle at 16. Bass and organ land on every struck chord for two beats, whatever the chain. A miss, or a piece that reaches the lamp, costs a layer; the chord stays.
- **The changes run** plays your slowest change of the song there and back once more each time round.
- **The night** is three waves and a short Mute, the same all day, begins at another place of the song every day and has one rule, never the same two nights running:

| Rule | What it does |
|---|---|
| Calm sea | the pieces drift at half speed |
| Mixed waters | after each chord of the song one from outside it, of those you have played before; where there is none, another rule takes its place |
| Two beams | the pieces come two at a time, on the bar line |
| Spring tide | faster pieces, and a fourth light in the lamp |
| Full band | the whole band from your first chord; a miss costs two layers |

A run in which nothing was struck counts for nothing: no try, no score, no new tempo. Through speakers the band plays only in the gaps between the beats, and the listener is told every turn it takes, so that it is not taken for you. With the click alone the order and the rules are the same, no band comes in, and the strip shows what a hit counts.

## Stepping stones

The game for rhythm, a side-scroller. A wanderer with a lantern crosses still water on stones, in time with the click; every stone is one strum (on the piano one chord struck, with the voice one sung "ta"), and the chord changes at every bar line. A stone met in time is lit and stays lit, so the way that was kept trails off behind; a long stretch in time sends birds up.

Four patterns (every beat; one and three; rest on two; a quick pair on three), each in a land of its own (a birch marsh at first light, a pinewood at noon, a heath in the evening, a coast at dusk), six tempi from 50 to 112 beats a minute. It says for every strum how early or late it was, notices one that is in time but still the old chord (or note), and a tempo counts when nine of ten stones were in time: then the beacon on the far bank is lit.

## Dares

Your song of the week, played round after round with the band, under the pressure you choose (`src/game/dares.ts`, `src/screens/dares.ts`, `#/dares`). Before a run you pick dares:

- **Lights out:** after every round that holds, the chart loses a layer: the chord pictures, then the names, then all but the first chord of each line. The fourth round is played in the dark.
- **Climb:** 4 % faster after every round that holds.
- **Called:** the chords of every bar are dealt anew from the song's own chords and each is shown only a beat before it comes, as a bandleader calls them (songs of strummed chords only).
- **Clean:** a wrong chord, a stray note or a strum that dies ends the round at once. Without it a round holds with nine of ten steps right and at most two stray sounds.
- **One take:** the first round that breaks ends the run, and the whole run is recorded.

A round is the whole song, or one of its parts when the whole would take more than about 80 seconds; a bar is counted in before each. A run ends when it holds in the dark, when it breaks under one take, after three broken rounds in a row, after a set of four rounds when nothing gets harder, or after twelve rounds. The best run on a song is its record, said as a sentence ("in the dark · at 112 % · one take"); with one take its recording is kept beside the song's own, under **Recordings**. On the guitar. In the session it is one of the encores; `#/dares/<song>/<part>` opens it on a part of the song, counted from 0.

## Freestyle

Your own solo over the band, scored like a run on a skateboard (`src/game/freestyle.ts`, `src/screens/freestyle.ts`, `#/free`). For ninety seconds you play what you like from a box of five notes; what you do is named as a trick, different tricks in one line multiply, and a line that ends on the root and rings for two beats is banked, one that loses the beat is gone. In the session it is one of the encores: as many runs as you like, nothing moves on by itself, and Space leads on.

## Five notes

One tune a day, found by ear (`src/game/fivenotes.ts`, `src/screens/fivenotes.ts`, `#/five`). The app plays the first five notes of a song from the book (a tune's own notes, or the tune laid over a song of chords); you have six tries to play them back. After each try every note is marked: right note in the right place, in the tune but elsewhere, or not in it. Notes count by name, in any octave, and a repeated note counts as often as the tune has it. Two more hearings a day; a muted hit on the strings clears the row. Solved or not, the song is revealed with its five notes as tab, and can be opened. The tune is the same all day and a different one tomorrow; the list goes round before one comes back. The day's tries are kept. On the guitar and the piano.

## How they look and sound

Both games are painted like watercolours on paper, in a few colours each: flat washes with uneven edges, far things pale in the mist and near things full, a large disc of bare paper for the sun or moon, fine hatching on the rocks. The picture fills the window; the panels of the game lie over it like sheets of paper. What does not move is painted once for each hour or land and kept (`src/ui/scene.ts`: washes laid down in many thin layers with a wandering edge, the settling of pigment, the grain of the paper); what moves is drawn over it every frame (`src/ui/watch.ts` for the lighthouse, `src/ui/trail.ts` for the walk). Everything is drawn by the code. When the system is set to reduce motion, the pictures keep still: no shaking, no flicker of the lamp or the flames, no lightning and no white flashes.

The sounds are small glassy chimes for a hit, a cleared phrase, a lit stone. Like the metronome tick they are made only of tones above the band the listener analyses, so the microphone may pick them up from the speakers; a test plays them at the listener as loud as a guitar and expects it to hear nothing.

`?hour=3` in the address of a run starts it at that hour of the evening (0 to 5); `?secs=12` makes a run of Freestyle that short (10 to 90 seconds). The screens you play at fill the window and never scroll, down to about 1280 by 600.

## From the instrument

Menu cards can be chosen by strumming Em, Am or C, or playing C, D or E on the piano (**Settings → Choose menu cards from the instrument**); with the voice the number keys choose. A guitar run can be paused by hitting the muted strings twice and then stopping (**Settings → Pause a run by muting the strings**).
