/**
 * Every moving picture of the hand there is, in one list: what it is called, and one plain sentence on what it shows.
 *
 * SHOW holds the single pictures by name; the handbook puts them on its pages (screens/basics.ts), and handGroups()
 * lays all of them out for the page "Technique to watch" (screens/watch.ts), with the player's own songs line by
 * line at the end. A picture that is drawn but stands in no place the player gets to is as good as not drawn:
 * tests/watch.test.ts asks for every one of them here.
 *
 * Nothing is drawn or fetched by this file: a view is a name and a promise, and the drawing code comes with the
 * first of them that is asked for (handplace.ts).
 */
import { L } from '../core/i18n';
import { store, type Instrument } from '../core/store';
import { allPieces, baseId, FINGER_PATTERNS, PIANO_PATTERNS, PIANO_POSITIONS, positionNotes, type FingerPattern, type PianoNote, type PianoPosition } from '../music/content';
import { currentPiece, currentSong } from '../music/difficulty';
import { pieceMaterial, type Material } from '../music/material';
import { STRUM_PATTERNS } from '../music/strums';
import { chordName } from '../music/theory';
import { materialOf, weekOf } from '../music/week';
import { bodyHand, fretHand, guitarHand, phraseHand, pianoHand, pluckHand } from './handplace';
import { chordViews, lineView, pickingView, strumView, type HandView } from './handsheet';
import type { Clip } from './handstage';

const view = (name: string, clip: () => Promise<Clip>): HandView => ({ name, clip });
const strum = (slots: string) => async (): Promise<Clip> => (await bodyHand()).strumClip([...slots]);

