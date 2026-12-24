/** What the app measures, named as a person would say it, in the language shown. */
import { RHYTHM_LEVELS } from './rhythms';
import { L } from '../core/i18n';
import { PATTERNS } from '../game/stride';
import { allPieces, allSongs, FINGER_PATTERNS, PIANO_PATTERNS, PIANO_SCALES } from './content';
import { madeTitle } from './duet';
import { KNOWN_FROM } from './songbook';
import { STRUM_PATTERNS } from './strums';
import { chordName, CHORDS, pianoChord } from './theory';
import { voiceBook } from './voicebook';

/**
 * "4 of 5 strings" for a chord that is not clean yet. What is kept is the share of clean strings in sixths
 * (so that every chord counts alike); this turns it back into the strings the chord really has.
 */
export function cleanStrings(key: string, sixths: number): string {
  const id = key.split(':')[1];
  if (id.startsWith('p.')) {
    // on the piano: every key of the chord, and the chord as a whole
    const n = pianoChord(id.slice(2)).midis.length + 1;
    return L(`${Math.min(n - 1, Math.round((sixths * n) / 6))} of ${n} steps`, `${Math.min(n - 1, Math.round((sixths * n) / 6))} von ${n} Schritten`);
  }
  const n = CHORDS[id]?.frets.filter((f) => f >= 0).length ?? 6;
  return L(`${Math.min(n - 1, Math.round((sixths * n) / 6))} of ${n} strings`, `${Math.min(n - 1, Math.round((sixths * n) / 6))} von ${n} Saiten`);
}

/** "pair:Em>F#m" as a person would write it. */
export function skillLabel(key: string): string {
  const [kind, a0, b] = key.split(':');
  // the voice: tones sung back, a held tone, sung patterns, the sung scale, the beat sung, a song's phrases
  if (kind === 'pitch') return L('Tones sung back', 'Nachgesungene Töne');
  if (kind === 'tone') return L('A tone held steady', 'Ein ruhig gehaltener Ton');
  if (kind === 'sing') {
    const name = { step: L('a step', 'ein Schritt'), third: L('a third', 'eine Terz'), chord: 'do-mi-sol', up: L('five up', 'fünf aufwärts'), down: L('five down', 'fünf abwärts'), thirds: L('thirds', 'Terzen') }[a0] ?? a0;
    return L(`Sung: ${name}`, `Gesungen: ${name}`);
  }
  if (kind === 'ear') {
    const what = a0.replace(/^[pv]\./, '');
    const where = a0.startsWith('p.') ? L(' on the piano', ' am Klavier') : '';
    const name = { motif: L('Motifs played back', 'Motive nachgespielt'), chords: L('Chords told apart', 'Akkorde unterschieden'), sing: L('Sung, then played', 'Erst gesungen, dann gespielt'), interval: L('Intervals sung', 'Intervalle gesungen'), harmony: L('A second voice', 'Eine zweite Stimme') }[what] ?? what;
    return L(`By ear: ${name.toLowerCase()}${where}`, `Nach Gehör: ${name}${where}`);
  }
  if (kind === 'scale' && a0 === 'v.major') return L('Sung major scale', 'Gesungene Dur-Tonleiter');
  if (kind === 'beat' && a0.startsWith('v.')) {
    const beat = PATTERNS.find((p) => p.id === a0.slice(2))?.name;
    return L(`In time, sung: ${beat?.toLowerCase() ?? a0}`, `Im Takt, gesungen: ${beat ?? a0}`);
  }
  if (kind === 'bar' && a0.endsWith('~voice')) {
    const title = voiceBook().find((s) => s.id === a0)?.title ?? a0;
    return L(`${title} (sung), phrase ${(b ?? '').slice(1)}`, `${title} (gesungen), Phrase ${(b ?? '').slice(1)}`);
  }
  // what is measured on the piano carries "p." before its name
  const keys = a0.startsWith('p.') && kind !== 'bar';
  const a = keys ? a0.slice(2) : a0;
  if (kind === 'chord') return keys ? L(`${chordName(a, true)} on the piano`, `${chordName(a, true)} am Klavier`) : (CHORDS[a]?.name ?? a);
  if (kind === 'pair') return a.split('>').map((c) => (keys ? chordName(c, true) : (CHORDS[c]?.name ?? c))).join(' → ') + (keys ? L(' on the piano', ' am Klavier') : '');
  if (kind === 'scale') return PIANO_SCALES.find((s) => s.id === a)?.name ?? L(`${a} scale`, `Tonleiter ${a}`);
  if (kind === 'beat' && a.startsWith('read-')) {
    const lv = RHYTHM_LEVELS().find((l) => l.n === Number(a.slice(5)));
    return L(`Reading rhythm${keys ? ' on the piano' : ''}: ${lv?.name.toLowerCase() ?? a}`, `Rhythmus lesen${keys ? ' am Klavier' : ''}: ${lv?.name ?? a}`);
  }
  if (kind === 'beat' && a.startsWith('strum-')) {
    const name = STRUM_PATTERNS().find((p) => p.id === a.slice(6))?.name ?? a;
    return L(`Strumming: ${name.toLowerCase()}`, `Schlagmuster: ${name}`);
  }
  if (kind === 'beat') {
    const beat = PATTERNS.find((p) => p.id === a)?.name;
    return L(`In time${keys ? ' on the piano' : ''}: ${beat?.toLowerCase() ?? a}`, `Im Takt${keys ? ' am Klavier' : ''}: ${beat ?? a}`);
  }
  if (kind === 'finger' && a.startsWith('slur-')) {
    const n = Number(a.slice(5));
    return L(`Hammer-on and pull-off ${n}`, `Hammer-on und Pull-off ${n}`);
  }
  if (kind === 'finger') {
    const left = a.endsWith('-left');
    const id = left ? a.slice(0, -5) : a;
    const onPiano = PIANO_PATTERNS.find((p) => p.id === id);
    if (onPiano) return L(`Five fingers ${onPiano.name.toLowerCase()}${left ? ', left hand' : ''}`, `Fünf Finger: ${onPiano.name}${left ? ', linke Hand' : ''}`);
    const pattern = FINGER_PATTERNS.find((p) => p.id === id)?.name ?? a;
    return L(`${pattern} pattern`, `Muster ${pattern}`);
  }
  const title = allSongs().find((s) => s.id === a)?.title ?? allPieces().find((p) => p.id === a)?.title ?? madeTitle('guitar', a) ?? madeTitle('piano', a) ?? a;
  const onKeys = a.endsWith('~keys') || a.endsWith('~keys-basic');
  return L(
    `${title}${onKeys ? ' (piano)' : ''}, ${CHORDS[b] ? CHORDS[b].name + ' bar' : b?.startsWith('p') ? 'phrase ' + b.slice(1) : 'bar ' + (b ?? '').slice(1)}`,
    `${title}${onKeys ? ' (Klavier)' : ''}, ${CHORDS[b] ? 'Takt mit ' + CHORDS[b].name : b?.startsWith('p') ? 'Phrase ' + b.slice(1) : 'Takt ' + (b ?? '').slice(1)}`,
  );
}

