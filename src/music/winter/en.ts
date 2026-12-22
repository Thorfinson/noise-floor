/**
 * English winter and Christmas songs. Only what belongs to everybody in the USA and in the EU: every tune and every
 * verse was printed before 1930, and everybody who wrote or translated it has been dead for more than seventy years.
 * Each tune, each chart and each verse was taken from the published sources named above it, and the tunes were
 * compared note for note between two of them; what differs is said there (rests are not written: the note before is
 * made longer). Where the harmony of a source changes on every beat, the chart keeps the chord that carries the bar.
 *
 * Left out because they are not free, or could not be shown to be: the English words of the Carol of the Bells
 * (1936), and We Wish You a Merry Christmas, of which no print before Arthur Warrell's of 1935 was found.
 */
import { picked, strummed, tune } from '../songwriting';
import type { WinterPart } from './part';

export const EN: WinterPart = {
  songs: [
    // O Come, All Ye Faithful. The tune is laid over it from the piano book below. Chords: the harmony of the
    // four-part setting in A Hymnal (Episcopal, 1916) as the Open Hymnal has it
    // (https://openhymnal.org/OpenHymnal2026.11.abc), a chord or two to the bar; the score of the Liederprojekt
    // (https://www.liederprojekt.org/lied31678-Herbei-o-ihr-Glaeubgen.html) has much the same ones.
    strummed('o-come-all-ye-faithful-chords', 'O Come, All Ye Faithful (chords)', 'John Francis Wade', 100, 'beat', '[Verse] G D G G,D Em,A7 D D,A7 D G C,G D,Em D [Refrain] G G G G D7 D7,C G,D7 G'),
    // Hark! The Herald Angels Sing. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), checked against Cummings' harmony in the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc).
    strummed('hark-the-herald-chords', 'Hark! The Herald Angels Sing (chords)', 'Felix Mendelssohn', 100, 'folk', '[Verse] G G,D G,C D,G G Em,A7 D A7,D D,G D7 G D7 C Am D,G D,G C Am D,G D,G'),
    // The First Noel. Chords: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from D to G,
    // without its F sharp minor in the refrain; read against the harmony of The Methodist Sunday School Hymnal (1911) in
    // the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc).
    strummed('the-first-noel-chords', 'The First Noel (chords)', 'English carol', 100, 'waltz', '[Verse] G D C G C D7 G,D7 G G D C G C D7 G,D7 G [Refrain] G G C G C D7 G,D7 G'),
    // What Child Is This?, to the tune of Greensleeves, two dotted quarters to the bar. Chords: Paul Hardy's Xmas
    // Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), a bar here for two of his; the setting of 1871
    // in the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc) has them alike.
    strummed('what-child-is-this-chords', 'What Child Is This? (chords)', 'English melody', 46, 'roll', '[Verse] Em D Em B7 Em D Em,B7 Em G D Em B7 G D Em,B7 Em'),
    // We Three Kings. Chords: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc).
    strummed('we-three-kings-chords', 'We Three Kings (chords)', 'John Henry Hopkins', 66, 'six', '[Verse] Em B7,Em Em B7,Em G,D7 G Am,B7 Em [Refrain] D7 G C,G G C,G Em,D7 C,D7 G C,G'),
    // O Little Town of Bethlehem, picked. Chords: the harmony of The Chapel Hymnal, 1898, in the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc), one chord to the bar.
    picked('o-little-town-chords', 'O Little Town of Bethlehem (chords)', 'Lewis Redner', 76, 'eight', '[Verse] G Am D7 G E7 Am D7 G G B7 Em B7 G Am D7 G'),
    // Away in a Manger, to the tune sung in America. Chords: the three of the setting in the Hymnal for American
    // Youth, 1919, as the Open Hymnal has it (https://openhymnal.org/OpenHymnal2026.11.abc).
    strummed('away-in-a-manger-chords', 'Away in a Manger (chords)', 'James R. Murray', 70, 'waltz', '[Verse] G G C G D7 D7 G G G G C G D7 G C,D7 G'),
    // Angels We Have Heard on High, with the small barre of F. Chords: the harmony of S. S. Greatheed (died 1887) to
    // the same notes, for When the Crimson Sun Had Set, no. 649 of Carols Old and Carols New, 1916
    // (https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/when_the_crimson_sun_had_set.htm), from F to C, one
    // or two to the bar. Not the better known one of Edward Shippen Barnes, who died in 1958.
    strummed('angels-we-have-heard-chords', 'Angels We Have Heard on High (chords)', 'French carol', 108, 'folk', '[Verse] C G,C C G,C C G,C C G,C [Refrain] C,Am Dm,G C,F G C C,G C,Am Dm,G C,F G C C,G C'),
    // O Holy Night, picked, with the small barre of F. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from D to C, one to the bar.
    picked('o-holy-night-chords', 'O Holy Night (chords)', 'Adolphe Adam', 60, 'roll', '[Verse] C C F C C C G7 C C C C F C C Em B7 Em Em G7 G7 C C G7 G7 C C [Refrain] Am Am Em Em Dm Dm Am Am C G7 C F C G7 C C G7 G7 C G7 C G7 C C'),
    // In the Bleak Midwinter, picked. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), the bars of A minor and D as the seventh of D where
    // Holst's setting has it (https://openhymnal.org/OpenHymnal2026.11.abc).
    picked('in-the-bleak-midwinter-chords', 'In the Bleak Midwinter (chords)', 'Gustav Holst', 84, 'four', '[Verse] G Em Am D7 G Em D7 G C Em G D7 G Em D7 G'),
    // The Holly and the Ivy. Chords: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc),
    // its A minor as C.
    strummed('the-holly-and-the-ivy-chords', 'The Holly and the Ivy (chords)', 'English carol', 95, 'lilt', '[Verse] G,C G G,C D G C G,D G [Refrain] G,C G G,C D G C G,D G'),
    // I Saw Three Ships. Chords: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), its
    // A minor as D.
    strummed('i-saw-three-ships-chords', 'I Saw Three Ships (chords)', 'English carol', 70, 'six', '[Verse] G,D G,D G D G,D G,D G D,G'),
    // It Came Upon the Midnight Clear, two dotted quarters to the bar. Chords: the harmony of the Order of Worship of
    // 1866 in the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc), from B flat to G, one or two to the bar.
    strummed('it-came-upon-the-midnight-clear-chords', 'It Came Upon the Midnight Clear (chords)', 'Richard Storrs Willis', 54, 'roll', '[Verse] G,C G C,A7 D7 G,C G C,D7 G B7 Em A7 D7 G,C G C,D7 G'),
    // O Come, O Come, Emmanuel. Chords: the harmony of the Common Service Book, 1917, in the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc), one or two to the bar.
    strummed('o-come-o-come-emmanuel-chords', 'O Come, O Come, Emmanuel (chords)', 'French melody', 100, 'half', '[Verse] Em Am,G G G Am,Em Em Am Em D D,G Am,G G [Refrain] D Bm Am,G Em G Am,Em Em'),
    // Here We Come A-Wassailing. The verse is in 6/8, the refrain in 2/2 at the same beat. Chords: Paul Hardy's Xmas
    // Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from D to G.
    strummed('here-we-come-a-wassailing-chords', 'Here We Come A-Wassailing (chords)', 'English carol', 72, 'six', '[Verse] G G G,D7 G C,G D7 Am D7,G [Refrain] G,C G G,C G G,Em Am,D7 G C G,Em Am,D7 G'),
    // The Coventry Carol, picked. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), one to the bar; the last bar in major, as the old setting
    // ends.
    picked('coventry-carol-chords', 'Coventry Carol (chords)', 'English carol', 96, 'three', '[Verse] Em Em B7 B7 Em B7 Em D B7 B7 B7 Em B7 E'),
    // Jolly Old Saint Nicholas. Chords: the piano part of School Chimes, 1874
    // (https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/jolly_old_st_nicholas.htm), from B flat to G, with G
    // for its B minor as at https://www.flutetunes.com/tunes.php?id=275.
    strummed('jolly-old-saint-nicholas-chords', 'Jolly Old Saint Nicholas (chords)', 'American carol', 168, 'half', '[Verse] G D7 Em G C G D7 D7 G D7 Em G C G D7 G'),
    // Up on the Housetop. Chords: the arrangement at
    // https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/up_on_the_housetop.htm, from E flat to G, the same
    // three as at https://www.flutetunes.com/tunes/up-on-the-housetop.mid.
    strummed('up-on-the-housetop-chords', 'Up on the Housetop (chords)', 'Benjamin Hanby', 108, 'pop', '[Verse] G G C,G D7 G G C,G D7,G [Refrain] C G D7 G G C G D7,G'),
    // Deck the Halls, to the tune of the piano book. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from D to G, its B minor as E minor.
    strummed('deck-the-halls-chords', 'Deck the Halls (chords)', 'Welsh carol', 108, 'folk', '[Verse] G G D7,G D7,G G G D7,G D7,G D7 G,D7 G,Em A7,D7 G G C,G D7,G'),
    // Good King Wenceslas, to the tune of the piano book. Chords: Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc).
    strummed('good-king-wenceslas-chords', 'Good King Wenceslas (chords)', 'Piae Cantiones, 1582', 112, 'beat', '[Verse] G G C,D7 G G G C,D7 G G Em C,D7 G D7 G,D7 G Em,C G'),
    // Joy to the World, to the tune of the piano book, a bar here for each of its bars of two beats. Chords: Lowell
    // Mason's harmony in the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc) and Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc).
    strummed('joy-to-the-world-chords', 'Joy to the World (chords)', 'Lowell Mason, after Handel', 176, 'half', '[Verse] D,A7 D D,A7 D G A7 D D D D D D D A7 A7 D,G D D,A7 D'),
    // O Come, O Come, Emmanuel as a tune: the notes of the piano book below, an octave down, in E minor (sources
    // there).
    { ...tune('o-come-o-come-emmanuel-guitar', 'O Come, O Come, Emmanuel (tune)', 'French melody', 100, 1, 'E3 | G3 B3 B3 B3 | A3 C4 B3 A3 | G3:3 A3 | B3 G3 E3 G3 | A3 F#3 E3 D3 | E3:3 A3 | A3 E3 E3 F#3 | G3:2 F#3 E3 | D3:3 G3 | A3 B3 B3 B3 | A3 C4 B3 A3 | G3:3 D4 | D4:3 B3 | B3:3 B3 | A3 C4 B3 A3 | G3:3 A3 | B3 G3 E3 G3 | A3 F#3 E3 D3 | E3:3'), guitarOnly: true },
    // The First Noel as a tune: the notes of the piano book below, an octave down (sources there).
    { ...tune('the-first-noel-guitar', 'The First Noel (tune)', 'English carol', 80, 1, 'E3:.5 D3:.5 | C3:1.5 D3:.5 E3:.5 F3:.5 | G3:2 A3:.5 B3:.5 | C4 B3 A3 | G3:2 A3:.5 B3:.5 | C4 B3 A3 | G3 A3 B3 | C4 G3 F3 | E3:2 E3:.5 D3:.5 | C3:1.5 D3:.5 E3:.5 F3:.5 | G3:2 A3:.5 B3:.5 | C4 B3 A3 | G3:2 A3:.5 B3:.5 | C4 B3 A3 | G3 A3 B3 | C4 G3 F3 | E3:2 E3:.5 D3:.5 | C3:1.5 D3:.5 E3:.5 F3:.5 | G3:2 C4:.5 B3:.5 | A3:2 A3 | G3:2 G3 | C4 B3 A3 | G3 A3 B3 | C4 G3 F3 | E3:2'), guitarOnly: true },
    // Away in a Manger as a tune: the notes of the piano book below (sources there).
    { ...tune('away-in-a-manger-guitar', 'Away in a Manger (tune)', 'James R. Murray', 76, 1, 'G4 | G4:1.5 F4:.5 E4 | E4:1.5 D4:.5 C4 | C4 B3 A3 | G3:2 G3 | G3:1.5 A3:.5 G3 | G3 D4 B3 | A3 G3 C4 | E4:2 G4 | G4:1.5 F4:.5 E4 | E4:1.5 D4:.5 C4 | C4 B3 A3 | G3:2 G3 | F4:1.5 E4:.5 D4 | E4 D4 C4 | D4 A3 B3 | C4:2'), guitarOnly: true },
    // In the Bleak Midwinter as a tune: the notes of the piano book below, an octave down (sources there).
    { ...tune('in-the-bleak-midwinter-guitar', 'In the Bleak Midwinter (tune)', 'Gustav Holst', 76, 1, 'B3:1.5 C4:.5 D4 B3 | A3:2 G3:2 | A3:1.5 B3:.5 A3 E3 | A3:4 | B3:1.5 C4:.5 D4 B3 | A3:2 G3:2 | A3 B3 A3:1.5 G3:.5 | G3:4 | C4:1.5 B3:.5 C4 D4 | E4:2 B3:2 | D4 B3 A3 G3 | F#3:4 | B3:1.5 C4:.5 D4 B3 | A3:2 G3:2 | A3 B3 A3:1.5 G3:.5 | G3:4'), guitarOnly: true },
    // Jolly Old Saint Nicholas as a tune: the notes of the piano book below, in G (sources there).
    { ...tune('jolly-old-saint-nicholas-guitar', 'Jolly Old Saint Nicholas (tune)', 'American carol', 84, 1, 'B3:.5 B3:.5 B3:.5 B3:.5 | A3:.5 A3:.5 A3 | G3:.5 G3:.5 G3:.5 G3:.5 | B3:2 | E3:.5 E3:.5 E3:.5 E3:.5 | D3:.5 D3:.5 G3 | F#3:.5 G3:.5 A3:.5 B3:.5 | A3:2 | B3:.5 B3:.5 B3:.5 B3:.5 | A3:.5 A3:.5 A3 | G3:.5 G3:.5 G3:.5 G3:.5 | B3:2 | E3:.5 E3:.5 E3:.5 E3:.5 | D3:.5 D3:.5 G3 | A3:.5 G3:.5 A3:.5 B3:.5 | G3:2'), guitarOnly: true },
    // The first strain of Les Patineurs, op. 183 (1882): the lower voice of the score in Wikipedia's article
    // (https://en.wikipedia.org/wiki/Les_Patineurs_(waltz)), from A to F; the arrangement at
    // https://www.flutetunes.com/tunes.php?id=597 has the same notes.
    tune('the-skaters-waltz', 'The Skaters’ Waltz', 'Émile Waldteufel', 168, 1, 'A3:3 | C4:2 D4 | D4:6 | Bb3:3 | D4:2 E4 | E4:6 | G4:3 | F4:2 A3 | C4:3 | Bb3:2 A3 | A3:3 | G3:3 | F3:6'),
    // The upper voice of Leontovych's Shchedryk for choir (first sung in 1916), the tune known as the Carol of the
    // Bells: the score of Wikipedia's article (https://en.wikipedia.org/wiki/Shchedryk_(song)), from G minor to E
    // minor, its first figure played four times instead of sixteen; https://www.flutetunes.com/tunes.php?id=232 has
    // the same notes. The English words of 1936 are not free and not here.
    tune('shchedryk', 'Shchedryk (Carol of the Bells)', 'Mykola Leontovych', 132, 2, 'G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | B3:2 A3 B3 G3:2 | B3:2 A3 B3 G3:2 | B3:2 A3 B3 G3:2 | B3:2 A3 B3 G3:2 | E4:2 E4 E4 D4 C4 | B3:2 B3 B3 A3 G3 | A3:2 A3 A3 B3 A3 | E3:2 E3 E3 E3:2 | B2 C#3 D#3 E3 F#3 G3 | A3 B3 A3:2 G3:2 | B2 C#3 D#3 E3 F#3 G3 | A3 B3 A3:2 G3:2 | G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | G3:2 F#3 G3 E3:2 | E3:6'),
    // Winter from The Four Seasons (op. 8 no. 4, 1725), the first eight bars of the solo violin in the Largo:
    // Mutopia's score (https://www.mutopiaproject.org/ftp/VivaldiA/O8/winter/), from E flat down to G, the trill left
    // out; https://www.flutetunes.com/tunes.php?id=308 has the same notes but one, the second sixteenth of the third
    // beat in bar 7, a half step higher there.
    tune('winter-largo', 'Winter: Largo', 'Antonio Vivaldi', 44, 4, 'G3:2 D4 C4 B3:2 A3 G3 A3:2 D3:4 D3:2 | C4 B3 A3 G3 F#3:2 C4:2 C4:2 B3:4 B3:2 | A3:2 B3 C4 D4:2 E4 F#4 G3:2 A3 B3 C4:2 D4 E4 | F#3:2 G3 A3 B3:2 C4 D4 E3:2 F#3 G3 A3:2 B3 G3 | F#3:5 D3 C#3 D3 A3:5 D3 C#3 D3 | B3:5 D3 C#3 D3 C#4:5 A3 G3 A3 | D4:2 D3:4 D4:2 D4 C4 B3 A3 G3 F#3 E3 D3 | E3:6 D3:2 D3:8'),
  ],
  keys: [
    // John Francis Wade, about 1743: the Open Hymnal (tune and words of A Hymnal, 1916:
    // https://openhymnal.org/OpenHymnal2026.11.abc), from G to C; the score of Wikipedia's article
    // (https://en.wikipedia.org/wiki/Adeste_Fideles) has the same notes but for the passing note of "Bethlehem".
    ['o-come-all-ye-faithful', 'O Come, All Ye Faithful', 'John Francis Wade', 104, 1, 'C4 | C4:2 G3 C4 | D4:2 G3:2 | E4 D4 E4 F4 | E4:2 D4 // C4 | C4:2 B3 A3 | B3 C4 D4 E4 | B3:2 A3:1.5 G3:.5 | G3:4 // G4:2 F4 E4 | F4:2 E4:2 | D4 E4 C4 D4 | B3:1.5 A3:.5 G3 // C4 | C4 B3 C4 D4 | C4:2 G3 E4 | E4 D4 E4 F4 | E4:2 D4 // E4 | F4 E4 D4 C4 | B3:2 C4 F4 | E4:2 D4:1.5 C4:.5 | C4:3'],
    // Mendelssohn's chorus of 1840 as William H. Cummings set it to the hymn (1857): the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc), from F to C; the score of Wikipedia's article
    // (https://en.wikipedia.org/wiki/Hark!_The_Herald_Angels_Sing) has the same notes.
    ['hark-the-herald', 'Hark! The Herald Angels Sing', 'Felix Mendelssohn', 104, 1, 'G3 C4 C4:1.5 B3:.5 | C4 E4 E4 D4 // G4 G4 G4:1.5 F4:.5 | E4 D4 E4:2 // G3 C4 C4:1.5 B3:.5 | C4 E4 E4 D4 // G4 D4 D4:1.5 B3:.5 | B3 A3 G3:2 // G4 G4 G4 C4 | F4 E4 E4 D4 // G4 G4 G4 C4 | F4 E4 E4 D4 // A4 A4 A4 G4 | F4 E4 F4:2 // D4 E4:.5 F4:.5 G4:1.5 C4:.5 | C4 D4 E4:2 // A4:1.5 A4:.5 A4 G4 | F4 E4 F4:2 // D4 E4:.5 F4:.5 G4:1.5 C4:.5 | C4 D4 C4:2'],
    // English, printed by William Sandys in 1833: the tune as The Methodist Sunday School Hymnal (1911) has it, in the
    // Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc), from D to C;
    // https://www.flutetunes.com/tunes.php?id=282 has the same notes, two of them tied.
    ['the-first-noel', 'The First Noel', 'English carol', 104, 1, 'E4:.5 D4:.5 | C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5 B4 A4 | G4:2 // A4:.5 B4:.5 | C5 B4 A4 | G4 A4 B4 | C5 G4 F4 | E4:2 // E4:.5 D4:.5 | C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5 B4 A4 | G4:2 // A4:.5 B4:.5 | C5 B4 A4 | G4 A4 B4 | C5 G4 F4 | E4:2 // E4:.5 D4:.5 | C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 C5:.5 B4:.5 | A4:2 A4 | G4:2 G4 // C5 B4 A4 | G4 A4 B4 | C5 G4 F4 | E4:2'],
    // Greensleeves as The Sunday School Hymnal and Service Book (1871) set it to these words: the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc); Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc) has the same notes but for the sixth step, raised there in
    // four bars, and the dots of one bar. The D sharp of "angels sing" is Hardy's, for the B7 under it (as at
    // https://www.flutetunes.com/tunes.php?id=1); the Open Hymnal has a D over two bare notes.
    ['what-child-is-this', 'What Child Is This?', 'English melody', 50, 3, 'E4 | G4:2 A4 B4:1.5 C5:.5 B4 | A4:2 F#4 D4:1.5 E4:.5 // F#4 | G4:2 E4 E4:1.5 D#4:.5 E4 | F#4:3 B3:2 // E4 | G4:2 A4 B4:1.5 C5:.5 B4 | A4:2 F#4 D4:1.5 E4:.5 // F#4 | G4:1.5 F#4:.5 E4 D#4:1.5 C#4:.5 D#4 | E4:3 E4:3 // D5:3 D5:1.5 C#5:.5 B4 | A4:2 F#4 D4:1.5 E4:.5 // F#4 | G4:2 E4 E4:1.5 D#4:.5 E4 | F#4:2 D#4 B3:3 // D5:3 D5:1.5 C#5:.5 B4 | A4:2 F#4 D4:1.5 E4:.5 // F#4 | G4:1.5 F#4:.5 E4 D#4:1.5 C#4:.5 D#4 | E4:3 E4:2'],
    // John Henry Hopkins, 1857: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from
    // E minor to A minor; the score of Wikipedia's article (https://en.wikipedia.org/wiki/We_Three_Kings) has the same
    // notes and a pause on the "O", which is counted out as a bar here.
    ['we-three-kings', 'We Three Kings', 'John Henry Hopkins', 66, 3, 'E4:2 D4 C4:2 A3 | B3 C4 B3 A3:3 // E4:2 D4 C4:2 A3 | B3 C4 B3 A3:3 // C4:2 C4 D4:2 D4 | E4:2 E4 G4 F4 E4 // D4 E4 D4 C4:2 B3 | A3:6 // B3:3 D4:3 | C4:2 C4 C4:2 G3 | C4:2 A3 C4:3 // C4:2 C4 C4:2 G3 | C4:2 A3 C4:3 // C4:2 C4 D4:2 E4 | F4:2 E4 D4:2 E4 // C4:2 C4 C4:2 G3 | C4:2 A3 C4:3'],
    // Lewis H. Redner, 1868: the Open Hymnal, after The Chapel Hymnal of 1898
    // (https://openhymnal.org/OpenHymnal2026.11.abc), from F to G; the score of Wikipedia's article
    // (https://en.wikipedia.org/wiki/O_Little_Town_of_Bethlehem) has the same notes.
    ['o-little-town', 'O Little Town of Bethlehem', 'Lewis Redner', 84, 1, 'B4 | B4 B4 A#4 B4 | D5 C5 E4 // A4 | G4 F#4:.5 G4:.5 A4 D4 | B4:3 // B4 | B4 B4 E5 D5 | D5 C5 E4 // A4 | G4 F#4:.5 G4:.5 B4 A4 | G4:3 // B4 | B4 B4 A4 G4 | F#4:2 F#4 // F#4 | E4 F#4 G4 A4 | B4:3 // B4 | B4 B4 A#4 B4 | D5 C5 E4 // E5 | D5 G4 B4:1.5 A4:.5 | G4:3'],
    // James R. Murray, 1887 (the tune called Mueller): the score of Wikipedia's article
    // (https://en.wikipedia.org/wiki/Away_in_a_Manger), from F to C; the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc) has the same notes. Its leap of a seventh keeps it out of the
    // book of the voice, so it has no syllables here.
    ['away-in-a-manger', 'Away in a Manger', 'James R. Murray', 88, 1, 'G4 | G4:1.5 F4:.5 E4 | E4:1.5 D4:.5 C4 | C4 B3 A3 | G3:2 // G3 | G3:1.5 A3:.5 G3 | G3 D4 B3 | A3 G3 C4 | E4:2 // G4 | G4:1.5 F4:.5 E4 | E4:1.5 D4:.5 C4 | C4 B3 A3 | G3:2 // G3 | F4:1.5 E4:.5 D4 | E4 D4 C4 | D4 A3 B3 | C4:2'],
    // A French carol, printed in 1842: the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc), from F to C;
    // the score of Wikipedia's article (https://en.wikipedia.org/wiki/Angels_We_Have_Heard_on_High) and S. S. Greatheed's
    // setting (https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/when_the_crimson_sun_had_set.htm)
    // have the same notes.
    ['angels-we-have-heard', 'Angels We Have Heard on High', 'French carol', 108, 1, 'E4 E4 E4 G4 | G4:1.5 F4:.5 E4:2 // E4 D4 E4 G4 | E4:1.5 D4:.5 C4:2 // E4 E4 E4 G4 | G4:1.5 F4:.5 E4:2 // E4 D4 E4 G4 | E4:1.5 D4:.5 C4:2 // G4:2 A4:.5 G4:.5 F4:.5 E4:.5 | F4:2 G4:.5 F4:.5 E4:.5 D4:.5 | E4:2 F4:.5 E4:.5 D4:.5 C4:.5 | D4:1.5 G3:.5 G3:2 // C4 D4 E4 F4 | E4:2 D4:2 // G4:2 A4:.5 G4:.5 F4:.5 E4:.5 | F4:2 G4:.5 F4:.5 E4:.5 D4:.5 | E4:2 F4:.5 E4:.5 D4:.5 C4:.5 | D4:1.5 G3:.5 G3:2 // C4 D4 E4 F4 | E4:2 D4:2 | C4:4'],
    // Adolphe Adam, 1847: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from D to
    // C; the arrangement at https://www.flutetunes.com/tunes.php?id=251 has the same tune but for one note of the
    // first bar, its dotted rhythm and a few grace notes. The syllables lie as in the print of 1871
    // (https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/o_holy_night.htm, sheet music and MIDI).
    ['o-holy-night', 'O Holy Night', 'Adolphe Adam', 60, 3, 'E4:3 E4:2 E4 | G4:5 G4 | A4:2 A4 F4:2 A4 | C5:6 | G4:2 // G4 E4:2 D4 | C4:3 E4:2 F4 | G4:3 F4:2 D4 | C4:12 // E4:3 E4:2 E4 | G4:5 G4 | A4:2 A4 F4:2 A4 | C5:6 | G4:2 // G4 F#4:2 E4 | B4:3 G4:2 A4 | B4:3 C5:2 B4 | E4:11 // G4 | G4:3 A4:3 | D4:3 G4:3 | A4:2 G4 C5:2 E4 | A4:3 G4:2 // G4 | G4:3 A4:3 | D4:3 G4:3 | A4:2 G4 C5:2 E4 | G4:6 // C5:9 | B4:2 A4 | B4:9 | B4:3 | D5:8 | A4 A4:2 A4 | C5:6 | C5:5 // C5 | E5:6 | D5:5 G4 | C5:9 | B4:2 A4 | G4:8 | G4 A4:2 G4 | G4:9 // C5:3 | D5:9 | G4:3 | E5:9 | D5:3 | C5:6 | B4:3 C5:2 D5 | C5:12'],
    // Gustav Holst, 1906 (the tune called Cranham): Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc); the Open Hymnal, after The English Hymnal of 1906
    // (https://openhymnal.org/OpenHymnal2026.11.abc), has the same in F, one repeated note less.
    ['in-the-bleak-midwinter', 'In the Bleak Midwinter', 'Gustav Holst', 84, 1, 'B4:1.5 C5:.5 D5 B4 | A4:2 G4:2 // A4:1.5 B4:.5 A4 E4 | A4:4 // B4:1.5 C5:.5 D5 B4 | A4:2 G4:2 // A4 B4 A4:1.5 G4:.5 | G4:4 // C5:1.5 B4:.5 C5 D5 | E5 E5 B4:2 // D5 B4 A4 G4 | F#4:4 // B4:1.5 C5:.5 D5 B4 | A4:2 G4:2 // A4 B4 A4:1.5 G4:.5 | G4:4'],
    // Cecil Sharp, English Folk-Carols, 1911: the score of Wikipedia's article
    // (https://en.wikipedia.org/wiki/The_Holly_and_the_Ivy), from G to C; Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc) has the same notes.
    ['the-holly-and-the-ivy', 'The Holly and the Ivy', 'English carol', 112, 1, 'C4 | C4:.5 C4:.5 C4 A4 | G4 E4:1.5 // C4:.5 | C4:.5 C4:.5 C4 A4 | G4:2 // G4:.5 F4:.5 | E4:.5 D4:.5 C4 E4:.5 E4:.5 | A3:.5 A3:.5 G3 // C4:.5 D4:.5 | E4:.5 F4:.5 E4 D4 | C4:2.5 // C4:.5 | C4:.5 C4:.5 C4 A4 | G4 E4 // C4:.5 C4:.5 | C4:.5 C4:.5 C4 A4 | G4:2 // G4:.5 F4:.5 | E4:.5 D4:.5 C4 E4 | A3:.5 A3:.5 G3 C4:.5 // D4:.5 | E4:.5 F4:.5 E4 D4 | C4:2'],
    // English: Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc), from G to C; the
    // score of Wikipedia's article (https://en.wikipedia.org/wiki/I_Saw_Three_Ships) has the same notes.
    ['i-saw-three-ships', 'I Saw Three Ships', 'English carol', 72, 3, 'G3 | C4:2 C4 D4:2 E4 | G4:2 E4 D4:2 // F4 | E4:2 C4 C4:2 E4 | D4:2 B3 G3:2 // G3 | C4:2 C4 D4:2 E4 | G4:2 E4 D4:2 // F4 | E4:2 C4 C4 D4 E4 | D4:3 C4:2'],
    // Richard Storrs Willis, 1850: the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc), from B flat to G;
    // the score of Wikipedia's article (https://en.wikipedia.org/wiki/It_Came_Upon_the_Midnight_Clear) has the same
    // notes. Its leap of an octave keeps it out of the book of the voice, so it has no syllables here.
    ['it-came-upon-the-midnight-clear', 'It Came Upon the Midnight Clear', 'Richard Storrs Willis', 54, 3, 'D4 | B4:2 F#4 A4 G4 E4 | D4:2 E4 D4:2 // D4 | E4 F#4 G4 G4 A4 B4 | A4:5 // D4 | B4:2 F#4 A4 G4 E4 | D4:2 E4 D4:2 // D4 | E4:2 E4 F#4 E4 D4 | G4:5 // B4 | B4:2 B3 B3 C#4 D#4 | E4:2 F#4 G4:2 // B4 | A4 G4 F#4 E4 F#4 E4 | D4:5 // D4 | B4:2 F#4 A4 G4 E4 | D4:2 E4 D4:2 // D4 | E4:2 E4 F#4 E4 D4 | G4:5'],
    // A French processional of the 15th century, joined to these words by Thomas Helmore in 1854: the Open Hymnal,
    // after the Common Service Book of 1917 (https://openhymnal.org/OpenHymnal2026.11.abc), from E minor to A minor;
    // the score of Wikipedia's article (https://en.wikipedia.org/wiki/O_Come,_O_Come,_Emmanuel) has the same tune in
    // free rhythm.
    ['o-come-o-come-emmanuel', 'O Come, O Come, Emmanuel', 'French melody', 104, 1, 'A3 | C4 E4 E4 E4 | D4 F4 E4 D4 | C4:3 // D4 | E4 C4 A3 C4 | D4 B3 A3 G3 | A3:3 // D4 | D4 A3 A3 B3 | C4:2 B3 A3 | G3:3 // C4 | D4 E4 E4 E4 | D4 F4 E4 D4 | C4:3 // G4 | G4:3 E4 | E4:3 E4 | D4 F4 E4 D4 | C4:3 // D4 | E4 C4 A3 C4 | D4 B3 A3 G3 | A3:3'],
    // English: the score of Wikipedia's article (https://en.wikipedia.org/wiki/Here_We_Come_A-wassailing), from E to
    // C; Paul Hardy's Xmas Tunebook (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc) has the same notes; the two
    // differ in the upbeats and repeated notes the words of a stanza need. The refrain changes from 6/8 to 2/2 at the
    // same beat: its quarters last one and a half of the eighths before.
    ['here-we-come-a-wassailing', 'Here We Come A-Wassailing', 'English carol', 84, 3, 'C4:2 D4 E4:2 D4 | C4:2 D4 E4:2 // D4 | C4:2 G4 G4:2 G4 | G4:6 // A4:2 A4 G4:2 E4 | G4:2 G4 F4:2 // E4 | D4:2 C4 D4:2 E4 | F4:3 // E4:1.5 F4:1.5 | G4:3 C5:1.5 A4:1.5 | G4:3 // E4:1.5 F4:1.5 | G4:1.5 G4:1.5 C5:1.5 A4:1.5 | G4:3 // E4:1.5 F4:1.5 | G4:3 A4:1.5 E4:1.5 | F4:1.5 D4:1.5 C4:1.5 B3:1.5 | C4:2.25 D4:.75 E4:1.5 C4:1.5 | F4:3 // E4:1.5 F4:1.5 | G4:3 A4:1.5 E4:1.5 | F4:1.5 D4:1.5 C4:1.5 B3:1.5 | C4:4.5'],
    // Coventry, 1591, in the regular bars of today: https://www.flutetunes.com/tunes.php?id=290, from G minor to E
    // minor; the score of Wikipedia's article (https://en.wikipedia.org/wiki/Coventry_Carol) has the same notes, one
    // of them held a bar longer.
    ['coventry-carol', 'Coventry Carol', 'English carol', 96, 1, 'E4 E4 D#4 | E4:2 G4 | F#4:2 E4 | D#4:3 // E4 F#4 G4 | A4 F#4:2 | E4:2 // B4 | A4:2 G4 | F#4:2 G4 | F#4:2 E4 | D#4:3 // E4 D#4 E4 | A4 F#4:2 | G#4:3'],
    // Printed by James R. Murray in School Chimes, 1874
    // (https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/jolly_old_st_nicholas.htm, as sheet music and MIDI),
    // from B flat to C; https://www.flutetunes.com/tunes/jolly-old-saint-nicholas.mid has the same notes.
    ['jolly-old-saint-nicholas', 'Jolly Old Saint Nicholas', 'American carol', 84, 1, 'E4:.5 E4:.5 E4:.5 E4:.5 | D4:.5 D4:.5 D4 // C4:.5 C4:.5 C4:.5 C4:.5 | E4:2 // A3:.5 A3:.5 A3:.5 A3:.5 | G3:.5 G3:.5 C4 // B3:.5 C4:.5 D4:.5 E4:.5 | D4:2 // E4:.5 E4:.5 E4:.5 E4:.5 | D4:.5 D4:.5 D4 // C4:.5 C4:.5 C4:.5 C4:.5 | E4:2 // A3:.5 A3:.5 A3:.5 A3:.5 | G3:.5 G3:.5 C4 // D4:.5 C4:.5 D4:.5 E4:.5 | C4:2'],
    // Benjamin Hanby, 1864: https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/up_on_the_housetop.htm, from E
    // flat to C; https://www.flutetunes.com/tunes/up-on-the-housetop.mid has the same notes, one of them not repeated.
    ['up-on-the-housetop', 'Up on the Housetop', 'Benjamin Hanby', 108, 1, 'G4 G4:.5 A4:.5 G4 E4:.5 D4:.5 | C4 E4 G4:2 // A4 A4 G4 E4 | D4 G4 G4:2 // G4 G4:.5 A4:.5 G4 E4:.5 D4:.5 | C4 E4 G4:2 // A4 A4:.5 A4:.5 G4:.5 G4:.5 E4:.5 E4:.5 | D4 G4 C4:2 // F4 F4 A4:2 | G4 G4:.5 G4:.5 E4:2 // D4 F4 F4:2 | E4 G4:.5 G4:.5 C4 E4 // G4 G4:.5 A4:.5 G4 E4 | F4 G4 A4:2 // G4 G4:.5 A4:.5 G4 E4:.5 E4:.5 | D4 G4 C4:2'],
    // English: the Open Hymnal, after Carols Old and Carols New of 1918
    // (https://openhymnal.org/OpenHymnal2026.11.abc); Paul Hardy's Xmas Tunebook
    // (https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc) and the notes in tunes.ts are the same.
    ['god-rest-ye-merry', 'God Rest Ye Merry, Gentlemen (tune)', 'English carol', 120, 1, 'E4 | E4 B4 B4 A4 | G4 F#4 E4 // D4 | E4 F#4 G4 A4 | B4:3 // E4 | E4 B4 B4 A4 | G4 F#4 E4 // D4 | E4 F#4 G4 A4 | B4:3 // B4 | C5 A4 B4 C5 | D5 E5 B4 // A4 | G4 E4 F#4 G4 | A4:2 // G4 A4 | B4:2 C5 B4 | B4 A4 G4 F#4 | E4:2 G4:.5 F#4:.5 E4 | A4:2 // G4 A4 | B4 C5 D5 E5 | B4 A4 G4 F#4 | E4:3'],
  ],
  sung: {
    'o-come-all-ye-faithful~voice': {
      en: ['O come, all ye faith- ful, joy- ful and tri- um- phant', 'O come ye, O come _ ye to Beth- _ le- hem', 'Come and be- hold Him, born the King of an- _ gels', 'O come, let us a- dore Him, O come, let us a- dore Him', 'O come, let us a- dore Him, _ Christ _ the Lord!'],
      de: ["Her- bei, o ihr Gläub'- gen, fröh- lich tri- um- phie- ret", 'o kom- met, o kom- _ met nach Beth- _ le- hem!', 'Se- het das Kind- lein, uns zum Heil ge- bo- _ ren!', 'O las- set uns an- be- ten, o las- set uns an- be- ten', 'o las- set uns an- be- ten den Kö- _ _ nig!'],
    },
    'hark-the-herald~voice': {
      en: ['Hark! The her- ald an- gels sing, _', 'Glo- ry to the new- born King', 'Peace on earth, and mer- cy mild, _', 'God and sin- ners re- con- ciled!', 'Joy- ful, all ye na- tions rise, _', 'Join the tri- umph of the skies; _', "With th'an- gel- ic host pro- claim", 'Christ is _ born in Beth- le- hem!', 'Hark! the her- ald an- gels sing', 'Glo- ry _ to the new- born King!'],
    },
    'the-first-noel~voice': {
      en: ['The _ first _ No- _ el the _ an- gel did say', 'Was to cer- tain poor shep- herds in fields as they lay', 'In _ fields _ where _ they lay _ tend- ing their sheep', "On a cold win- ter's night _ that was _ so deep", 'No- _ el, _ No- _ el, No- _ el, No- el, _', 'Born is the King _ of Is- _ ra- el'],
    },
    'what-child-is-this~voice': {
      en: ['What Child is this _ who, laid to rest _', "On Ma- ry's lap _ is sleep- ing?", 'Whom an- gels greet _ with an- thems sweet, _', 'While shep- _ herds watch _ are keep- ing?', 'This, this _ is Christ the King, _', 'Whom shep- herds guard _ and an- gels sing', 'Haste, haste, _ to bring Him laud, _', 'The Babe, _ the Son _ of Ma- ry'],
    },
    'we-three-kings~voice': {
      en: ['We three kings of O- ri- ent are', 'bear- ing gifts we tra- verse a- far', 'field and foun- tain, moor and moun- _ tain', 'fol- low- ing yon- der star', 'O _ star of won- der, star of night', 'star with roy- al beau- ty bright', 'west- ward lead- ing, still pro- ceed- ing', 'guide us to thy per- fect light!'],
    },
    'o-little-town~voice': {
      en: ['O lit- tle town of Beth- le- hem', 'how still we _ see thee lie!', 'A- bove thy deep and dream- less sleep', 'the si- lent _ stars go by', 'Yet in thy dark streets shin- eth', 'the ev- er- last- ing Light', 'The hopes and fears of all the years', 'are met in thee to- night'],
    },
    'angels-we-have-heard~voice': {
      en: ['An- gels we have heard on high', "Sweet- ly sing- ing o'er the plains", 'And the moun- tains in re- ply', 'E- cho- ing their joy- ous strains', 'Glo- _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ ri- a', 'in ex- cel- sis De- o!', 'Glo- _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ ri- a', 'in ex- cel- sis De- _ o!'],
    },
    'o-holy-night~voice': {
      en: ['O ho- ly night! the stars are bright- ly shin- ing', "it is the night of the dear Sav- iour's birth", 'Long lay the world in sin and er- ror pin- ing', 'till He ap- peared and the soul felt its worth', 'A thrill of hope, the wea- ry world re- joic- es', 'for yon- der breaks a new and glo- rious morn', 'Fall on your knees! O hear the an- gel voic- es!', 'O night _ di- vine! _ O night when Christ was born!', 'O night, O ho- ly night, O night di- vine!'],
    },
    'in-the-bleak-midwinter~voice': {
      en: ['In the bleak mid- win- ter', 'frost- y wind made moan', 'earth stood hard as i- ron', 'wa- ter like a stone', 'snow had fall- en, snow on snow', 'snow _ on _ snow', 'in the bleak mid- win- ter', 'long _ _ a- go'],
    },
    'the-holly-and-the-ivy~voice': {
      en: ['The hol- ly and the i- vy', 'when they are both full grown', 'of _ all the trees that are in the wood', 'the _ hol- ly bears the crown', 'The ris- ing of the sun _', 'and the run- ning of the deer', 'the _ play- ing of the mer- ry or- gan', 'sweet sing- ing in the choir'],
    },
    'i-saw-three-ships~voice': {
      en: ['I saw three ships come sail- ing in', 'on Christ- mas Day, on Christ- mas Day', 'I saw three ships come sail- ing in', 'on Christ- mas Day in the morn- ing'],
    },
    'o-come-o-come-emmanuel~voice': {
      en: ['O come, O come, Em- man- _ _ u- el', 'And ran- som cap- tive Is- _ _ ra- el', 'That mourns in lone- ly e- _ xile here', 'Un- til the Son of God _ _ ap- pear', 'Re- joice! Re- joice! Em- man- _ _ u- el', 'shall come to thee, O I- _ _ sra- el'],
      de: ['O komm, o komm, Em- ma- _ _ nu- el', 'mach frei dein ar- mes Is- _ _ ra- el!', 'In Angst und E- lend lie- _ gen wir', 'und seuf- zen wei- nend nur _ _ nach dir', 'Freu dich, freu dich, o Is- _ _ ra- el', 'bald kommt, bald kommt Em- ma- _ _ nu- el!'],
    },
    'here-we-come-a-wassailing~voice': {
      en: ['Here we come a- was- sail- ing', 'a- mong the leaves so green', 'here we come a- wan- der- ing', 'so fair _ to be seen', 'Love and joy come to you', 'and to you your was- sail too', 'and God bless you and send _ you a hap- _ py New Year', 'and God send you a hap- _ py New Year'],
    },
    'coventry-carol~voice': {
      en: ['O sis- ters too, how may we do', 'for to pre- serve this day', 'this poor young- ling for whom we sing', 'bye bye, lul- ly, lul- lay?'],
    },
    'jolly-old-saint-nicholas~voice': {
      en: ['Jol- ly old Saint Nich- o- las', 'lean your ear this way!', "Don't you tell a sin- gle soul", "what I'm going to say", 'Christ- mas Eve is com- ing soon', 'now, you dear old man', "whis- per what you'll bring to me", 'tell me if you can'],
    },
    'up-on-the-housetop~voice': {
      en: ['Up on the house- top _ rein- deer pause', 'out jumps good old San- ta Claus', 'down through the chim- ney with lots of toys', "all for the lit- tle ones' _ Christ- mas joys", "Ho! ho! ho! Who would- n't go!", "Ho! ho! ho! Who would- n't go! _", 'Up on the house- top, click, click, click', 'down through the chim- ney with good Saint Nick'],
    },
    'god-rest-ye-merry~voice': {
      en: ['God rest ye mer- ry, gen- tle- men', 'let no- thing you dis- may', 'Re- mem- ber Christ our Sa- _ vior', 'was born on Christ- mas Day', "To save us all from Sa- tan's pow'r", 'when we were gone a- stray', 'O _ ti- dings of com- _ fort and joy, com- fort and joy', 'O _ ti- _ dings of com- _ fort and joy'],
    },
  },
  over: {
    'o-come-all-ye-faithful-chords': { voice: 'o-come-all-ye-faithful~voice' },
    'hark-the-herald-chords': { voice: 'hark-the-herald~voice' },
    'the-first-noel-chords': { voice: 'the-first-noel~voice', ends: 4 },
    'what-child-is-this-chords': { voice: 'what-child-is-this~voice' },
    'we-three-kings-chords': { voice: 'we-three-kings~voice' },
    'o-little-town-chords': { voice: 'o-little-town~voice' },
    'angels-we-have-heard-chords': { voice: 'angels-we-have-heard~voice' },
    'o-holy-night-chords': { voice: 'o-holy-night~voice' },
    'in-the-bleak-midwinter-chords': { voice: 'in-the-bleak-midwinter~voice' },
    'the-holly-and-the-ivy-chords': { voice: 'the-holly-and-the-ivy~voice' },
    'i-saw-three-ships-chords': { voice: 'i-saw-three-ships~voice' },
    'o-come-o-come-emmanuel-chords': { voice: 'o-come-o-come-emmanuel~voice' },
    'here-we-come-a-wassailing-chords': { voice: 'here-we-come-a-wassailing~voice' },
    'coventry-carol-chords': { voice: 'coventry-carol~voice' },
    'jolly-old-saint-nicholas-chords': { voice: 'jolly-old-saint-nicholas~voice' },
    'up-on-the-housetop-chords': { voice: 'up-on-the-housetop~voice' },
    'god-rest-ye': { voice: 'god-rest-ye-merry~voice' },
    'deck-the-halls-chords': { voice: 'deck-the-halls~voice' },
    'good-king-wenceslas-chords': { voice: 'good-king-wenceslas~voice' },
  },
  tunes: {
    'away-in-a-manger-chords': { piece: 'away-in-a-manger' },
    'it-came-upon-the-midnight-clear-chords': { piece: 'it-came-upon-the-midnight-clear' },
    'joy-to-the-world-chords': { piece: 'joy-to-the-world' },
  },
  words: {
    // English: Frederick Oakeley, 1841, as Murray's Hymnal printed it in 1852, stanzas 1, 3 and the last
    // (https://openhymnal.org/OpenHymnal2026.11.abc, https://en.wikipedia.org/wiki/Adeste_Fideles). German: Friedrich Heinrich Ranke, 1823, stanzas 1, 3 and 4
    // (https://www.liederprojekt.org/lied31678-Herbei-o-ihr-Glaeubgen.html, its syllables under the notes;
    // https://de.wikipedia.org/wiki/Adeste_fideles).
    'o-come-all-ye-faithful-chords': {
      en: `
[Verse]
O come, all ye | faithful, | joyful and tri- | umphant, |
O come ye, O | come ye to | Bethle- | hem. |
Come and be- | hold Him, | born the King of | angels; |
[Refrain]
O come, let us a- | dore Him, O | come, let us a- | dore Him, |
O come, let us a- | dore Him, | Christ the | Lord! |
[Verse]
Sing, choirs of | angels, | sing in exul- | tation, |
O sing, all ye | citizens of | heav'n a- | bove! |
Glory to | God, | glory in the | highest; |
[Refrain]
O come, let us a- | dore Him, O | come, let us a- | dore Him, |
O come, let us a- | dore Him, | Christ the | Lord! |
[Verse]
Yea, Lord, we | greet Thee, | born this happy | morning, |
Jesus, to | Thee be | glory | giv'n; |
Word of the | Father, | now in flesh ap- | pearing; |
[Refrain]
O come, let us a- | dore Him, O | come, let us a- | dore Him, |
O come, let us a- | dore Him, | Christ the | Lord! |
`,
      de: `
[Verse]
Herbei, o ihr | Gläub'gen, | fröhlich trium- | phieret, |
o kommet, o | kommet nach | Bethle- | hem! |
Sehet das | Kindlein, | uns zum Heil ge- | boren! |
[Refrain]
O lasset uns an- | beten, o | lasset uns an- | beten, |
o lasset uns an- | beten den | Kö- | nig! |
[Verse]
Kommt, singet dem | Herren, | singt, ihr Engel- | chöre! |
Frohlocket, froh- | locket, ihr | Seli- | gen: |
Ehre sei | Gott im | Himmel und auf | Erden! |
[Refrain]
O lasset uns an- | beten, o | lasset uns an- | beten, |
o lasset uns an- | beten den | Kö- | nig! |
[Verse]
Ja, dir, der du | heute | Mensch für uns ge- | boren, |
Herr Jesu, sei | Ehre und | Preis und | Ruhm, |
dir, fleischge- | wordnes | Wort des ewgen | Vaters! |
[Refrain]
O lasset uns an- | beten, o | lasset uns an- | beten, |
o lasset uns an- | beten den | Kö- | nig! |
`,
    },
    // Charles Wesley, 1739, as the hymnals have altered it since George Whitefield (1753), stanzas 1 to 3, the
    // syllables where the Open Hymnal has them (https://openhymnal.org/OpenHymnal2026.11.abc;
    // https://en.wikipedia.org/wiki/Hark!_The_Herald_Angels_Sing).
    'hark-the-herald-chords': {
      en: `
[Verse]
Hark! The herald | angels sing, | Glory to the | newborn King; |
Peace on earth, and | mercy mild, | God and sinners | reconciled! |
Joyful, all ye | nations rise, | Join the triumph | of the skies; |
With th'angelic | host proclaim, | Christ is born in | Bethlehem! |
Hark! the herald | angels sing, | Glory to the | newborn King! |
[Verse]
Christ, by highest | Heav'n adored; | Christ the ever- | lasting Lord; |
Late in time, be- | hold Him come, | Offspring of a | virgin's womb. |
Veiled in flesh the | Godhead see; | Hail th'incarnate | Deity, |
Pleased with us in | flesh to dwell, | Jesus our Em- | manuel. |
Hark! the herald | angels sing, | Glory to the | newborn King! |
[Verse]
Hail the heav'nly | Prince of Peace! | Hail the Sun of | Righteousness! |
Light and life to | all He brings, | Ris'n with healing | in His wings. |
Mild He lays His | glory by, | Born that man no | more may die. |
Born to raise the | sons of earth, | Born to give them | second birth. |
Hark! the herald | angels sing, | Glory to the | newborn King! |
`,
    },
    // Traditional, stanzas 1 to 4 of the five in the Open Hymnal (https://openhymnal.org/OpenHymnal2026.11.abc), its
    // syllables under the notes.
    'the-first-noel-chords': {
      en: `
[Verse]
The first No- | el the | angel did | say | was to certain poor | shepherds in | fields as they | lay; |
In fields where | they lay | tending their | sheep, | on a cold winter's | night that | was so | deep. |
[Refrain]
Noel, No- | el, No- | el, No- | el, | Born is the | King of | Isra- | el. |
[Verse]
They lookèd | up and | saw a | star | shining in the | east, be- | yond them | far, |
And to the | earth it | gave great | light, | and so it con- | tinued both | day and | night. |
[Refrain]
Noel, No- | el, No- | el, No- | el, | Born is the | King of | Isra- | el. |
[Verse]
And by the | light of | that same | star | three Wise Men | came from | country | far; |
To seek for a | King was | their in- | tent, | and to follow the | star wher- | ever it | went. |
[Refrain]
Noel, No- | el, No- | el, No- | el, | Born is the | King of | Isra- | el. |
[Verse]
This star drew | nigh to | the north- | west, | over Bethle- | hem it | took its | rest; |
And there it | did both | stop and | stay, | right over the | place where | Jesus | lay. |
[Refrain]
Noel, No- | el, No- | el, No- | el, | Born is the | King of | Isra- | el. |
`,
    },
    // William Chatterton Dix, 1865, all three stanzas, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/What_Child_Is_This%3F).
    'what-child-is-this-chords': {
      en: `
[Verse]
What Child is this who, | laid to rest | On Mary's lap is | sleeping? |
Whom angels greet with | anthems sweet, | While shepherds watch are | keeping? |
This, this is | Christ the King, | Whom shepherds guard and | angels sing; |
Haste, haste, to | bring Him laud, | The Babe, the Son of | Mary. |
[Verse]
Why lies He in such | mean estate, | Where ox and ass are | feeding? |
Good Christians, fear, for | sinners here | The silent Word is | pleading. |
Nails, spear shall | pierce Him through, | The cross be borne for | me, for you. |
Hail, hail the | Word made flesh, | The Babe, the Son of | Mary. |
[Verse]
So bring Him incense, | gold and myrrh, | Come peasant, king to | own Him; |
The King of kings sal- | vation brings, | Let loving hearts en- | throne Him. |
Raise, raise a | song on high, | The virgin sings her | lullaby. |
Joy, joy for | Christ is born, | The Babe, the Son of | Mary. |
`,
    },
    // John Henry Hopkins, 1857, printed in his Carols, Hymns, and Songs of 1863, all five stanzas
    // (https://en.wikipedia.org/wiki/We_Three_Kings, from the first print).
    'we-three-kings-chords': {
      en: `
[Verse]
We three kings of | Orient are, | Bearing gifts we | traverse afar, |
Field and fountain, | moor and mountain, | Following yonder | star. |
[Refrain]
O | star of wonder, | star of night, | Star with royal |
beauty bright, | Westward leading, | still proceeding, | Guide us to thy |
perfect light! |
[Verse]
Born a King on | Bethlehem plain, | Gold I bring to | crown Him again, |
King forever, | ceasing never | Over us all to | reign. |
[Refrain]
O | star of wonder, | star of night, | Star with royal |
beauty bright, | Westward leading, | still proceeding, | Guide us to thy |
perfect light! |
[Verse]
Frankincense to | offer have I, | Incense owns a | Deity nigh; |
Prayer and praising | all men raising, | Worship Him, God on | high. |
[Refrain]
O | star of wonder, | star of night, | Star with royal |
beauty bright, | Westward leading, | still proceeding, | Guide us to thy |
perfect light! |
[Verse]
Myrrh is mine; its | bitter perfume | Breathes a life of | gathering gloom; |
Sorrowing, sighing, | bleeding, dying, | Sealed in the stone-cold | tomb. |
[Refrain]
O | star of wonder, | star of night, | Star with royal |
beauty bright, | Westward leading, | still proceeding, | Guide us to thy |
perfect light! |
[Verse]
Glorious now be- | hold Him arise, | King and God and | Sacrifice; |
Heav'n sings Halle- | lujah: | Hallelujah the earth re- | plies. |
[Refrain]
O | star of wonder, | star of night, | Star with royal |
beauty bright, | Westward leading, | still proceeding, | Guide us to thy |
perfect light! |
`,
    },
    // Phillips Brooks, 1867, stanzas 1 to 3 and the last, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/O_Little_Town_of_Bethlehem).
    'o-little-town-chords': {
      en: `
[Verse]
O little town of | Bethlehem, | how still we see thee | lie! |
Above thy deep and | dreamless sleep | the silent stars go | by. |
Yet in thy dark streets | shineth | the everlasting | Light; |
The hopes and fears of | all the years | are met in thee to- | night. |
[Verse]
For Christ is born of | Mary, | and gathered all a- | bove, |
While mortals sleep, the | angels keep | their watch of wond'ring | love. |
O morning stars to- | gether, | proclaim the holy | birth, |
And praises sing to | God the King, | and peace to men on | earth! |
[Verse]
How silently, how | silently, | the wondrous Gift is | giv'n; |
So God imparts to | human hearts | the blessings of His | Heav'n. |
No ear may hear His | coming, | but in this world of | sin, |
Where meek souls will re- | ceive Him still, | the dear Christ enters | in. |
[Verse]
O holy Child of | Bethlehem, | descend to us, we | pray; |
Cast out our sin, and | enter in, | be born in us to- | day. |
We hear the Christmas | angels | the great glad tidings | tell; |
O come to us, a- | bide with us, | our Lord Emmanu- | el! |
`,
    },
    // Stanzas 1 and 2 printed in Philadelphia in 1885, the third in 1892
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/Away_in_a_Manger).
    'away-in-a-manger-chords': {
      en: `
[Verse]
Away in a | manger, no | crib for a | bed, |
The little Lord | Jesus laid | down His sweet | head. |
The stars in the | sky looked | down where He | lay, |
The little Lord | Jesus, a- | sleep on the | hay. |
[Verse]
The cattle are | lowing, the | Baby a- | wakes, |
But little Lord | Jesus, no | crying He | makes; |
I love Thee, Lord | Jesus, look | down from the | sky |
And stay by my | cradle till | morning is | nigh. |
[Verse]
Be near me, Lord | Jesus, I | ask Thee to | stay |
Close by me for- | ever, and | love me, I | pray; |
Bless all the dear | children in | Thy tender | care, |
And fit us for | heaven to | live with Thee | there. |
`,
    },
    // James Chadwick, 1862, after the French, stanzas 1 to 3, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/Angels_We_Have_Heard_on_High).
    'angels-we-have-heard-chords': {
      en: `
[Verse]
Angels we have | heard on high | Sweetly singing | o'er the plains, |
And the mountains | in reply | Echoing their | joyous strains. |
[Refrain]
Glo- | | | ria, |
in excelsis | Deo! | Glo- | |
| ria, | in excelsis | De- |
o! |
[Verse]
Shepherds, why this | jubilee? | Why your joyous | strains prolong? |
What the gladsome | tidings be | Which inspire your | heav'nly song? |
[Refrain]
Glo- | | | ria, |
in excelsis | Deo! | Glo- | |
| ria, | in excelsis | De- |
o! |
[Verse]
Come to Bethle- | hem and see | Christ Whose birth the | angels sing; |
Come, adore on | bended knee, | Christ the Lord, the | newborn King. |
[Refrain]
Glo- | | | ria, |
in excelsis | Deo! | Glo- | |
| ria, | in excelsis | De- |
o! |
`,
    },
    // John Sullivan Dwight's English words, printed by Oliver Ditson in Boston in 1875 (Gems of English Song), stanzas
    // 1 and 3: https://en.wikisource.org/wiki/O_Holy_Night. The first is laid under the tune as in the print of 1871, the
    // third after it.
    'o-holy-night-chords': {
      en: `
[Verse]
O holy | night! the | stars are brightly | shining, |
It is the | night of the | dear Saviour's | birth. |
| Long lay the | world in | sin and error |
pining, | Till He ap- | peared and the | soul felt its |
worth. | | A thrill of | hope, the |
weary world re- | joices, | For yonder | breaks a |
new and glorious | morn. |
[Refrain]
Fall | on your | knees! | O |
hear | the angel | voi- | ces! |
O night | di- | vine! | |
O night | when Christ was | born! | O |
night, | O | ho- | ly |
night, | O night di- | vine! | |
[Verse]
Truly He | taught us | to love one an- | other; |
His law is | love and His | gospel is | peace. |
| Chains shall He | break, for the | slave is our |
brother, | And in His | name all op- | pression shall |
cease. | | Sweet hymns of | joy in |
grateful chorus | raise we, | Let all with- | in us |
praise His holy | name. |
[Refrain]
Christ | is the | Lord! | Then |
ev- | er, ever | praise | we! |
His pow'r | and | glo- | ry |
ev- | ermore pro- | claim! | His |
pow'r | and | glo- | ry |
ev- | ermore pro- | claim! | |
`,
    },
    // Christina Rossetti, Scribner's Monthly, January 1872, stanzas 1, 2, 4 and 5
    // (https://en.wikipedia.org/wiki/In_the_Bleak_Midwinter); which syllable falls where after the Open Hymnal
    // (https://openhymnal.org/OpenHymnal2026.11.abc).
    'in-the-bleak-midwinter-chords': {
      en: `
[Verse]
In the bleak mid- | winter | Frosty wind made | moan, |
Earth stood hard as | iron, | Water like a | stone; |
Snow had fallen, | snow on snow, | Snow on | snow, |
In the bleak mid- | winter, | Long a- | go. |
[Verse]
Our God, heaven cannot | hold Him, | Nor earth sus- | tain; |
Heaven and earth shall | flee away | When He comes to | reign. |
In the bleak mid- | winter a | stable place suf- | ficed |
The Lord God Al- | mighty, | Jesus | Christ. |
[Verse]
Angels and arch- | angels | May have gathered | there, |
Cherubim and | seraphim | Thronged the | air; |
But only His | mother, | In her maiden | bliss, |
Worshipped the Be- | loved | With a | kiss. |
[Verse]
What can I | give Him, | Poor as I | am? |
If I were a | shepherd, | I would bring a | lamb; |
If I were a | Wise Man, | I would do my | part; |
Yet what I can I | give Him: | Give my | heart. |
`,
    },
    // Traditional, as Cecil Sharp printed it in 1911, stanzas 1 to 4
    // (https://en.wikipedia.org/wiki/The_Holly_and_the_Ivy, the first stanza with its syllables under the notes).
    'the-holly-and-the-ivy-chords': {
      en: `
[Verse]
The holly and the | ivy, | When they are both full | grown, |
Of all the trees that | are in the wood, | The holly bears the | crown. |
[Refrain]
The rising of the | sun | And the running of the | deer, |
The playing of the | merry organ, | Sweet singing in the | choir. |
[Verse]
The holly bears a | blossom | As white as the lily | flower, |
And Mary bore sweet | Jesus Christ | To be our sweet | Saviour. |
[Refrain]
The rising of the | sun | And the running of the | deer, |
The playing of the | merry organ, | Sweet singing in the | choir. |
[Verse]
The holly bears a | berry | As red as any | blood, |
And Mary bore sweet | Jesus Christ | For to do us sinners | good. |
[Refrain]
The rising of the | sun | And the running of the | deer, |
The playing of the | merry organ, | Sweet singing in the | choir. |
[Verse]
The holly bears a | prickle | As sharp as any | thorn, |
And Mary bore sweet | Jesus Christ | On Christmas Day in the | morn. |
[Refrain]
The rising of the | sun | And the running of the | deer, |
The playing of the | merry organ, | Sweet singing in the | choir. |
`,
    },
    // Traditional, as William Sandys printed it in 1833, all nine stanzas
    // (https://en.wikipedia.org/wiki/I_Saw_Three_Ships).
    'i-saw-three-ships-chords': {
      en: `
[Verse]
I saw three ships come | sailing in | On Christmas Day, on | Christmas Day; |
I saw three ships come | sailing in | On Christmas Day in the | morning. |
[Verse]
And what was in those | ships all three | On Christmas Day, on | Christmas Day? |
And what was in those | ships all three | On Christmas Day in the | morning? |
[Verse]
Our Saviour Christ and | his lady, | On Christmas Day, on | Christmas Day; |
Our Saviour Christ and | his lady, | On Christmas Day in the | morning. |
[Verse]
Pray whither sailed those | ships all three | On Christmas Day, on | Christmas Day? |
Pray whither sailed those | ships all three | On Christmas Day in the | morning? |
[Verse]
O they sailed into | Bethlehem | On Christmas Day, on | Christmas Day; |
O they sailed into | Bethlehem | On Christmas Day in the | morning. |
[Verse]
And all the bells on | earth shall ring | On Christmas Day, on | Christmas Day; |
And all the bells on | earth shall ring | On Christmas Day in the | morning. |
[Verse]
And all the angels in | heaven shall sing | On Christmas Day, on | Christmas Day; |
And all the angels in | heaven shall sing | On Christmas Day in the | morning. |
[Verse]
And all the souls on | earth shall sing | On Christmas Day, on | Christmas Day; |
And all the souls on | earth shall sing | On Christmas Day in the | morning. |
[Verse]
Then let us all re- | joice amain | On Christmas Day, on | Christmas Day; |
Then let us all re- | joice amain | On Christmas Day in the | morning. |
`,
    },
    // Edmund Hamilton Sears, 1849, four of the five stanzas, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/It_Came_Upon_the_Midnight_Clear).
    'it-came-upon-the-midnight-clear-chords': {
      en: `
[Verse]
It came upon the | midnight clear, | That glorious song of | old, |
From angels bending | near the earth, | To touch their harps of | gold; |
Peace on the earth, good | will to men, | From Heaven's all gracious | King. |
The world in solemn | stillness lay, | To hear the angels | sing. |
[Verse]
Still through the cloven | skies they come | With peaceful wings un- | furled, |
And still their heavenly | music floats | O'er all the weary | world; |
Above its sad and | lowly plains, | They bend on hov'ring | wing, |
And ever over its | Babel sounds | The blessèd angels | sing. |
[Verse]
Yet with the woes of | sin and strife | The world has suffered | long; |
Beneath the angel | strain have rolled | Two thousand years of | wrong; |
And man, at war with | man, hears not | The love song which they | bring; |
O hush the noise, ye | men of strife | And hear the angels | sing. |
[Verse]
For lo! the days are | hast'ning on, | By prophet bards fore- | told, |
When with the ever | circling years | Comes round the age of | gold; |
When peace shall over | all the earth | Its ancient splendors | fling, |
And the whole world send | back the song | Which now the angels | sing. |
`,
    },
    // English: John Mason Neale, 1851, the stanzas of Emmanuel, the Rod of Jesse, the Day-spring and the Key of David
    // (https://openhymnal.org/OpenHymnal2026.11.abc). German: the text of Heinrich Bone's Cantate!, 1847, the same
    // four (https://de.wikipedia.org/wiki/Veni,_veni,_Emmanuel); its syllables are laid under the notes as the English
    // ones lie.
    'o-come-o-come-emmanuel-chords': {
      en: `
[Verse]
O come, O come, Em- | manu- | el, | And ransom captive |
Isra- | el, | That mourns in lonely | exile |
here | Until the Son of | God ap- | pear. |
[Refrain]
Rejoice! Re- | joice! Em- | manu- | el |
shall come to thee, O | Isra- | el. |
[Verse]
O come, Thou Rod of | Jesse, | free | Thine own from Satan's |
tyran- | ny; | From depths of hell Thy | people |
save, | And give them vict'ry | o'er the | grave. |
[Refrain]
Rejoice! Re- | joice! Em- | manu- | el |
shall come to thee, O | Isra- | el. |
[Verse]
O come, Thou Dayspring, | come and | cheer | Our spirits by Thine |
advent | here; | Disperse the gloomy | clouds of |
night, | And death's dark shadows | put to | flight. |
[Refrain]
Rejoice! Re- | joice! Em- | manu- | el |
shall come to thee, O | Isra- | el. |
[Verse]
O come, Thou Key of | David, | come, | And open wide our |
heav'nly | home; | Make safe the way that | leads on |
high, | And close the path to | miser- | y. |
[Refrain]
Rejoice! Re- | joice! Em- | manu- | el |
shall come to thee, O | Isra- | el. |
`,
      de: `
[Verse]
O komm, o komm, Em- | manu- | el, | mach frei dein armes |
Isra- | el! | In Angst und Elend | liegen |
wir | und seufzen weinend | nur nach | dir. |
[Refrain]
Freu dich, freu | dich, o | Isra- | el, |
bald kommt, bald kommt Em- | manu- | el! |
[Verse]
O komm, o komm, Em- | manu- | el, | mach frei dein armes |
Isra- | el! | Mit Jesses neuem | Herrscher- |
stab | treib weit von uns die | Feinde | ab! |
[Refrain]
Freu dich, freu | dich, o | Isra- | el, |
bald kommt, bald kommt Em- | manu- | el! |
[Verse]
O komm, o komm, Em- | manu- | el, | mach frei dein armes |
Isra- | el! | Geh auf, o Sonn, mit | deiner |
Pracht, | zerstreu die Nebel | und die | Nacht! |
[Refrain]
Freu dich, freu | dich, o | Isra- | el, |
bald kommt, bald kommt Em- | manu- | el! |
[Verse]
O komm, o komm, Em- | manu- | el, | mach frei dein armes |
Isra- | el! | Mit Davids Schlüssel | nieder- |
steig, | schließ auf, schließ auf das | Himmel- | reich! |
[Refrain]
Freu dich, freu | dich, o | Isra- | el, |
bald kommt, bald kommt Em- | manu- | el! |
`,
    },
    // Traditional: from a chap-book of Manchester, printed in Notes and Queries, series 1, volume 1 (1849), p. 137
    // (https://en.wikisource.org/wiki/Page:Notes_and_Queries_-_Series_1_-_Volume_1.djvu/147), four of its stanzas, the
    // refrain as the score of Wikipedia's article has it (https://en.wikipedia.org/wiki/Here_We_Come_A-wassailing).
    'here-we-come-a-wassailing-chords': {
      en: `
[Verse]
Here we come | a-wassailing | Among the leaves so | green, |
Here we come | a-wandering, | So fair to be | seen. |
[Refrain]
Love and joy come to | you, | And to you your wassail | too, |
And God bless you and | send you a | happy New | Year, |
And God send you a | happy New | Year. |
[Verse]
We are not daily | beggars | That beg from door to | door, |
But we are neighbours' | children | Whom you have seen be- | fore. |
[Refrain]
Love and joy come to | you, | And to you your wassail | too, |
And God bless you and | send you a | happy New | Year, |
And God send you a | happy New | Year. |
[Verse]
God bless the master | of this house, | Likewise the mistress | too, |
And all the little | children | That round the table | go. |
[Refrain]
Love and joy come to | you, | And to you your wassail | too, |
And God bless you and | send you a | happy New | Year, |
And God send you a | happy New | Year. |
[Verse]
Good master and good | mistress, | While you're sitting by the | fire, |
Pray think of us poor | children | Who are wandering in the | mire. |
[Refrain]
Love and joy come to | you, | And to you your wassail | too, |
And God bless you and | send you a | happy New | Year, |
And God send you a | happy New | Year. |
`,
    },
    // The Pageant of the Shearmen and Tailors, written down in 1534 and printed by Thomas Sharp in 1825, in today's
    // spelling: https://en.wikipedia.org/wiki/Coventry_Carol. The stanzas have a syllable to each note; in the first
    // one its third line is stretched over the notes here.
    'coventry-carol-chords': {
      en: `
[Chorus=Verse]
Lully, lul- | lah, thou | little tiny | child, |
Bye bye, lul- | ly, lul- | lay, | Thou little |
ti- | ny | child, | Bye bye, lul- |
ly, lul- | lay. |
[Verse]
O sisters | too, how | may we | do |
For to pre- | serve this | day | This poor young- |
ling for | whom we | sing | Bye bye, lul- |
ly, lul- | lay? |
[Verse]
Herod the | king, in | his rag- | ing, |
Chargèd he | hath this | day | His men of |
might in | his own | sight | All young chil- |
dren to | slay. |
[Verse]
That woe is | me, poor | child, for | thee, |
And ever | mourn and | may | For thy part- |
ing neither | say nor | sing | Bye bye, lul- |
ly, lul- | lay. |
[Chorus=Verse]
Lully, lul- | lah, thou | little tiny | child, |
Bye bye, lul- | ly, lul- | lay, | Thou little |
ti- | ny | child, | Bye bye, lul- |
ly, lul- | lay. |
`,
    },
    // Benjamin Hanby's Santa Claus of 1864, in the words it is known by, as Choice Christmas Dialogues and Plays
    // (Dayton, 1922) printed them (https://archive.org/details/choicechristmasd00iris), the first once more at the end;
    // Hanby's own of 1866 are at
    // https://www.hymnsandcarolsofchristmas.com/Hymns_and_Carols/up_on_the_housetop.htm.
    'up-on-the-housetop-chords': {
      en: `
[Verse]
Up on the housetop | reindeer pause, | Out jumps good old | Santa Claus, |
Down through the chimney with | lots of toys, | All for the little ones' | Christmas joys. |
[Refrain]
Ho! ho! ho! | Who wouldn't go! | Ho! ho! ho! | Who wouldn't go! |
Up on the housetop, | click, click, click, | Down through the chimney with | good Saint Nick. |
[Verse]
First comes the stocking of | little Nell; | O dear Santa, | fill it well! |
Give her a dolly that | laughs and cries, | One that will open and | shut its eyes. |
[Refrain]
Ho! ho! ho! | Who wouldn't go! | Ho! ho! ho! | Who wouldn't go! |
Up on the housetop, | click, click, click, | Down through the chimney with | good Saint Nick. |
[Verse]
Next comes the stocking of | little Will; | O just see what a | glorious fill! |
Here is a hammer and | lots of tacks, | Also a ball and a | whip that cracks. |
[Refrain]
Ho! ho! ho! | Who wouldn't go! | Ho! ho! ho! | Who wouldn't go! |
Up on the housetop, | click, click, click, | Down through the chimney with | good Saint Nick. |
[Verse]
Up on the housetop | reindeer pause, | Out jumps good old | Santa Claus, |
Down through the chimney with | lots of toys, | All for the little ones' | Christmas joys. |
[Refrain]
Ho! ho! ho! | Who wouldn't go! | Ho! ho! ho! | Who wouldn't go! |
Up on the housetop, | click, click, click, | Down through the chimney with | good Saint Nick. |
`,
    },
    // The chords are in songbook.ts. Traditional, stanzas 1 to 4, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/God_Rest_You_Merry,_Gentlemen).
    'god-rest-ye': {
      en: `
[Verse]
God rest ye merry, | gentlemen, | let nothing you dis- | may, |
Remember Christ our | Savior | was born on Christmas | Day; |
To save us all from | Satan's pow'r | when we were gone a- | stray. |
[Refrain]
O tidings of | comfort and | joy, comfort and | joy; |
O tidings of | comfort and | joy. | |
[Verse]
In Bethlehem, in | Israel, | this blessèd Babe was | born, |
And laid within a | manger | upon this blessèd | morn; |
The which His mother | Mary | did nothing take in | scorn. |
[Refrain]
O tidings of | comfort and | joy, comfort and | joy; |
O tidings of | comfort and | joy. | |
[Verse]
From God our heav'nly | Father | a blessèd angel | came; |
And unto certain | shepherds | brought tidings of the | same; |
How that in Bethle- | hem was born | the Son of God by | name. |
[Refrain]
O tidings of | comfort and | joy, comfort and | joy; |
O tidings of | comfort and | joy. | |
[Verse]
Fear not, then, said the | angel, | Let nothing you a- | fright |
This day is born a | Savior | of a pure Virgin | bright, |
To free all those who | trust in Him | from Satan's pow'r and | might. |
[Refrain]
O tidings of | comfort and | joy, comfort and | joy; |
O tidings of | comfort and | joy. | |
`,
    },
    // Thomas Oliphant, 1862, in the version of the Pennsylvania School Journal of December 1877
    // (https://en.wikipedia.org/wiki/Deck_the_Halls), its first stanza as lyrics.ts has it and sung again at the end.
    'deck-the-halls-chords': {
      en: `
[Verse]
Deck the halls with | boughs of holly, | Fa la la la la, la | la la la, |
'Tis the season | to be jolly, | Fa la la la la, la | la la la, |
Don we now our | gay apparel, | Fa la la, la la la, | la la la, |
Troll the ancient | Yuletide carol, | Fa la la la la, la | la la la. |
[Verse]
See the blazing | yule before us, | Fa la la la la, la | la la la, |
Strike the harp and | join the chorus, | Fa la la la la, la | la la la, |
Follow me in | merry measure, | Fa la la, la la la, | la la la, |
While I tell of | Christmas treasure, | Fa la la la la, la | la la la. |
[Verse]
Fast away the | old year passes, | Fa la la la la, la | la la la, |
Hail the new, ye | lads and lasses, | Fa la la la la, la | la la la, |
Sing we joyous | all together, | Fa la la, la la la, | la la la, |
Heedless of the | wind and weather, | Fa la la la la, la | la la la. |
[Verse]
Deck the halls with | boughs of holly, | Fa la la la la, la | la la la, |
'Tis the season | to be jolly, | Fa la la la la, la | la la la, |
Don we now our | gay apparel, | Fa la la, la la la, | la la la, |
Troll the ancient | Yuletide carol, | Fa la la la la, la | la la la. |
`,
    },
    // John Mason Neale, Carols for Christmas-tide, 1853, all five stanzas
    // (https://en.wikipedia.org/wiki/Good_King_Wenceslas).
    'good-king-wenceslas-chords': {
      en: `
[Verse]
Good King Wences- | las looked out | On the Feast of | Stephen, |
When the snow lay | round about, | Deep and crisp and | even; |
Brightly shone the | moon that night, | Though the frost was | cruel, |
When a poor man | came in sight, | Gath'ring winter | fu- |
el. |
[Verse]
Hither, page, and | stand by me, | If thou know'st it, | telling, |
Yonder peasant, | who is he? | Where and what his | dwelling? |
Sire, he lives a | good league hence, | Underneath the | mountain, |
Right against the | forest fence, | By Saint Agnes' | foun- |
tain. |
[Verse]
Bring me flesh and | bring me wine, | Bring me pine logs | hither; |
Thou and I shall | see him dine | When we bear them | thither. |
Page and monarch, | forth they went, | Forth they went to- | gether, |
Through the rude wind's | wild lament | And the bitter | weath- |
er. |
[Verse]
Sire, the night is | darker now, | And the wind blows | stronger; |
Fails my heart, I | know not how, | I can go no | longer. |
Mark my footsteps, | good my page, | Tread thou in them | boldly; |
Thou shalt find the | winter's rage | Freeze thy blood less | cold- |
ly. |
[Verse]
In his master's | steps he trod, | Where the snow lay | dinted; |
Heat was in the | very sod | Which the saint had | printed. |
Therefore, Christian | men, be sure, | Wealth or rank pos- | sessing, |
Ye who now will | bless the poor | Shall yourselves find | bless- |
ing. |
`,
    },
    // Isaac Watts, 1719, all four stanzas and the first once more, the syllables where the Open Hymnal has them
    // (https://openhymnal.org/OpenHymnal2026.11.abc; https://en.wikipedia.org/wiki/Joy_to_the_World).
    'joy-to-the-world-chords': {
      en: `
[Verse]
Joy to the | world, the | Lord is | come! |
Let earth re- | ceive her | King; | Let ev'ry |
heart | prepare Him | room, | And Heav'n and nature |
sing, | And Heav'n and nature | sing, | And Heav'n, and |
Heav'n, and | nature | sing. |
[Verse]
Joy to the | earth, the | Savior | reigns! |
Let men their | songs em- | ploy; | While fields and |
floods, | rocks, hills and | plains | Repeat the sounding |
joy, | Repeat the sounding | joy, | Repeat, re- |
peat, the | sounding | joy. |
[Verse]
No more let | sins and | sorrows | grow, |
Nor thorns in- | fest the | ground; | He comes to |
make | His blessings | flow | Far as the curse is |
found, | Far as the curse is | found, | Far as, far |
as, the | curse is | found. |
[Verse]
He rules the | world with | truth and | grace, |
And makes the | nations | prove | The glories |
of | His righteous- | ness, | And wonders of His |
love, | And wonders of His | love, | And wonders, |
wonders, | of His | love. |
[Verse]
Joy to the | world, the | Lord is | come! |
Let earth re- | ceive her | King; | Let ev'ry |
heart | prepare Him | room, | And Heav'n and nature |
sing, | And Heav'n and nature | sing, | And Heav'n, and |
Heav'n, and | nature | sing. |
`,
    },
  },
  names: {
    'o-come-all-ye-faithful': { de: "Herbei, o ihr Gläub'gen" },
    'o-come-o-come-emmanuel': { de: 'O komm, o komm, Emmanuel' },
  },

  children: ['jolly-old-saint-nicholas', 'jolly-old-saint-nicholas-chords', 'jolly-old-saint-nicholas-guitar', 'up-on-the-housetop', 'up-on-the-housetop-chords'],
};
