# Accordion: instrument facts for the Noise Floor plan (piano accordion, 72-bass Stradella)

Research notes, 2026-12-13. Scope: facts about the instrument that a microphone-only teacher (YIN pitch,
spectral chord matcher, onset detector) depends on. Pitch names are scientific (C4 = middle C). Hz values
assume A4 = 440 Hz, 12-TET. "Derived" marks my own arithmetic from a cited fact. "[seen]" marks a source I
only saw in search results; every other source was opened. Source list at the end.

## 0. Leads from the earlier pass: verdicts

| Lead | Verdict |
|---|---|
| Chord reeds within F#3-F4 in master, C4-B4 in tenor/alto | Confirmed for the reference layout: contralto set F#3-F4, alto set C4-B4 [I1]; in Master the contralto set is the lowest chord set, in Tenor and Alto registers the chords use alto + soprano only [I7]. Not universal: a 1950s Orfeo has contralto F3-E4 [I46]. |
| Bass button sounds up to five octaves at once from C2 (65 Hz) | Partly. "bis zu fünf Oktaven gleichzeitig" for bass tones, "bis zu drei" for chords [I37]; reference bass set is C2-B2 [I1]. With the five sets of [I1] a bass button gives four distinct octave positions (one is doubled), derived, see 3.4. |
| In soprano/alto bass registers a bass button sounds the chord pitches | Confirmed: bass buttons "exactly duplicate individual notes from the chords, without the usual added lower (tenor and bass) octaves" [I1]. |
| Detuned sets beat at 0.5-7 Hz at A4, up to about 15 Hz across the keyboard | Confirmed [I28]. |
| Key pressed while bellows move: full sound in about 60-90 ms | Confirmed for A4, first harmonic, -50 dB to -5 dB of maximum: 60 ms (mf), 90 ms (p) [I31]. |
| Half-pressed key + strong bellows: 10-35 cents flat | Confirmed for A#2-A3, 8' register, concert accordion [I30]. |
| Wikimedia "Registre vibrato": about 5 cents between two voices | Confirmed [I29]. |
| Liberty Bellows tuning facts page | Exists; it is the "General accordion questions" page [I27]. |
| A 1957 patent describes the sound break at a reversal | Not found. The patent I found is US 2,550,320, filed 1944, granted 1951 [I36]. |

## 1. Families, sizes, and the beginner instrument

| Family | Right hand | Push and pull same note? | Notes |
|---|---|---|---|
| Piano accordion | Piano-style keys at right angles to the body [I2] | Yes, "Piano accordions are unisonoric" [I2] | Standard is 41 keys / 120 bass, written F3-A6 [I8][I52] |
| Chromatic button (C-system, B-system; Russian bayan) | 3 to 5 rows of buttons; in 5-row instruments two rows repeat the first two [I11] | "tend to be unisonoric" [I2] | Bayan right hand covers five octaves plus a minor third [I12]. B-system is called the "Moscow system" and is used on most Russian bayans; C-system is "West European" [I12]. |
| Diatonic push-pull (melodeon, Club, Steirische Harmonika) | 1 to several rows, each row in one key, rows a fourth apart such as G/C [I13] | No: "each button produces two notes" [I13] | Bisonoric. Two-row instruments traditionally have 8 basses, three-row 12 [I13]. |

- C vs B system: the two layouts run in opposite directions. On C-system, one button diagonally from right shoulder toward left knee is a semitone up; on B-system it is the opposite [I26]. Shops describe the same thing as fingering patterns going "toward the floor" (C) or "toward the ceiling" (B) [I25]. Regions: B mostly Russia and Eastern Europe, C mostly mainland Western Europe [I25]; a forum poster adds Finland uses C "with C in third row" and Germany is "half and half" [I26] (forum, anecdotal).
- Diatonic detail: the Club system adds a helper row and a "Gleichton" (same note both ways) [I13]. The Steirische has 3 to 5 rows, each in its own key, and large "Helikon" basses [I14]; its bass sounds the tonic on push ("Druck") and the dominant on pull ("Zug") [I51]. Diatonic instruments make "playing in a wide range of keys" impractical [I13]. German shop terms: "gleichtönig" (same note both ways) vs "wechseltönig" (two notes per button) [I47].
- Size labels such as "37/96" mean 37 treble keys and 96 basses; white-key width runs from 14 in (36 cm) on a child's instrument to 19 in (48 cm) on an adult one [I2]. Bass counts run from 8 to 120 and beyond, see table 2.2 [I1].