/** The single pictures, by the name their button carries. */
export const SHOW = {
  neck: () => view(L('Neck and wrist', 'Hals und Handgelenk'), async () => (await bodyHand()).neckAngleClip()),
  letGo: () => view(L('Letting go of the neck', 'Den Hals loslassen'), async () => (await bodyHand()).letGoClip()),
  sit: () => view(L('Two ways to sit', 'Zwei Arten zu sitzen'), async () => (await bodyHand()).sittingClip()),
  peg: () => view(L('Turning a tuning peg', 'Am Wirbel drehen'), async () => (await pluckHand()).pegClip()),

  wire: () => view(L('Close to the wire', 'Dicht am Bundstäbchen'), async () => (await guitarHand()).wireClip('Am', 4)),
  dead: () => view(L('A dead string', 'Eine tote Saite'), async () => (await guitarHand()).deadStringClip('C', 3)),
  thumb: () => view(L('Where the thumb goes', 'Wohin der Daumen kommt'), async () => (await bodyHand()).thumbClip()),
  damp: () => view(L('Quiet by letting go', 'Still durch Loslassen'), async () => (await fretHand()).dampClip()),
  spider: (frets: number[], name = L('One finger per fret', 'Ein Finger pro Bund')) => view(name, async () => (await fretHand()).spiderClip(frets)),
  shift: () => view(L('Moving along the neck', 'Den Hals entlang'), async () => (await fretHand()).shiftClip()),
  hammer: () => view('Hammer-on', async () => (await guitarHand()).slurClip({ s: 3, frets: [5, 7], hows: ['h'] })),
  hammerFault: () => view(L('What usually goes wrong', 'Was meist schiefgeht'), async () => (await guitarHand()).slurFaultClip({ s: 3, frets: [5, 7], hows: ['h'] })),
  pull: () => view('Pull-off', async () => (await guitarHand()).slurClip({ s: 3, frets: [7, 5], hows: ['p'] })),
  pullFault: () => view(L('What usually goes wrong', 'Was meist schiefgeht'), async () => (await guitarHand()).slurFaultClip({ s: 3, frets: [7, 5], hows: ['p'] })),
  inChord: () => view(L('Inside a chord', 'Mitten im Griff'), async () => (await guitarHand()).hammerInChordClip('Em', 2, 3)),
  slide: () => view('Slide', async () => (await fretHand()).slideClip()),
  bend: () => view(L('Bend', 'Bending'), async () => (await fretHand()).bendClip()),
  vibrato: () => view('Vibrato', async () => (await fretHand()).vibratoClip()),
  box: () => view(L('The box at the fifth fret', 'Der Kasten im fünften Bund'), async () => (await fretHand()).boxClip()),

  pick: () => view(L('Holding the pick', 'Das Plektrum halten'), async () => (await bodyHand()).pickClip()),
  pluck: () => view(L('One string', 'Eine einzelne Saite'), async () => (await pluckHand()).pluckClip()),
  alternate: () => view(L('Down and up in turn', 'Ab und auf im Wechsel'), async () => (await pluckHand()).alternateClip()),
  fingers: () => view(L('Thumb and three fingers', 'Daumen und drei Finger'), async () => (await pluckHand()).fingersClip()),
  downs: () => view(L('Four strokes down', 'Vier Abschläge'), strum('D.D.D.D.')),
  restOnTwo: () => view(L('Rest on two', 'Pause auf zwei'), strum('D...D.D.')),
  classic: () => view(L('The classic', 'Der Klassiker'), strum('D.DU.UDU')),
  palm: () => view(L('Palm muting', 'Palm Muting'), async () => (await pluckHand()).palmMuteClip()),
  chuck: () => view(L('The muted strum', 'Der gedämpfte Anschlag'), async () => (await pluckHand()).chuckClip()),

  map: () => view(L('From the picture to the neck', 'Vom Griffbild zum Hals'), async () => (await guitarHand()).boxToNeckClip('C')),
  change: (a: string, b: string) => view(L(`${chordName(a)} to ${chordName(b)}`, `${chordName(a)} zu ${chordName(b)}`), async () => (await guitarHand()).changeClip(a, b)),
  barre: (id: string, name = L('The index finger lies down', 'Der Zeigefinger legt sich hin')) => view(name, async () => (await guitarHand()).barreClip(id)),
  power: () => view(L('The shape moves', 'Der Griff wandert'), async () => (await fretHand()).powerMoveClip()),

  bench: () => view(L('The bench', 'Der Hocker'), async () => (await pianoHand()).benchClip()),
  curve: () => view(L('Round fingers', 'Runde Finger'), async () => (await pianoHand()).curveClip()),
  joined: () => view(L('Joined', 'Gebunden'), async () => (await pianoHand()).joinedClip()),
  gap: () => view(L('With a gap', 'Mit Lücke'), async () => (await pianoHand()).joinedClip('gap')),
  smear: () => view(L('Smeared', 'Verschmiert'), async () => (await pianoHand()).joinedClip('smear')),
  under: () => view(L('Thumb under', 'Daumen unter'), async () => (await pianoHand()).thumbUnderClip()),
  over: () => view(L('Third finger over', 'Dritter Finger über'), async () => (await pianoHand()).thirdOverClip()),
  black: () => view(L('In towards the black keys', 'Hinein zu den schwarzen Tasten'), async () => (await phraseHand()).blackClip()),
  position: () => view(L('A new position', 'Eine neue Lage'), async () => (await phraseHand()).moveClip()),
  near: (a = 'C', b = 'G') => view(L(`${chordName(a, true)} to ${chordName(b, true)}, the near way`, `${chordName(a, true)} zu ${chordName(b, true)} auf dem nahen Weg`), async () => (await pianoHand()).keyChangeClip(a, b)),
  broken: () => view(L('A broken chord', 'Ein gebrochener Akkord'), async () => (await phraseHand()).brokenClip()),
  together: () => view(L('A bass under the melody', 'Ein Bass unter der Melodie'), async () => (await phraseHand()).togetherClip()),
  /** the first phrase of a piece in its version for both hands: the root in the left, the chord after it in the right */
  roots: (): HandView => {
    const m = materialOf('piano', 'clementine~keys~hands');
    return m ? lineView(m, 0, { name: L('Root, then chord', 'Grundton, dann Akkord') }) : SHOW.together();
  },
};

