# Noise Floor: a plan for the accordion

A plan, not a build. Nothing under `src/`, `public/`, `docs/` or the existing tests is changed by it. It rests on four pieces of
work that sit beside it:

| What | Where | How to repeat it |
|---|---|---|
| How the accordion is taught: 10+ method books, courses, curricula and apps, 51 sources | `research_notes/accordion/methods.md` | read |
| The instrument facts the app depends on, 52 sources | `research_notes/accordion/instrument.md` | read |
| What the listener, unchanged, hears of 113 real accordion clips | `tests/real/accordionbench.ts`, catalogue `tests/real/accordionclips.json` | `npm run samples -- accordion`, then `npx vite-node tests/real/accordionbench.ts` (add `ROOM=0.5,0.7` for a living room, `V=1` for every clip). The scorecards of this run: `reports/accordion-bench-scorecard*.txt` |
| How much of the app's repertoire an accordion beginner can play, per level, and how to fill four levels | `reports/accordion-repertoire.ts` → `reports/accordion-repertoire.md` | `npx vite-node reports/accordion-repertoire.ts` |
| A painted mockup of seven screens | `mockups/accordion/index.html` (one file, no network) | open it in a browser; keys 1–7 or the arrows switch screens, H hides the strip |

Source ids in this plan: `M…` are in methods.md, `I…` in instrument.md.

Noted on the way, outside this plan's scope: the bench, its catalogue and the fetch entry of an earlier run had already landed on
`main` (d113ef3), but that run's plan, research notes and mockup were lost, because these folders are gitignored and were never
force-added; they were redone here and are force-added. `public/manifest.webmanifest` still says "A guitar, piano and singing
trainer" (section 10).

---

## 1. Which accordion, and why

**This plan covers a piano accordion with a 72-bass Stradella left hand and 34 treble keys (G3–E6), with three treble reed
ranks and a single-reed 8′ ("clarinet") register.** Asked which accordion is meant, the answer was first "None yet, you choose"
and later "Piano accordion"; the size and the reeds were left to this plan. The reasons:

- **The right hand is the keyboard the user already plays.** A piano accordion's treble side is a piano keyboard [I2]. The app's key
  pictures (`src/ui/draw.ts` `keyboard`), five-finger positions and the piano book's melodies carry over, and so does the user's
  piano reading.
- **Push and pull give the same note** ("piano accordions are unisonoric" [I2]). The listener can judge a key without knowing which
  way the bellows move. On a diatonic push-pull instrument (Steirische, Club, melodeon) each button gives two notes [I13], so every
  fingering would need a bellows-direction mark, and the app could not tell a wrong button from the right button in the wrong
  direction. Diatonic instruments also make many keys impractical [I13].
- **A chromatic button accordion (C or B system)** has the same Stradella left hand but a 3–5-row button grid on the right [I11]
  [I12]. It would throw away the user's piano keyboard for no gain to the microphone.
- **72 basses is the smallest size with every Stradella row for every root.** A 72-bass has 12 columns (D♭ to F♯) and all six rows:
  counterbass, bass, major, minor, seventh, diminished [I1]. The common 48-bass (12×4) has no seventh and no diminished row [I1],
  and 22 chord symbols of the app's public repertoire include sevenths (section 7). 60-bass has the seventh but not the diminished
  row [I1]. A 120-bass (41 keys, 9–12 kg [I19][I23]) adds nothing a beginner needs and is heavy for an adult beginner.