Treble key counts and ranges (maker data; octave numbers are derived from key count and note letters):

| Model (Hohner) | Keys, range | Basses | Treble voices / registers | Bass voices / registers | Weight |
|---|---|---|---|---|---|
| Bravo II 48 [I20] | 26, "H - C" (B3-C6) | 48 | 2 / 2 | 4 / none listed | 4.9 kg |
| Bravo II 60 [I21] | 26, "H - C" | 60 | 2 / 2 | 4 | 5.1 kg |
| Bravo III 72 [I18] | 34, "G - E" (G3-E6) | 72 | 3 / 5 | 4 / 2 | 7.4 kg |
| Bravo III 120 [I19] | 41, "F - A" (F3-A6) | 120 | 3 / 7 | 4 / 3 | 9.2 kg |

- Typical weights by bass count: 48 bass about 5.5-7 kg, 60 about 6-7.5 kg, 72 about 7-9 kg, 120 about 10-12 kg or more [I23] (shop; the Hohner figures above are lighter).
- A UK shop lists 26, 30, 34, 37 and 41 keys as its key sizes [I24]. I did not find maker ranges for 30 and 37 keys in a page I opened (a 37-key "F - F" listing appeared only in search results [seen]).
- Adult beginners: one shop recommends "starting at 60 bass or above" and calls 30 keys / 60 bass "often the ideal starting point" [I24]; another suggests 30/60 or 34/72 as enough range "without overwhelming the player physically" [I23]. Wikibooks: a 41/120 "will work with all instruction books", 60-80 basses "lets you play popular music", and missing the diminished row matters mainly for jazz and classical [I6]. Many beginners find the piano keyboard "visually familiar" [I25].
- Why piano accordion fits this app (my inference from the facts above): each key gives one pitch whatever the bellows direction [I2], so the expected pitch of a key needs no bellows-direction input; a diatonic instrument would need it [I13]. The keyboard is the same as the app's piano lessons.
- The beginner instrument for the plan, Bravo III 72: 34 keys G-E, 72 basses, 3 treble reed ranks, 4 bass reed ranks, 5 treble and 2 bass registers, 7.4 kg, no musette, no cassotto [I18][I22].

## 2. Stradella bass layout

### 2.1 Rows, columns, markings
- Rows, from the bellows outward: counterbass, root (fundamental bass), major, minor, dominant seventh, diminished seventh [I3][I8].
- The counterbass is "the major third above (or minor sixth below, depending on which note) the root" [I3].
- Columns follow the circle of fifths, so the I, IV and V chords of a key sit in three adjacent columns [I1].
- Markings: a small depression, hole or bump on the central C of the root row, often also on Ab and E, four buttons away on either side [I1]; "The A flat and E will also have some sort of marking sometimes" [I3]. I found no opened source for rhinestones or jewels.
- Many Russian layouts shift the diminished row by one button [I1][I12].

### 2.2 Which roots and rows each size has [I1]

| Basses | Columns | Roots | Single-note rows | Chord rows |
|---|---|---|---|---|
| 8 / 12 | 4 / 6 | F-D / Bb-A | root | major |
| 24 / 32 | 8 | Eb-E | root | maj, min (+7th on 32) |
| 48 (8x6) | 8 | Eb-E | counterbass, root | maj, min, 7th, dim |
| 48 (12x4) | 12 | Db-F# | counterbass, root | maj, min (no 7th, no dim) |
| 60 | 12 | Db-F# | counterbass, root | maj, min, 7th (no dim) |
| 72 | 12 | Db-F# | counterbass, root | maj, min, 7th, dim |
| 80 / 96 | 16 | Cb-G# | counterbass, root | maj, min, 7th (+dim on 96) |
| 120 | 20 | Bbb-A# | counterbass, root | maj, min, 7th, dim |

