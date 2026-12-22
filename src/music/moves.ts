/**
 * How a hand gets from one chord to the next: which finger stays, slides, lies down, stands up or jumps,
 * which fingers travel together, one good order to land them in, and the spot to look at first. Worked out
 * from the shapes alone, so that the sentence beside a change and the picture of it can never disagree.
 *
 * What teachers agree on is the end: one movement, all fingers at once. The order here is a scaffold for the
 * slow pass (guides first, blocks together, the thick strings before the thin ones because a downstroke gets
 * there first, a barre last), one good way among several, and nothing the app could check: it only hears.
 */
import { L } from '../core/i18n';
import { STRING_NAMES, stringName, type Chord } from './theory';

/**
 * What a finger does in a change. stays: it holds nothing new; slides: same string, another fret (or a barre
 * that moves along the neck lying down); lies: it becomes a barre, or a barre reaches over more strings;
 * stands: a barre becomes a tip; jumps: to another string; joins: it was in the air; leaves: it goes there.
 */
export type Way = 'stays' | 'slides' | 'lies' | 'stands' | 'jumps' | 'joins' | 'leaves';

export type Finger = 1 | 2 | 3 | 4;

/** Where a finger is: the strings it sounds (0 = low E), more than one for a barre, and its fret. */
export interface Spot {
  strings: number[];
  fret: number;
}

export interface Move {
  finger: Finger;
  way: Way;
  from: Spot | null;
  to: Spot | null;
}

export interface Plan {
  /** one for every finger that either chord uses, in the order of the fingers */
  moves: Move[];
  /** fingers that keep their form and travel together, even if a third moves differently */
  pairs: number[][];
  /** landing groups for the slow pass; a finger that stays, or goes into the air, is in none of them */
  order: number[][];
  /** the finger whose landing spot to look at first, never a barre; null when nothing has to be found */
  look: number | null;
}

/** Where each finger of a chord is. */
export function spotsOf(c: Chord): Map<Finger, Spot> {
  const out = new Map<Finger, Spot>();
  c.fingers.forEach((f, s) => {
    if (f < 1 || c.frets[s] <= 0) return;
    const at = out.get(f as Finger);
    if (at) at.strings.push(s);
    else out.set(f as Finger, { strings: [s], fret: c.frets[s] });
  });
  return out;
}

const flat = (x: Spot): boolean => x.strings.length > 1;
/** the string the fingertip is on: a lying finger reaches in from the thin side, so its tip is on its thickest string */
const tip = (x: Spot): number => x.strings[0];
const last = (x: Spot): number => x.strings[x.strings.length - 1];

function wayOf(a: Spot | undefined, b: Spot | undefined): Way {
  if (!a) return 'joins';
  if (!b) return 'leaves';
  if (flat(b)) {
    if (!flat(a)) return 'lies';
    if (a.fret !== b.fret) return 'slides';
    // a barre lies on every string between its ends, also where another finger is in front of it: under the
    // F♯m shape it is already on the A string that Bm needs
    return tip(b) >= tip(a) && last(b) <= last(a) ? 'stays' : 'lies';
  }
  if (flat(a)) return 'stands';
  if (tip(a) !== tip(b)) return 'jumps';
  return a.fret === b.fret ? 'stays' : 'slides';
}

/** How far a finger travels, as strings and frets, if it moves as a whole; null for one that changes its form. */
const shiftOf = (m: Move): [number, number] | null =>
  m.from && m.to && m.from.strings.length === m.to.strings.length ? [tip(m.to) - tip(m.from), m.to.fret - m.from.fret] : null;

/** Whether the tip of a finger that lies down or stands up keeps its string while it does. */
const hinges = (m: Move): boolean => (m.way === 'lies' || m.way === 'stands') && !!m.from && !!m.to && tip(m.from) === tip(m.to);

/**
 * How hard a landing spot is to find without looking. A jump grows with the strings it crosses; a finger out
 * of the air has nothing to measure from, and the weaker the finger the more often it is the one that misses.
 */
function search(m: Move): number {
  if (!m.to || flat(m.to)) return 0;
  if (m.way === 'joins') return [0, 0.6, 0.9, 1.6, 2.4][m.finger];
  if (m.way === 'jumps' || (m.way === 'stands' && !hinges(m))) return Math.abs(tip(m.to) - tip(m.from!)) + 0.4 * Math.abs(m.to.fret - m.from!.fret);
  return 0;
}