/**
 * The patterns of the finger gym, as its start card shows them: the guitar's on one string at the fret they are played
 * at, the piano's in the position on C, with the left hand's and the thumb under that its scale at the end asks for.
 */
export function gymViews(piano: boolean): HandView[] {
  if (!piano) return FINGER_PATTERNS.map((p) => SHOW.spider(p.steps.map((d) => 5 + d), `${p.name}: ${p.steps.map((d) => d + 1).join(' ')}`));
  const at = (id: string): PianoPosition => PIANO_POSITIONS.find((x) => x.id === id)!;
  const phrase = (p: FingerPattern, pos: PianoPosition): PianoNote[] => positionNotes(p, pos).map((n) => (pos.hand === 'left' ? { ...n, left: true } : n));
  const all = [...PIANO_PATTERNS.map((p) => ({ name: p.name, notes: phrase(p, at('C')) })), { name: L('Left hand', 'Linke Hand'), notes: phrase(PIANO_PATTERNS[0], at('C-left')) }];
  const m = pieceMaterial({ id: 'gym', title: L('Finger gym', 'Fingertraining'), hand: '', noteDur: 0.5, beat: 1, phrases: all.map((x) => x.notes) });
  return [...all.map((x, i) => lineView(m, i, { name: x.name })), SHOW.under()];
}

/** One picture on the page (or several of the same thing, which are tabs on its sheet). */
export interface HandEntry {
  id: string;
  name: string;
  say: string;
  views: HandView[];
  /** where this is practised */
  go?: { label: string; href: string };
}
export interface HandGroup {
  id: string;
  title: string;
  about: string;
  entries: HandEntry[];
}

/** "Line 3", "Phrase 3". */
export const lineName = (m: Material, line: number): string => (m.piano ? `Phrase ${line + 1}` : L(`Line ${line + 1}`, `Zeile ${line + 1}`));

/** The lines of a song or piece that are worth a tab of their own: one that comes again is there once. must: a line that is not left out. */
export function linesToShow(m: Material, must = 0, most = 6): number[] {
  const key = (i: number): string => JSON.stringify(m.lines[i].steps.map((s) => [s.chord ?? s.midis, s.at]));
  const seen = new Set([key(must)]);
  const rest = m.lines.map((_, i) => i).filter((i) => i !== must && !seen.has(key(i)) && !!seen.add(key(i)));
  return [must, ...rest.slice(0, most - 1)].sort((a, b) => a - b);
}

/**
 * The order in which thumb and fingers pick a line, for fingersClip: p the thumb on the three thick strings, i m a the
 * index, middle and ring finger on G, B and e. Empty for a line that is strummed.
 */
export function pickOrder(m: Material, line = 0): string {
  const l = m.lines[line];
  const first = l?.steps.filter((s) => s.bar === l.bars[0]) ?? [];
  return first.some((s) => s.chord || !s.tab) ? '' : first.map((s) => 'pppima'[s.tab!.s]).join('');
}
/**
 * "Watch the hand" on the page of a song: its first line, and what the other hand does with it: the strumming of the
 * song (its strokes over the bar, "D.DU.UDU"), or the order it is picked in.
 */
export function songViews(m: Material, strokes: string | undefined, picked: boolean): HandView[] {
  const order = picked ? pickOrder(m) : '';
  return [lineView(m, 0, { name: lineName(m, 0) }), ...(strokes ? [strumView(strokes)] : order ? [pickingView(order)] : [])];
}
const lineViews = (m: Material): HandView[] => linesToShow(m).map((i) => lineView(m, i, { name: lineName(m, i) }));