/** The authors' names that are words, in German. */
const BY_DE: Record<string, string> = {
  Traditional: 'Traditionell',
  'Russian folk song': 'Russisches Volkslied',
  'Mexican folk song': 'Mexikanisches Volkslied',
  'Bahamian folk song': 'Volkslied von den Bahamas',
  'French-Canadian folk song': 'Frankokanadisches Volkslied',
  'English carol': 'Englisches Weihnachtslied',
  'French carol': 'Französisches Weihnachtslied',
  'American carol': 'Amerikanisches Weihnachtslied',
  'English melody': 'Englische Melodie',
  'Welsh carol': 'Walisisches Weihnachtslied',
  'French melody': 'Französische Melodie',
  'German carol': 'Deutsches Weihnachtslied',
  'German folk song': 'Deutsches Volkslied',
  'Bohemian carol': 'Böhmisches Weihnachtslied',
  'Sicilian melody': 'Sizilianische Weise',
  'Friedrich Silcher, after Schubert': 'Friedrich Silcher, nach Schubert',
  'Lowell Mason, after Handel': 'Lowell Mason, nach Händel',
};

/** Who a song is by, in the language shown; with its id also who it is known from: "Traditional · recorded by Thin Lizzy". */
export function byLine(by: string, id = ''): string {
  const who = L(by, BY_DE[by] ?? by.replace('(attributed)', '(zugeschrieben)'));
  const known = KNOWN_FROM[id.replace(/~.*$/, '')];
  if (!known) return who;
  return `${who} · ${known === 'Tetris' ? L('heard in Tetris', 'bekannt aus Tetris') : L(`recorded by ${known}`, `bekannt von ${known}`)}`;
}