export function planChange(from: Chord, to: Chord): Plan {
  const a = spotsOf(from);
  const b = spotsOf(to);
  const moves: Move[] = ([1, 2, 3, 4] as Finger[]).filter((f) => a.has(f) || b.has(f)).map((f) => ({ finger: f, way: wayOf(a.get(f), b.get(f)), from: a.get(f) ?? null, to: b.get(f) ?? null }));

  // the same step for two fingers or more: they keep the form they have and travel as one
  const byStep = new Map<string, number[]>();
  for (const m of moves) {
    const step = m.way === 'stays' ? null : shiftOf(m);
    if (step) byStep.set(step.join(), [...(byStep.get(step.join()) ?? []), m.finger]);
  }
  const pairs = [...byStep.values()].filter((g) => g.length > 1);

  const landing = moves.filter((m) => m.way !== 'stays' && m.way !== 'leaves');
  // a D shape: the index finger is on the thickest string held, but the bass under it is open, so nothing is
  // won by setting it first; it tucks in under the other two. Only when it is a string away is it quickest.
  const index = landing.find((m) => m.finger === 1 && m.to && !flat(m.to));
  const tuckIn = !!index && tip(index.to!) === 3 && Math.min(...[...b.values()].map(tip)) === 3 && b.size > 2 && !(index.way === 'jumps' && Math.abs(tip(index.to!) - tip(index.from!)) === 1);
  /** what lands before what: guides, the barre that straightens up in place, blocks, single fingers, the barre */
  const rank = (m: Move): number => {
    if (m.way === 'slides') return 0;
    if (m.way === 'stands' && hinges(m)) return 1;
    if (flat(m.to!)) return 5;
    if (tuckIn && m.finger === 1) return 4;
    return pairs.some((g) => g.includes(m.finger)) ? 2 : 3;
  };
  const sorted = [...landing].sort((x, y) => rank(x) - rank(y) || (tuckIn ? search(y) - search(x) : 0) || tip(x.to!) - tip(y.to!));
  const order: number[][] = [];
  for (const m of sorted) {
    if (order.some((g) => g.includes(m.finger))) continue;
    const pair = pairs.find((g) => g.includes(m.finger));
    // fingers that travel as one land as one, wherever the first of them comes in the order
    order.push(pair ? sorted.filter((x) => pair.includes(x.finger)).map((x) => x.finger) : [m.finger]);
  }

  // the longest way first; where two are alike, the one that lands earlier
  const place = (f: number): number => order.findIndex((g) => g.includes(f));
  const far = landing.filter((m) => search(m) > 0).sort((x, y) => search(y) - search(x) || place(x.finger) - place(y.finger) || tip(x.to!) - tip(y.to!));
  return { moves, pairs, order, look: far[0]?.finger ?? null };
}

// ───────────────────────── the same in words

const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** "The ring finger", "Middle and ring finger"; in German "Der Ringfinger", "Mittel- und Ringfinger". Starts a sentence. */
function who(f: number[]): string {
  const en = ['', 'index', 'middle', 'ring', 'little'];
  const de = ['', 'Zeige', 'Mittel', 'Ring', ''];
  const g = [...f].sort();
  if (g.length === 1) return L(`The ${en[g[0]]} finger`, g[0] === 4 ? 'Der kleine Finger' : `Der ${de[g[0]]}finger`);
  // "Ringfinger und kleiner Finger": the little finger has no short form to share the word with
  const small = g[g.length - 1] === 4;
  const rest = small ? g.slice(0, -1) : g;
  const shared = rest.length > 1 ? `${rest.slice(0, -1).map((x) => de[x] + '-').join(', ')} und ${de[rest[rest.length - 1]]}finger` : `${de[rest[0]]}finger`;
  return L(cap(`${g.slice(0, -1).map((x) => en[x]).join(', ')} and ${en[g[g.length - 1]]} finger`), small ? `${rest.length > 1 ? rest.map((x) => de[x]).join('-, ') : de[rest[0]]}finger und kleiner Finger` : shared);
}
/** the same inside a sentence */
const whom = (f: number[]): string => (f.length === 1 ? who(f).replace(/^The/, 'the').replace(/^Der/, 'der') : L(who(f)[0].toLowerCase() + who(f).slice(1), who(f)));