/** The songs the player is at: the one of the session first, then those opened last. */
export function ownSongs(inst: 'guitar' | 'piano', most = 4): Material[] {
  const ids = [weekOf(inst)?.id, inst === 'guitar' ? currentSong().id : currentPiece().id, ...(store.recent[inst] ?? [])];
  const seen = new Set<string>();
  return ids
    .filter((id): id is string => !!id && !seen.has(baseId(id)) && !!seen.add(baseId(id)))
    .map((id) => materialOf(inst, id))
    .filter((m): m is Material => !!m)
    .slice(0, most);
}

function songEntries(inst: 'guitar' | 'piano'): HandEntry[] {
  const own = ownSongs(inst);
  const lesson = (m: Material): HandEntry['go'] => ({ label: L('Practise it', 'Üben'), href: `#/${inst === 'piano' ? 'piano' : 'song'}/${m.id}` });
  const mine = own.map((m): HandEntry => {
    const n = m.lines.length;
    const count = inst === 'piano' ? (n === 1 ? L('one phrase', 'eine Phrase') : L(`${n} phrases`, `${n} Phrasen`)) : n === 1 ? L('one line', 'eine Zeile') : L(`${n} lines`, `${n} Zeilen`);
    return { id: `song-${m.id}`, name: m.title, say: [m.by, count].filter(Boolean).join(' · '), views: lineViews(m), go: lesson(m) };
  });
  // and one of each kind, so that there is something to see of a riff before the first riff has been opened
  const kinds: [string, string][] =
    inst === 'guitar'
      ? [
          ['riff-low-e', L('Single notes on the thickest string, each with the finger of its fret.', 'Einzelne Töne auf der dicksten Saite, jeder mit dem Finger seines Bunds.')],
          ['joshua-power', L('A whole song with one shape that moves.', 'Ein ganzer Song mit einem Griff, der wandert.')],
          ['pent-lick-1', L('A short sentence of a solo, from the thin strings down.', 'Ein kurzer Satz aus einem Solo, von den dünnen Saiten hinunter.')],
          ['pick-roll', L('The chord stays, the notes roll over it.', 'Der Griff bleibt liegen, die Töne rollen darüber.')],
        ]
      : [
          ['auld-lang-syne-chords~keys', L('Chords in one hand, from one to the next.', 'Akkorde in einer Hand, von einem zum nächsten.')],
          ['canon-in-d~keys', L('Broken chords: the hand lies still, the fingers take turns.', 'Gebrochene Akkorde: Die Hand liegt still, die Finger wechseln sich ab.')],
        ];
  const have = new Set(own.map((m) => baseId(m.id)));
  const examples = kinds.flatMap(([id, say]): HandEntry[] => {
    const m = have.has(baseId(id)) ? null : materialOf(inst, id);
    return m ? [{ id: `song-${id}`, name: m.title, say, views: lineViews(m), go: lesson(m) }] : [];
  });
  return [...mine, ...examples];
}

