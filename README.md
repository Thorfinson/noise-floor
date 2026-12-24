# Noise Floor

**A guitar, piano and singing trainer that listens to your real instrument, or your voice, through the microphone.** It runs in the browser, in English and in German, and nothing you play or sing leaves your computer.

[**Try it in your browser**](https://thorfinson.github.io/noise-floor/) · [Deutsch](README.de.md) · [Documentation](docs/README.md) · [How it listens](docs/listening.md)

![Today's session: the plan for the day](docs/images/today.png)

## What it is

- **Three tracks: guitar, piano and voice.** Each has its own daily session of about a quarter of an hour (or five minutes, which count as fully), its own songs, games, tools, handbook and path. Switch at the top left, beside the name.
- **A song of the week, and a day around it.** On the guitar you choose a song for the week: one that sits well, one a step further, or one you starred, or your own, pasted as a chord sheet. Press Space and the day takes you through it: warm up (tune in passing, then a song you know in the groove with the band), one focus the song needs (a new chord, its hardest change, its strumming pattern), its next part, and a game as the encore: tonight's night, *Freestyle* or *Dares*, in turn. Today shows the song in its parts, your first and latest recording side by side, and the shelf of songs you can play whole. On the piano the app first adopts your piano's pitch; with the voice it first finds your range.
- **Learning is calm.** One task at a time: first the app waits for every note, then you play with the click, then the whole song at full speed. Hear it first on every rung, loop a few bars, set the tempo in steps of 5 % from 25 % to 125 %, play with the band, or play it as a performance and listen back to your recording, bar by bar. The band is a full one under headphones; through speakers it plays around what the microphone listens for and tells the listener what it plays, so that it is not taken for you (a speaker test of about forty seconds says whether your room allows it).
- **Play as a team.** You strum and the app plays the melody on the piano, or you play the melody and it accompanies you; on the piano the other way round. 83 songs for the guitar and 77 for the piano, with three things to practise: staying together, keeping the time alone, and leading. With headphones the app tells you how close you were.
- **See the hand do it.** A painted hand shows how a chord is built finger by finger, how one chord turns into the next, how to hold the guitar and sit at the piano, a barre, a slide, a bend, the thumb passing under, and how a whole line of a song is played, every note with its finger: slowly first, then at full speed, with one sentence at a time. It is there where the question comes up (a chord picture of a song, a change or a line in a lesson, a page of the handbook), waits until you ask for it, and the lesson stands still meanwhile. **Technique to watch** has all of them on one page. **Settings → Moving pictures of the hand** leaves only the numbered dots.
- **What you learned comes back.** A song you have played from start to end at full speed joins your repertoire and returns after 3, 10, 30, 90 and 180 days, two lines from cold; chords are confirmed again at growing gaps. **Progress** shows the path, your repertoire, and the course of every skill over the weeks.
- **Beyond the notes.** Play motifs of your song back by ear before seeing its tab; strum patterns on muted strings first, then with chords; riffs, power chords, the minor pentatonic and picking patterns on the guitar; both hands on the piano, its music as falling notes, blocks or the staff; words, intervals and a second voice for singing; play freely over a drone, and make chord progressions of your own. Read rhythms in note values, practise hammer-on and pull-off, sing over your own chords with the words over them, and play with a capo or tuned down.
- **The games are not.** At a lighthouse, on a groove, pieces of noise drift in over the sea, each wearing a chord: strum one to strike it, on the beat, and the band goes to the chord you struck; the ringed pieces are the changes of your song, and a chain of clean changes brings the band in, layer by layer. Every day has a night of its own, with a rule of its own. In *Stepping stones* a wanderer crosses the water in time with the click. In *Freestyle* there is nothing to read: you play your own solo over the band, every trick you play is named and scored as in a skate game, and a line ending on the root is banked as a curtain of light in the sky. All are painted like watercolours and fill the window. *Dares* puts your song of the week under pressure you choose (lights out, faster each round, chords called a beat ahead, nothing may slip, one take); *Five notes* is one tune a day to find by ear.
- **Levels are measured, never earned by time spent.** Every chord, change, pattern and line of a song gets a level from what the microphone heard: how fast all strings rang clean, how many clean changes a minute, at what share of full speed.
- **Singing is measured fairly.** The voice is shown on a pitch lane, songs are moved into your range, a note counts within 50 cents of its pitch, by the middle of what you sang, in any octave.
- **Songs free of copyright:** 125 for the guitar (plus 13 exercises and 6 songs in power chords), 200 pieces for the piano (51 also for both hands, 91 for both hands together), 86 to sing (75 with words, the other eleven in solfège), each rated on four levels with the reasons spelled out. Traditional songs, spirituals, carols, Stephen Foster, and Bach, Beethoven, Mozart, Grieg, Joplin. 63 of the chord songs come whole, with every verse and chorus and the words under the chords (two to four minutes each). Fifty-two different ones are winter and Christmas songs, German and English, 10 of them with their words in German and in English: a shelf of their own at the top of the songs from mid-November to mid-January. Add your own as tab, note names, a chord progression, or any song as the chord sheet you copy from a song site: it stays on your computer.
- **A habit without pressure.** The week counts, not an unbroken chain of days; a plan of when you play, made once, goes into your calendar. Leave out steps you do not need, choose the song of the week among three, and keep your progress in a file of your own to take it to another computer.

| | | |
|---|---|---|
| ![A lesson: tab read left to right](docs/images/lesson.png) | ![The lighthouse game](docs/images/lighthouse.jpg) | ![Singing on the pitch lane](docs/images/voice.png) |
| Learn a song, line by line | Noise Floor, the game | Singing on the pitch lane |

## Start

Use it [online](https://thorfinson.github.io/noise-floor/) in Chrome or Edge, or run it yourself (Node.js 20.19 or later, or 22.12 or later):

```
npm install
npm start
```

`npm start` opens http://localhost:5173. On Windows a double-click on `Noise Floor.cmd` does the same. Press **Start today's session** and allow the microphone.

No instrument at hand? **Settings → Show the practice instrument** plays notes, chords and a singing voice for you (keys N, W, M) into the same listener the microphone feeds.

**Before you play:** put the laptop or microphone within about a metre of the instrument. The guitar session starts with the tuner; the piano session measures your piano's A, because an old piano is rarely at 440 Hz; the voice session starts with your range. If nothing reacts, **Settings → Test the microphone**.

## Privacy

Everything runs in your browser. The microphone signal is analysed on the spot and never sent anywhere. When you play a whole song, that take is recorded so that you can listen back; recordings, levels and settings stay in the browser on your computer (**Settings** turns recording off, and **Backup** saves your data to a file). There are no accounts, no tracking and no server. Once opened, the app also works offline.

## What it can hear

The listener was checked against recordings of real instruments and singers, not only synthesized sound: it names 71 of 71 nylon-string guitar notes and 49 of 49 piano keys, tells the chords of 290 of 290 piano chord changes apart (also through a simulated living room and a detuned piano), and on 40 recordings of 29 singers hears 98 % of the singing, with 96 % of its readings within 50 cents of the written-down pitch. What it cannot do, and how to send a recording when it gets something wrong, is in [How it listens](docs/listening.md).

## Songs

Every song that comes with the app is in the public domain; words come only with songs whose words are public domain too. Songs of your own that may not be published can be kept on your computer only: see [Contributing](CONTRIBUTING.md#songs-you-keep-for-yourself).

## Development

```
npm test        # unit tests: listener, singing, play-along, game rules, skills, songbook, piano book, both languages
npm run e2e     # browser checks in Microsoft Edge: the microphone path, the practice instrument, reading sizes, tablets, offline, the voice, German
npm run check   # both, one after the other: about four minutes on a machine with sixteen cores
npm run build   # type check and production build
npm run samples # once: fetch the recordings of real guitars, pianos and voices for the tests (about 680 MB)
```

The tests against real recordings are skipped until `npm run samples` has fetched them. How to add a song, the rules of the house and where things are: [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and licence

MIT, see [LICENSE](LICENSE). Fonts, music sources and the recordings the listener is tested with are listed in [CREDITS.md](CREDITS.md).