/** fingers after "mit": "Mittel-, Ring- und kleinem Finger" */
const withFingers = (f: number[]): string => {
  const de = ['', 'Zeige', 'Mittel', 'Ring'];
  const g = [...f].sort();
  const small = g[g.length - 1] === 4;
  const rest = small ? g.slice(0, -1) : g;
  return small ? (rest.length ? `${rest.map((x) => de[x] + '-').join(', ')} und kleinem Finger` : 'kleinem Finger') : `${rest.length > 1 ? rest.slice(0, -1).map((x) => de[x] + '-').join(', ') + ' und ' : ''}${de[rest[rest.length - 1]]}finger`;
};

/** A sentence that goes on after a semicolon; a German noun keeps its capital, its article does not. */
const lower = (s: string): string => L(s[0].toLowerCase() + s.slice(1), s.replace(/^(Der|Die|Schau|Nur)\b/, (x) => x.toLowerCase()));

const howMany = (n: number): string => L(['no', 'one', 'two', 'three', 'four', 'five'][n] ?? String(n), ['kein', 'eine', 'zwei', 'drei', 'vier', 'fünf'][n] ?? String(n));
const fretsFar = (n: number): string => L(`${howMany(n)} ${n === 1 ? 'fret' : 'frets'}`, n === 1 ? 'einen Bund' : `${howMany(n)} Bünde`);
/** one fret up is towards the body, back is towards the head */
const along = (df: number): string => `${fretsFar(Math.abs(df))} ${df > 0 ? L('up', 'höher') : L('back', 'zurück')}`;
const theString = (s: number): string => L(`the ${stringName(s)}`, `die ${stringName(s)}`);
/** "the D and G strings", "D- und G-Saite" */
function theStrings(s: number[]): string {
  if (s.length === 1) return theString(s[0]);
  const en = s.map((x) => stringName(x).replace(/ string$/, ''));
  const de = s.map((x) => (x === 0 ? 'tiefe E' : x === 5 ? 'hohe e' : STRING_NAMES[x]));
  return L(`the ${en.slice(0, -1).join(', ')} and ${en[en.length - 1]} strings`, `${de.slice(0, -1).join('-, ')}- und ${de[de.length - 1]}-Saite`);
}
const inFret = (f: number): string => L(`fret ${f}`, `${f}. Bund`);

/** what a finger lies down over: a few strings by name, a whole barre by its fret */
const over = (x: Spot, short = false): string => (last(x) - tip(x) >= 3 ? L(`across fret ${x.fret}`, `quer über den ${x.fret}. Bund`) : L(`over ${theStrings(x.strings)}`, `über ${theStrings(x.strings)}`) + (short ? '' : `, ${inFret(x.fret)}`));

/** Two fingers that take each other's string: what makes a change feel tangled, and easy to say. */
function swapOf(moves: Move[]): [Move, Move] | null {
  const j = moves.filter((m) => m.way === 'jumps');
  for (const x of j) for (const y of j) if (x.finger < y.finger && tip(x.to!) === tip(y.from!) && tip(y.to!) === tip(x.from!)) return [x, y];
  return null;
}

/** Fingers that go to strings of their own: "Index and middle finger go to the D and G strings, fret 2". */
function goTo(ms: Move[], brief: boolean): string {
  const byString = [...ms].sort((x, y) => x.finger - y.finger);
  const same = byString.every((m) => m.to!.fret === byString[0].to!.fret);
  const strings = byString.map((m) => tip(m.to!));
  const at = same && !brief ? `, ${inFret(byString[0].to!.fret)}` : '';
  if (ms.length === 1) return L(`${who([ms[0].finger])} goes to ${theString(strings[0])}${at}`, `${who([ms[0].finger])} geht auf ${theString(strings[0])}${at}`);
  return L(`${who(byString.map((m) => m.finger))} go to ${theStrings(strings)}${at}`, `${who(byString.map((m) => m.finger))} gehen auf ${theStrings(strings)}${at}`);
}