const GUITAR = (): HandGroup[] => {
  const gym = { label: L('Finger gym', 'Fingertraining'), href: '#/run/fingers' };
  const slurs = { label: L('Practise it', 'Üben'), href: '#/slur' };
  const strums = { label: L('Strumming trainer', 'Schlagmuster üben'), href: '#/strum' };
  const song = ownSongs('guitar', 1)[0];
  const shapes = [...new Set((song?.lines ?? []).flatMap((l) => l.steps.map((s) => s.chord).filter((c): c is string => !!c)))];
  const chords = [...new Set([...shapes, 'C', 'G', 'D', 'Em', 'Am'])].filter((c) => chordViews(c, false).length).slice(0, 6);
  return [
    {
      id: 'hold',
      title: L('Holding and sitting', 'Halten und Sitzen'),
      about: L('How the guitar rests on you, and how it gets in tune.', 'Wie die Gitarre bei dir aufliegt, und wie sie in Stimmung kommt.'),
      entries: [
        { id: 'sit', name: SHOW.sit().name, say: L('On one thigh or on the other: both are right.', 'Auf dem einen oder dem anderen Oberschenkel: Beides ist richtig.'), views: [SHOW.sit()] },
        { id: 'neck', name: SHOW.neck().name, say: L('Raise the neck, and a bent wrist straightens by itself.', 'Heb den Hals an, und ein abgeknicktes Handgelenk wird von selbst gerade.'), views: [SHOW.neck()] },
        { id: 'letgo', name: SHOW.letGo().name, say: L('The strumming arm holds the guitar, so the other hand is free.', 'Der Schlagarm hält die Gitarre, so ist die andere Hand frei.'), views: [SHOW.letGo()] },
        { id: 'peg', name: SHOW.peg().name, say: L('Pluck, turn a little, and come up to the note from below.', 'Zupf an, dreh ein wenig und komm von unten an den Ton heran.'), views: [SHOW.peg()], go: { label: L('Tuner', 'Stimmgerät'), href: '#/tuner' } },
      ],
    },
    {
      id: 'fret',
      title: L('The fretting hand', 'Die Greifhand'),
      about: L('Where the fingers press, how the hand moves, and the notes it makes by itself.', 'Wo die Finger drücken, wie die Hand wandert, und die Töne, die sie allein macht.'),
      entries: [
        { id: 'wire', name: SHOW.wire().name, say: L('Right behind the wire a string rings with little force.', 'Direkt hinter dem Stäbchen klingt eine Saite mit wenig Kraft.'), views: [SHOW.wire()] },
        { id: 'dead', name: SHOW.dead().name, say: L('A finger that leans on its neighbour string silences it.', 'Ein Finger, der an der Nachbarsaite lehnt, macht sie stumm.'), views: [SHOW.dead()] },
        { id: 'thumb', name: SHOW.thumb().name, say: L('Behind the neck, lower for a barre, over the edge for open chords.', 'Hinter dem Hals, tiefer beim Barré, über der Kante bei offenen Griffen.'), views: [SHOW.thumb()] },
        { id: 'spider', name: SHOW.spider([5, 6, 7, 8]).name, say: L('Four fingers on four frets, close to the strings.', 'Vier Finger auf vier Bünden, dicht an den Saiten.'), views: FINGER_PATTERNS.map((p) => SHOW.spider(p.steps.map((d) => 5 + d), p.steps.map((d) => d + 1).join(' '))), go: gym },
        { id: 'shift', name: SHOW.shift().name, say: L('The whole hand goes to the new fret, the thumb with it.', 'Die ganze Hand geht zum neuen Bund, der Daumen mit ihr.'), views: [SHOW.shift()] },
        { id: 'damp', name: SHOW.damp().name, say: L('The fingers stop pressing but stay on the strings: silence.', 'Die Finger drücken nicht mehr, bleiben aber auf den Saiten: Stille.'), views: [SHOW.damp()] },
        { id: 'hammer', name: 'Hammer-on', say: L('A finger drops onto the ringing string: a second note from one pluck.', 'Ein Finger fällt auf die klingende Saite: ein zweiter Ton aus einem Zupfen.'), views: [SHOW.hammer(), SHOW.hammerFault()], go: slurs },
        { id: 'pull', name: 'Pull-off', say: L('A finger leaves sideways and plucks the string as it goes.', 'Ein Finger zieht zur Seite ab und zupft die Saite dabei an.'), views: [SHOW.pull(), SHOW.pullFault()], go: slurs },
        { id: 'inchord', name: L('Hammer-on inside a chord', 'Hammer-on mitten im Griff'), say: L('The chord rings on while one finger falls into it.', 'Der Akkord klingt weiter, während ein Finger dazukommt.'), views: [SHOW.inChord()], go: slurs },
        { id: 'slide', name: 'Slide', say: L('Keep pressing and glide: the note goes along.', 'Drück weiter und gleite: Der Ton geht mit.'), views: [SHOW.slide()] },
        { id: 'bend', name: SHOW.bend().name, say: L('Push the string across the neck until it sounds a whole tone higher.', 'Schieb die Saite quer über den Hals, bis sie einen Ganzton höher klingt.'), views: [SHOW.bend()] },
        { id: 'vibrato', name: 'Vibrato', say: L('Small, even pushes make a long note sing.', 'Kleine, gleichmäßige Züge lassen einen langen Ton singen.'), views: [SHOW.vibrato()] },
        { id: 'box', name: L('The pentatonic box', 'Der Pentatonik-Kasten'), say: L('Two notes on every string, one finger for each fret.', 'Zwei Töne auf jeder Saite, für jeden Bund ein Finger.'), views: [SHOW.box()], go: { label: L('Practise it', 'Üben'), href: '#/song/pent-a-scale' } },
      ],
    },
    {
      id: 'strum',
      title: L('The plucking and strumming hand', 'Zupfen und Anschlagen'),
      about: L('With a pick or with the fingers: small movements, and an arm that keeps time.', 'Mit Plektrum oder mit den Fingern: kleine Bewegungen, und ein Arm, der den Takt hält.'),
      entries: [
        { id: 'pick', name: SHOW.pick().name, say: L('On the side of the index finger, the thumb on top.', 'Auf der Seite des Zeigefingers, der Daumen obenauf.'), views: [SHOW.pick()] },
        { id: 'pluck', name: L('Plucking one string', 'Eine einzelne Saite zupfen'), say: L('Through one string, and no further: down, then up.', 'Durch eine Saite und nicht weiter: ab, dann auf.'), views: [SHOW.pluck()] },
        { id: 'alternate', name: SHOW.alternate().name, say: L('For quick notes the way back plucks as well.', 'Bei schnellen Tönen zupft auch der Rückweg.'), views: [SHOW.alternate()] },
        { id: 'fingers', name: SHOW.fingers().name, say: L('The thumb has the thick strings, each finger one of the thin ones.', 'Der Daumen hat die dicken Saiten, jeder Finger eine der dünnen.'), views: [SHOW.fingers()], go: { label: L('Practise it', 'Üben'), href: '#/song/pick-three' } },
        { id: 'downs', name: SHOW.downs().name, say: L('The arm swings evenly and comes back through the air.', 'Der Arm schwingt gleichmäßig und kommt durch die Luft zurück.'), views: [SHOW.downs()], go: strums },
        {
          id: 'patterns',
          name: L('Strumming patterns', 'Schlagmuster'),
          say: L('The arm never stops; the pattern is where it touches the strings.', 'Der Arm bleibt nie stehen; das Muster ist, wo er die Saiten trifft.'),
          views: STRUM_PATTERNS()
            .filter((p) => ['pop', 'folk', 'waltz', 'roll'].includes(p.id))
            .map((p) => view(p.name, strum(p.slots))),
          go: strums,
        },
        { id: 'palm', name: SHOW.palm().name, say: L('The edge of the hand rests on the strings at the bridge: short notes.', 'Die Handkante liegt am Steg auf den Saiten: kurze Töne.'), views: [SHOW.palm()], go: { label: L('Try it on a riff', 'An einem Riff üben'), href: '#/song/riff-low-e' } },
        { id: 'chuck', name: SHOW.chuck().name, say: L('A dry click instead of a chord: rhythm alone.', 'Ein trockenes Klacken statt eines Akkords: nur Rhythmus.'), views: [SHOW.chuck()], go: strums },
      ],
    },
    {
      id: 'chords',
      title: L('Chords and barre', 'Akkorde und Barré'),
      about: L('How a shape comes onto the strings, and how one becomes the next.', 'Wie ein Griff auf die Saiten kommt, und wie aus einem der nächste wird.'),
      entries: [
        { id: 'map', name: SHOW.map().name, say: L('Every dot of a chord picture becomes a finger.', 'Aus jedem Punkt im Griffbild wird ein Finger.'), views: [SHOW.map()] },
        { id: 'build', name: L('A chord, finger by finger', 'Ein Akkord, Finger für Finger'), say: L('In what order the fingers land, then all of them at once.', 'In welcher Reihenfolge die Finger landen, dann alle auf einmal.'), views: chords.map((c) => ({ ...chordViews(c, false)[0], name: chordName(c) })), go: { label: L('All chords', 'Alle Akkorde'), href: '#/chords' } },
        { id: 'change', name: L('From chord to chord', 'Von Akkord zu Akkord'), say: L('Which finger stays, which one slides, which one goes first.', 'Welcher Finger bleibt, welcher gleitet, welcher zuerst geht.'), views: [SHOW.change('Em', 'C'), SHOW.change('C', 'G'), SHOW.change('G', 'D'), SHOW.change('Am', 'F')], go: { label: L('Chord changes', 'Akkordwechsel'), href: '#/change' } },
        { id: 'barre', name: L('The barre', 'Das Barré'), say: L('The index finger lies across the strings, on its side.', 'Der Zeigefinger liegt quer über den Saiten, auf seiner Seite.'), views: ['F#m', 'F', 'Bm'].map((c) => SHOW.barre(c, chordName(c))), go: { label: L('Chord check: F', 'Akkord-Check: F'), href: '#/chord/F' } },
        { id: 'power', name: L('Moving a power chord', 'Einen Powerchord verschieben'), say: L('The hand keeps its shape; the fret makes the name.', 'Die Hand behält ihre Form; der Bund macht den Namen.'), views: [SHOW.power()], go: { label: L('Practise it', 'Üben'), href: '#/song/joshua-power' } },
      ],
    },
    { id: 'songs', title: L('Songs, line by line', 'Songs, Zeile für Zeile'), about: L('The hand plays the line slowly, every note with its finger.', 'Die Hand spielt die Zeile langsam, jeden Ton mit seinem Finger.'), entries: songEntries('guitar') },
  ];
};

