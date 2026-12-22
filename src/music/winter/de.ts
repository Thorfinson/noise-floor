/**
 * German winter and Christmas songs. Only what belongs to everybody in the USA and in the EU; each tune, each chart
 * and each verse was compared with the published source named above it.
 *
 * Every tune was compared note for note with two sources, by a script where both were to be had as notes a program can
 * read; where they differ, it is said which one is followed. The two that come back again and again:
 * - "archive": the MusicXML scores of lieder-archiv.de (https://www.lieder-archiv.de/lieder/xml/<number>.xml), whose
 *   chords are the charts here, moved to a key for open chords, where no other chart is named;
 * - "Wikipedia": the scores in the songs' articles on de.wikipedia.org.
 * A second reader held the tunes against a third source where there is one, by a script: the MIDI files of ingeb.org
 * (the same notes, lengths and bar lines for "Am Weihnachtsbaum", "Ihr Kinderlein", "Kommet, ihr Hirten", "Lasst uns
 * froh", "Leise rieselt", "Macht hoch", "Morgen, Kinder", "O du fröhliche", "Stille Nacht", "Tochter Zion" and "Vom
 * Himmel hoch") and the Open Hymnal (openhymnal.org: "Es ist ein Ros", "Vom Himmel hoch").
 * Not here, although often sung: "Es ist für uns eine Zeit angekommen" (words by Paul Hermann, protected), "Still,
 * still, still" (the words of today are ascribed to Georg Götsch, died 1956), and the words "Schneeflöckchen,
 * Weißröckchen" as they are sung today (see there).
 */
import { picked, strummed, tune } from '../songwriting';
import type { WinterPart } from './part';

const CAROL = 'German carol';
const FOLK = 'German folk song';

/** The three verses of Silent Night, for its strummed chords in the songbook and for the picked ones here: Joseph Mohr, 1816, and John Freeman Young, 1859. */
const SILENT_NIGHT = {
  de: `
[All]
Stille | Nacht, | heilige | Nacht! | Alles | schläft; | einsam | wacht |
nur das | traute hoch- | heilige | Paar. | Holder | Knabe im | lockigen | Haar, |
schlaf in | himmlischer | Ruh, | | schlaf in | himmlischer | Ruh! | |
[All]
Stille | Nacht, | heilige | Nacht! | Hirten | erst | kundge- | macht |
durch der | Engel Hal- | lelu- | ja, | tönt es | laut von | fern und | nah: |
Christ, der | Retter ist | da, | | Christ, der | Retter ist | da! | |
[All]
Stille | Nacht, | heilige | Nacht! | Gottes | Sohn, | o wie | lacht |
Lieb' aus | deinem | göttlichen | Mund, | da uns | schlägt die | rettende | Stund', |
Christ, in | deiner Ge- | burt, | | Christ, in | deiner Ge- | burt! | |
`,
  en: `
[All]
Silent | night! | Holy | night! | All is | calm, | all is | bright |
round yon | virgin | mother and | child! | Holy | infant, so | tender and | mild, |
sleep in | heavenly | peace! | | sleep in | heavenly | peace! | |
[All]
Silent | night! | Holy | night! | Shepherds | quake | at the | sight! |
Glories | stream from | heaven a- | far, | heavenly | hosts sing | Alle- | luia! |
Christ the | Savior is | born! | | Christ the | Savior is | born! | |
[All]
Silent | night! | Holy | night! | Son of | God, | love's pure | light |
radiant | beams from Thy | holy | face | with the | dawn of re- | deeming | grace, |
Jesus, | Lord, at Thy | birth! | | Jesus, | Lord, at Thy | birth! | |
`,
};