- **34 keys G3–E6 hold every tune of the app.** Every public tune fits as written or one or two octaves away (section 7).
- **Weight and price.** A 34/72 is about 7.4 kg (Hohner's figure [I18]; a shop says 7–9 kg [I23]); shops call 30/60 or 34/72 the
  sensible adult start [I23][I24].
- **Reeds.** Either a dry LMH set (like the Hohner Bravo III 72: 3 treble ranks, 5 registers, no musette [I18]) or an LMM set with a
  musette (two middle reeds beating). Both have the single-reed 8′ register the reed check and the first lessons use (section 5).
  Which one is a decision for the user (D3); the bench shows the listener copes with both, with one rule (section 4, case H).

What follows says "accordion" for this instrument.

## 2. A fourth track, or a variant of the piano track?

This is the user's decision. **Recommendation: a fourth track, `'accordion'`, that borrows the piano's parts where they fit.**

| | Fourth track (`Instrument = … \| 'accordion'`) | Variant of the piano track |
|---|---|---|
| Left hand | Its own book, lessons and skills for 72 buttons that cannot be seen while playing | Bolted onto a track whose left hand is a keyboard |
| Progress | Measured separately: "C chord on the buttons" is not "C chord on the keys" | `p.` skills would be credited by an accordion, and the reverse, though the hands do different things |
| Bellows | A skill family of its own (turns, evenness, shake) | No place for it in the piano's path |
| Right hand | Re-uses the piano's keyboard drawing, five-finger material and melodies | The same |
| Cost | Every place that branches on the instrument must name the accordion: 44 files under `src/` name it (a grep for `'piano'`, `'voice'` and `Instrument`), and section 10 adds those that branch on the piano's `p.` prefix or a piano flag | Fewer branches, but every piano screen would grow an "is it the accordion?" branch |
| Risk | Silent fallbacks to guitar behaviour must be found (section 10 lists them) | Piano screens and tests break when the left hand changes |

The methods agree that the bass side, the bellows and two hands with different jobs are the accordion's own subject
(M1, M10, M23, M39), which is what a track is in this app.

## 3. What the research says, and what the plan adopts or rejects

Methods and courses agree on the order: bellows and air button first, then the marked C bass found by touch and the C major
chord beside it, then G and F (three neighbouring columns), minor and seventh rows, a waltz and a polka early, alternating bass
and counterbass after the basic oom-pah, the diminished row last; bellows changes are planned and written into the music
(methods.md §4, [M1][M10][M21][M23][M37][M38][M39]). Only two tools listen through a microphone at all: Accodrive (single notes;
chords "planned") and QuetschnApp (a Graz thesis prototype for the Steirische, three notes within one octave, held 219 ms) [M42]
[M43]. **No tool tells a bass button from a chord button, times the hands against each other, or hears the bellows.** That gap is
what an accordion track in Noise Floor can fill.

| | Adopted | Source |
|---|---|---|
| A1 | The first screen is air button and bellows only: open, close, a held C, even loudness. | M1, M10, M22, M25 |
| A2 | The C bass is a touch landmark with an explicit "eyes off" step; the app asks once which other buttons are marked on this instrument (A♭ and E are common, others vary). | M32, M33, M35, M36; I1, I3 |
| A3 | Left-hand order: C bass + C major, oom-pah over C, G, F; minor; seventh; waltz; alternating bass and counterbass; diminished last. Seventh before minor is an allowed swap. | M1, M21, M37 |
| A4 | The first two-hand pieces are a polka/oom-pah in 2/4 and a waltz in 3/4. | M1, M5, M9 |
| A5 | Every line carries bellows marks from day one; turns every 2–4 bars at first, later at phrase ends, never inside a held note. | M1, M23, M38, M39; I8, I48 |
| A6 | Notation: letters for the bass side (C, M, m, 7, d; counterbass underlined), the bass-clef staff later. | M34, M10; I8, I5 |
| A7 | Lessons wait for the right sound (calm); games add tempo pressure. | M43, M42 |
| A8 | Skills are measured on the conservatory's own criteria: where the bellows turn, how even and quiet the turns are, independence of the hands, register. | M39 |
| A9 | Each hand alone before both, one hand per screen. | M1, M25, M36 |
| A10 | Pitch is judged by pitch class and chord quality, not by the written octave of a bass note. | M40; I1 (fixed chord band) |
| R1 | Rejected: watching the left hand or a bass board while playing. The picture comes before the task and then hides. | M6, M32, M43 |
| R2 | Rejected: matching the written bass pitch literally (Stradella notation is "in principle Griffschrift"). | M40 |
| R3 | Rejected: theory-first front matter (5 pages before the first note in Alfred). | M1, M10 |
| R4 | Rejected: Griffschrift and button-system shape pedagogy; push and pull sound the same here. | M17, M19, M39 |
| R5 | Rejected: delayed human feedback as the main loop; the point of the app is the microphone. | M20, M22, M28 |

## 4. What the microphone hears: the bench over real recordings

**The bench runs real recordings through the listener as it is** (`src/audio/listener.ts`, unchanged, no threshold touched), set
up only as a screen could set it up: what it waits for, which chords it chooses from, the piano's voicing with `anyOctave`, and
the YIN pitch path of the tuner and the voice. 113 clips: one Italian piano accordion (Freesound "Cellini" pack, CC0: 12 bass
buttons, 12 major and 12 minor chord buttons, 41 keys), a chromatic button accordion's runs and tune (Wikimedia Commons,
CC BY-SA 3.0), a C-major scale in five registers and a held C4 under the bellows (Commons, public domain), musette keys of a
Giulietti (CC BY-NC 3.0), 15 keys held across a bellows reversal (Toriana, CC BY-NC 4.0), right-hand chords in a musette register
(CC BY 4.0), a laptop recording (CC BY 3.0). Source, licence and author for every clip are in `tests/real/accordionclips.json`;
the clips are fetched into `tests/real/accordion/` and never committed. No licensed recording of a seventh or diminished
**button**, or of an oom-pah with known chords, exists; as agreed, those cases are **composed from real clips of the same
accordion** (three real keys for a button; the recorded bass and chord buttons in turn for the oom-pah).

The scorecard of this run, case by case ("room" = `ROOM=0.5,0.7`, a living room with a small microphone):