So a 72-bass has all six rows for 12 roots (Db Ab Eb Bb F C G D A E B F#); the common 48-bass (12x4) lacks the
seventh and diminished rows. Notation: bass notes in the lower half of the bass staff, chords as single notes
in the upper half labelled M, m, 7, d (AAA 1938 standard) [I8]; an underlined note or number means counterbass [I5].

## 3. What each button actually sounds

### 3.1 Chord content
- Modern chord buttons sound three pitches; early instruments sounded four for seventh and diminished [I1].
- Major = root, 3, 5; minor = root, b3, 5. Seventh and diminished omit the fifth [I1][I50]: seventh = root, 3, b7; diminished = root, b3, 6 (bb7). A composer's guide lists "C Diminished 7th (missing b5)" [I49].

### 3.2 Reed sets and their fixed ranges

| Set | Range [I1] (reference, "professional grade") | Hz (derived) | Serves [I7] |
|---|---|---|---|
| Soprano | C5-B5 | 523-988 | bass and chords |
| Alto | C4-B4 | 262-494 | bass and chords |
| Contralto | F#3-F4 | 185-349 | bass and chords |
| Tenor | C3-B3 | 131-247 | bass only |
| Bass | C2-B2 | 65-123 | bass only |

- Each set has only 12 notes, so the Stradella side "has effectively only one octave's range" [I5]; a free bass player notes the "one-octave limit" of the single-note rows [I8]. Each note is usually sounded in several octaves at once [I1].
- Break points vary by maker: a forum member lists his 1950s Orfeo as bass C2-B2, tenor C3-B3, contralto F3-E4, alto F4-E5, soprano F5-E6 [I46]; another says the low harmony line "may be found to be going from F# to F" [I45]; a forum thread notes most instruments shift the octave jump in at least one set to hide it [I46].
- Full-size Stradella accordions usually have five sets [I45]; the Bravo III 72 has four [I18], and which four is not published (gap).

### 3.3 Inversion depends on the root
"The chord buttons will produce inversions and pitches consistent with the range ... of the single note
buttons" [I7]. With the F#3-F4 contralto set [I1] (derived):

| Button | Sounds (contralto set) | Shape |
|---|---|---|
| C major | G3 C4 E4 | 2nd inversion |
| G major | G3 B3 D4 | root position |
| F major | A3 C4 F4 | 1st inversion (F3 A3 C4 on an F3-E4 set [I46]) |
| D major | F#3 A3 D4 | 1st inversion |
| C minor | G3 C4 Eb4 | 2nd inversion |
| C7 | Bb3 C4 E4 | no fifth |
| C dim | A3 C4 Eb4 | no fifth |

In Master the alto and soprano sets add the same three notes one and two octaves up [I7] (C4-B4 and C5-B5 per
[I1]). A forum player notes chords in some keys "sound nicer" because of the inversions used [seen].

### 3.4 Bass registers and lowest fundamentals
- Register effects [I7]: Soprano = soprano set only; Alto = alto + soprano; Tenor (forte) = tenor, alto, soprano; Master (bass forte) = all five, contralto lowest for chords; Bass (piano) = bass, tenor, contralto; Bass/Alto = bass, alto, soprano. Small accordions may have no bass switch or one with two settings, often tenor and master [I1]. The Bravo III 72 has 2 bass registers [I18].
- Derived from [I1][I7]: in Master a C bass button sounds C2, C3, C4 (contralto), C4 (alto), C5, about 65-523 Hz; a G button sounds G2, G3 (tenor), G3 (contralto), G4, G5.
- Lowest fundamentals: reference bass set starts at C2 = 65.4 Hz [I1]. Forum owners report E1 (41.2 Hz) on Hohner Morino and Atlantic, A1 (55 Hz) on recent Italian instruments without converter, C2 on small German ones, sometimes F1 (43.7 Hz) on large ones, G1 on another [I44]. Wikipedia says some instruments go "lower than E1, and potentially as low as C1" but marks it [citation needed] [I1]. Another writer: the lowest note is a C, "although for many settings the lowest note is an F and the highest an E" [I49].
- The lowest reeds carry weights on their tips to lower their frequency without lengthening them [I31].

## 4. Reed ranks, registers, tuning

- Ranks are named in organ feet: 16' sounds an octave below 8', 4' an octave above [I4][I9]; L = sixteen-foot (low), M = eight-foot (middle), H = four-foot (high) [I10]. Shops list MM, LMM and LMMH configurations [I24]. Most accordions have two to four treble blocks and four or five on the bass side [I4]; the bass side has "between three and five reed ranks" [I9].
- Treble register names [I4][I10]: Bassoon 16'; Clarinet 8'; Piccolo 4'; Violin 8'+8' (one sharp); Bandoneon 16'+8'; Organ 16'+4'; Oboe 8'+4'; Accordion 16'+8'+8'; Harmonium 16'+8'+4'; Musette (imitation) 8'+8'+4'; Master 16'+8'+8'+4'; authentic musette = three 8' ranks "each reed slightly out of tune with the other" [I10].
- Symbols: "dots inside a circle with lines", each row one reed block, no dot = block silent [I5]; each rank is "a fixed dot in a three-level icon" [I9]. Bass symbols are dot patterns where a dot marks an open set [I7]. SMuFL encodes them: right hand 3 ranks (U+E8A0-E8B3, with upper and lower tremolo 8'), left hand 2 ranks round and 3 ranks square, and a 4-rank group named Soprano, Alto, Tenor, Master, Soft bass, Soft tenor, Bass/alto (U+E8B4-E8BA) [I17]. Oddity: SMuFL files these Stradella bass names under "RH 4 ranks".

Tuning styles (two or three 8' reeds per note):

| Style | Beat at A4 | Cents (per source) | Source |
|---|---|---|---|
| Dry ("secco") | 0 Hz | 0 | [I27] |
| Concert / swing secco | 0.5 Hz | 2 | [I27] |
| "Vibrato" sample on Wikimedia | about 1.3 Hz (derived) | about 5 | [I29] |
| Standard tremolo (German, Italian) | 4 Hz | 15 | [I27] |
| Fast tremolo (modern French) | 5 Hz | 18 | [I27] |
| Very fast (old French, Italian) | 6 Hz | 22 | [I27] |
| Upper bound for second 8' rank | about 6.4 Hz (derived) | "usually no more than 25" | [I9] |

- French three-reed musette: M- = 435 Hz, M = 440 Hz, M+ = 445 Hz, 5 beats/s per pair [I27]; with a -df, 0, +df tuning the pairs beat at df and the outer pair at 2df [I28].
- Across traditions "dry" to "wet" spans 0.5-7 Hz at A4; beat rates are usually set between 0.5 and 15 Hz and should rise with pitch (linear in the bass, exponential in the treble in tested instruments) [I28].
- Dry tuning is preferred for classical and jazz, musette for folk and dance [I6][I24].
- Reference pitch: "most new accordions are tuned at A440hz"; used ones are often A442 [I27] (442 is +7.9 cents, derived). A forum user reads +3 cents as about 441 Hz [seen].
- Only a technician retunes. Reeds "need to be filed, pitch tuned, and ultimately fine tuned" [I27]; filing near the tip raises pitch, near the base lowers it, and "filed metal can't be put back" [I39]; most accordions need tuning "every two to five years", professional tuning is recommended for beginners [I39].
- Drift [I38] (hobbyist repairer): a 20 F (about 11 C) temperature change moves a reed 2-3 cents; a bad leather valve up to 10 cents; rust, dirt and cracked wax also detune. Dry reeds are tuned to within 1 cent at the top and 3 cents at the bottom. Liberty Bellows: accordions "stay in tune for many years" if maintained, but "eventually" need a professional; let a cold instrument warm up to avoid condensation [I27].

## 5. Bellows

- Loudness: "The keyboard touch is not expressive and does not affect dynamics: all expression is effected through the bellows" [I2]. Both hands share the air and so play at the same level; balance comes from register choice and texture [I8].
- Each note has two reed tongues, one on each side of the plate, one sounding on the pull and one on the push; leather valves stop the other one [I31][I34]. So a piano accordion keeps the same nominal pitch across a reversal [I2] but on a different tongue (see 7). A diatonic one changes pitch [I13][I51].
- A reversal "causes a slight interruption in the sound", as noticeable as a bow change or a breath, so changes belong in the phrasing; more ranks and louder playing use more air and shorten phrases [I8]. A 1951 patent aims at "eliminating lapse of music when the bellows changes" direction [I36]. I found no measured duration of the gap (gap).
- Where: beginners change every four measures (two on a small instrument), advanced players at phrase ends; mark the changes in the score [I48]. "Not inside a tied note" is my inference from the interruption [I8].
- Writing: SMuFL has accdnPush U+E8CB and accdnPull U+E8CC [I17]. Steirische Griffschrift: a long line under the notes means push, no line means pull [I15]. Harmony Assistant's diatonic column tablature: an underlined number means pull [I16]. The two conventions are opposite. Austrian terms: "Druck" (push), "Zug" (pull) [I51].
- Bellows shake (rapid reversals, like bowed tremolo) is a standard effect [I8]; Wikipedia flags its own sentence on it as dubious [I2].
- Pressure and pitch: free reeds keep "a stable frequency for a certain range of pressure values" [I30], but frequency falls roughly linearly as blowing pressure rises in the normal playing range (harmonium reed) [I33]. Bent notes need a half-pressed key plus more bellows pressure [I8]: 10-35 cents down, mean about 25 cents (bellows and finger) or 15 cents (finger only); pitch cannot be forced up; reeds C6-C#8 cannot be bent at all [I30]. The conference version reports means of 22.4 and 15.0 cents [I31].

## 6. Acoustics for a microphone listener

- Spectrum: the airflow comes in "two puffs per cycle", roughly a square wave, so "the sound spectrum has abundant higher harmonics" [I34]. An A4 on an 8' register at mezzo forte has harmonics up to about 10 kHz, falling with frequency [I30]. A cassotto chamber attenuates the higher harmonics; there is none on the left hand of the tested concert accordion [I31]. Reed motion itself is nearly sinusoidal and the sound comes from a dipole source [I35] [seen; HAL refused access].
- Attack (A4, first harmonic) [I31]: finger attack with bellows already under pressure 60 ms (mf) / 90 ms (p); slow key press 80 / 220 ms; bellows attack (key first, then bellows) 390 / 410 ms. Summary: finger attacks about 100 ms, bellows attacks 400-600 ms. In bellows attacks most of the rise happens in the first quarter of the attack. The journal version is [I32] [seen].
- Steady vs beating: single-reed and dry registers are steady; detuned registers beat by design [I28]. Total level beats at df, harmonic n beats at n x df, and the spectral centroid swings within each beat cycle; this timbre swing matters for harmonic-rich accordion reeds [I28]. Fluctuation strength peaks at a 4 Hz beat [I28]. A rank sounding with a sharp partner is heard at f + df/2 [I28], so a two-reed register should read about half its detuning sharp on a tuner (derived).
- Pitch tools and data: TU Graz built an accordion tuner that measures single reeds to 0.1 cent and, for two or three reeds, the lower beat, base frequency, upper beat and asymmetry (first value after 0.28-0.37 s, then every 0.093 s) [I41]. Dirk's Accordion Tuner records the instrument "without opening it" and stores beat lists [I40]. TinySOL: 2913 single-note samples, 14 instruments including accordion, 44.1 kHz mono, pp-ff, CC BY 4.0 [I42]. OrchideaSOL (from IRCAM SOL, recorded 1996-98; accordion was in the second phase) retuned every sample whose YIN-estimated (Essentia PitchYin) error was 10-80 cents, so its accordion tuning is not the instrument's own [I43]. I found no accordion-specific pitch-detection or transcription paper (gap).

## 7. What a tuner and a hearing check can mean for an accordion

| What the owner can check with a microphone | What it means | Who fixes it |
|---|---|---|
| Whole instrument reads about +8 cents | Tuned to A442, common on used instruments [I27] | Nobody: set the app's reference |
| One key differs between push and pull in a one-reed register (Clarinet 8') | The two tongues of that note disagree [I31][I34]; leathers can shift a reed up to 10 cents [I38] | Technician |
| One note beats much faster or slower than its neighbours in a musette register | One reed of the set has drifted; beat rates should rise smoothly with pitch [I28] | Technician |
| A note silent in one register only | Misaligned tongue or burr [I38]; or a register slide not fully open, which moving the slide fixes [I38] | Technician; slide by owner |
| Pitch sags when playing loud | Normal free-reed behaviour [I30][I33], not a fault | Nobody: check at steady mf |
| Small drift after a cold car ride | Temperature, 2-3 cents per 20 F [I38]; let it warm up [I27] | Nobody |

Most ears cannot hear pitch differences below about 3 cents [I38]. The player cannot retune; filing and
scraping are skilled work [I27][I38][I39].

## 8. Conflicts and gaps
- Conflict: chord-set break points F#3-F4 [I1][I45] vs F3-E4 [I46], so a chord's inversion can differ between instruments. Lowest bass note C2 [I1] vs E1, F1, G1, A1 [I44] vs "F to E" settings [I49].
- Conflict: underline = push (Griffschrift [I15]) vs underline = pull (column tablature [I16]).
- Conflict: Liberty Bellows calls cents "percent detuning" and uses "1 Hz = 3.5 cents" [I27]; correct arithmetic gives 3.9 cents per Hz at A4 (derived), and about 10 cents per Hz at low F [I38]. Its 4 Hz = 15 cents is right (15.7, derived).
- Conflict: Hohner weights (7.4 kg for 72 bass) are below the shop's 7-9 kg band, and 9.2 kg vs 10-12 kg for 120 bass [I18][I19][I23]. Pitch bend means 25 [I30] vs 22.4 cents [I31].
- Gaps: which four bass sets and which two bass registers the Bravo III 72 has; the duration of the sound gap at a reversal; numbers for pitch vs bellows pressure on accordion reeds (only a harmonium reed [I33]); accordion pitch range and registers in TinySOL; any accordion transcription study; rhinestone markings.
- Pages that refused access: Acta Acustica 2024 paper on targeted detuning (HTTP 403), HAL record of [I35] (access denied), a MuseScore forum thread on bellows lines (HTTP 403).

## Sources

| Id | Title | Author / publisher | URL | Kind | Status |
|---|---|---|---|---|---|
| I1 | Stradella bass system | Wikipedia | https://en.wikipedia.org/wiki/Stradella_bass_system | reference | opened |
| I2 | Accordion | Wikipedia | https://en.wikipedia.org/wiki/Accordion | reference | opened |
| I3 | Accordion/Left hand | Wikibooks | https://en.wikibooks.org/wiki/Accordion/Left_hand | reference | opened |
| I4 | Accordion/Reed Ranks and Switches | Wikibooks | https://en.wikibooks.org/wiki/Accordion/Reed_Ranks_and_Switches | reference | opened |
| I5 | Accordion/Reading Accordion Music | Wikibooks | https://en.wikibooks.org/wiki/Accordion/Reading_Accordion_Music | reference | opened |
| I6 | Accordion/What Instrument to Have | Wikibooks | https://en.wikibooks.org/wiki/Accordion/What_Instrument_to_Have | reference | opened |
| I7 | Registers of the Standard Stradella Keyboard | D. Balestrieri (author per I8), Accordions Worldwide | https://www.accordions.com/articles/stradella.aspx | reference | opened |
| I8 | Composer's Guide to the Piano Accordion (2016) | R. Y. McMahan, American Accordionists' Association | https://www.ameraccord.com/artwork/2016/Feb16/Composersguidetotheaccordion.pdf | reference | opened (PDF text) |
| I9 | Accordion reed ranks and switches | Wikipedia | https://en.wikipedia.org/wiki/Accordion_reed_ranks_and_switches | reference | opened |
| I10 | Accordion Registrations (2005) | H. Doktorski, NewMusicBox | https://newmusicusa.org/nmbx/accordion-registrations/ | reference | opened |
| I11 | Chromatic button accordion | Wikipedia | https://en.wikipedia.org/wiki/Chromatic_button_accordion | reference | opened |
| I12 | Bayan (accordion) | Wikipedia | https://en.wikipedia.org/wiki/Bayan_(accordion) | reference | opened |
| I13 | Diatonic button accordion | Wikipedia | https://en.wikipedia.org/wiki/Diatonic_button_accordion | reference | opened |
| I14 | Steirische Harmonika | Wikipedia | https://en.wikipedia.org/wiki/Steirische_Harmonika | reference | opened |
| I15 | Griffschrift (English page) | Volksmusikschule (teaching site) | https://volksmusikschule.at/enggriffschrift1.htm | reference | opened |
| I16 | Diatonic accordion tablature | Myriad, Harmony Assistant docs | https://myriad.fr/resources/docs/harmony/english/tabaccordeon.htm | reference | opened |
| I17 | SMuFL Accordion (U+E8A0-U+E8DF) | W3C Music Notation CG | https://smufl.formats.music/latest/tables/accordion.html | reference | opened |
| I18 | Bravo III 72 | Hohner | https://hohner.de/en/instruments/accordions/chromatic/bravo/bravo-iii-72 | maker | opened |
| I19 | Bravo III 120 | Hohner | https://hohner.de/en/instruments/accordions/chromatic/bravo/bravo-iii-120 | maker | opened |
| I20 | Bravo II 48 | Hohner | https://hohner.de/en/instruments/accordions/chromatic/bravo/bravo-ii-48 | maker | opened |
| I21 | Bravo II 60 | Hohner | https://hohner.de/en/instruments/accordions/chromatic/bravo/bravo-ii-60 | maker | opened |
| I22 | Hohner Bravo III 72 myColor Earth | Thomann | https://www.thomannmusic.com/hohner_bravo_iii_72_mycolor_earth.htm | shop | opened |
| I23 | Why Accordion Weight Matters More Than Beginners Realise | Squeezebox Marketplace | https://squeezeboxmarketplace.com/blogs/learning-resources/why-accordion-weight-matters-for-beginners | shop | opened |
| I24 | Piano Accordion Buying Guide UK | Squeezebox Marketplace | https://squeezeboxmarketplace.com/blogs/buying-guides/piano-accordion-buying-guide-uk | shop | opened |
| I25 | C System vs B System Accordion | Squeezebox Marketplace | https://squeezeboxmarketplace.com/blogs/learning-resources/blogs-buying-guides-c-system-vs-b-system-accordion | shop | opened |
| I26 | C-griff vs B-griff thread (2004) | rec.music.makers.squeezebox | https://groups.google.com/g/rec.music.makers.squeezebox/c/ryUCQgHjjrQ | forum | opened |
| I27 | General accordion questions | Liberty Bellows | https://www.libertybellows.com/general-accordion-questions.htm | repairer | opened |
| I28 | Celeste ranks in pipe organs and accordions (Forum Acusticum 2023) | F. Hergert, EAA | https://dael.euracoustics.org/confs/fa2023/data/articles/000326.pdf | academic | opened (PDF text) |
| I29 | File:Registre vibrato.ogg (2015) | Levieuxtoby, Wikimedia Commons | https://commons.wikimedia.org/wiki/File:Registre_vibrato.ogg | reference | opened |
| I30 | Accordion acoustics: A study on pitch bending (AiP-2021-02) | Elejalde-García, Macho-Stadler, Llanos-Vázquez, EAA | https://www.euracoustics.org/documents/14/AiP_2021_02_Accordion_acoustics.pdf | academic | opened (PDF text) |
| I31 | Acústica de la lengüeta libre del acordeón (45th Spanish Acoustics Congress, c. 2014) | Llanos-Vázquez, Elejalde-García, Macho-Stadler, SEA | https://www.sea-acustica.es/archivo/publicaciones/AMS-0_003_CI.pdf | academic | opened (PDF text) |
| I32 | Physical and psychoacoustic characterization of the different types of attacks on the accordion, Acta Acust. 100 (2014) 375-384 | Llanos-Vázquez et al. | cited in I30 and I31; the journal paper was not found online. The same author's 2015 thesis "Acústica del Acordeón", whose abstract covers the bellows and finger attacks: https://addi.ehu.eus/handle/10810/16562 | academic | seen (citation; thesis record seen in search only). The numbers above rest on I31 |
| I33 | Variation of frequency with blowing pressure for an air-driven free reed (Berlin 1999) | J. P. Cottingham et al., Coe College | https://www.cs.bu.edu/fac/snyder/TablatureWeb/BERLIN2.PDF | academic | opened (PDF text) |
| I34 | Acoustics of free-reed instruments (2011) | J. P. Cottingham, Physics Today | https://physicstoday.aip.org/features/acoustics-of-free-reed-instruments | academic | opened |
| I35 | Aerodynamic excitation and sound production of blown-closed free reeds: the accordion reed, JASA 117 (2005) | Ricot, Caussé, Misdariis | https://hal.archives-ouvertes.fr/hal-01106161 | academic | seen (access denied) |
| I36 | US 2,550,320 Accordion (filed 1944, granted 1951) | A. J. Yeager, Google Patents | https://patents.google.com/patent/US2550320A/en | patent | opened |
| I37 | Akkordeon | Wikipedia (de) | https://de.wikipedia.org/wiki/Akkordeon | reference | opened |
| I38 | Accordion repair, part 3 (tuning background) | Accordion Revival (hobbyist) | https://accordionrevival.pages.dev/accordion-repair3 | repairer | opened |
| I39 | How to tune an accordion | M. Kelly, McNeela Music | https://blog.mcneelamusic.com/how-to-tune-an-accordion/ | shop | opened |
| I40 | Dirk's Accordion Tuner (2007) | M. Patarini, Accordions Worldwide | https://www.accordions.com/articles/tuning_en.aspx | reference | opened |
| I41 | ZugIn2: accordion tuner for single reeds and beat of polychoric reeds (2013) | Graber, Truppe, TU Graz SPSC | https://www.spsc.tugraz.at/research-projects/zugin2-accordion-tuner-for-single-reeds-and-the-beat-of-polychoric-reeds.html | academic | opened |
| I42 | TinySOL | Cella et al., Zenodo | https://zenodo.org/records/3685367 | academic | opened |
| I43 | OrchideaSOL: a dataset of extended instrumental techniques | Cella et al., arXiv 2007.00763 | https://arxiv.org/pdf/2007.00763 | academic | opened (PDF text) |
| I44 | Lowest Note on Basses | The Accordionists Forum | https://www.accordionists.info/goto/post?id=116601 | forum | opened |
| I45 | Bass Mechanism and second octave chords | The Accordionists Forum | https://www.accordionists.info/threads/bass-mechanism-and-second-octave-chords.10774/ | forum | opened |
| I46 | Playing ascending scale on stradella bass | The Accordionists Forum | https://www.accordionists.info/threads/playing-ascending-scale-on-stradella-bass.7154 | forum | opened |
| I47 | Ratgeber Akkordeon II: Glossar | Kirstein | https://www.kirstein.de/Ratgeber-Akkordeon-Harmonika-II-Glossar/ | shop | opened |
| I48 | Top 3 Mistakes Accordionists Make With The Bellows | P. Bartell, Accordion Life | https://accordionlife.com/post/bellowsmistakes | reference (teacher) | opened |
| I49 | Accordion Guide for Composers | A. Matlock (blog) | http://anhistoricmusic.blogspot.com/p/accordion-guide-for-composers.html | reference (player) | opened |
| I50 | Left hand chord combining on the accordion | D. Chesnut | https://dannychesnut.com/Music/Accordion/AccordionHowTo/chcomb.html | reference (player) | opened |
| I51 | Steirische Harmonika | Austria-Forum (AustriaWiki) | https://austria-forum.org/af/AustriaWiki/Steirische_Harmonika | reference | opened |
| I52 | Piano accordion | Wikipedia | https://en.wikipedia.org/wiki/Piano_accordion | reference | opened |

"[seen]" without an id in the text marks search-result snippets that back no design decision: a 37-key "F - F"
listing (Woodbrass), a forum remark on nicer-sounding inversions, and a forum remark on +3 cents = 441 Hz.