export const DE: WinterPart = {
  songs: [
    // ---- strummed ----
    // Archive 200078.
    strummed('o-tannenbaum-chords', 'O Tannenbaum (chords)', FOLK, 70, 'waltz', '[Verse] G G D7 G G D7 D7 G G G Am,D7 G'),
    // The chart of de.wikibooks.org, "Liederbuch/ O du fröhliche", from C to G.
    strummed('o-du-froehliche-chords', 'O du fröhliche (chords)', 'Sicilian melody', 88, 'beat', '[Verse] G,C G G,C G G,D A,D D,A D D D7 G G G,C C,G G,D7 G'),
    // De.wikibooks.org, "Liederbuch/ Leise rieselt der Schnee", in G; its passing sevenths (D7, Em7) are left out.
    strummed('leise-rieselt-chords', 'Leise rieselt der Schnee (chords)', 'Eduard Ebel', 92, 'waltz', '[Verse] G D G G C G D D D D Em Em Am D G G'),
    // De.wikibooks.org, "Liederbuch/ Ihr Kinderlein kommet", in G, with the archive's D7 for its D: the tune holds the
    // seventh on the strong beat. A bar of the chart is a bar of 2/4.
    strummed('ihr-kinderlein-chords', 'Ihr Kinderlein, kommet (chords)', 'Johann Abraham Peter Schulz', 144, 'half', '[Verse] G G D7 G G G D7 G D7 D7 G C G G D7 G'),
    // Archive 200080, without the seventh of D and with A7 for the Em7 of bar 12.
    strummed('suesser-die-glocken-chords', 'Süßer die Glocken nie klingen (chords)', FOLK, 47, 'roll', '[Verse] D A A7 D D G D,A7 D A,D A,D A,D A,D D G D,A7 D'),
    // Archive 200020, from F to G, without the seventh of D.
    strummed('morgen-kinder-chords', "Morgen, Kinder, wird's was geben (chords)", CAROL, 94, 'beat', '[Verse] G C,D,G,G G D,G,D,D G C,D,G,G G D,G,D,D C,Am D,D,G,G Em,Am D,G'),
    // The chart of liederprojekt.org (lied30282) and of de.wikibooks.org, in D; the tune goes through it twice.
    strummed('schneefloeckchen-chords', 'Schneeflöckchen (chords)', 'Hedwig Haberkern', 96, 'waltz', '[Verse] D A A7 D D G A7 D x2'),
    // Archive 200014, with fewer changes inside the bars.
    strummed('lasst-uns-froh-chords', 'Lasst uns froh und munter sein (chords)', CAROL, 126, 'folk', '[Verse] D D G A [Chorus] D D D D,A D,G A,D'),
    // The chart of de.wikibooks.org, "Liederbuch/ Kommet, ihr Hirten", from E to D.
    strummed('kommet-ihr-hirten-chords', 'Kommet, ihr Hirten (chords)', 'Bohemian carol', 82, 'lilt', '[Verse] D,D,G D,D,G D,D,A7 D D,D,G D,D,G D,D,A7 D D D,D,A7 D D,D,A7 D,D,A7 D'),
    // Archive 200076, from F to G, with the quick chord on the upbeat of the refrain and the minor chord of bar 7 left out;
    // the chart of de.wikibooks.org, "Liederbuch/ Kling Glöckchen", in C, is the same one. A bar is a bar of 2/4.
    strummed('kling-gloeckchen-chords', 'Kling, Glöckchen, klingelingeling (chords)', 'Karl Enslin', 120, 'half', '[Verse] G G D7 G D,G G,D D7 D7,G D,A D Em,A7 A7,D G G D7 G'),
    // The two voices of the score named at the tune below and the chords of the archive (503260), in G.
    strummed('es-wird-scho-glei-chords', 'Es wird scho glei dumpa (chords)', 'Anton Reidinger', 96, 'waltz', '[Verse] G,D G G,D G G,D G G,D G G D7 G D G,D G G,D G G G G,D G'),
    // The chart of liederprojekt.org (lied29228), from E flat to G.
    strummed('lindenbaum-chords', 'Der Lindenbaum (chords)', 'Friedrich Silcher, after Schubert', 76, 'lilt', '[Verse] G G D7 G G G D7 G D G C,Am D D7 G G,D7 G G,D7 G'),
    // The chart of liederprojekt.org (lied29186), from F to G, without the sevenths.
    strummed('winter-rechter-mann-chords', 'Der Winter ist ein rechter Mann (chords)', 'Johann Friedrich Reichardt', 104, 'beat', '[Verse] G,Em C,Am D G G,Em Am,D G,Em G,D G'),
    // The chart of liederprojekt.org (lied30280), in E minor, a chord to the bar.
    strummed('ach-bittrer-winter-chords', 'Ach bittrer Winter (O saurer Winter, chords)', FOLK, 88, 'waltz', '[Verse] Em Em Am B7 Em Em Am B7 Em G C Em B7 Em'),
    // Archive 200046, from G minor to E minor (its D minor in the last bar is left out).
    strummed('maria-dornwald-chords', 'Maria durch ein Dornwald ging (chords)', CAROL, 76, 'half', '[Verse] Em Em,B7 Em,D G G D,B7 Em Am,B7 C,Em Em'),
    // Archive 200028, from D to G; a bar of the chart is half a bar of the 6/4 there. Its C6 before the ends of the lines
    // (bars 7 and 30) is written as Am, which has the note of the tune.
    strummed('macht-hoch-die-tuer-chords', 'Macht hoch die Tür (chords)', 'Halle, 1704', 120, 'waltz', '[Verse] G G G D Am G Am,D7 G D G Em,A D G,D G G,A D C,G C,G C,D7 G C,G C,G Am,D7 G Em Am,G D D C,G Am,D7 G G'),
    // The chart of liederprojekt.org (lied31676), from F to G; the song begins and ends with its refrain.
    strummed('froehliche-weihnacht-chords', 'Fröhliche Weihnacht überall (chords)', 'Rebecca S. Cook', 126, 'folk', '[Chorus] G Em,D,G,G G D7,G D G C,G Am,D G Em,D,G,G G D7,G [Verse] D7 G C,C,C,E Am D7 G G,D7 G'),
    // Archive 200022, in its key, with its barre chords.
    strummed('tochter-zion-chords', 'Tochter Zion, freue dich (chords)', 'George Frideric Handel', 112, 'beat', '[Verse] D D A A D D G,A D Bm F#,Bm Em F# Bm E A,E A D D A A D D G,A D'),
    // The four voices of Michael Praetorius (1609) as Wikipedia prints them, from F to G; where only an inner voice
    // moves, the chord stays.
    strummed('es-ist-ein-ros-chords', 'Es ist ein Ros entsprungen (chords)', CAROL, 84, 'beat', '[Verse] G D,Em C,C,G,D D,Em,Em,D G G D,Em C,C,G,D D,Em,Em,D G Am,Bm,G,A D G D,Em C,C,G,D D,Em,Em,D G'),
    // Archive 200060, in its key: a chord to nearly every beat, as a hymn is played. (Bar 7 follows the tune, see there.)
    strummed('vom-himmel-hoch-chords', 'Vom Himmel hoch, da komm ich her (chords)', 'Martin Luther', 72, 'beat', '[Verse] G,D,G,G F,G,C,C C Em,F,C,C F,F,C,E Am,D,G,Am Em,F,C,Am Dm,G,C,C'),
    // Winterreise, no. 1. The piano of the OpenScore edition (see the tune), a fourth lower: its even eighth-note
    // chords are the strums, four to the bar of 2/4. Dm stands for its half-diminished chord over D (D F A B).
    strummed('gute-nacht-chords', 'Gute Nacht (Winterreise, chords)', 'Franz Schubert', 104, 'beat', '[Verse] Am Dm Am,E7 Am Am Dm Am,E7 Am,G7 C,D7 G C,G7 C F,G7 C F,C F Dm Am Am,E7 Am Dm Am Am,E7 Am'),

    // ---- picked ----
    // De.wikibooks.org, "Liederbuch/ Alle Jahre wieder", in D. A bar of the chart is half a bar of the tune.
    picked('alle-jahre-wieder-chords', 'Alle Jahre wieder (chords)', 'Friedrich Silcher', 126, 'four', '[Verse] D D D A D G A A D D G A D A D D'),
    // De.wikibooks.org, "Liederbuch/ Am Weihnachtsbaum die Lichter brennen", in D, and the archive (200070).
    picked('am-weihnachtsbaum-chords', 'Am Weihnachtsbaum die Lichter brennen (chords)', FOLK, 70, 'three', '[Verse] D D A7 D A7 D A7 D'),
    // The chart of the songbook's "Silent Night (chords)", in C as there.
    picked('stille-nacht-picked', 'Silent Night (picked)', 'Franz Xaver Gruber', 80, 'waltz', '[All] C C C C G7 G7 C C F F C C F F C C G7 G7 C Am C G7 C C'),

    // ---- one string at a time ----
    // The score in Wikipedia's article (the melody of the Gotteslob, no. 224), from G minor to E minor. The archive
    // (200046) has the same notes, with even quarters in the first bar.
    tune('maria-dornwald', 'Maria durch ein Dornwald ging', CAROL, 76, 2, 'B3:2 | E4:3 F#4 G4:2 B4:2 | G4:2 F#4 E4 F#4:4 | G4:2 G4 G4 A4:4 | B4:6 G4 A4 | B4:3 A4 B4:2 C5 B4 | A4:3 G4 A4:2 B4 A4 | G4:3 F#4 G4 G4 A4 G4 | F#4:3 E4 F#4:2 F#4:2 | E4:3 F#4 G4:2 B4:2 | G4 F#4 E4:4'),
    // Liederprojekt.org (lied30280), in E minor, after the manuscript of Johannes Werlin (Seeon, 1646). The archive
    // (300087) has the same notes; in bar 12 it holds the first instead of the second. Bar 10 has the two quarters that
    // liederprojekt.org marks there for the words with a syllable more.
    tune('ach-bittrer-winter', 'Ach bittrer Winter (O saurer Winter)', FOLK, 88, 1, 'E4 E4 E4 | G4:1.5 A4:0.5 B4 | E4 G4 A4 | B4:3 | E4 E4 E4 | G4:1.5 A4:0.5 B4 | E4 G4 A4 | B4:3 | G4 G4 G4 | G4 G4 B4 | C5:2 B4 | A4 G4:2 | F#4:3 | E4:3'),
    // Silcher's setting for male voices, 1846: the score of the Choral Public Domain Library (four voices) and the
    // file of ingeb.org/Lieder/ambrunne.html have the same notes; liederprojekt.org (lied29228) differs in the triplet
    // of bar 7. From F to C. Six units to the beat, for the triplets.
    tune('lindenbaum', 'Der Lindenbaum (Am Brunnen vor dem Tore)', 'Friedrich Silcher, after Schubert', 72, 6, 'G4:3 | G4:9 E4:3 E4:3 E4:3 | E4:6 C4:9 C4:3 | D4:9 E4:3 F4:4.5 D4:1.5 | E4:15 G4:3 | G4:9 E4:3 E4:3 E4:3 | E4:6 C4:9 C4:3 | D4:9 E4:3 G4:2 F4:2 D4:2 | C4:15 C4:3 | D4:9 D4:3 D4:3 D4:3 | E4:4.5 F4:1.5 G4:9 G4:3 | A4:9 G4:3 E4:3 C4:3 | D4:15 D4:3 | D4:9 D4:3 D4:3 D4:3 | E4:4.5 F4:1.5 G4:9 G4:3 | C5:6 G4:3 E4:3 F4:3 D4:3 | G4:15 G4:3 | C5:6 G4:3 E4:3 G4:2 F4:2 D4:2 | C4:15'),
  ],

  keys: [
    // Archive 200078, in F. Wikipedia's score (in G) has the same notes, with two quarters at the end of bars 1 and 9.
    ['o-tannenbaum', 'O Tannenbaum', FOLK, 80, 1, 'C4:.5 | F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 // A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4:1.5 // C5:.5 | C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 Bb4:.5 Bb4:1.5 // Bb4:.5 | Bb4:.5 G4:.5 C5:1.5 Bb4:.5 | Bb4:.5 A4:.5 A4:1.5 // C4:.5 | F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 // A4:.5 | G4:.5 A4:.5 Bb4 E4 | G4 F4:1.5'],
    // Archive 200082 and Wikipedia, both in C, the same note for note.
    ['o-du-froehliche', 'O du fröhliche', 'Sicilian melody', 96, 1, 'G4:2 A4:2 | G4:1.5 F4:.5 E4 F4 // G4:2 A4:2 | G4:1.5 F4:.5 E4 F4 // G4:2 G4:2 | A4:2 B4 C5 // B4:2 A4:2 | G4:4 // D4:1.5 E4:.5 D4 E4 | F4:1.5 G4:.5 F4:2 // E4:1.5 F4:.5 E4 F4 | G4:1.5 A4:.5 G4:2 // C5 B4 A4 G4 | C5 A4 G4 F4 // E4:2 D4:2 | C4:4'],
    // Archive 200012 and Wikipedia, both in G, the same note for note (6/4 there, two bars of 3/4 here). The tune is of
    // unknown origin; the words are Eduard Ebel's (1895).
    ['leise-rieselt', 'Leise rieselt der Schnee', 'Eduard Ebel', 92, 1, 'B4:2 B4 | A4 B4 A4 | G4:6 // G4:2 E4 | G4 F#4 E4 | D4:6 // A4 G#4 A4 | C5 B4 A4 | G4:6 // A4:1.5 E4:.5 E4 | F#4 E4 F#4 | G4:6'],
    // The scores of the German and of the English Wikipedia (in D) and of de.wikibooks.org (in G), all three the same;
    // the archive (200066) ends the last line on G F D C instead of F D B C.
    ['ihr-kinderlein', 'Ihr Kinderlein, kommet', 'Johann Abraham Peter Schulz', 76, 1, 'G4:.5 | G4 E4:.5 G4:.5 | G4 E4:.5 G4:.5 | F4 D4:.5 F4:.5 | E4:1.5 // G4:.5 | G4 E4:.5 G4:.5 | G4 E4:.5 G4:.5 | F4 D4:.5 F4:.5 | E4:1.5 // E4:.5 | D4 D4:.5 D4:.5 | F4 F4:.5 F4:.5 | E4 E4:.5 E4:.5 | A4:1.5 // A4:.5 | G4 G4:.5 G4:.5 | C5 G4:.5 E4:.5 | F4 D4:.5 B3:.5 | C4:1.5'],
    // Archive 200009 and Wikipedia, both in D, the same note for note (4/4 there, two bars of 2/4 here).
    ['alle-jahre-wieder', 'Alle Jahre wieder', 'Friedrich Silcher', 72, 1, 'A4:1.5 B4:.5 | A4 G4 | F#4:2 | E4:2 // D4 E4:.5 F#4:.5 | G4 F#4 | E4:4 // F#4 A4 | B4 A4 | D5:2 | C#5 B4 // A4 G4:.5 F#4:.5 | G4 A4 | F#4:4'],
    // Archive 200076 and Wikipedia, both in F, the same note for note; a fourth lower here.
    ['kling-gloeckchen', 'Kling, Glöckchen, klingelingeling', 'Karl Enslin', 66, 1, 'G4 E4:.5 F4:.5 | G4:.25 A4:.25 G4:.25 A4:.25 G4 // F4 D4:.5 G4:.5 | E4:2 // D4:.5 D4:.5 E4:.5 C4:.5 | E4 D4 // F4:.5 F4:.5 G4:.5 D4:.5 | F4 E4 // D4:.5 D4:.5 E4:.5 F#4:.5 | G4 D4 // E4:.5 A4:.5 G4:.5 F#4:.5 | A4 G4 // G4 E4:.5 F4:.5 | G4:.25 A4:.25 G4:.25 A4:.25 G4 // F4 D4:.5 G4:.5 | E4:2'],
    // Wikipedia's score of Michael Praetorius's setting (1609), in F; the archive (200034) has the same notes.
    ['es-ist-ein-ros', 'Es ist ein Ros entsprungen', CAROL, 88, 1, 'C5:2 | C5 C5 D5 C5 | C5:2 A4:2 // Bb4:2 A4 G4:2 F4:2 E4 | F4:2 // C5:2 | C5 C5 D5 C5 | C5:2 A4:2 // Bb4:2 A4 G4:2 F4:2 E4 | F4:3 // A4 | G4 E4 F4 D4 | C4:3 // C5 | C5 C5 D5 C5 | C5:2 A4:2 // Bb4:2 A4 G4:2 F4:2 E4 | F4:4'],
    // Archive 200080 and Wikipedia (the voice "sopranoA"), the same note for note; from D to C. The lines are
    // cut before their leap of an octave, so that it can be sung.
    ['suesser-die-glocken', 'Süßer die Glocken nie klingen', FOLK, 50, 3, 'E4:1.5 E4:.5 E4 E4 D4 E4 | G4:3 D4:3 // D4:1.5 D4:.5 D4 D4 C4 D4 | E4:6 // G4:1.5 G4:.5 G4 G4 E4 C4 // C5:3 A4:3 | G4:1.5 A4:.5 G4 G4 F4 D4 | C4:6 // D4:1.5 D4:.5 D4 E4 E4 E4 | G4:1.5 F4:.5 D4 E4:3 // D4:1.5 D4:.5 D4 E4 E4 E4 | G4:1.5 F4:.5 D4 E4:3 // G4:1.5 F4:.5 E4 E4 D4 C4 // C5:3 A4:3 | G4:1.5 A4:.5 G4 G4 F4 D4 | C4:6'],
    // The score of the English Wikipedia (a chorale setting in D, in even notes); the archive (200060, in C) has the
    // same tune with rests between the lines, but G for the A at the end of bar 7. The passing note before the last two
    // is the archive's.
    ['vom-himmel-hoch', 'Vom Himmel hoch, da komm ich her', 'Martin Luther', 80, 1, 'C5 | B4 A4 B4 G4 | A4 B4 C5 // C5 | C5 G4 G4 E4 | G4 F4 E4 // E4 | A4 A4 G4 B4 | C5 A4 G4 // C5 | B4 A4 G4 A4 | F4:.5 E4:.5 D4 C4:2'],
    // The tune of the songbook's "Silent Night" once more, in C and cut where a singer breathes, so that it can be sung:
    // it takes the place of the guitar's tune in the piano book (HAS_OWN in pianobook.ts), under the same id. Compared with
    // archive 200042 and Wikipedia's score (the last line is sung in several ways, this is the songbook's).
    ['silent-night~keys', 'Silent Night', 'Franz Xaver Gruber', 88, 1, 'G4:1.5 A4:.5 G4 | E4:3 | G4:1.5 A4:.5 G4 | E4:3 // D5:2 D5 | B4:3 | C5:2 C5 | G4:3 // A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 // A4:2 A4 | C5:1.5 B4:.5 A4 | G4:1.5 A4:.5 G4 | E4:3 // D5:2 D5 | F5:1.5 D5:.5 B4 | C5:3 | E5:3 // C5:1.5 G4:.5 E4 | G4:1.5 F4:.5 D4 | C4:3'],
    // Archive 200020, Wikipedia's second score and the sound file at the head of its article, the same note for note:
    // the melody known from Berlin since about 1811. (Carl Gottlieb Hering's melody of 1809 is another one.)
    ['morgen-kinder', "Morgen, Kinder, wird's was geben", CAROL, 104, 1, 'F4 C4 D4 C4 | D4:.5 F4:.5 E4:.5 G4:.5 F4 C4 // A4 A4:.5 Bb4:.5 C5 A4 | Bb4 A4 G4:2 // F4 C4 D4 C4 | D4:.5 F4:.5 E4:.5 G4:.5 F4 C4 // A4 A4:.5 Bb4:.5 C5 A4 | Bb4 A4 G4:2 // Bb4 Bb4 D5 D5 | G4 G4 C5:2 // F4 F4 Bb4 Bb4 | A4:.5 G4:.5 F4:.5 E4:.5 F4:2'],
    // Wikipedia (in C) and liederprojekt.org (lied30282, in D), the same note for note. By nobody known, in school song
    // books since 1915 (Wikipedia names three). Twice through, for the eight lines of the poem.
    ['schneefloeckchen', 'Schneeflöckchen', 'Hedwig Haberkern', 96, 1, 'E4:.5 F4:.5 | G4 G4 A4 | D4 D4 // D4:.5 E4:.5 | F4 F4 G4 | E4:2 // E4:.5 F4:.5 | G4 G4 C5 | B4 A4 // G4:.5 F4:.5 | E4 F4 D4 | C4:2 // E4:.5 F4:.5 | G4 G4 A4 | D4 D4 // D4:.5 E4:.5 | F4 F4 G4 | E4:2 // E4:.5 F4:.5 | G4 G4 C5 | B4 A4 // G4:.5 F4:.5 | E4 F4 D4 | C4:2'],
    // Wikipedia, in C; the archive (200014, in D) has the same notes, with a dotted "trallala".
    ['lasst-uns-froh', 'Lasst uns froh und munter sein', CAROL, 112, 1, 'G4 G4 G4:.5 A4:.5 G4:.5 F4:.5 | E4 E4 E4:2 // F4 F4 F4:.5 G4:.5 F4:.5 E4:.5 | D4 D4 D4:2 // C4 D4 E4 F4 | G4:.5 A4:.5 G4:.5 A4:.5 G4:2 // C5 G4 G4:.5 A4:.5 G4:.5 F4:.5 | E4 D4 G4:2 // C5 G4 G4:.5 A4:.5 G4:.5 F4:.5 | E4 D4 C4:2'],
    // Archive 200070 and Wikipedia, both in C, the same note for note; in the key of the chords here.
    ['am-weihnachtsbaum', 'Am Weihnachtsbaum die Lichter brennen', FOLK, 70, 1, 'D4:.5 D4:.5 F#4:.5 | A4 F#4:.5 A4:.5 D5:.5 B4:.5 | A4 F#4:.5 // A4:.5 B4:.5 A4:.5 | G4 E4 A4:.5 A4:.5 | F#4:1.5 // F#4:.5 F#4:.5 A4:.5 | G4 E4:.5 G4:.5 G4:.5 B4:.5 | A4 F#4:.5 // F#4:.5 F#4:.5 A4:.5 | G4 E4 A4:.5 A4:.5 | F#4:1.5'],
    // The melody of the Freylinghausen song book (Halle, 1704): archive 200028 and Wikipedia's score of Friedrich
    // Silcher's setting, the same note for note; here in C, a bar of 6/4 written as two of 3/4.
    ['macht-hoch-die-tuer', 'Macht hoch die Tür', 'Halle, 1704', 126, 1, 'E4 | G4:2 F4 | E4:2 D4 | C4 D4 E4 | D4:2 // G4 | F4:2 F4 | E4:2 E4 | D4 C4 D4 | C4:2 // E4 | D4:2 D4 | E4 F#4 G4 | G4 A4 F#4 | G4:2 // D4 | E4:2 D4 | E4 F#4 G4 | G4 A4 F#4 | G4:2 // G4 | A4:2 G4 | A4:2 G4 | A4 G4 F4 | E4:2 // G4 | A4:2 G4 | A4:2 G4 | A4 G4 F4 | E4:2 // G4 | C4:2 C4 | F4:2 E4 | D4:5 // G4 | F4:2 E4 | D4 C4 D4 | C4:5'],
    // Archive 200022, from D to C; Wikipedia's score of the first print of about 1826 has the same notes but for bars 7
    // and 23, which it writes without the turn.
    ['tochter-zion', 'Tochter Zion, freue dich', 'George Frideric Handel', 112, 1, 'G4:2 E4:1.5 F4:.5 | G4:2 C4:2 // D4:.5 E4:.5 F4:.5 G4:.5 F4 E4 | D4:4 // E4:.5 F4:.5 G4:.5 A4:.5 G4 G4 | C5:2 G4:2 // F4 E4:.5 F4:.5 D4:1.5 C4:.5 | C4:4 // E4:.5 D4:.5 E4:.5 F4:.5 E4 E4 | D4:2 C4:2 // F4 E4 D4 C4 | B3:4 // C4:.5 B3:.5 C4:.5 D4:.5 C4 C4 | A4:2 F#4:2 // G4 A4:.5 G4:.5 F#4:1.5 G4:.5 | G4:4 // G4:2 E4:1.5 F4:.5 | G4:2 C4:2 // D4:.5 E4:.5 F4:.5 G4:.5 F4 E4 | D4:4 // E4:.5 F4:.5 G4:.5 A4:.5 G4 G4 | C5:2 G4:2 // F4 E4:.5 F4:.5 D4:1.5 C4:.5 | C4:4'],
    // Archive 200038 and Wikipedia, both in F, the same note for note.
    ['kommet-ihr-hirten', 'Kommet, ihr Hirten', 'Bohemian carol', 92, 1, 'C5 C5:.5 A4:.5 D5:.5 Bb4:.5 | C5 C5:.5 A4:.5 D5:.5 Bb4:.5 // C5 A4:.5 C5:.5 G4:.5 A4:.5 | F4:3 // C5 C5:.5 A4:.5 D5:.5 Bb4:.5 | C5 C5:.5 A4:.5 D5:.5 Bb4:.5 // C5 A4:.5 C5:.5 G4:.5 A4:.5 | F4:3 // F4 A4:.5 F4:.5 A4:.5 C5:.5 | F4 A4:.5 F4:.5 G4:.5 C4:.5 // F4 A4:.5 F4:.5 A4:.5 C5:.5 | F4 A4:.5 F4:.5 G4:.5 C4:.5 // C5 A4:.5 C5:.5 G4:.5 A4:.5 | F4:3'],
    // Archive 200068 and liederprojekt.org (lied31676), both in F, the same note for note. It is the tune of "Merry,
    // merry Christmas everywhere" by Rebecca S. Cook (New York 1870), a little changed on its way into German song books
    // (Wikipedia, which has the first German print of 1880).
    ['froehliche-weihnacht', 'Fröhliche Weihnacht überall', 'Rebecca S. Cook', 116, 1, 'C5:.5 Bb4:.5 A4:.5 Bb4:.5 C5 A4 | F4 G4 A4:2 // A4:.5 G4:.5 F4:.5 G4:.5 A4 F4 | C4 E4 F4:2 // G4 C5 C5:2 | A4 C5 C5:2 // G4 D5 C5 A4 | C5 Bb4:.5 A4:.5 G4:2 // C5:.5 Bb4:.5 A4:.5 Bb4:.5 C5 A4 | F4 G4 A4:2 // A4:.5 G4:.5 F4:.5 G4:.5 A4 F4 | C4 E4 F4:2 // G4:1.5 A4:.5 Bb4 G4 | A4 Bb4 C5:2 // D5 C5 Bb4 A4 | Bb4:4 // G4:1.5 A4:.5 Bb4 G4 | A4 Bb4 C5:2 // C4 A4 A4 G4 | F4:4'],
    // Anton Reidinger's "Krippllied" as he printed it in 1884: the upper of the two voices of Wikipedia's score, from
    // A flat to G. The version sung today (archive 503260) differs in the upbeat of bar 9, in the dotted notes (even
    // there) and in the "hei, hei".
    ['es-wird-scho-glei', 'Es wird scho glei dumpa', 'Anton Reidinger', 92, 1, 'D4 | G4 G4 A4 | B4:.75 D5:.25 D5:1.5 C5:.5 | B4 B4 A4 | G4:2 // D4 | G4 G4 A4 | B4:.75 D5:.25 D5:1.5 C5:.5 | B4 B4 A4 | G4:2 // B4:.5 C5:.5 | D5 B4 D5 | D5:.5 C5:.5 A4:1.5 C5:.5 | B4 G4 B4 | A4:2 // D4 | G4 G4 A4 | B4:.75 D5:.25 D5:1.5 C5:.5 | B4 B4 A4 | G4:2 // B4:.5 D4:.5 | G4:2 B4:.5 D4:.5 | G4:1.5 D4:.5 G4:.5 B4:.5 | D5 B4:.5 G4:.5 A4:.5 D4:.5 | G4:2'],
    // Archive 200010 (in G) and liederprojekt.org (lied29186, in F), the same note for note.
    ['winter-rechter-mann', 'Der Winter ist ein rechter Mann', 'Johann Friedrich Reichardt', 104, 1, 'C4 | F4 F4 F4 E4:.5 F4:.5 | G4 G4 G4 // F4 | E4 G4 C5 Bb4 | A4 G4 F4 // C4 | A4 A4:.5 G4:.5 F4 F4 | Bb4 Bb4:.5 A4:.5 G4 // G4 | C5 F4 E4 F4 | A4:2 G4:2 | F4:3'],
    // Winterreise, no. 1, the voice of the first verse: OpenScore Lieder Corpus (github.com/OpenScore/Lieder, after the
    // print on IMSLP), a fourth lower; the MIDI score of the Schubert Winterreise Dataset (zenodo.org/records/10839767) has
    // all 94 notes the same. The two bars of piano before "nun ist die Welt" are left out.
    ['gute-nacht', 'Gute Nacht (Winterreise)', 'Franz Schubert', 52, 1, 'C5:.5 | B4:.5 A4:.5 E4:.5 C4:.5 | B3:.75 C4:.25 B3:.5 // A4:.5 | E4:.75 C4:.25 E4:.25 C4:.25 B3:.25 C4:.25 | A3:1.5 // C5:.5 | B4:.5 A4:.5 E4:.5 C4:.5 | B3:.75 C4:.25 B3:.5 // A4:.5 | E4:.75 C4:.25 E4:.25 C4:.25 B3:.25 C4:.25 | A3:1.5 // G3:.5 | C4:.5 C4:.5 C4:.5 C4:.5 | D4:.75 E4:.25 D4:.5 // E4:.5 | G4:.25 F4:.25 E4:.5 D4:.5 E4:.25 F4:.25 | E4:1.5 // C4:.5 | F4:.5 F4:.5 F4:.5 F4:.5 | G4:.75 A4:.25 G4:.5 // A4:.5 | C5:.25 Bb4:.25 A4:.5 G4:.75 A4:.25 | F4:1.5 // A4:.5 | F4:.75 D4:.25 B3:.5 // A4:.5 | E4:.75 C4:.25 A3:.5 // C4:.25 D4:.25 | E4:.5 E4:.5 E4:.5 F#4:.25 G#4:.25 | A4:1.5 // A4:.5 | F4:.75 D4:.25 B3:.5 // A4:.5 | E4:.75 C4:.25 A3:.5 // C4:.25 D4:.25 | E4:.5 E4:.5 E4:.5 E4:.5 | A3:2'],
  ],

  sung: {
    // Words: August Zarnack and Ernst Anschütz (1824), as in the archive. In English an unsigned translation from
    // The Bay View Magazine 21, no. 4 (January 1914), p. 175 (en.wikisource.org), which has "evergreen" for the tree:
    // the familiar "O Christmas tree" texts could not be found in a print before 1930.
    'o-tannenbaum~voice': {
      de: ['O Tan- nen- baum, o Tan- nen- baum,', 'wie treu sind dei- ne Blät- ter!', 'Du grünst nicht nur zur Som- mer- zeit,', 'nein, auch im Win- ter, wenn es schneit.', 'O Tan- nen- baum, o Tan- nen- baum,', 'wie treu sind dei- ne Blät- ter!'],
      en: ['O ev- er- green, O ev- er- green,', 'how are thy leaves so ver- dant;', 'not on- ly in the sum- mer time', "but e'en in win- ter is thy prime;", 'O ev- er- green, O ev- er- green,', 'how are thy leaves so ver- dant?'],
    },
    // Johannes Daniel Falk, 1816 (the archive, Wikipedia).
    'o-du-froehliche~voice': { de: ['O du fröh- li- che, _', 'o du se- li- ge, _', 'gna- den- brin- gen- de', 'Weih- nachts- zeit!', 'Welt _ ging ver- lo- _ ren,', 'Christ _ ist ge- bo- _ ren:', 'Freu- _ e, _ freu- e dich, o', 'Chris- ten- heit!'] },
    'leise-rieselt~voice': { de: ['Lei- se rie- selt der Schnee,', 'still und starr ruht der See,', 'weih- nacht- lich glän- zet der Wald:', 'Freu- e dich, Christ- kind kommt bald!'] },
    // Christoph von Schmid, 1811. In English an unsigned translation from the Sunday-School Hymnal of the English
    // Evangelical Lutheran Synod of Missouri (Pittsburgh 1901), no. 92 (archive.org/details/sundayschoolhyml00unknuoft):
    // of the better known "Oh, come, little children" no print before 1930 was found.
    'ihr-kinderlein~voice': {
      de: ['Ihr Kin- der- lein, kom- met, o kom- met doch all!', 'Zur Krip- pe her kom- met in Beth- le- hems Stall', 'und seht, was in die- ser hoch- hei- li- gen Nacht', 'der Va- ter im Him- mel für Freu- de uns macht!'],
      en: ['Come hith- er, ye chil- dren, O come, one and all,', 'to Beth- le- hem haste, to the man- ger so small,', "God's Son for a gift has been sent you this night", 'to be your Re- deem- er, your joy and de- light.'],
    },
    // Wilhelm Hey, 1837.
    'alle-jahre-wieder~voice': { de: ['Al- le Jah- re wie- der', 'kommt das _ Chris- tus- kind', 'auf die Er- de nie- der, _', 'wo wir _ Men- schen sind.'] },
    // Karl Enslin, 1854.
    'kling-gloeckchen~voice': { de: ['Kling, Glöck- chen, klin- ge- lin- ge- ling,', 'kling, Glöck- chen, kling!', 'Lasst mich ein, ihr Kin- der,', 'ist so kalt der Win- ter,', 'öff- net mir die Tü- ren,', 'lasst mich nicht er- frie- ren.', 'Kling, Glöck- chen, klin- ge- lin- ge- ling,', 'kling, Glöck- chen, kling!'] },
    // Cologne, 1599. In English by Theodore Baker, 1894 (he died in 1934).
    'es-ist-ein-ros~voice': {
      de: ['Es ist ein Ros ent- sprun- gen', 'aus ei- ner Wur- zel zart,', 'wie uns die Al- ten sun- gen,', 'von Jes- se kam die Art', 'und hat ein Blüm- lein bracht', 'mit- ten im kal- ten Win- ter,', 'wohl zu der hal- ben Nacht.'],
      en: ["Lo, how a rose e'er bloom- ing", 'from ten- der stem hath sprung!', "Of Jes- se's lin- eage com- ing,", 'as men of old have sung;', "it came, a flow'- ret bright,", 'a- mid the cold of win- ter,', 'when half spent was the night.'],
    },
    // Friedrich Wilhelm Kritzinger (1816-1890).
    'suesser-die-glocken~voice': { de: ['Sü- ßer die Glo- cken nie klin- gen', 'als zu der Weih- _ nachts- zeit:', "'s‿ist, als ob En- ge- lein", "sin- gen wie- der von Frie- den und Freud',", 'wie sie ge- sun- gen in se- li- ger Nacht,', 'wie sie ge- sun- gen in se- li- ger Nacht.', 'Glo- cken mit hei- li- gem', 'Klang, _ klin- get die Er- de ent- lang!'] },
    // Martin Luther, 1535; in English by Catherine Winkworth, Lyra Germanica, 1855.
    'vom-himmel-hoch~voice': {
      de: ['Vom Him- mel hoch, da komm ich her,', 'ich bring euch gu- te neu- e Mär;', 'der gu- ten Mär bring ich so viel,', 'da- von ich singn und sa- _ gen will.'],
      en: ["From heav'n a- bove to earth I come", 'to bear good news to ev- ery home;', 'glad ti- dings of great joy I bring,', 'where- of I now will say _ and sing:'],
    },
    // Karl Friedrich Splittegarb, 1795.
    'morgen-kinder~voice': { de: ["Mor- gen, Kin- der, wird's _ was _ ge- ben,", 'mor- gen _ wer- den wir uns freun!', 'Welch ein Ju- bel, welch _ ein _ Le- ben', 'wird in _ un- serm Hau- se sein!', 'Ein- mal wer- den wir noch wach,', 'hei- ßa, dann ist Weih- _ nachts- _ tag!'] },
    // The first verse as Hedwig Haberkern printed it in 1869 (Tante Hedwigs Geschichten für kleine Kinder), after
    // Wikipedia. The words sung today, "Schneeflöckchen, Weißröckchen, wann kommst du geschneit", are a later version
    // by an unknown hand, known to be common only since about 1945 (liederprojekt.org), so they are not used. No verse
    // sheet: with its two short verses the whole song lasts a minute, less than a whole song of the book has to.
    'schneefloeckchen~voice': { de: ['Schnee- _ flöck- chen, vom Him- mel', 'da _ kommst du ge- schneit,', 'du _ warst in der Wol- ke,', 'dein _ Weg ist gar weit;', "ach _ setz' dich ans Fens- ter,", 'du _ nied- li- cher Stern,', 'gibst _ Blät- ter und Blu- men,', 'wir _ se- hen dich gern!'] },
    'lasst-uns-froh~voice': { de: ['Lasst uns froh _ und _ mun- ter sein', 'und uns recht _ von _ Her- zen freun!', 'Lus- tig, lus- tig, tra- le- ra- le- ra!', "Bald ist Nik'- _ laus- _ a- bend da,", "bald ist Nik'- _ laus- _ a- bend da!"] },
    // Hermann Kletke, 1841.
    'am-weihnachtsbaum~voice': { de: ['Am Weih- nachts- baum _ die Lich- ter bren- nen,', 'wie glänzt er fest- lich, lieb und mild,', "als spräch' er: Wollt _ in mir er- ken- nen", 'ge- treu- er Hoff- nung stil- les Bild!'] },
    // Georg Weissel, 1623; in English by Catherine Winkworth, as The Chorale Book for England prints it (London 1863,
    // no. 25; archive.org/details/choralebookforen00benn).
    'macht-hoch-die-tuer~voice': {
      de: ['Macht hoch die Tür, die Tor _ macht weit;', 'es kommt der Herr der Herr- _ lich- keit,', 'ein Kö- nig al- _ ler Kö- _ nig- reich,', 'ein Hei- land al- _ ler Welt _ zu- gleich,', 'der Heil und Le- ben mit _ sich bringt;', 'der- hal- ben jauchzt, mit Freu- _ den singt:', 'Ge- lo- bet sei mein Gott,', 'mein Schöp- fer reich _ von Rat.'],
      en: ['Lift up your heads, ye might- _ y gates!', 'Be- hold the King of Glo- _ ry waits;', 'the King of kings _ is draw- _ ing near,', 'the Sav- ior of _ the world _ is here.', 'Life and sal- va- tion doth _ He bring,', 'where- fore re- joice and glad- _ ly sing:', 'We praise Thee, Fa- ther, now,', 'Cre- a- tor, wise _ art Thou!'],
    },
    // Friedrich Heinrich Ranke, about 1826. "Jerusalem" lies under the turn as in the archive and in the first print.
    'tochter-zion~voice': { de: ['Toch- ter _ Zi- on,', 'freu- _ _ _ _ e dich!', 'Jauch- _ _ _ _ ze laut, Je-', 'ru- _ _ _ sa- lem!', 'Sieh, _ _ _ _ dein Kö- nig', 'kommt _ _ zu dir!', 'Ja, _ _ _ _ er kommt, der', 'Frie- _ _ _ dens- fürst.', 'Toch- ter _ Zi- on,', 'freu- _ _ _ _ e dich!', 'Jauch- _ _ _ _ ze laut, Je-', 'ru- _ _ _ sa- lem!'] },
    // Carl Riedel, 1870; in English by Mari Ruef Hofer, 1912 (she died in 1929), as the English Wikipedia prints it.
    'kommet-ihr-hirten~voice': {
      de: ['Kom- met, _ ihr _ Hir- ten, _ ihr _', 'Män- ner _ und _ Fraun,', 'kom- met, _ das _ lieb- li- _ che _', 'Kind- lein _ zu _ schaun,', 'Chris- tus, der Herr, ist heu- te ge- bo- ren,', 'den Gott zum Hei- land euch hat er- ko- ren.', 'Fürch- tet _ euch _ nicht!'],
      en: ['Come, all _ ye _ shep- herds, _ ye _', 'chil- dren _ of _ earth,', 'come ye, _ bring _ greet- ings _ to _', 'yon heaven- _ ly _ birth.', 'For Christ the Lord to all men is giv- en,', 'to be our Sav- ior sent down from heav- en:', 'Come, wel- _ come _ Him!'],
    },
    // The German words are unsigned, "from the English" (Caroline Wichern, Alte und neue Weihnachtslieder, Hamburg 1880),
    // here after Wikipedia and the archive. The English ones are Rebecca S. Cook's own of 1870, from W. H. Neilson,
    // Gathered Leaves of Sunday School Song, New York 1882, no. 16 (archive.org/details/gathered00neil).
    'froehliche-weihnacht~voice': {
      de: ['Fröh- _ li- che Weih- nacht ü- ber- all!', 'tö- net durch die Lüf- te fro- her Schall.', 'Weih- nachts- ton, Weih- nachts- baum,', 'Weih- nachts- duft in je- dem _ Raum!', 'Fröh- _ li- che Weih- nacht ü- ber- all!', 'tö- net durch die Lüf- te fro- her Schall.', 'Dar- um al- le stim- _ met', 'in den Ju- bel- ton,', 'denn es kommt das Licht der Welt', 'von des Va- ters Thron.'],
      en: ['Mer- ry, mer- ry Christ- mas ev- ery- where!', 'Cheer- i- ly it ring- eth through the air;', 'Christ- mas bells, Christ- mas trees,', 'Christ- mas o- dors on the _ breeze.', 'Mer- ry, mer- ry Christ- mas ev- ery- where!', 'Cheer- i- ly it ring- eth through the air;', 'Why should we so joy- ful- ly', 'sing, with grate- ful mirth?', 'See! the Sun of Right- eous- ness', 'beams up- on the earth!'],
    },
    // Reidinger's own words of 1884, in his Upper Austrian spelling, as Wikipedia prints them.
    'es-wird-scho-glei~voice': { de: ['Es wird schon gleih dum- _ per, es wird ja schon Nacht.', "Drum kim i zá Dir _ he, mein Hei- land áf d'Wacht;", 'will _ sing- er á Lied- _ l mein Lieb- ling den klain.', 'Du magst ja nöt schla- _ fen, i hör Di nu wain.', 'Hei, _ hei! hei, _ hei! _ Schlaf _ süeß, Du _ schöns _ Kind!'] },
    // Wilhelm Müller, 1822.
    'lindenbaum~voice': { de: ['Am Brun- nen vor dem To- re, da', 'steht ein Lin- den- baum; ich', "träumt' in sei- nem Schat- ten so", 'man- chen sü- _ ßen Traum. Ich', 'schnitt in sei- ne Rin- _ de so', 'man- ches lie- be Wort; es', 'zog in Freud und Lei- _ de zu', 'ihm _ mich im- mer fort, zu', 'ihm _ mich im- _ mer fort.'] },
    // Matthias Claudius, 1782.
    'winter-rechter-mann~voice': { de: ['Der Win- ter ist ein _ rech- ter Mann,', 'kern- fest und auf die Dau- _ er;', 'sein Fleisch fühlt _ sich wie Ei- sen _ an', 'und scheut nicht süß noch sau- _ er.'] },
    // The oldest words, from the Ambraser Liederbuch of 1582, no. 37 (Joseph Bergmann's edition, Stuttgart 1845;
    // archive.org/details/bub_gb_ycHvBZzKo9gC), in today's spelling. The words sung today ("Ach bittrer Winter, wie bist du
    // kalt") are a later reworking by an unnamed hand, so they are not used. No verse sheet, for the same reason as at
    // "Schneeflöckchen".
    'ach-bittrer-winter~voice': { de: ['O sau- rer Win- _ ter,', 'du bist so kalt, du hast ver-', 'sau- _ ret den grü- nen', 'Wald, du hast ver- sau- ret die', 'Blüm- lein an der Hei- de.'] },
    'maria-dornwald~voice': { de: ['Ma- ri- a durch ein Dorn- wald _ ging.', 'Ky- ri- e- lei- son! Ma- _', 'ri- a durch ein _ Dorn- wald ging, der _', 'hat in sie- ben Jahrn kein', 'Laub ge- tra- gen. Je- sus und Ma-', 'ri- _ a.'] },
    // Wilhelm Müller, 1823, as Schubert set it.
    'gute-nacht~voice': { de: ['Fremd bin ich ein- ge- zo- _ gen,', 'fremd zieh ich wie- _ der _ aus.', 'Der Mai war mir ge- wo- _ gen', 'mit man- chem Blu- _ men- _ strauß.', 'Das Mäd- chen sprach von Lie- _ be,', "die Mut- _ ter gar von _ Eh',", 'das Mäd- chen sprach von Lie- _ be,', "die Mut- _ ter gar von Eh',", 'nun ist die Welt', 'so trü- _ be,', 'der _ Weg ge- hüllt in _ Schnee,', 'nun ist die Welt', 'so trü- _ be,', 'der _ Weg ge- hüllt in Schnee.'] },
    // Joseph Mohr, 1816; in English by John Freeman Young, 1859. Both as the English Wikipedia prints them; "virgin
    // mother" lies under the notes as in the Open Hymnal.
    'silent-night~voice': {
      de: ['Stil- _ le Nacht, hei- li- ge Nacht!', 'Al- les schläft; ein- sam wacht', 'nur das trau- te hoch- hei- li- ge Paar.', 'Hol- der Kna- be im lo- cki- gen Haar,', 'schlaf in himm- li- scher Ruh, _', 'schlaf _ in himm- li- scher Ruh!'],
      en: ['Si- _ lent night! Ho- _ ly night!', 'All is calm, all is bright', 'round yon vir- _ gin moth- er and child!', 'Ho- ly in- fant, so ten- der and mild,', 'sleep in heav- en- ly peace! _', 'sleep _ in heav- en- ly peace!'],
    },
  },

  over: {
    'o-tannenbaum-chords': { voice: 'o-tannenbaum~voice' },
    'o-du-froehliche-chords': { voice: 'o-du-froehliche~voice' },
    'leise-rieselt-chords': { voice: 'leise-rieselt~voice' },
    'ihr-kinderlein-chords': { voice: 'ihr-kinderlein~voice' },
    'suesser-die-glocken-chords': { voice: 'suesser-die-glocken~voice' },
    'morgen-kinder-chords': { voice: 'morgen-kinder~voice' },
    'schneefloeckchen-chords': { voice: 'schneefloeckchen~voice' },
    'lasst-uns-froh-chords': { voice: 'lasst-uns-froh~voice' },
    'kommet-ihr-hirten-chords': { voice: 'kommet-ihr-hirten~voice' },
    'kling-gloeckchen-chords': { voice: 'kling-gloeckchen~voice', ends: 4 },
    'es-wird-scho-glei-chords': { voice: 'es-wird-scho-glei~voice' },
    'lindenbaum-chords': { voice: 'lindenbaum~voice' },
    'winter-rechter-mann-chords': { voice: 'winter-rechter-mann~voice' },
    'ach-bittrer-winter-chords': { voice: 'ach-bittrer-winter~voice' },
    'maria-dornwald-chords': { voice: 'maria-dornwald~voice' },
    'macht-hoch-die-tuer-chords': { voice: 'macht-hoch-die-tuer~voice' },
    'froehliche-weihnacht-chords': { voice: 'froehliche-weihnacht~voice' },
    'tochter-zion-chords': { voice: 'tochter-zion~voice' },
    'es-ist-ein-ros-chords': { voice: 'es-ist-ein-ros~voice' },
    'vom-himmel-hoch-chords': { voice: 'vom-himmel-hoch~voice' },
    'gute-nacht-chords': { voice: 'gute-nacht~voice' },
    'silent-night-chords': { voice: 'silent-night~voice' },
  },

  // The three picked songs: their tune is in the key of the chords already.
  tunes: {
    'alle-jahre-wieder-chords': { piece: 'alle-jahre-wieder' },
    'am-weihnachtsbaum-chords': { piece: 'am-weihnachtsbaum' },
    'stille-nacht-picked': { piece: 'silent-night~keys' },
  },

  words: {
    'o-tannenbaum-chords': {
      de: `
[Verse]
O Tannenbaum, | o Tannenbaum, | wie treu sind deine | Blätter! |
Du grünst nicht nur | zur Sommerzeit, | nein, auch im Winter, | wenn es schneit. |
O Tannenbaum, | o Tannenbaum, | wie treu sind deine | Blätter! |
[Verse]
O Tannenbaum, | o Tannenbaum, | du kannst mir sehr ge- | fallen! |
Wie oft hat nicht | zur Weihnachtszeit | ein Baum von dir mich | hoch erfreut! |
O Tannenbaum, | o Tannenbaum, | du kannst mir sehr ge- | fallen! |
[Verse]
O Tannenbaum, | o Tannenbaum, | dein Kleid will mich was | lehren: |
Die Hoffnung und | Beständigkeit | gibt Trost und Kraft zu | jeder Zeit. |
O Tannenbaum, | o Tannenbaum, | dein Kleid will mich was | lehren. |
[Verse]
O Tannenbaum, | o Tannenbaum, | wie treu sind deine | Blätter! |
Du grünst nicht nur | zur Sommerzeit, | nein, auch im Winter, | wenn es schneit. |
O Tannenbaum, | o Tannenbaum, | wie treu sind deine | Blätter! |
`,
      en: `
[Verse]
O evergreen, | O evergreen, | how are thy leaves so | verdant; |
not only in | the summer time | but e'en in winter | is thy prime; |
O evergreen, | O evergreen, | how are thy leaves so | verdant? |
[Verse]
O evergreen, | O evergreen, | we sing in happy | measure. |
Thy praise who dost | our Christmas greet | with verdure fair and | mem'ries sweet. |
O evergreen, | O evergreen, | tree of unfailing | treasure. |
[Verse]
O evergreen, | O evergreen, | thy garb unfading | showeth |
the flower of joy | about my door, | good cheer that faileth | nevermore. |
O evergreen, | O evergreen, | my heart thy lesson | knoweth. |
[Verse]
O evergreen, | O evergreen, | how are thy leaves so | verdant; |
not only in | the summer time | but e'en in winter | is thy prime; |
O evergreen, | O evergreen, | how are thy leaves so | verdant? |
`,
    },
    // Johannes Daniel Falk, 1816; verses 2 and 3 by Heinrich Holzschuher (1798-1847), 1826.
    'o-du-froehliche-chords': {
      de: `
[Verse]
O du | fröhliche, | o du | selige, | gnaden- | bringende | Weihnachts- | zeit! |
Welt ging ver- | loren, | Christ ist ge- | boren: | Freue, | freue dich, o | Christen- | heit! |
[Verse]
O du | fröhliche, | o du | selige, | gnaden- | bringende | Weihnachts- | zeit! |
Christ ist er- | schienen, | uns zu ver- | sühnen: | Freue, | freue dich, o | Christen- | heit! |
[Verse]
O du | fröhliche, | o du | selige, | gnaden- | bringende | Weihnachts- | zeit! |
Himmlische | Heere | jauchzen dir | Ehre: | Freue, | freue dich, o | Christen- | heit! |
`,
    },
    // Eduard Ebel, 1895 (he died in 1905).
    'leise-rieselt-chords': {
      de: `
[Verse]
Leise | rieselt der | Schnee, | | still und | starr ruht der | See, | |
weihnachtlich | glänzet der | Wald: | | Freue dich, | Christkind kommt | bald! | |
[Verse]
In den | Herzen ist's | warm, | | still schweigt | Kummer und | Harm, | |
Sorge des | Lebens ver- | hallt: | | Freue dich, | Christkind kommt | bald! | |
[Verse]
Bald ist | heilige | Nacht, | | Chor der | Engel er- | wacht, | |
hört nur, wie | lieblich es | schallt: | | Freue dich, | Christkind kommt | bald! | |
[Verse]
Leise | rieselt der | Schnee, | | still und | starr ruht der | See, | |
weihnachtlich | glänzet der | Wald: | | Freue dich, | Christkind kommt | bald! | |
`,
    },
    // Verses 1 to 4 and 6 of the archive's eight; in English verses 1 to 4 and 6 of the seven of 1901 (see the sung words).
    'ihr-kinderlein-chords': {
      de: `
[Verse]
Ihr Kinderlein, | kommet, o | kommet doch | all! | Zur Krippe her | kommet in | Bethlehems | Stall |
und seht, was in | dieser hoch- | heiligen | Nacht | der Vater im | Himmel für | Freude uns | macht! |
[Verse]
O seht in der | Krippe im | nächtlichen | Stall, | seht hier bei des | Lichtleins hell- | glänzendem | Strahl |
den lieblichen | Knaben, das | himmlische | Kind, | viel schöner und | holder, als | Engelein | sind. |
[Verse]
Da liegt es, das | Kindlein, auf | Heu und auf | Stroh; | Maria und | Josef be- | trachten es | froh; |
die redlichen | Hirten knien | betend da- | vor, | hoch oben schwebt | jubelnd der | Engelein | Chor. |
[Verse]
Manch Hirtenkind | trägt wohl mit | freudigem | Sinn | Milch, Butter und | Honig nach | Bethlehem | hin; |
ein Körblein voll | Früchte, das | purpurrot | glänzt, | ein schneeweißes | Lämmchen mit | Blumen be- | kränzt. |
[Verse]
O beugt wie die | Hirten an- | betend die | Knie, | erhebet die | Hände und | danket wie | sie! |
Stimmt freudig, ihr | Kinder, wer | wollt sich nicht | freun, | stimmt freudig zum | Jubel der | Engel mit | ein! |
`,
      en: `
[Verse]
Come hither, ye | children, O | come, one and | all, | to Bethlehem | haste, to the | manger so | small, |
God's Son for a | gift has been | sent you this | night | to be your Re- | deemer, your | joy and de- | light. |
[Verse]
He's born in a | stable for | you and for | me, | draw near by the | bright gleaming | starlight to | see, |
in swaddling clothes | lying, so | meek and so | mild, | and purer than | angels, the | heavenly | child. |
[Verse]
See Mary and | Joseph with | love-beaming | eyes | are gazing up- | on the rude | bed where He | lies, |
the shepherds are | kneeling, with | hearts full of | love, | while angels sing | loud halle- | lujahs a- | bove. |
[Verse]
Kneel down and a- | dore Him with | shepherds to- | day, | lift up little | hands now and | praise Him as | they; |
rejoice that a | Savior from | sin you can | boast, | and join in the | song of the | heavenly | host. |
[Verse]
Dear Christ-child, what | gifts can we | children be- | stow, | by which our af- | fection and | gladness to | show? |
No riches and | treasures of | value can | be, | but hearts that be- | lieve are ac- | cepted with | Thee. |
`,
    },
    // Friedrich Wilhelm Kritzinger.
    'suesser-die-glocken-chords': {
      de: `
[Verse]
Süßer die Glocken nie | klingen | als zu der Weihnachts- | zeit: |
's ist, als ob Engelein | singen | wieder von Frieden und | Freud', |
wie sie gesungen in | seliger Nacht, | wie sie gesungen in | seliger Nacht. |
Glocken mit heiligem | Klang, | klinget die Erde ent- | lang! |
[Verse]
Oh, wenn die Glocken er- | klingen, | schnell sie das Christkindlein | hört; |
tut sich vom Himmel dann | schwingen | eilig hernieder zur | Erd'. |
Segnet den Vater, die | Mutter, das Kind, | segnet den Vater, die | Mutter, das Kind. |
Glocken mit heiligem | Klang, | klinget die Erde ent- | lang! |
[Verse]
Klinget mit lieblichem | Schalle | über die Meere noch | weit, |
dass sich erfreuen doch | alle | seliger Weihnachts- | zeit. |
Alle aufjauchzen mit | herrlichem Sang, | alle aufjauchzen mit | herrlichem Sang. |
Glocken mit heiligem | Klang, | klinget die Erde ent- | lang! |
`,
    },
    // Karl Friedrich Splittegarb, 1795: verses 1 to 3 and the last of the archive's five.
    // Karl Enslin, 1854, all three verses as the archive (200076) has them, the first once more at the end.
    'kling-gloeckchen-chords': {
      de: `
[Verse]
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
Lasst mich ein, ihr | Kinder, | ist so kalt der | Winter, |
öffnet mir die | Türen, | lasst mich nicht er- | frieren. |
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
[Verse]
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
Mädchen, hört, und | Bübchen, | macht mir auf das | Stübchen, |
bring euch milde | Gaben, | sollt euch dran er- | laben. |
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
[Verse]
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
Hell erglühn die | Kerzen, | öffnet mir die | Herzen, |
will drin wohnen | fröhlich, | frommes Kind, wie | selig. |
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
[Verse]
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
Lasst mich ein, ihr | Kinder, | ist so kalt der | Winter, |
öffnet mir die | Türen, | lasst mich nicht er- | frieren. |
Kling, Glöckchen, | klingelingeling, | kling, Glöckchen, | kling! |
`,
    },
    'morgen-kinder-chords': {
      de: `
[Verse]
Morgen, Kinder, | wird's was geben, | morgen werden | wir uns freun! |
Welch ein Jubel, | welch ein Leben | wird in unserm | Hause sein! |
Einmal werden | wir noch wach, | heißa, dann ist | Weihnachtstag! |
[Verse]
Wie wird dann die | Stube glänzen | von der großen | Lichterzahl, |
schöner als bei | frohen Tänzen | ein geputzter | Kronensaal. |
Wisst ihr noch vom | vor'gen Jahr, | wie's am Weihnachts- | abend war? |
[Verse]
Wisst ihr noch mein | Räderpferdchen, | Malchens nette | Schäferin, |
Jettchens Küche | mit dem Herdchen | und dem blankge- | putzten Zinn? |
Heinrichs bunten | Harlekin | mit der gelben | Violin? |
[Verse]
Welch ein schöner | Tag ist morgen, | viele Freuden | hoffen wir! |
Unsre lieben | Eltern sorgen | lange, lange | schon dafür. |
O gewiss, wer | sie nicht ehrt, | ist der ganzen | Lust nicht wert! |
`,
    },
    'lasst-uns-froh-chords': {
      de: `
[Verse]
Lasst uns froh und | munter sein | und uns recht von | Herzen freun! |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Bald ist unsre | Schule aus, | dann ziehn wir ver- | gnügt nach Haus. |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Dann stell' ich den | Teller auf, | Nik'laus legt ge- | wiss was drauf. |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Steht der Teller | auf dem Tisch, | sing' ich nochmals | froh und frisch: |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Wenn ich schlaf', dann | träume ich, | jetzt bringt Nik'laus | was für mich. |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Wenn ich aufge- | standen bin, | lauf' ich schnell zum | Teller hin. |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
[Verse]
Nik'laus ist ein | guter Mann, | dem man nicht ge- | nug danken kann. |
[Chorus]
Lustig, lustig, | traleralera! | Bald ist Nik'laus- | abend da, | bald ist Nik'laus- | abend da! |
`,
    },
    'kommet-ihr-hirten-chords': {
      de: `
[Verse]
Kommet, ihr | Hirten, ihr | Männer und | Fraun, | kommet, das | liebliche | Kindlein zu | schaun, |
Christus, der Herr, ist | heute geboren, | den Gott zum Heiland | euch hat erkoren. | Fürchtet euch | nicht! |
[Verse]
Lasset uns | sehen in | Bethlehems | Stall, | was uns ver- | heißen der | himmlische | Schall! |
Was wir dort finden, | lasset uns künden, | lasset uns preisen | in frommen Weisen. | Hallelu- | ja! |
[Verse]
Wahrlich, die | Engel ver- | kündigen | heut | Bethlehems | Hirtenvolk | gar große | Freud'. |
Nun soll es werden | Friede auf Erden, | den Menschen allen | ein Wohlgefallen. | Ehre sei | Gott! |
[Verse]
Kommet, ihr | Hirten, ihr | Männer und | Fraun, | kommet, das | liebliche | Kindlein zu | schaun, |
Christus, der Herr, ist | heute geboren, | den Gott zum Heiland | euch hat erkoren. | Fürchtet euch | nicht! |
`,
      en: `
[Verse]
Come, all ye | shepherds, ye | children of | earth, | come ye, bring | greetings to | yon heavenly | birth. |
For Christ the Lord to | all men is given, | to be our Savior | sent down from heaven: | Come, welcome | Him! |
[Verse]
Hasten then, | hasten to | Bethlehem's | stall, | there to see | heaven de- | scend to us | all. |
With holy feeling, | there humbly kneeling, | we will adore Him, | bow down before Him, | worship the | King. |
[Verse]
Angels and | shepherds to- | gether we | go | seeking the | Savior from | all earthly | woe; |
while angels, winging, | His praise are singing, | heaven's echoes ringing, | peace on earth bringing, | good will to | men. |
[Verse]
Come, all ye | shepherds, ye | children of | earth, | come ye, bring | greetings to | yon heavenly | birth. |
For Christ the Lord to | all men is given, | to be our Savior | sent down from heaven: | Come, welcome | Him! |
`,
    },
    'es-wird-scho-glei-chords': {
      de: `
[Verse]
Es wird schon gleih | dumper, | es wird ja schon | Nacht. | Drum kim i zá | Dir he, | mein Heiland áf d' | Wacht; |
will singer á | Liedl | mein Liebling den | klain. | Du magst ja nöt | schlafen, | i hör Di nu | wain. |
Hei, hei! | hei, hei! | Schlaf süeß, Du schöns | Kind! |
[Verse]
Vogieß ietzt, o | Kinnerl! | Dein Kummá, Dein | Laid, | dáß D dadá mueßt | leidn | schon in Stall áf dá | Haid. |
Es ziern ja dö | Engerl | Dein Liegerstatt | aus; | möcht schöná nöt | sein | drin ön Kinig sein' | Haus. |
Hei, hei! | hei, hei! | Schlaf süeß, Du liebs | Kind! |
[Verse]
Ja, Kinnerl! Du | lást halt | ön Kripperl so | schön! | Mi ziemt, i kan | niemá | da wögg vo Dir | gehn. |
I wünsch Dá vo | Herzen | dö süeßestö | Rueh! | Dö Engerl von | Himmel | sö döckán Di | zue! |
Hei, hei! | hei, hei! | Schlaf süeß, Du guets | Kind! |
[Verse]
Schließ zue Deinö | Aeugerl | ön Rueh und ön | Fried, | und gib má zán | Abschied | Dein' Sögn ná grad | mit. |
Aft wird á mein | Schláferl | a soringlos | sein; | aft kan i mi | ruehlö | áf s Niedálögn | gfreun! |
Hei, hei! | hei, hei! | Schlaf süeß, Du schöns | Kind! |
`,
    },
    // Wilhelm Müller, 1822; the last line of each verse twice, as Silcher sets it.
    'lindenbaum-chords': {
      de: `
[Verse]
Am Brunnen vor dem | Tore, | da steht ein Linden- | baum; | ich träumt' in seinem | Schatten | so manchen süßen | Traum. |
Ich schnitt in seine | Rinde | so manches liebe | Wort; | es zog in Freud und | Leide | zu ihm mich immer- | fort, |
zu ihm mich immer- | fort. |
[Verse]
Ich musst' auch heute | wandern | vorbei in tiefer | Nacht, | da hab' ich noch im | Dunkel | die Augen zuge- | macht. |
Und seine Zweige | rauschten, | als riefen sie mir | zu: | Komm her zu mir, Ge- | selle, | hier findst du deine | Ruh', |
hier findst du deine | Ruh'! |
[Verse]
Die kalten Winde | bliesen | mir grad' ins Ange- | sicht; | der Hut flog mir vom | Kopfe, | ich wendete mich | nicht. |
Nun bin ich manche | Stunde | entfernt von jenem | Ort, | und immer hör' ich's | rauschen: | du fändest Ruhe | dort, |
du fändest Ruhe | dort! |
`,
    },
    // Matthias Claudius, 1782 ("Ein Lied, hinter dem Ofen zu singen"): verses 1, 2, 4 and 6 to 8 of the archive's
    // eight.
    'winter-rechter-mann-chords': {
      de: `
[Verse]
Der Winter ist ein | rechter Mann, | kernfest und auf die | Dauer; |
sein Fleisch fühlt sich wie | Eisen an | und scheut nicht süß noch | sau- | er. |
[Verse]
War je ein Mann ge- | sund, ist er's; | er krankt und kränkelt | nimmer, |
weiß nichts von Nachtschweiß | noch Vapeurs | und schläft im kalten | Zim- | mer. |
[Verse]
Aus Blumen und aus | Vogelsang | weiß er sich nichts zu | machen, |
hasst warmen Drang und | warmen Klang | und alle warme | Sa- | chen. |
[Verse]
Wenn Stein und Bein vor | Frost zerbricht | und Teich' und Seen | krachen: |
das klingt ihm gut, das | hasst er nicht, | dann will er sich tot | la- | chen. |
[Verse]
Sein Schloss von Eis liegt | ganz hinaus | beim Nordpol an dem | Strande; |
doch hat er auch ein | Sommerhaus | im lieben Schweizer- | lan- | de. |
[Verse]
Da ist er denn bald | dort, bald hier, | gut Regiment zu | führen. |
Und wenn er durchzieht, | stehen wir | und sehn ihn an und | frie- | ren. |
`,
    },
    // The verses August von Haxthausen printed in 1850 (Wikipedia's article), the first as the Gotteslob has it.
    'maria-dornwald-chords': {
      de: `
[Verse]
Maria durch ein | Dornwald ging. | Kyrielei- | son! | Maria durch ein | Dornwald ging, |
der hat in sieben Jahrn kein | Laub getragen. | Jesus und Ma- | ria. |
[Verse]
Was trug Maria | unter ihrem Herzen? | Kyrielei- | son! | Ein kleines Kindlein | ohne Schmerzen, |
das trug Maria | unter ihrem Herzen. | Jesus und Ma- | ria. |
[Verse]
Da haben die Dornen | Rosen getragen. | Kyrielei- | son! | Als das Kindlein | durch den Wald getragen, |
da haben die Dornen | Rosen getragen. | Jesus und Ma- | ria. |
[Verse]
Wie soll dem Kind sein | Name sein? | Kyrielei- | son! | Der Name, der soll | Christus sein, |
das war von Anfang der | Name sein. | Jesus und Ma- | ria. |
`,
    },
    'macht-hoch-die-tuer-chords': {
      de: `
[Verse]
Macht hoch die | Tür, die | Tor macht | weit; | es kommt der | Herr der | Herrlich- | keit, |
ein König | aller | König- | reich, | ein Heiland | aller | Welt zu- | gleich, |
der Heil und | Leben | mit sich | bringt; | derhalben | jauchzt, mit | Freuden | singt: |
Gelobet | sei mein | Gott, | | mein Schöpfer | reich von | Rat. | |
[Verse]
Er ist ge- | recht, ein | Helfer | wert; | Sanftmütig- | keit ist | sein Ge- | fährt, |
sein Königs- | kron ist | Heilig- | keit, | sein Zepter | ist Barm- | herzig- | keit; |
all unsre | Not zum | End er | bringt, | derhalben | jauchzt, mit | Freuden | singt: |
Gelobet | sei mein | Gott, | | mein Heiland | groß von | Tat. | |
[Verse]
O wohl dem | Land, o | wohl der | Stadt, | so diesen | König | bei sich | hat. |
Wohl allen | Herzen | insge- | mein, | da dieser | König | ziehet | ein. |
Er ist die | rechte | Freuden- | sonn, | bringt mit sich | lauter | Freud und | Wonn. |
Gelobet | sei mein | Gott, | | mein Tröster | früh und | spat. | |
`,
      en: `
[Verse]
Lift up your | heads, ye | mighty | gates! | Behold the | King of | Glory | waits; |
the King of | kings is | drawing | near, | the Savior | of the | world is | here. |
Life and sal- | vation | doth He | bring, | wherefore re- | joice and | gladly | sing: |
We praise Thee, | Father, | now, | | Creator, | wise art | Thou! | |
[Verse]
The Lord is | just, a | Helper | tried, | Mercy is | ever | at His | side, |
His kingly | crown is | holi- | ness, | His scepter, | pity | in dis- | tress, |
the end of | all our | woe He | brings; | wherefore the | earth is | glad and | sings: |
We praise Thee, | Savior, | now, | | mighty in | deed art | Thou! | |
[Verse]
O blest the | land, the | city | blest, | where Christ the | Ruler | is con- | fessed! |
O happy | hearts and | happy | homes | to whom this | King in | triumph | comes! |
The cloudless | Sun of | joy He | is, | who bringeth | pure de- | light and | bliss. |
O Comfort- | er di- | vine, | | what boundless | grace is | Thine! | |
`,
    },
    'froehliche-weihnacht-chords': {
      de: `
[Chorus]
Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. | Weihnachtston, | Weihnachtsbaum, |
Weihnachtsduft in | jedem Raum! | Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. |
[Verse]
Darum alle | stimmet | in den Jubel- | ton, | denn es kommt das | Licht der Welt | von des Vaters | Thron. |
[Chorus]
Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. | Weihnachtston, | Weihnachtsbaum, |
Weihnachtsduft in | jedem Raum! | Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. |
[Verse]
Licht auf dunklem | Wege, | unser Licht bist | du; | denn du führst, die | dir vertraun, | ein zur sel'gen | Ruh. |
[Chorus]
Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. | Weihnachtston, | Weihnachtsbaum, |
Weihnachtsduft in | jedem Raum! | Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. |
[Verse]
Was wir andern | taten, | sei getan für | dich, | dass bekennen | jeder muss: | Christkind kam für | mich. |
[Chorus]
Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. | Weihnachtston, | Weihnachtsbaum, |
Weihnachtsduft in | jedem Raum! | Fröhliche Weihnacht | überall! | tönet durch die Lüfte | froher Schall. |
`,
      en: `
[Chorus]
Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air; | Christmas bells, | Christmas trees, |
Christmas odors | on the breeze. | Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air. |
[Verse]
Why should we so | joyfully | sing, with grateful | mirth? | See! the Sun of | Righteousness | beams upon the | earth! |
[Chorus]
Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air; | Christmas bells, | Christmas trees, |
Christmas odors | on the breeze. | Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air. |
[Verse]
Light for weary | wanderers, | comfort for th' op- | pressed! | He will guide His | trusting ones | into perfect | rest. |
[Chorus]
Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air; | Christmas bells, | Christmas trees, |
Christmas odors | on the breeze. | Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air. |
[Verse]
Deeds of faith and | charity, | these our off'rings | be, | leading every | soul to sing, | Christ was born for | me! |
[Chorus]
Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air; | Christmas bells, | Christmas trees, |
Christmas odors | on the breeze. | Merry, merry Christmas | everywhere! | Cheerily it ringeth | through the air. |
`,
    },
    'tochter-zion-chords': {
      de: `
[Verse]
Tochter | Zion, | freue | dich! | Jauchze | laut, Je- | rusa- | lem! |
Sieh, dein | König | kommt zu | dir! | Ja, er | kommt, der | Friedens- | fürst. |
Tochter | Zion, | freue | dich! | Jauchze | laut, Je- | rusa- | lem! |
[Verse]
Hosi- | anna, | Davids | Sohn, | sei ge- | segnet | deinem | Volk! |
Gründe | nun dein | ew'ges | Reich, | Hosi- | anna | in der | Höh'! |
Hosi- | anna, | Davids | Sohn, | sei ge- | segnet | deinem | Volk! |
[Verse]
Hosi- | anna, | Davids | Sohn, | sei ge- | grüßet, | König | mild! |
Ewig | steht dein | Friedens- | thron, | du, des | ew'gen | Vaters | Kind. |
Hosi- | anna, | Davids | Sohn, | sei ge- | grüßet, | König | mild! |
`,
    },
    // The archive's verses 1 to 3; the third is Friedrich Layriz's of 1844. In English verses 1 and 2 are Theodore
    // Baker's (1894), the third is Harriet Krauth Spaeth's (1875; she died in 1925), after the Open Hymnal and the English
    // Wikipedia. (The third verse "O Flower, whose fragrance tender" is as The Hymnal 1940 changed it, so not here.)
    'es-ist-ein-ros-chords': {
      de: `
[Verse]
Es ist ein Ros ent- | sprungen | aus einer | Wurzel | zart, | wie uns die Alten | sungen, | von Jesse | kam die | Art |
und hat ein Blümlein | bracht | mitten im kalten | Winter, | wohl zu der | halben | Nacht. |
[Verse]
Das Röslein, das ich | meine, | davon Je- | saja | sagt, | hat uns gebracht al- | leine | Marie, die | reine | Magd; |
aus Gottes ew'gem | Rat | hat sie ein Kind ge- | boren | wohl zu der | halben | Nacht. |
[Verse]
Das Blümelein so | kleine, | das duftet | uns so | süß; | mit seinem hellen | Scheine | vertreibt's die | Finster- | nis. |
Wahr' Mensch und wahrer | Gott, | hilft uns aus allem | Leide, | rettet von | Sünd und | Tod. |
`,
      en: `
[Verse]
Lo, how a rose e'er | blooming | from tender | stem hath | sprung! | Of Jesse's lineage | coming, | as men of | old have | sung; |
it came, a flow'ret | bright, | amid the cold of | winter, | when half spent | was the | night. |
[Verse]
Isaiah 'twas fore- | told it, | the Rose I | have in | mind, | with Mary we be- | hold it, | the virgin | mother | kind; |
to show God's love a- | right, | she bore to men a | Savior, | when half spent | was the | night. |
[Verse]
This flow'r, whose fragrance | tender | with sweetness | fills the | air, | dispels with glorious | splendor | the darkness | every- | where; |
true man, yet very | God, | from sin and death He | saves us, | and lightens | every | load. |
`,
    },
    // Verses 1, 2, 3, 6 and 15 of Luther's fifteen, and of Winkworth's.
    'vom-himmel-hoch-chords': {
      de: `
[Verse]
Vom Himmel hoch, da | komm ich her, | ich bring euch gute | neue Mär; |
der guten Mär bring | ich so viel, | davon ich singn und | sagen will. |
[Verse]
Euch ist ein Kindlein | heut geborn | von einer Jungfrau | auserkorn, |
ein Kindelein so | zart und fein, | das soll eur Freud und | Wonne sein. |
[Verse]
Es ist der Herr Christ, | unser Gott, | der will euch führn aus | aller Not, |
er will eur Heiland | selber sein, | von allen Sünden | machen rein. |
[Verse]
Des lasst uns alle | fröhlich sein | und mit den Hirten | gehn hinein, |
zu sehn, was Gott uns | hat beschert, | mit seinem lieben | Sohn verehrt. |
[Verse]
Lob, Ehr sei Gott im | höchsten Thron, | der uns schenkt seinen | ein'gen Sohn; |
des freuen sich der | Engel Schar | und singen uns solch | neues Jahr. |
`,
      en: `
[Verse]
From heaven above to | earth I come | to bear good news to | every home; |
glad tidings of great | joy I bring, | whereof I now will | say and sing: |
[Verse]
To you this night is | born a child | of Mary, chosen | mother mild; |
this little child, of | lowly birth, | shall be the joy of | all your earth. |
[Verse]
'Tis Christ our God who | far on high | hath heard your sad and | bitter cry; |
Himself will your Sal- | vation be, | Himself from sin will | make you free. |
[Verse]
Now let us all with | gladsome cheer | follow the shepherds, | and draw near |
to see this wondrous | gift of God | who hath His only | Son bestowed. |
[Verse]
Glory to God in | highest heaven, | who unto man His | Son hath given! |
While angels sing with | pious mirth | a glad New Year to | all the earth. |
`,
    },
    // The words Schubert set, from the edition named at the tune, compared with Müller's poem on de.wikisource.org: the
    // first two verses are sung to this tune; the third, whose tune Schubert varies a little, is sung to it here too.
    'gute-nacht-chords': {
      de: `
[Verse]
Fremd bin ich einge- | zogen, | fremd zieh ich wieder | aus. | Der Mai war mir ge- | wogen | mit manchem Blumen- | strauß. |
Das Mädchen sprach von | Liebe, | die Mutter gar von | Eh', | das Mädchen sprach von | Liebe, | die Mutter gar von | Eh', |
nun ist die Welt so | trübe, | der Weg gehüllt in | Schnee, | nun ist die Welt so | trübe, | der Weg gehüllt in | Schnee. |
[Verse]
Ich kann zu meiner | Reisen | nicht wählen mit der | Zeit, | muss selbst den Weg mir | weisen | in dieser Dunkel- | heit. |
Es zieht ein Monden- | schatten | als mein Gefährte | mit, | es zieht ein Monden- | schatten | als mein Gefährte | mit, |
und auf den weißen | Matten | such' ich des Wildes | Tritt, | und auf den weißen | Matten | such' ich des Wildes | Tritt. |
[Verse]
Was soll ich länger | weilen, | dass man mich trieb' hin- | aus? | Lass irre Hunde | heulen | vor ihres Herren | Haus! |
Die Liebe liebt das | Wandern, | Gott hat sie so ge- | macht, | von einem zu dem | andern, | Gott hat sie so ge- | macht. |
Die Liebe liebt das | Wandern, | fein Liebchen, gute | Nacht! | Von einem zu dem | andern, | fein Liebchen, gute | Nacht! |
`,
    },
    // Verses 1 to 3 of the archive's three, the first once more at the end.
    'alle-jahre-wieder-chords': {
      de: `
[Verse]
Alle | Jahre | wie- | der | kommt das | Christus- | kind | |
auf die | Erde | nie- | der, | wo wir | Menschen | sind. | |
[Verse]
Kehrt mit | seinem | Se- | gen | ein in | jedes | Haus, | |
geht auf | allen | We- | gen | mit uns | ein und | aus. | |
[Verse]
Ist auch | mir zur | Sei- | te | still und | uner- | kannt, | |
dass es | treu mich | lei- | te | an der | lieben | Hand. | |
[Verse]
Alle | Jahre | wie- | der | kommt das | Christus- | kind | |
auf die | Erde | nie- | der, | wo wir | Menschen | sind. | |
`,
    },
    'am-weihnachtsbaum-chords': {
      de: `
[Verse]
Am Weihnachtsbaum die Lichter | brennen, | wie glänzt er festlich, lieb und | mild, |
als spräch' er: Wollt in mir er- | kennen | getreuer Hoffnung stilles | Bild! |
[Verse]
Die Kinder stehn mit hellen | Blicken, | das Auge lacht, es lacht das | Herz, |
o fröhlich seliges Ent- | zücken! | Die Alten schauen himmel- | wärts. |
[Verse]
Zwei Engel sind hereinge- | treten, | kein Auge hat sie kommen | sehn, |
sie gehn zum Weihnachtstisch und | beten | und wenden wieder sich und | gehn. |
[Verse]
Gesegnet seid, ihr alten | Leute, | gesegnet sei, du kleine | Schar! |
Wir bringen Gottes Segen | heute | dem braunen wie dem weißen | Haar. |
[Verse]
Zu guten Menschen, die sich | lieben, | schickt uns der Herr als Boten | aus, |
und seid ihr treu und fromm ge- | blieben, | wir treten wieder in dies | Haus. |
[Verse]
Kein Ohr hat ihren Spruch ver- | nommen, | unsichtbar jedes Menschen | Blick |
sind sie gegangen wie ge- | kommen, | doch Gottes Segen blieb zu- | rück. |
`,
    },
    'silent-night-chords': SILENT_NIGHT,
    'stille-nacht-picked': SILENT_NIGHT,
  },

  names: {
    'o-tannenbaum': { en: 'O evergreen' },
    'ihr-kinderlein': { en: 'Come hither, ye children' },
    'es-ist-ein-ros': { en: "Lo, how a rose e'er blooming" },
    'vom-himmel-hoch': { en: "From heav'n above to earth I come" },
    'macht-hoch-die-tuer': { en: 'Lift up your heads, ye mighty gates' },
    'kommet-ihr-hirten': { en: 'Come, all ye shepherds' },
    'froehliche-weihnacht': { en: 'Merry, merry Christmas everywhere' },
    'silent-night': { de: 'Stille Nacht, heilige Nacht' },
  },

  children: [
    'ihr-kinderlein',
    'ihr-kinderlein-chords',
    'kling-gloeckchen',
    'kling-gloeckchen-chords',
    'morgen-kinder',
    'morgen-kinder-chords',
    'schneefloeckchen',
    'schneefloeckchen-chords',
    'lasst-uns-froh',
    'lasst-uns-froh-chords',
  ],
};