| Case | Heard | Not heard, or heard wrong | Room |
|---|---|---|---|
| **A. Right hand, single keys, dry L+M (16′+8′), 41 keys** | YIN: every key steady (spread 0.3 cents), held by the voice's hold rule 41/41 | **The 16′ reed's octave is reported, not the key**: note path 34/41 an octave low free, 32/41 when the key is waited for; YIN 41/41 an octave low | 32/41 an octave low, 1 missed |
| A. Musette MM, 10 keys | note path 10/10 right; YIN 9/10 right, held 10/10, spread 0.3 cents | YIN 1 an octave low | the same |
| A. 15 keys of a third instrument (pull) | note path 13/15 free, 14/15 waited for; YIN 14/15, held 15/15 | 1–2 missed | 13/15, 1 other note |
| A. Extra onsets | — | every dry key gives 2–3 onsets (attack in two stages, key release); 5 of 41 also get a second *note* (F3 heard as F2, then F3) | 38/41 with more than one onset or note |
| **B. Melodies** (chromatic up and down 31 notes, a tune of 8, a scale of 15, a laptop clip of 3) | free: every note right; waited for in turn: every note taken | 0–3 extra notes per clip, mostly a repeated note reported again | descending run: 1 note missed (F5), after which a strict in-turn wait stalls (7 of 31 taken); everything else holds |
| **C. Stradella bass buttons, 12** | YIN reads the right pitch class 12/12, at the fundamental (A♯1 to A2) | note path: right pitch class 11/12 but reported in octaves 2, 3 or 4 (the bass reeds sound several octaves at once [I1]); **while chords are waited for, 7 of 12 lone bass buttons are taken for a chord, each for its own major chord** (A, A♭, B, B♭, D, G, F♯: the verbose scorecard) | note path 10/12; the rest the same |
| **D. Chord buttons as recorded, 12 major + 12 minor (staccato, 0.2–0.5 s)** | piano voicing, the song's chords: 21/24; choosing among the button's own column (M m 7): 22/24 | 2 not heard at all (E♭m, Gm: the shortest clips), D♭ taken for A♭ once; the note path alone hears one note (mostly the root) 24/24 | 21/24 |
| **E. Seventh and diminished buttons, composed from three real keys, 12 each** (plus 12 major, 12 minor) | major, minor, seventh: 12/12 with the piano voicing; diminished 12/12 when the button's own keys are given as `keys:` candidates | the app's chord library has no Stradella diminished (root, ♭3, 6, no fifth) | diminished 11/12 |
| F. Right-hand chords in a musette register, 5 | 2–3 of 5 | 2 not heard | 3–4 of 5 |
| **G. Oom-pah and waltz, composed from the recorded bass and chord buttons** (polka C F G at 100 and 132, alternating bass, A minor, waltz C F G at 132, waltz G D7) | every bass 8/8, every chord 8/8 or 16/16, in every case | **a bass stroke is taken for a chord 3–7 times in 8**, and a note is reported at every chord stroke | taken for a chord 2–8 times in 8 |
| **H. Registers: one scale in five registers** | M (one reed): 8/8; MM (two reeds 17 cents apart): 7/8 note path, YIN 8/8 in its octave, spread 1.0 cents; L alone: 7/8 | **with a 16′ reed and an 8′ together the octave goes**: LMM 2/8 right (5 an octave off), LM 3/8 (4 off); YIN puts 1 of 8 in its octave | M 7/8, MM 8/8, LMM 4/8, LM 2/8, L 6/8 |
| **I. Bellows reversal inside a held key, 15** | a loudness dip at every reversal: 15.8 dB in the middle (10.3 to 51.2), 240 ms below −6 dB (30 to 900 ms); YIN keeps reading (longest gap 21 ms), push against pull 2.2 cents apart, the voice's hold rule holds before and after 12/15 | **the note path fires an onset at 10/15 reversals** and reports the same note again (4) or another note (4) | dip 16.9 dB (9.3 to 39.3), 220 ms; onset at 6/15 |
| I. Bellows effects on one held C4 | swell: one note; YIN steady (spread 0.8 cents) | **shake** (fast reversals): 53 dips, 39 onsets, 33 notes flipping C4/C3; **accents**: 21 onsets, 12 notes all an octave low; YIN put the swell and the accents an octave low too | shake: 21 onsets, 20 notes |
| **K. Tuner step (the piano tuner's own rule: strongest partial within 5 semitones, 12 readings within 6 cents; and YIN)** | dry L+M: settles 41/41 after 0.25 s, A = 441.3 Hz (YIN 441.4); third instrument 14/15, A = 444.5 Hz | **musette: settles only 5 of 10** (readings spread 15 cents, up to 30); YIN reads the pair steadily at A = 443.4 Hz (their mean, sharp, as [I28] predicts) | dry 41/41; musette 6/10 |

**Listener changes the scorecard implies.** None is made here; none needs a threshold changed. Each has its own check in the
build order (section 11).

| # | Finding | Change | Where |
|---|---|---|---|
| L1 | A lone bass button is taken for its major chord (C: 7/12); a note is reported at every chord stroke (G) | **A bass-or-chord decision.** YIN reads every bass button's fundamental (12/12, all below 120 Hz), while chord reeds sit in a fixed band from about F♯3 (185 Hz) up [I1]. First try it at screen level: a stroke with a YIN fundamental under ~130 Hz is a bass, a chord event without one is a chord. Move it into the listener (a `low` field on `ChordEvent`, or an `onBass` event) only if the screen-level rule fails on the bench | a new `src/core/stradella.ts` (judging); `src/audio/listener.ts` chord matching (around `chordCandidates`, line ~1264) only if needed |
| L2 | A 16′ reed makes both paths report the octave below (A, H) | **Judge right-hand notes by pitch class** in accordion lessons: `expected` gets every octave of the note (the bench's `anyOctaveOf`), as the piano's `anyOctave` already does for chords. No listener change; the screens set it | accordion lesson screens; `src/screens/keys.ts`-like setup |
| L3 | A bellows reversal fires a new onset 10/15 and re-reports a note 8/15 (I) | **A bellows-turn rule**: a dip of 9 dB or more, from 30 ms to about 1 s long (the bench measured 30–920 ms), with the same YIN pitch class before and after, is a turn, not a note. Reported as its own event so lessons do not count a re-struck note and games can score turns | a new `src/audio/bellows.ts` reading `onLevel` and `onPitch` (the listener itself unchanged) |
| L4 | A shake gives 39 onsets and 33 octave-flipping notes on one key (I) | The same module counts a shake (dips at 4–10 a second, steady pitch class) and the lesson ignores notes inside it | `src/audio/bellows.ts` |
| L5 | No Stradella seventh or diminished shape in the chord library (E) | **Stradella chord ids**: major/minor as now, seventh = root, 3, ♭7 (no fifth), diminished = root, ♭3, 6, each as a three-key voicing in the chord band. Today's `keys:` candidates already hear them (12/12) | `src/music/theory.ts` (chord table), or `keys:` ids built in `src/core/stradella.ts` |
| L6 | Staccato chord buttons of 0.2–0.3 s are sometimes not heard (D: 2/24) | None now. Lessons hold chords; the games' fastest tempo is set from the user's own instrument (D10) | — |
| L7 | The piano tuner's rule does not settle on musette (K: 5/10) | **The reed check reads in a one-reed register** with the piano tuner's partial path, YIN as fallback (section 5) | `src/screens/tuner.ts` new `accordion()` mode |
| L8 | YIN starts at 55 Hz (`yin.ts` `fmin`) and the note path at D2 (`minMidi = 38`); some basses go down to E1, 41 Hz [I44] | None: the pitch class still comes from the upper bass reeds (C). Noted for the docs | — |

Two lessons from the earlier instruments hold again: **a chord-shaped sound read as one note** (a chord button read as its
root by the note path, D) and **octave confusion** (A, C, H, I). The third, **a hold rule broken by vibrato**, does not
happen: musette beating leaves YIN within 0.3–1.0 cents (A, H) and the voice's hold rule holds 10/10.

## 5. The tuner step and the hearing check, for an instrument nobody retunes

The player cannot retune an accordion; only a technician files reeds [I27][I39]. Musette reeds are detuned on purpose (0.5–7 Hz
beat at A4 [I27][I28]). So:

**The tuner step becomes a reed check: the app adopts the accordion's pitch, it never asks for a change.** This is what the
piano mode of the tuner already does for an old piano (`src/screens/tuner.ts` `piano()`, which sets `store.settings.pianoA4`).
- *What the player does:* sets the clarinet register (one 8′ reed), opens the bellows slowly and holds the A above middle C.
- *What is measured:* the piano tuner's own rule on the partial path (strongest partial within five semitones, 12 readings within 6
  cents). The bench: settles on 41/41 dry keys in 0.25 s; YIN agrees within 0.1 Hz. In a musette register it settles on only 5/10
  keys, so the screen asks for the clarinet register and, if the readings still wander, takes YIN's steady middle.
- *What is stored:* `settings.accordionA4` (a used accordion is often A = 442, which reads +8 cents [I27]).
- *What it may also show, as information only:* keys whose push and pull reeds disagree (the bench measured 2.2 cents in the
  middle; a bad valve can shift a reed up to 10 cents [I38]) — "a technician's job, not yours"; the musette's beat rate — "that is
  how it should sound".
- *How often:* once per instrument, and again from Tools. A reed moves 2–3 cents for an 11 °C change [I38], under what most ears
  hear (about 3 cents [I38]); the session's warm-up (Long breath, held notes) re-reads the A quietly with YIN and asks for a reed
  check only when it is more than 5 cents off. (The piano asks every session because a piano drifts with the seasons.)
- Mockup screen 7 shows it.

**The hearing check** (`src/core/checkrun.ts`, `src/screens/check.ts`) asks what the accordion will be asked in lessons, and
checks that this room and microphone hear it:
- right hand in the clarinet register: C4, E4, G4, judged by pitch class (L2);
- left hand: the C bass, then the C chord button, then G bass and G7, then F bass and F: each must be heard as *bass* or *chord*
  (L1), the chord matched among the Stradella shapes (L5);
- one held note opened, turned and closed: the turn must be found (L3).
Its advice texts for the accordion: set the clarinet register, keep the bellows steady, put the microphone 1 m in front.

## 6. Learning design

One task per screen, one sentence saying what to do, a big picture, then the picture hides (R1). The lesson waits until it has
heard it right (A7). Mockup screens 3 and 4 show the left-hand and both-hands lessons.

**The ladder** (the path, `learningPath('accordion')`), from the methods' order (A1–A5):

| Stage | What | How the microphone knows |
|---|---|---|
| 0 Breath | air button; open and close; one held C at even loudness; a turn at the mark | level (`onLevel`), a turn (L3), YIN steadiness |
| 1 C at home | C bass by feel (finger 3), C chord (finger 2), oom-pah C M in 2/4 | bass or chord (L1), the beat |
| 2 Three columns | G and F, then G7 (the V7 is the natural fifth chord on a Stradella; `harmonize()` never gives it) | L1, L5 |
| 3 Right hand | C position, five notes; the piano's five-finger material | pitch class (L2) |
| 4 Both hands | Ode to Joy, Hot Cross Buns, Twinkle with C M / G 7 under the tune; bellows marks | both at once: notes + bass/chord |
| 5 Minor row | Am, Dm, Em; A minor tunes | L1, chords |
| 6 Waltz | bass–chord–chord in 3/4 | L1, the beat |
| 7 Alternating bass, counterbass | root then fifth or counterbass | YIN pitch class of the bass |
| 8 Bellows craft | turns at phrase ends, even loudness, the shake | L3, L4, level |
| 9 Diminished row, registers | passing dim chords; clarinet, bandoneon, master | L5; L2 per register |

**Notation** (A6): bars of large letters (C M C M, with finger numbers and beat dots), the counterbass underlined, a bellows mark
over the line ("open ◁▷" / "close ▷◁" with the change at a bar line, mockup screens 3–4). The bass-clef staff comes in when the
app's `notation` setting turns it on, as for the piano. SMuFL's accordion push/pull glyphs [I17] can replace the triangles later.

**Skills and levels.** Accordion skills carry an `a.` prefix, as the piano's carry `p.`: `chord:a.C` (a chord button),
`pair:a.C>G7` (a change between buttons), `beat:a.oompah-2-4`, `bar:a.<piece>:<n>`. Two new kinds: `button` (a bass or chord
button found by feel, `button:a.Cb`, `button:a.CM`) and `bellows` (`bellows:a.turn-on-bar`, `bellows:a.even`, `bellows:a.shake`).
A level is granted only for what the microphone heard, as now. A piece's level comes from an `accordionProfile` in
`difficulty.ts` (the rule in section 7).

**Today.** A session for the accordion: Long breath (2 min) → Left hand → Right hand → Both hands → a game (mockup screen 2).
The song of the week works as for guitar and piano (`week.ts` `hasWeek` must include the accordion).

## 7. Repertoire: what can be played as it is, per level, and how to fill four levels

Counted by `reports/accordion-repertoire.ts` from the app's own books (`src/music`, read-only). Only public material: the
private-song folder `src/music/private/` is gitignored and absent, so `PRIVATE_SONGS` holds 0 and every piece counted is public
domain (a private song could only add a title, artist and chord order, never a tune). "Playable as it is" means every chord is one
Stradella button (major, minor, seventh or diminished) **and** the tune fits the 34 keys G3–E6, as written or one or two octaves
away.

**Per book, by the book's own level:**

| Book | pieces L1/L2/L3/L4 | with a tune | chords all one button | melody only | **playable as it is** L1/L2/L3/L4 (all) |
|---|---|---|---|---|---|
| Songbook (guitar) | 21/21/17/10 = 69 | 62 | 46 | 23 | **13/12/9/5 (39)** |
| Piano book | 20/24/40/26 = 110 | 105 | 44 | 66 | **4/13/20/2 (39)** |
| Voice book | 10/14/10/9 = 43 | 43 | 0 | 43 | **0 (0)**: no chords |
| All books | 222 | 210 | 90 | 132 | **78** versions |

Unique songs (222 versions are 100 songs): **39 playable as they are**, 17/12/10/0 by their easiest book level.

- **Chords are no obstacle.** The public repertoire uses 22 chord symbols, all of them one button: A A7 Am B7 B♭ Bm C C7 Cm D
  D7 Dm E E7 Em F F♯ F♯m Fm G G7 Gm. No song needs a two-button combination or a simplification, and none uses a diminished
  chord. The mappings for chords the chord library knows but no public piece uses (Am7 = A bass + C, Cmaj7 = C bass + Em, sus and
  add9 → the major button, power chords → the major button) are in the report's Table 3.
- **Range is no obstacle.** Every tune fits 34 keys; 21 versions need an octave shift. 41 keys would add nothing.
- **What limits the count is missing tunes and missing left hands**: 7 chord songs have no tune in the app (Scarborough Fair,
  Greensleeves, Canon in D, Danny Boy, Shenandoah, The Water Is Wide, Four chords), and 132 versions are melody only.
- **The book levels do not fit the accordion.** The same song is easy on guitar and demanding on piano (Joshua), or the reverse
  (Go Down Moses); guitar levels measure barre chords and picking.

**An accordion level.** A points rule in the style of `difficulty.ts`: left hand (buttons, rows beyond bass + major, column span on
the circle of fifths, changes per bar) and right hand (range, largest leap inside a phrase, notes per second, black keys); ≤3
points → 1, ≤6 → 2, ≤9 → 3, more → 4. The rule, one documented change (a leap after a note held a second or more is not counted:
it measured the jump between phrases) and a sensitivity table are in the report.

**Filling four levels evenly** (target 100 / 4 = 25 songs a level):

| Step | Songs added | L1 | L2 | L3 | L4 |
|---|---:|---:|---:|---:|---:|
| 1. Playable as they are | 39 | 6 | 17 | 12 | 4 |
| 2. + melody-only pieces with a left hand from the app's `harmonize()` (I, IV, V, vi: one button each) | 48 | 26 | 32 | 19 | 10 |
| 3. + chord songs without a tune, as left-hand accompaniment (the app plays the tune) | 6 | 26 | 37 | 20 | 10 |
| 4. + simplified chords | 0 | 26 | 37 | 20 | 10 |
| 5. + tunes with many black keys moved to C, F or G | 0 (5 move down) | 28 | 37 | 19 | 9 |
| 6. + second, harder arrangements (alternating root–counterbass; a passing diminished chord where the tune is chromatic): pieces, not new songs | 16 pieces | 28 | 37 | 25 | 19 |

- **Left out:** 7 classical tunes that leave their key so often that `harmonize()` gives no chords (Für Elise, In the Hall of the
  Mountain King, Bourrée in E minor, Rondo alla turca, The Wild Horseman, Habanera, Boccherini's Minuet). Nothing is left out for
  speed or range. 122 versions are duplicates.
- **Songs alone cannot fill four levels evenly: after step 5 they stand at 28/37/19/9.** Level 2 is over-full and level 4 short.
  The even fill is reached in *pieces* (a song in the arrangement the book holds), with two measured moves and one addition:

  | | L1 | L2 | L3 | L4 | pieces |
  |---|---:|---:|---:|---:|---:|
  | after step 5 (songs, one piece each) | 28 | 37 | 19 | 9 | 93 |
  | a. 10 level-2 songs are held only in their harder second arrangement, which rates level 3 (the report measured 30 songs that reach level 3 this way; step 6 took 6) | 28 | 27 | 29 | 9 | 93 |
  | b. + the 10 measured level-4 arrangements of step 6 (7 with alternating root–counterbass, 3 with a passing diminished chord), beside the songs' plain versions | 28 | 27 | 29 | 19 | 103 |
  | c. + a composed Stradella left hand for 6 of the 7 left-out classical tunes (their right hands alone score 6–7 points, so any left hand worth 4 puts them on level 4; their scores' left hands are public domain) | 28 | 27 | 29 | 25 | 109 |

  That is 25–29 pieces a level, all public domain. In reserve, not rated yet: bellows-shake arrangements of 29 tunes with runs of
  repeated notes, and waltz-bass arrangements of 17 songs in triple time. The song lists per level are the report's Table 6.

## 8. Games

**Every existing game stays.** How each carries over:

| Game | For the accordion |
|---|---|
| Noise Floor at the lighthouse (runs, `nf.ts`; on a groove, `nightrun.ts`) | finger gym = the piano's five-finger patterns (right hand); "changes" = button changes (`pair:a.`); song run = accordion pieces; the Mute = a scale key by key, then the bass row C–G–D–A found by feel |
| Stepping stones (`stride.ts`) | every stone is one stroke: a bass on the beat, a chord off it |
| Dares | the song of the week with the band; Lights out drops the letters under the line; Called deals the buttons a beat ahead |
| Five notes | by ear, with the right hand (pitch class, L2) |
| Freestyle | stays guitar only, as now; an accordion version is not part of this plan |

**New games that only the accordion can have.** Each is built on what the instrument has and the other three do not: the
bellows, a held tone that swells, a left hand that keeps a band going with buttons it cannot see.

**G1 Paddle steamer: the left hand is the engine** (mockup screen 5). A night river; the stern wheel turns on the oom-pah: bass on
the beat drives the piston down, the chord off the beat brings it up. The pilot calls the next chord two bars ahead ("G7 at the
bend"); the button map is hidden. Lamps are lives: a wrong button or a stalled stroke puts one out. At a fork the player chooses:
the calm channel at ×1, or the fast channel with alternating bass at ×2, taken by playing the G bass on beat 3 at the fork light.
- *Measured:* each stroke's kind (bass: YIN fundamental below ~130 Hz; chord: chord event, Stradella candidates of the called
  column) and its time against the click (the listener's 0.2 s lateness taken off as in the other games). Bench: bass 8/8 and
  chords 8/8 in every oom-pah and waltz case; L1 is required first (bass taken for a chord 3–7 in 8 today).
- *Not a reskin:* no other game asks for two different kinds of sound in alternation from one hand, by feel; the stake is
  anticipating a column jump without looking, and the risk choice of the alternating bass.

**G2 Long breath: the bellows is the throttle** (mockup screen 6). A ferry in fog past a sleeping village. One held note or chord:
the lamp's reach is how loud the microphone hears it. A target loudness curve runs along the passage: swell to light the buoys
in the fog, stay quiet past the village (three windows are the lives; too loud wakes one). An air meter shows how much bellows
is left; the turn must fall on a marked bar line, quietly.
- *Measured:* loudness from `onLevel` (on an accordion only the bellows sets it [I2]); pitch steadiness from YIN (0.8–3 cents on
  real held notes); each turn by L3 (a dip of 9–51 dB, found at every reversal on the bench, in the room too) and whether it falls
  on the mark.
- *Not a reskin:* no existing game uses loudness over time as the control, or a resource (air) that belongs to the instrument;
  the choice is between a long, risky breath to the far buoy and an early, safe turn.

**G3 Dark board: find it by feel.** The bass side in the dark. The caller names a button ("E7", "B♭ bass", "counterbass of
G"); the player has a few beats to sound it, eyes off; the board is shown only after a miss. Streaks raise the tempo and widen the
circle of columns asked; a run ends after three misses.
- *Measured:* bass or chord (L1), pitch class of the bass (YIN, 12/12), the chord among the four rows of that column (D: 22/24
  among its own column; E: 12/12 for every row).
- *Not a reskin:* it trains the one skill only the accordion has, a hand that works blind on 72 identical buttons; the methods
  teach it (A2) and no app checks it [M42][M43].

**G4 (later) Signal lamp: the shake as a code.** Short and long bursts of bellows shake send a signal to a passing ship. Measured
by L4 (dips at 4–10 a second with a steady pitch class). Not a reskin: the shake is a bellows technique with no counterpart on
the other instruments.

## 9. The practice instrument and the synthesized accordion

The practice instrument (`src/ui/practice.ts`) plays what the screen waits for, so the app can be tried without an accordion,
and the unit and browser tests use the same sound. A synthesized accordion in `src/audio/synth.ts`:
- **a free reed:** "two puffs per cycle", rich in harmonics up to about 10 kHz [I34][I30]; no decay while the bellows move;
- **ranks:** L (16′), M (8′), H (4′) per register; musette = a second M detuned by 0.5–7 Hz at A4 [I27][I28];
- **bass button:** the root in two or three octaves from C2 [I1]; **chord button:** its three notes in the fixed band
  F♯3–F4 [I1] (seventh without fifth, diminished = root, ♭3, 6);
- **bellows envelope:** attack 60–90 ms with the bellows already moving, about 400 ms when the bellows start after the key [I31];
  a turn = a dip of 10–15 dB for about 200 ms (the bench's middle values); loud playing flattens a little [I30][I33].

The lesson of every earlier instrument stands: synthetic tests pass where real recordings fail. So every listener step (L1–L5)
is accepted only on the real bench (`tests/real/accordionbench.ts`), with the synth used for unit tests and the practice
instrument.

## 10. Every part of the product, mapped to files and functions

Line numbers are from the code as it is (`src/`, `public/` and `docs/` are unchanged since the base of this plan). **Compile:** adding
`'accordion'` to the union breaks the build here, which is safe. **Silent:** compiles, but quietly behaves as guitar or drops the
accordion: the risky ones.

**The instrument type and settings**

| File | Functions / lines | Change |
|---|---|---|
| `src/core/store.ts` | `Instrument` (:7) | add `'accordion'` |
| `src/core/store.ts` | settings validation `oneOf('guitar','piano','voice')` (:332) | **Silent**: a saved `'accordion'` is rejected on load. Add it |
| `src/core/store.ts` | `lessonHowOff` shape (:359), `perInstrument` (:374) | **Silent**: an accordion key is dropped on load. Add it |
| `src/core/store.ts` | `DEFAULTS` (:233), `Settings` | `accordionA4: 440`, `accordionMarked: string[]` (marked buttons), `accordionRegister` |
| `src/core/takes.ts` | `keyOf` (:21) | works as is (`${inst}:${id}`) |

**Navigation, home, basics**

| File | Functions / lines | Change |
|---|---|---|
| `src/main.ts` | instrument menu list (:384), its click handler (:395, **silent**: anything else becomes guitar), `names` (:380, untyped), labels (:177, :253, :339), `toolHome` (:193), routes (:72–99) | menu entry and icon; routes `#/accordion/...`, `#/buttons`, `#/tuner/accordion`, the new games |
| `src/screens/home.ts` | `dataset.inst as Instrument` (:148, **silent** cast), :40, :190–193, :223 | accordion home |
| `src/screens/basics.ts` | `CHAPTERS` (:897, **compile**), `ORDER` (:927, **compile**), `INSTRUMENTS` (:928), `instName` (:929), :991 | accordion chapters (bellows, the bass side, registers) |
| `src/screens/frame.ts` | :19 | header label |

**The listener and audio**

| File | Functions / lines | Change |
|---|---|---|
| `src/audio/listener.ts` | `voicing: 'guitar' \| 'piano'` (:188); where the voicing is read: `voicing === 'piano'` (:1235), a cache key holding it (:1244), :1303, :1331 (anything not `'piano'` is treated as the guitar) | accordion screens use `voicing = 'piano'` with `anyOctave` (the bench's setup); no new voicing needed. L1 only if the screen-level rule fails |
| `src/audio/bellows.ts` (new) | turn and shake from `onLevel` + `onPitch` | L3, L4 |
| `src/audio/synth.ts` | `tone` (:38, `piano` flag :46–59), `strum` (:119), `voiceTone` (:208) | `reedTone`, `stradellaBass`, `stradellaChord` (section 9) |
| `src/audio/engine.ts` | `simNote`, `simChord`, `simVoice` (:640–668) | accordion flags |
| `src/audio/songsound.ts` | `instrument` flag (:17), :61, :64, `m.piano` (:90–91) | the song player's accordion sound |
| `src/audio/backing.ts`, `band.ts` | piano timbre (:39, :47; :351, :464) | none (the band stays) |

**The practice instrument**

| File | Functions / lines | Change |
|---|---|---|
| `src/ui/practice.ts` | `SimTarget` (:11–15), `setSimTarget` (:22), `simPlay` (:26), `voiced()` (:60), the bar's label (:71, **silent**: else "guitar muted") | `accordion` targets: key, bass, button, held tone with a turn |
| `src/ui/dom.ts` | :80, :101, `chordName(…, voicing === 'piano')` (:124), :138 | accordion chord names (C M, G 7) |

**Books, levels, path, review, week**

| File | Functions / lines | Change |
|---|---|---|
| `src/music/accordionbook.ts` (new) | `AccordionPiece`, `accordionBook()` | built from the songbook and piano book (steps 1–6 of section 7), public only |
| `src/music/difficulty.ts` | `finished()` (:249, **silent**), `chordKey` / `pairKey` `p.` prefix (:290, :292) | `accordionProfile`; prefix `a.` |
| `src/music/path.ts` | `learningPath` (:136; voice :139, piano :174, guitar default **silent**), `p.` prefix (:122), the level of a piece, `LEVELS[prof.level]` (:223) | the ladder of section 6 |
| `src/music/review.ts` | `songSkills` (:33), `lineCount`, `everything`, `done` (to :91, **silent**), `repertoire` (:166) | accordion branches |
| `src/music/week.ts` | `hasWeek` (:48, **silent**: no week for a fourth), `materialOf` (:72, null) and the week functions (:79–169) | include the accordion |
| `src/music/labels.ts` | :16, :37, :50–66, :83 (`p.` prefix, "on the piano") | `a.` labels |
| `src/music/rhythms.ts` | `rhythmKey` (:62) | `a.` beat keys (oom-pah, waltz) |
| `src/music/theory.ts` | `alike`, `chordName`, `strumIs` (:233, :310, :317, :346) | Stradella shapes (L5) |
| `src/music/material.ts` | `piano: boolean` (:109, :139, :149) | an instrument field instead of a boolean |
| `src/core/skills.ts` | `SkillKind` (:11), `KINDS` (:44, **compile**) | kinds `button`, `bellows` |
| `src/screens/skills.ts` | `trainers` (:26–29), `songsOf` (:87–89, **silent**), :118, :135 | accordion skills page |

**Session, Today, lessons, songs**

| File | Functions / lines | Change |
|---|---|---|
| `src/screens/session.ts` | `instrumentOf` (:97–101, **silent**: unknown prefix → guitar), `currentId` (:111), `withIntro` (:231), :270, :274, :451–464, `nextAfter` (:501), :594 | `a.` → accordion; the day of section 6 |
| `src/screens/today.ts` | `shelf`, `chooseView` (:78–106, **silent** guitar default), :126, :147, :160, :186, :203 | the accordion's day |
| `src/screens/learn.ts` | `m.piano ? 'piano' : 'guitar'` (:102, **silent**), `pianoLesson` (:1708) as the precedent | `accordionLesson` |
| `src/screens/accordion.ts` (new), `src/ui/stradella.ts` (new) | the lesson screens; the button picture (grid, dimple, finger numbers, the 72-button map) | mockup screens 3–4 |
| `src/screens/keys.ts` | `keyCheck` (:36), `piano: true` (:161, :165) | precedent for a `buttonCheck` |
| `src/screens/songpage.ts` | `chordPic(piano)` (:82), :90 (**silent** guitar), :91, :365 | accordion chord pictures (C M) |
| `src/screens/library.ts` | :53, :57, `open` (:68), :222, :447–449, :535 | accordion lessons |
| `src/screens/repertoire.ts` | `lessonHref` (:28, **silent**), `{guitar, piano, voice}[inst]` (:171, **compile**), :20, :170, :200 | accordion |
| `src/screens/ear.ts` | voice return (:270), piano else guitar (:272, **silent**), :323 | right-hand ear training |
| `src/screens/compose.ts`, `rhythm.ts`, `tools.ts` | compose :52, :136–137, :205; rhythm :85, :160 (**silent** mute); tools :153, `pianoA4` vs `a4` (:171), :216 | accordion A, the reed check in Tools |
| `src/screens/trends.ts`, `thennow.ts`, `takepanel.ts` | pass-through and casts (:18; :23, :72, :102, :110; :43) | none beyond the type |
| `src/screens/sing.ts`, `voicelist.ts` | voice only | none |

**Games**

| File | Functions / lines | Change |
|---|---|---|
| `src/game/run.ts` | `RunType` (:14), `isPianoRun` (:15), `isVoiceRun` (:16) | run types `abuttons`, `apiece`; `isAccordionRun` |
| `src/screens/nf.ts` | `beatKey` (:44), :99–100, :163, :173, `TYPES` (:327), `isPianoRun` (:330), :587 | accordion runs at the lighthouse |
| `src/screens/runkit.ts` | `menuOn` (:18, **silent**: a fourth gets the strum menu) | accordion menu |
| `src/screens/stride.ts` | :62–64, :119, :133, :181 | bass/chord stones |
| `src/screens/nightrun.ts` | :843–844 (**silent**) | accordion branch |
| `src/screens/dares.ts`, `src/game/dares.ts` | `!== 'guitar'` (:43), :47, :368 | the accordion's song of the week |
| `src/screens/fivenotes.ts`, `src/game/fivenotes.ts` | :56, `=== 'voice'` gate (:59–60) | right hand |
| `src/screens/freestyle.ts` | `!== 'guitar'` (:114), :120, :274, `saveTake('guitar', …)` (:482) | unchanged (guitar only) |
| `src/screens/bandtest.ts`, `changes.ts` | :30; :22 | button changes |
| `src/screens/steamer.ts`, `src/game/steamer.ts`; `breath.ts`; `darkboard.ts` (new) | G1, G2, G3 | section 8 |

**Tuner and hearing check**

| File | Functions / lines | Change |
|---|---|---|
| `src/screens/tuner.ts` | `which` (:30, **silent**), dispatch (:35), tabs (:39), `piano()` (:44–150) as the precedent, :213 | `accordion()` reed check (section 5, mockup screen 7) |
| `src/core/checkrun.ts` | `checkItems` (:44, **silent**: else guitar items), `checkChords` (:60), advice (:200–204), `checkListener` (:213–226, `voicing = 'piano'` :223), `checkRecording` (:231) | accordion items, chords and advice (section 5) |
| `src/screens/check.ts` | `piano`, `voice` flags (:27–28, **silent**), :114–115 | "Your accordion" |

**Text, service worker, docs, tests**

| File | Change |
|---|---|
| `src/core/i18n.ts` | none: every new string goes through `L(en, de)` (:23). German terms: Akkordeon, Grundbass, Gegenbass, Dur (M), Moll (m), Septakkord (7), vermindert (v), Balg auf/zu (Zug/Druck), Register, Diskant |
| `public/sw.js` | no instrument reference; add new assets (if any) to its list, check with `tests/sw.test.ts` |
| `public/manifest.webmanifest` | description (:4) names guitar, piano and singing |
| `docs/` | new `docs/accordion.md`; `README.md` (:3, :12–14), `getting-started.md` (:32, :42), `games.md` (:13–15 and the new games), `architecture.md` (:14, :32–33, :60), `listening.md` (bass/chord, octave, turns), `testing.md` (the accordion bench), `levels.md`, `songs.md` |
| `README.md`, `README.de.md` | "Three tracks" (:11) → four; :3, :40 |
| `tests/e2e/run.ts` | new sections: `1f` real accordion recordings (as `1c`/`1d`), `2r` accordion lessons, `2t` accordion games; sections at :190 |
| `tests/e2e/walk.ts` | `instrument: 'guitar'` hard-coded (:49–55): a walk per instrument |
| `tests/` | new unit tests per step (section 11); `tests/real/accordionbench.ts` stays the gate |

## 11. Build order

Each step is one session and ends with its own check. Unit tests run with `npm test` (not vitest directly, because of the
drive-letter bug); the full suite `npm run check` (about 220 s) only at the end of a group.

| # | Step | Check |
|---|---|---|
| 1 | Synthesized accordion in `synth.ts` (reed, ranks, musette, bass, chord band, bellows envelope with turns) | new `tests/accordion-synth.test.ts`: chord notes in F♯3–F4, bass octaves, musette beat rate, turn dip; `npm test` |
| 2 | Bench as a guard: a `tests/real-accordion.test.ts` that asserts today's floor per case (skips without clips) | `npm test` with clips fetched |
| 3 | L1 bass-or-chord at screen level, in `src/core/stradella.ts` | bench `bass`: lone buttons taken for a chord 0/12; `oompah`: bass taken for a chord 0 in 8, chords still 8/8, in `ROOM` too; `bench.ts`, `handsbench.ts` unchanged |
| 4 | L5 Stradella chord shapes | bench `buttons composed`: seventh and diminished 12/12 by name; `tests/music.test.ts` |
| 5 | L3/L4 `src/audio/bellows.ts` | bench `bellows`: turns found 15/15, re-struck notes 0, shake counted; in `ROOM` too |
| 6 | `'accordion'` in the union; the compile sites (`basics.ts` `CHAPTERS`/`ORDER`, `repertoire.ts` :171, `skills.ts` `KINDS` stays for step 9); store validation, `lessonHowOff`, `perInstrument`; settings fields | `npm run typecheck`; `tests/state.test.ts` (a saved accordion survives a reload) |
| 6b | Menu entry, icon and names in `main.ts`; the basics chapters' accordion text | the menu offers four instruments and keeps the choice after a reload (unit test of the header) |
| 7a | The silent sites in the core and music modules: `session.ts` `instrumentOf`, `week.ts`, `review.ts`, `difficulty.ts` `finished`, `material.ts`, `labels.ts`, `checkrun.ts` | unit tests: an `a.` key maps to the accordion; no accordion call returns guitar material |
| 7b | The silent sites in the screens: `main.ts` menu handler, `home.ts`, `today.ts`, `learn.ts`, `songpage.ts`, `library.ts`, `repertoire.ts`, `skills.ts`, `ear.ts`, `tools.ts`, `compose.ts`, `rhythm.ts`, `runkit.ts`, `nightrun.ts` | a unit test that opens every route with instrument `'accordion'` and finds no guitar ids or texts (as `tests/screens.test.ts`) |
| 8 | `accordionbook.ts` + `accordionProfile` | a unit test reproducing the report's counts (39 as is; 28/37/19/9 after step 5; public only) |
| 9 | Skills: `a.` prefix, kinds `button` and `bellows`, labels | `tests/review.test.ts`-style tests: levels granted only from heard events |
| 10 | Path: `learningPath('accordion')` | stage order and unlocks (as `tests/lessons.test.ts`) |
| 11 | The button picture `src/ui/stradella.ts` and the left-hand lesson | unit test; e2e `2r` with the practice instrument |
| 12 | Right-hand and both-hands lessons, bellows marks in the line | e2e `2r`; bench `keys melody registers` judged by pitch class: no octave misses |
| 13 | Reed check in the tuner and in Tools | unit test with synth dry and musette; bench `tuner`: dry settles 41/41, musette falls back to YIN |
| 14 | Hearing check for the accordion | `checkRecording` on a composite of real clips (keys, bass, chord, a turn): every item heard |
| 15a | Session and Today: the accordion's day (Long breath → left hand → right hand → both hands → a game) | e2e: an accordion day from start to end with the practice instrument |
| 15b | Home, the week's song, review and progress pages for the accordion | unit tests (`tests/review.test.ts`, `tests/habit.test.ts` style); e2e: the week's song opens as an accordion piece |
| 16 | Existing games carry over (lighthouse runs, Stepping stones, Dares, Five notes) | `tests/game.test.ts`, `tests/dares.test.ts`; e2e `2t` |
| 17 | G1 Paddle steamer | unit test on the synth oom-pah; bench oom-pah through the game's judge; e2e `2t` |
| 18 | G2 Long breath | unit test on synth swells and turns; real `commons.bellows` clip through the game's judge |
| 19 | G3 Dark board | unit test; bench buttons through its judge |
| 20 | Docs, READMEs, manifest, `sw.js` | `tests/sw.test.ts`; links |
| 21 | With the user's own accordion: record a local set (never committed), add it to the catalogue as local-only, re-run the bench | the scorecard on the user's instrument and room; `npm run check` |

## 12. Open decisions for the user

| # | Decision | Recommendation |
|---|---|---|
| D1 | Fourth track or variant of the piano track | **Fourth track** that re-uses the piano's keyboard, five-finger material and melodies (section 2) |
| D2 | Size | **72 bass, 34 keys** (all six rows; 7.4–9 kg). A 60/30 is lighter but has no diminished row; a 48-bass (12×4) has no seventh row, which 32 public songs use |
| D3 | Reeds | **Any set with a single-reed 8′ (clarinet) register.** Dry (LMH) is the easier listen; musette (LMM) works with the bench's one rule (pitch class, reed check in clarinet) |
| D4 | Right-hand notes judged by pitch class, not octave, in levels 1–3 | **Yes** (A, H: a 16′ reed moves the octave; the methods judge pitch class too, M40) |
| D5 | Bass-or-chord at screen level first, listener only if needed | **Screen level first** (YIN already reads every bass 12/12) |
| D6 | Reed check: once per instrument (plus a quiet re-read in the warm-up) or every session like the piano | **Once, plus the quiet re-read** (reeds hold their pitch for years [I27]) |
| D7 | The accordion level rule and the fill plan (second arrangements; composed left hands for 6 classical tunes) | **Adopt**, with the rule's thresholds checked against the user's own playing after level 1 |
| D8 | Bellows notation: words with triangles ("open ◁▷", "close ▷◁") or SMuFL push/pull glyphs | **Words with triangles** at first; the glyphs once the staff is on |
| D9 | Which new game first | **Paddle steamer** (it exercises L1, the riskiest change), then Long breath, then Dark board |
| D10 | Own recordings once the instrument is there, kept local | **Yes**: the bench on the user's instrument and room sets the games' fastest tempo and confirms L1–L5 |
| D11 | Skill-id prefix | **`a.`**, as `p.` for the piano |