/** G held with ring, middle and little finger: the fingering many use beside C, and only told in words here. */
const OTHER_G = [3, 2, 0, 0, 0, 4];

/**
 * How to get from one chord to the next, said in one or two short sentences: the finger to hold on to first
 * (stays, lies down, slides), then the ones that travel together, then the rest; and when there is nothing to
 * hold on to, the one spot to look at. "Usually" and "one way" are left out because nothing here is judged.
 */
export function sayChange(from: Chord, to: Chord): string {
  const full = compose(from, to, false);
  if (full.length <= ROOM) return full;
  const brief = compose(from, to, true);
  return brief.length <= MOST ? brief : compose(from, to, true, 2);
}

/** Longer than this and it is said again in fewer words: what the picture beside it shows anyway is left out. */
const ROOM = 135;
/** Longer than this and the last finger is left to the picture: only between shapes that share next to nothing. */
const MOST = 155;

/** The sentences of a change. brief: in fewer words; clauses: how many of them at most, the most helpful first. */
function compose(from: Chord, to: Chord, brief: boolean, clauses = 9): string {
  const p = planChange(from, to);
  const of = (...ways: Way[]): Move[] => p.moves.filter((m) => ways.includes(m.way));
  const ids = (ms: Move[]): number[] => ms.map((m) => m.finger);
  const landing = p.moves.filter((m) => m.way !== 'stays' && m.way !== 'leaves');
  const gone = of('leaves');
  const end = (parts: string[]): string => parts.map((x) => `${x}.`).join(' ');

  // everything the new chord needs is there already
  if (!landing.length) {
    const only = gone.length ? L(`Only ${whom(ids(gone))} ${gone.length > 1 ? 'lift' : 'lifts'}`, `Nur ${whom(ids(gone))} ${gone.length > 1 ? 'gehen' : 'geht'} hoch`) : '';
    const rest = L('the rest stays', 'der Rest bleibt liegen');
    return end([only ? `${only}, ${rest}` : cap(rest)]);
  }

  // the whole shape moves as it is
  const whole = p.pairs.find((g) => g.length === p.moves.length);
  if (whole) {
    const [ds, df] = shiftOf(p.moves[0])!;
    return end([ds ? L(`The whole shape moves as it is ${stringsFar(ds)}${df ? ` and ${along(df)}` : ''}`, `Der ganze Griff geht, wie er ist, ${stringsFar(ds)}${df ? ` und ${along(df)}` : ''}`) : L(`The whole shape stays on its strings and slides ${along(df)}`, `Der ganze Griff bleibt auf seinen Saiten und rutscht ${along(df)}`)]);
  }

  const stays = of('stays');
  const slides = of('slides');
  const hinge = landing.filter(hinges);

  // G beside C: with the fingering on the picture every finger has to search, with the other one two fingers hop
  if (!stays.length && !p.pairs.length && (from.id === 'G' || to.id === 'G')) {
    const other = planChange(from.id === 'G' ? { ...from, fingers: OTHER_G } : from, to.id === 'G' ? { ...to, fingers: OTHER_G } : to);
    const c = from.id === 'G' ? to : from;
    if (/^C/.test(c.id) && other.pairs.some((g) => g.includes(2) && g.includes(3)))
      return L(`Next to ${c.name} many people play G with ring, middle and little finger: then ring and middle finger only move one string.`, `Neben ${c.name} greifen viele G mit Ring-, Mittel- und kleinem Finger: Dann gehen Ring- und Mittelfinger nur eine Saite weiter.`);
  }

  // a barre chord is an open shape moved up with the index finger behind it: the hand may know it already
  const upBy = (small: Chord, full: Chord): number => {
    const x = [...spotsOf(small).values()];
    const y = [...spotsOf(full).values()].filter((m) => !flat(m));
    if (!x.length || x.length !== y.length || x.some(flat) || y.length === spotsOf(full).size) return 0;
    const by = new Map(y.map((m) => [tip(m), m.fret]));
    const d = x.map((m) => (by.get(tip(m)) ?? -99) - m.fret);
    return d[0] > 0 && d.every((v) => v === d[0]) ? d[0] : 0;
  };
  const upwards = upBy(from, to);
  if (upwards && !stays.length && !hinge.length) {
    const bar = landing.find((m) => flat(m.to!))!;
    const tips = landing.filter((m) => !flat(m.to!));
    return end([L(`The ${from.name} shape ${along(upwards)}, held by ${whom(ids(tips))}`, `Der Griff von ${from.name} ${along(upwards)}, mit ${withFingers(ids(tips))}`), L(`${who([bar.finger])} lies down ${over(bar.to!)}`, `${who([bar.finger])} legt sich ${over(bar.to!)}`)]);
  }

  const parts: string[] = [];
  const told = new Set<number>(ids(stays));
  const tell = (text: string, f: number[]): void => {
    parts.push(text);
    f.forEach((x) => told.add(x));
  };

  if (stays.length) parts.push(stays.length === 1 && flat(stays[0].to!) ? L(`${who(ids(stays))} stays flat${brief ? '' : ` ${over(stays[0].to!)}`}`, `${who(ids(stays))} bleibt flach${brief ? '' : ` ${over(stays[0].to!)}`}`) : L(`${who(ids(stays))} ${stays.length > 1 ? 'stay' : 'stays'}`, `${who(ids(stays))} ${stays.length > 1 ? 'bleiben' : 'bleibt'} liegen`));

  // the index finger that lies down or stands up on its string, and the fingers that slide on theirs
  const guides = [...hinge.filter((m) => m.from!.fret !== m.to!.fret), ...slides].sort((x, y) => x.finger - y.finger);
  for (const m of hinge) {
    if (m.from!.fret !== m.to!.fret) continue;
    const more = m.to!.strings.filter((s) => s > last(m.from!));
    if (m.way === 'stands') tell(L(`${who([m.finger])} stays${brief ? '' : ` on ${theString(tip(m.to!))}`} and stands up again`, `${who([m.finger])} bleibt${brief ? '' : ` auf der ${stringName(tip(m.to!), true)}`} und richtet sich auf`), [m.finger]);
    else tell(last(m.to!) - tip(m.to!) >= 3 ? L(`${who([m.finger])} stays and lies down ${over(m.to!)}`, `${who([m.finger])} bleibt und legt sich ${over(m.to!)}`) : L(`${who([m.finger])} stays and lies down over ${theStrings(more)} too`, `${who([m.finger])} bleibt und legt sich auch über ${theStrings(more)}`), [m.finger]);
  }
  // a barre that reaches over more strings in the same fret
  for (const m of landing)
    if (m.way === 'lies' && flat(m.from!) && !hinges(m)) tell(L(`${who([m.finger])} stays flat and reaches on to ${theString(tip(m.to!))}`, `${who([m.finger])} bleibt flach und reicht weiter bis zur ${stringName(tip(m.to!), true)}`), [m.finger]);
  if (guides.length) {
    const steps = guides.map((m) => m.to!.fret - m.from!.fret);
    const even = steps.every((d) => d === steps[0]);
    const far = even ? along(steps[0]) : steps.every((d) => d > 0) ? L('up', 'höher') : steps.every((d) => d < 0) ? L('back', 'zurück') : L('along', 'weiter');
    const down = guides.find((m) => m.way === 'lies');
    const up = guides.find((m) => m.way === 'stands');
    const lying = guides.length === 1 && flat(guides[0].from!) && flat(guides[0].to!);
    let text = lying
      ? L(`${who(ids(guides))} stays flat and slides ${far}`, `${who(ids(guides))} bleibt flach und rutscht ${far}`)
      : guides.length > 1
        ? L(`${who(ids(guides))} ${brief ? '' : 'stay on their strings and '}slide ${far}`, `${who(ids(guides))} ${brief ? '' : 'bleiben auf ihren Saiten und '}rutschen ${far}`)
        : L(`${who(ids(guides))} slides ${far}${brief ? '' : ' on its string'}`, `${who(ids(guides))} rutscht ${brief ? '' : 'auf seiner Saite '}${far}`);
    if (down) text += guides.length > 1 ? L(`; then ${whom([down.finger])} lies down`, `; dann legt sich ${whom([down.finger])} um`) : L(', then lies down', ' und legt sich um');
    if (up) text += guides.length > 1 ? L(`; ${whom([up.finger])} stands up again`, `; ${whom([up.finger])} richtet sich auf`) : L(' and stands up again', ' und richtet sich auf');
    tell(text, ids(guides));
  }

  for (const g of p.pairs) {
    const free = g.filter((f) => !told.has(f));
    if (free.length < 2) continue;
    const [ds, df] = shiftOf(p.moves.find((m) => m.finger === free[0])!)!;
    tell(L(`${who(free)} ${brief ? 'move as one' : 'keep their shape and move'} ${stringsFar(ds)}${df ? ` and ${along(df)}` : ''}`, `${who(free)} ${brief ? 'gehen zusammen' : 'behalten ihre Form und gehen'} ${stringsFar(ds)}${df ? ` und ${along(df)}` : ''}`), free);
  }

  const held = parts.length > 0;
  let rest = landing.filter((m) => !told.has(m.finger));
  const swap = swapOf(rest);
  if (swap) {
    // where their frets change too, that is said with it: of one of them, or of both when it is the same step
    const [dx, dy] = swap.map((m) => m.to!.fret - m.from!.fret);
    const higher = dx && dx === dy ? `, ${L('both', 'beide')} ${along(dx)}` : dx && !dy ? `, ${whom([swap[0].finger])} ${along(dx)}` : dy && !dx ? `, ${whom([swap[1].finger])} ${along(dy)}` : '';
    tell(L(`${who(ids(swap))} swap strings${higher}`, `${who(ids(swap))} tauschen die Saiten${higher}`), ids(swap));
    rest = rest.filter((m) => !swap.includes(m));
  }

  // what is left: one finger is named with its spot, two with their strings; three have one thing in common,
  // that the eyes can only be on one of them
  const lying = rest.filter((m) => flat(m.to!));
  const tips = rest.filter((m) => !flat(m.to!));
  const look = p.moves.find((m) => m.finger === p.look);
  if (tips.length === 1 && landing.length === 1) parts.push(L(`Only ${whom(ids(tips))} moves: ${stringName(tip(tips[0].to!))}, ${inFret(tips[0].to!.fret)}`, `Nur ${whom(ids(tips))} bewegt sich: ${stringName(tip(tips[0].to!))}, ${inFret(tips[0].to!.fret)}`));
  else if (tips.length === 1 && tips[0].way === 'joins') parts.push(L(`${who(ids(tips))} joins on ${theString(tip(tips[0].to!))}, ${inFret(tips[0].to!.fret)}`, `${who(ids(tips))} kommt dazu: ${stringName(tip(tips[0].to!))}, ${inFret(tips[0].to!.fret)}`));
  else if (tips.length && (held || swap || lying.length || tips.length < 2) && tips.length <= 2) parts.push(goTo(tips, brief && !!lying.length));
  else if (tips.length && look) parts.push(...(held || swap || lying.length ? [] : [L('No finger stays', 'Kein Finger bleibt liegen')]), L(`Look first at where ${whom([look.finger])} lands: ${stringName(tip(look.to!))}, ${inFret(look.to!.fret)}`, `Schau zuerst dorthin, wo ${whom([look.finger])} landet: ${stringName(tip(look.to!))}, ${inFret(look.to!.fret)}`));
  if (lying.length) {
    // its fret goes without saying when there is much else to read: the chord picture is beside the sentence
    const where = over(lying[0].to!, brief);
    parts.push(L(`${who(ids(lying))} lies down ${where}`, `${who(ids(lying))} legt sich ${where}`));
  }
  // two sentences are what can be read with both hands on the guitar: a third clause leans on the second
  parts.splice(clauses);
  while (parts.length > 2) {
    const z = parts.pop()!;
    parts[parts.length - 1] += `; ${lower(z)}`;
  }
  return end(parts);
}

/** "to the next thinner string", "two strings towards the thick ones": never up or down, which the picture turns round. */
function stringsFar(ds: number): string {
  const n = Math.abs(ds);
  if (n === 0) return '';
  if (n === 1) return ds > 0 ? L('to the next thinner string', 'auf die nächste dünnere Saite') : L('to the next thicker string', 'auf die nächste dickere Saite');
  return ds > 0 ? L(`${howMany(n)} strings towards the thin ones`, `${howMany(n)} Saiten zu den dünnen hin`) : L(`${howMany(n)} strings towards the thick ones`, `${howMany(n)} Saiten zu den dicken hin`);
}