const PIANO = (): HandGroup[] => {
  const gym = { label: L('Five-finger run', 'Fünf-Finger-Runde'), href: '#/run/keys' };
  const both = (suffix: string): HandEntry['go'] => {
    const p = allPieces().find((x) => x.id.endsWith(suffix));
    return p ? { label: L('Practise it', 'Üben'), href: `#/piano/${p.id}` } : undefined;
  };
  return [
    {
      id: 'hold',
      title: L('Sitting, and the shape of the hand', 'Sitzen und Handhaltung'),
      about: L('Before the first key.', 'Vor der ersten Taste.'),
      entries: [
        { id: 'bench', name: SHOW.bench().name, say: L('High enough that the forearms lie level.', 'So hoch, dass die Unterarme waagerecht liegen.'), views: [SHOW.bench()] },
        { id: 'curve', name: SHOW.curve().name, say: L('The fingers stand on their tips, the wrist stays loose.', 'Die Finger stehen auf ihren Kuppen, das Handgelenk bleibt locker.'), views: [SHOW.curve()] },
      ],
    },
    {
      id: 'keys',
      title: L('From key to key', 'Von Taste zu Taste'),
      about: L('How notes join, and how five fingers get further than five keys.', 'Wie Töne sich verbinden, und wie fünf Finger weiter kommen als fünf Tasten.'),
      entries: [
        { id: 'joined', name: L('One note into the next', 'Ein Ton in den nächsten'), say: L('One key goes up as the next goes down: no gap, no blur.', 'Eine Taste geht hoch, während die nächste sinkt: keine Lücke, kein Verwischen.'), views: [SHOW.joined(), SHOW.gap(), SHOW.smear()], go: gym },
        { id: 'position', name: SHOW.position().name, say: L('The hand moves as a whole and is there before the note.', 'Die Hand wandert als Ganzes und ist vor dem Ton da.'), views: [SHOW.position()] },
        { id: 'black', name: L('Black keys', 'Schwarze Tasten'), say: L('The hand moves in, so that no finger has to stretch.', 'Die Hand rückt hinein, damit sich kein Finger strecken muss.'), views: [SHOW.black()] },
        { id: 'under', name: SHOW.under().name, say: L('The thumb passes under the hand, and the scale goes on.', 'Der Daumen geht unter der Hand durch, und die Tonleiter geht weiter.'), views: [SHOW.under()], go: { label: L('Scales', 'Tonleitern'), href: '#/run/keys/1' } },
        { id: 'over', name: SHOW.over().name, say: L('On the way down the third finger climbs over the thumb.', 'Auf dem Weg hinunter steigt der dritte Finger über den Daumen.'), views: [SHOW.over()], go: { label: L('Scales', 'Tonleitern'), href: '#/run/keys/1' } },
      ],
    },
    {
      id: 'chords',
      title: L('Chords', 'Akkorde'),
      about: L('Three keys at once, one after the other, and on to the next three.', 'Drei Tasten zugleich, nacheinander, und weiter zu den nächsten drei.'),
      entries: [
        { id: 'build', name: L('A chord, key by key', 'Ein Akkord, Taste für Taste'), say: L('Which fingers take the keys, then all three at once.', 'Welche Finger die Tasten nehmen, dann alle drei auf einmal.'), views: ['C', 'F', 'G', 'Am'].map((c) => chordViews(c, true)[0]), go: { label: L('All chords', 'Alle Akkorde'), href: '#/chords' } },
        { id: 'near', name: L('From chord to chord', 'Von Akkord zu Akkord'), say: L('A finger that can stay on its key stays.', 'Ein Finger, der auf seiner Taste bleiben kann, bleibt.'), views: [['C', 'G'], ['C', 'F'], ['F', 'G'], ['Am', 'F']].map(([a, b]) => ({ ...SHOW.near(a, b), name: L(`${chordName(a, true)} to ${chordName(b, true)}`, `${chordName(a, true)} zu ${chordName(b, true)}`) })), go: { label: L('Chord changes', 'Akkordwechsel'), href: '#/change' } },
        { id: 'broken', name: SHOW.broken().name, say: L('The hand lies on the whole chord, the fingers take turns.', 'Die Hand liegt auf dem ganzen Akkord, die Finger wechseln sich ab.'), views: [SHOW.broken()] },
      ],
    },
    {
      id: 'both',
      title: L('Both hands', 'Beide Hände'),
      about: L('One after the other first, then together.', 'Erst nacheinander, dann zusammen.'),
      entries: [
        { id: 'roots', name: SHOW.roots().name, say: L('The root in the left hand, the chord after it in the right.', 'Der Grundton in der linken Hand, danach der Akkord in der rechten.'), views: [SHOW.roots()], go: both('~hands') },
        { id: 'together', name: SHOW.together().name, say: L('Both keys go down in the same moment, the left one lightly.', 'Beide Tasten sinken im selben Moment, die linke leicht.'), views: [SHOW.together()], go: both('~together') },
      ],
    },
    { id: 'songs', title: L('Pieces, phrase by phrase', 'Stücke, Phrase für Phrase'), about: L('The hand plays the phrase slowly, every key with its finger.', 'Die Hand spielt die Phrase langsam, jede Taste mit ihrem Finger.'), entries: songEntries('piano') },
  ];
};

/** Every picture of an instrument, in groups; none for the voice, which has no hands to watch. */
export const handGroups = (inst: Instrument): HandGroup[] => (inst === 'guitar' ? GUITAR() : inst === 'piano' ? PIANO() : []);

/** The three the Learn page shows as a taste of all of them: the player's own song, and two movements beside it. */
export function handTaste(inst: Instrument): HandEntry[] {
  const all = handGroups(inst).flatMap((g) => g.entries);
  const pick = inst === 'guitar' ? ['hammer', 'patterns'] : ['under', 'near'];
  return [all.find((e) => e.id.startsWith('song-')), ...pick.map((id) => all.find((e) => e.id === id))].filter((e): e is HandEntry => !!e);
}
