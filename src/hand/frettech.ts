/**
 * The fretting hand beyond the chord: a slide, a bend, vibrato, a power chord on its way, the box of the pentatonic, the
 * spider, a change of position, and how the hand stops the strings.
 *
 * The hand is the one of the chords (model.ts, paint.ts) and moves in the same scene (clips.ts); what travels, bends and
 * is written beside the neck comes from travel.ts. Here is only the choreography: which finger goes where and when, what
 * sounds, and what is said about it. Times are seconds of the slow pass; the same once more at the speed of music
 * follows after it, drawn in its own time.
 *
 * Towards the thick strings is DOWN in these pictures and towards the thin ones is up, as in tab. In the player's hands
 * it is the other way round, so no sentence says "up" or "down" of a string.
 */
import { L } from '../core/i18n';
import { NOTE_NAMES, OPEN_STRINGS } from '../music/theory';
import type { Clip } from '../ui/handstage';
import { sideIn } from './clips';
import { FINGERS, clamp, ease, fit, fretX, lerp, pressZ, stringY, thumbFor, type Finger, type P3, type Pose, type Shape, type Spot, type Tip } from './model';
import { Travel, WHOLE, overStrings, pitchPicture, semisOf, thumbBehind, travelClip, type Col, type Hands, type Step } from './travel';

const midi = (s: number, fret: number): number => OPEN_STRINGS[s] + fret;
const note = (s: number, fret: number): string => NOTE_NAMES[midi(s, fret) % 12];
/** fingers of one hand on one string */
const onString = (s: number, at: Partial<Record<Finger, number>>): Pose => {
  const spots: Partial<Record<Finger, Spot>> = {};
  for (const f of FINGERS) if (at[f]) spots[f] = { strings: [s], fret: at[f] };
  return fit({ frets: [-1, -1, -1, -1, -1, -1], fingers: [], spots });
};
const start = (pose: Pose, shape?: Shape): Travel => {
  const sc = new Travel(pose, shape);
  for (const f of pose.used) sc.look(-1, f, 'down');
  return sc;
};
/** an arrow on the wood, beside a finger */
const across = (x: number, a: number, b: number): P3[] => Array.from({ length: 9 }, (_, i): P3 => [x, lerp(a, b, i / 8), 1.6]);

/* ------------------------------------------------------------------ slide */
export function slideClip(): Clip {
  return travelClip('slide', L('Slide', 'Slide'), L('A hand on the neck. The ring finger presses the B string at fret 5, is plucked, and slides to fret 7 and back without leaving the string; the whole hand travels with it.', 'Eine Hand auf dem Hals. Der Ringfinger drückt die H-Saite im 5. Bund, sie wird gezupft, und er rutscht in den 7. Bund und zurück, ohne die Saite zu verlassen; die ganze Hand geht mit.'), () => {
    const s = 4;
    const A = onString(s, { 3: 5 });
    const B = onString(s, { 3: 7 });
    const sc = start(A);
    sc.span = [fretX(2) - 12, fretX(8) + 14];
    /** one pluck, and the finger on its way: the pitch steps up at every wire */
    const go = (t: number, t0: number, t1: number, from: Pose, to: Pose, till: number): void => {
      const a = from.tips[3];
      sc.rung.push({ t, s, fret: a.fret!, a: 1, tau: 2.2 });
      sc.picked(t, s);
      const steps = sc.slide(t0, t1, 3, from, to, t);
      sc.look(t0, 3, 'move');
      sc.carry(t0, t1, to, (f) => (f === 3 ? 'slide' : 'rise'));
      sc.look(t1, 3, 'down');
      sc.landings.push({ t: t1, f: 3 });
      let old = 0;
      const glide: [number, number][] = [[0, 0]];
      for (const [at, fret] of steps) { glide.push([at - t - 0.012, old], [at - t + 0.012, fret - a.fret!]); old = fret - a.fret!; }
      sc.sound(t, [midi(s, a.fret!)], 'pluck', till - t + 0.8, { glide, ends: till - t });
    };
    const goal = (to: Pose, from: Pose, t0: number, t1: number): void => {
      sc.rings.push({ f: 3, s, x: to.tips[3].x, kind: 'new', t0, t1: t1 - 0.12, lead: true });
      sc.rings.push({ f: 3, s, x: from.tips[3].x, kind: 'old', t0: t0 + 1.2, t1: t1 + 0.5 });
      sc.ways.push({ pts: [0, 0.25, 0.5, 0.75, 1].map((u): P3 => [lerp(from.tips[3].x, to.tips[3].x, u), stringY(s), 1.6]), solid: true, t0, t1 });
    };
    goal(B, A, 0.2, 3.0);
    sc.say(0.5, L('Ring finger on the B string, fret 5. Look at fret 7 already: that is where it lands.', 'Ringfinger auf der H-Saite im 5. Bund. Schau schon auf den 7.: Dort landet er.'));
    sc.say(1.1, L('Pluck once. The finger keeps pressing, and the whole hand travels, thumb included.', 'Einmal zupfen. Der Finger drückt weiter, und die ganze Hand geht mit, auch der Daumen.'));
    sc.tags.push({ f: 3, text: L('stays pressed', 'bleibt gedrückt'), t0: 0.7, t1: 3.0 });
    go(1.5, 2.0, 3.0, A, B, 4.2);
    sc.say(3.9, L('It stops close behind the wire. Nobody plucked the second note.', 'Er hält dicht hinter dem Stäbchen an. Den zweiten Ton hat niemand gezupft.'));
    goal(A, B, 4.1, 6.2);
    sc.say(4.6, L('And back the same way.', 'Und genauso zurück.'));
    go(4.9, 5.3, 6.2, B, A, 7.3);
    sc.say(7.0, L('If the note dies on the way, the finger has usually let go a little.', 'Verstummt der Ton unterwegs, hat der Finger meistens etwas losgelassen.'));
    sc.length = 7.6;
    const f = sc.length + 0.02;
    sc.reset(f, A, [3]);
    go(f + 0.5, f + 0.8, f + 1.0, A, B, f + 1.9);
    go(f + 2.1, f + 2.4, f + 2.6, B, A, f + 3.4);
    go(f + 3.7, f + 3.9, f + 4.08, A, B, f + 5.3);
    sc.fast = { from: f, to: f + 5.4, rate: 1 };
    const col = (t: number, fret: number, join?: 'slide'): Col => ({ t, notes: [{ s, fret }], join });
    sc.pages = [{ from: -1, cols: [col(1.5, 5, 'slide'), col(3.0, 7), col(4.9, 7, 'slide'), col(6.2, 5)] }, { from: f, cols: [col(f + 0.5, 5, 'slide'), col(f + 1.0, 7), col(f + 2.1, 7, 'slide'), col(f + 2.6, 5), col(f + 3.7, 5, 'slide'), col(f + 4.08, 7)] }];
    // the still picture tells the way
    const p = f + 40;
    sc.still(p, sc.pages[0].cols.slice(0, 2), 1);
    sc.poster = p + 30;
    sc.rings.push({ f: 3, s, x: A.tips[3].x, kind: 'old', t0: p, t1: p + 99 });
    return sc;
  });
}

/* ------------------------------------------------------------------ bend and vibrato: three fingers push one string */
/** The hand of both: ring finger on fret 7 of the G string, middle and index finger behind it. */
function threeOnG(): { sc: Travel; s: number; A: Pose } {
  const s = 3;
  const A = onString(s, { 1: 5, 2: 6, 3: 7 });
  const sc = start(A);
  sc.span = [fretX(4) - 20, fretX(10) + 12];
  sc.share = 0.34;
  sc.atRest = s;
  return { sc, s, A };
}
/** a plucked note whose pitch goes where the fingers push the string; how: a movement that belongs to it */
function pulledNote(sc: Travel, s: number, t: number, fret: number, till: number, how?: () => void): void {
  how?.();
  sc.rung.push({ t, s, fret, a: 1, tau: 3 });
  sc.picked(t, s);
  sc.hush(till, [s]);
  sc.sound(t, [midi(s, fret)], 'pluck', till - t + 0.8, { glide: sc.glide(t, till - t), ends: till - t });
}

export function bendClip(): Clip {
  return travelClip('bend', L('Bending a string', 'Eine Saite ziehen: Bending'), L('Ring, middle and index finger stand one behind the other on the G string and push it aside, towards the thick strings. Beside it a line shows the pitch rising by a whole tone.', 'Ring-, Mittel- und Zeigefinger stehen hintereinander auf der G-Saite und schieben sie zur Seite, zu den dicken Saiten hin. Daneben zeigt eine Linie, wie der Ton um einen Ganzton steigt.'), () => {
    const { sc, s, A } = threeOnG();
    const C = onString(s, { 1: 7, 2: 8, 3: 9 });
    const three: Finger[] = [1, 2, 3];
    const shift = (t0: number, t1: number, to: Pose): void => {
      for (const f of three) sc.look(t0, f, 'move');
      sc.carry(t0, t1, to, (f) => (f === 4 ? 'rise' : 'slide'));
      for (const f of three) sc.look(t1, f, 'down');
    };
    sc.say(0.4, L('Ring finger on the G string, fret 7. Middle and index finger stand behind it on the same string.', 'Ringfinger auf der G-Saite im 7. Bund. Mittel- und Zeigefinger stehen dahinter auf derselben Saite.'));
    sc.say(0.9, L('First hear where it has to go: fret 9.', 'Hör zuerst, wo es hingehen soll: 9. Bund.'));
    shift(1.1, 1.9, C);
    sc.pluck(2.1, s, 9, 1.2);
    sc.hush(3.2, [s]);
    shift(3.2, 4.0, A);
    sc.say(4.2, L('Now fret 7. All three push the string aside, towards the thick strings; the wrist turns with them.', 'Jetzt der 7. Bund. Alle drei schieben die Saite zur Seite, zu den dicken Saiten hin; das Handgelenk dreht mit.'));
    const x = A.tips[3].x + 11;
    sc.ways.push({ pts: across(x, stringY(s) + 1, stringY(s) - WHOLE - 1), arrow: true, t0: 4.0, t1: 6.3 });
    sc.pull(5.1, 6.4, s, -WHOLE);
    pulledNote(sc, s, 4.6, 7, 7.7);
    // plucked once more for the way back: the picture stands still in between, and a sound cannot
    pulledNote(sc, s, 7.8, 7, 10.0, () => sc.pull(8.3, 9.4, s, 0));
    sc.say(7.1, L('There: a whole tone higher, the same note as fret 9. Hold it.', 'Da: einen Ganzton höher, derselbe Ton wie im 9. Bund. Halten.'));
    sc.say(7.4, L('Pluck again and let it back, still pressed, until the string is straight.', 'Noch einmal zupfen und zurücklassen, weiter gedrückt, bis die Saite wieder gerade liegt.'));
    sc.say(9.8, L('On an acoustic guitar half a tone is plenty: its strings are stiffer.', 'Auf der Akustikgitarre reicht ein Halbton: Ihre Saiten sind steifer.'));
    sc.length = 10.2;
    const f = sc.length + 0.02;
    sc.reset(f);
    const quick = (t: number): void => { sc.pull(t + 0.22, t + 0.5, s, -WHOLE); sc.pull(t + 1.35, t + 1.65, s, 0); pulledNote(sc, s, t, 7, t + 2.0); };
    quick(f + 0.4);
    quick(f + 2.5);
    sc.fast = { from: f, to: f + 4.6, rate: 1 };
    const cols = (t: number, up: number, back: number): Col[] => [{ t, notes: [{ s, fret: 7 }], join: 'bend' }, { t: up, notes: [{ s, fret: 9 }], text: '(9)', join: 'back', over: L('whole tone', 'Ganzton') }, { t: back, notes: [{ s, fret: 7 }] }];
    sc.pages = [{ from: -1, cols: [{ t: 2.1, notes: [{ s, fret: 9 }], over: L('goal', 'Ziel'), end: 3.2 }, ...cols(4.6, 6.4, 9.4)] }, { from: f, cols: cols(f + 0.4, f + 0.9, f + 2.0) }, { from: f + 2.4, cols: cols(f + 2.5, f + 3.0, f + 4.1) }];
    const semi = (on: number, off: number) => (t: number): number | null => (t < on || t > off ? null : semisOf(sc.aside(t)));
    const goal = { name: note(s, 9), at: 2 };
    const line = { name: note(s, 7), goal };
    // the still picture: the string bent, for that is what it is about
    const p = f + 40;
    sc.reset(p);
    sc.pull(p + 0.1, p + 1, s, -WHOLE);
    sc.still(p, cols(0, 0, 0).slice(0, 2).map((c) => ({ ...c, join: c.join === 'back' ? undefined : c.join })), 1);
    sc.poster = p + 30;
    sc.extra = pitchPicture([
      { ...line, from: -1, to: 4.0, semi: (t) => (t >= 2.1 && t <= 3.2 ? 2 : null) },
      { ...line, from: 4.0, to: 10.2, semi: (t) => (t > 7.6 && t < 7.8 ? null : semi(4.6, 9.9)(t)) },
      { ...line, from: f, to: f + 2.4, semi: semi(f + 0.4, f + 2.3) },
      { ...line, from: f + 2.4, to: f + 4.6, semi: semi(f + 2.5, f + 4.4) },
      { ...line, from: p - 0.4, to: p + 1.6, semi: (t) => semisOf(sc.aside(t)) },
    ], () => L('The pitch', 'Die Tonhöhe'));
    return sc;
  });
}

export function vibratoClip(): Clip {
  return travelClip('vibrato', L('Vibrato', 'Vibrato'), L('Three fingers stand on the G string at fret 7 and rock it a little aside and back, the same amount each time. Beside it a line shows the pitch rising a little and returning to the note.', 'Drei Finger stehen auf der G-Saite im 7. Bund und wiegen sie ein wenig zur Seite und zurück, jedes Mal gleich weit. Daneben zeigt eine Linie, wie der Ton ein wenig steigt und zu sich zurückkehrt.'), () => {
    const { sc, s, A } = threeOnG();
    const WIDE = 4.4;
    const rock = (t: number, period: number, n: number): number => {
      for (let i = 0; i < n; i++) { sc.pull(t + i * period, t + (i + 0.5) * period, s, -WIDE); sc.pull(t + (i + 0.5) * period, t + (i + 1) * period, s, 0); }
      return t + n * period;
    };
    sc.say(0.4, L('A bend in small: the same three fingers on one string. First pluck, and let the note stand.', 'Ein Bending im Kleinen: dieselben drei Finger auf einer Saite. Erst zupfen und den Ton stehen lassen.'));
    const x = A.tips[3].x + 11;
    const one = rock(2.0, 0.9, 3);
    pulledNote(sc, s, 1.05, 7, one + 0.7);
    sc.ways.push({ pts: across(x, stringY(s) + 1, stringY(s) - WIDE - 2.6), arrow: true, t0: 1.8, t1: one });
    sc.say(one + 0.5, L('The wrist rocks, the finger only passes it on: a little aside, and all the way back.', 'Das Handgelenk wiegt, der Finger gibt es nur weiter: ein wenig zur Seite und ganz zurück.'));
    const t = one + 1.15;
    const two = rock(t + 0.7, 0.62, 5);
    pulledNote(sc, s, t, 7, two + 0.7);
    sc.say(two + 0.5, L('The same way each time, slow and even. The note itself is where it always comes back to.', 'Jedes Mal gleich weit, langsam und gleichmäßig. Es kommt immer zum Ton selbst zurück.'));
    sc.length = two + 1.0;
    const f = sc.length + 0.02;
    sc.reset(f);
    const end = rock(f + 1.0, 0.21, 10);
    pulledNote(sc, s, f + 0.4, 7, end + 0.5);
    sc.fast = { from: f, to: end + 0.9, rate: 1 };
    const cols = (at: number): Col[] => [{ t: at, notes: [{ s, fret: 7 }], join: 'wave' }];
    sc.pages = [{ from: -1, cols: cols(1.05) }, { from: t - 0.2, cols: cols(t) }, { from: f, cols: cols(f + 0.4) }];
    const semi = (on: number, off: number) => (q: number): number | null => (q < on || q > off ? null : semisOf(sc.aside(q)));
    const line = { name: note(s, 7), goal: null, high: 0.6 };
    const p = f + 40;
    sc.reset(p);
    rock(p + 0.2, 0.5, 5);
    sc.pull(p + 2.7, p + 2.95, s, -WIDE);
    sc.still(p, cols(0), 0);
    sc.poster = p + 30;
    sc.extra = pitchPicture([
      { ...line, from: -1, to: t - 0.2, semi: semi(1.05, one + 0.6) },
      { ...line, from: t - 0.2, to: two + 0.9, semi: semi(t, two + 0.6) },
      { ...line, from: f, to: end + 0.9, semi: semi(f + 0.4, end + 0.5) },
      { ...line, from: p - 0.1, to: p + 2.95, semi: (q) => semisOf(sc.aside(q)) },
    ], () => L('The pitch', 'Die Tonhöhe'));
    return sc;
  });
}

/* ------------------------------------------------------------------ a power chord on its way */
const five = (frets: number[], fingers: number[]): Shape => ({ frets, fingers });
/** the strings of a shape struck together, and stopped again */
function strike(sc: Travel, t: number, frets: readonly number[], ends: number, pick = true): void {
  const on = [0, 1, 2, 3, 4, 5].filter((s) => frets[s] >= 0);
  sc.sound(t, on.map((s) => midi(s, frets[s])), 'strum', ends + 0.6, { ends });
  on.forEach((s, i) => sc.rung.push({ t: t + i * 0.014, s, fret: frets[s], a: 1, tau: 1.6 }));
  sc.hush(t + ends + 0.03, on);
  if (pick) sc.picked(t, on[0], on[on.length - 1]);
}

export function powerMoveClip(): Clip {
  return travelClip('power', L('A power chord on its way', 'Ein Powerchord wandert'), L('A hand holds a power chord with ring and little finger at fret 2, then slides up the neck in the same form: index finger at fret 3 for G5, at fret 5 for A5.', 'Eine Hand hält einen Powerchord mit Ring- und kleinem Finger im 2. Bund und rutscht dann in derselben Form den Hals hinauf: Zeigefinger im 3. Bund für G5, im 5. für A5.'), () => {
    const shapes = [five([0, 2, 2, -1, -1, -1], [0, 3, 4, 0, 0, 0]), five([3, 5, 5, -1, -1, -1], [1, 3, 4, 0, 0, 0]), five([5, 7, 7, -1, -1, -1], [1, 3, 4, 0, 0, 0])];
    const [E, G, A] = shapes.map((c) => fit(c));
    const poses = [E, G, A];
    const sc = start(E);
    sc.span = [-30, fretX(8) + 20];
    sc.way = [E.hand[0], A.hand[0]];
    const hold: Finger[] = [3, 4];
    /** the grip loosens, the whole form slides, and closes again on the beat */
    const go = (t0: number, t1: number, i: number, k: number): void => {
      const to = poses[k];
      const both = FINGERS.filter((f) => poses[i].tips[f].on && to.tips[f].on);
      for (const f of FINGERS) if (poses[i].tips[f].on || to.tips[f].on) { sc.look(t0, f, 'move'); sc.look(t1, f, to.tips[f].on ? 'down' : 'idle'); if (to.tips[f].on) sc.landings.push({ t: t1, f }); }
      sc.carry(t0, t1, to, (f) => (both.includes(f) ? 'slide' : 'rise'));
      sc.ties.push({ f: both, t0, t1: t1 + 0.12 });
      sc.shape(t1 - 0.02, shapes[k]);
    };
    const target = (i: number, k: number, t0: number, t1: number): void => {
      for (const f of FINGERS) if (poses[k].tips[f].on) {
        const q = poses[k].tips[f];
        sc.rings.push({ f, s: q.strings![0], x: q.x, kind: 'new', t0, t1: t1 - 0.12 });
        if (poses[i].tips[f].on) sc.ways.push({ pts: [0, 0.5, 1].map((u): P3 => [lerp(poses[i].tips[f].x, q.x, u), stringY(q.strings![0]), 1.6]), solid: true, t0, t1 });
      }
    };
    sc.say(0.4, L('E5: ring and little finger at fret 2, the low E string open.', 'E5: Ring- und kleiner Finger im 2. Bund, die tiefe E-Saite leer.'));
    strike(sc, 0.8, shapes[0].frets, 1.2);
    target(0, 1, 1.9, 3.6);
    sc.say(2.3, L('Loosen the grip, not the form: it slides up as one piece, and the index finger joins at fret 3.', 'Den Druck lösen, nicht die Form: Sie rutscht als Ganzes hoch, und der Zeigefinger kommt im 3. Bund dazu.'));
    go(2.6, 3.6, 0, 1);
    strike(sc, 3.65, shapes[1].frets, 1.2);
    target(1, 2, 4.9, 6.3);
    sc.say(5.2, L('Two frets on, the same again. The index finger names the chord: fret 3 is G, fret 5 is A.', 'Zwei Bünde weiter dasselbe. Der Zeigefinger gibt den Namen: 3. Bund G, 5. Bund A.'));
    go(5.5, 6.3, 1, 2);
    strike(sc, 6.35, shapes[2].frets, 1.4);
    sc.length = 7.9;
    const f = sc.length + 0.02;
    sc.reset(f, E, hold);
    sc.shape(f, shapes[0]);
    // eighths, short: the hand is under way between two strokes
    const beat = 0.5;
    const row = [0, 0, 1, 1, 2, 2, 1, 1, 0];
    row.forEach((k, i) => {
      const t = f + 0.5 + i * beat;
      if (i && row[i - 1] !== k) go(t - 0.2, t - 0.02, row[i - 1], k);
      strike(sc, t, shapes[k].frets, i + 1 < row.length ? (row[i + 1] === k ? 0.4 : 0.27) : 1.3);
    });
    sc.fast = { from: f, to: f + 0.5 + row.length * beat + 0.9, rate: 1 };
    const names = ['E5', 'G5', 'A5'];
    const col = (t: number, k: number, name = true): Col => ({ t, notes: [0, 1, 2].map((s) => ({ s, fret: shapes[k].frets[s] })), over: name ? names[k] : undefined });
    sc.pages = [{ from: -1, cols: [col(0.8, 0), col(3.65, 1), col(6.35, 2)] }, { from: f, cols: row.map((k, i) => col(f + 0.5 + i * beat, k, !i || row[i - 1] !== k)) }];
    const p = f + 40;
    sc.reset(p, G, [1, 3, 4]);
    sc.still(p, sc.pages[0].cols, 1);
    sc.shape(p, shapes[1]);
    sc.poster = p + 30;
    return sc;
  });
}

/* ------------------------------------------------------------------ one finger to a fret: the box and the spider */
const NOTHING: Shape = { frets: [-1, -1, -1, -1, -1, -1], fingers: [] };
/** the hand in its position before the first note: who plays waits above its fret */
function ready(hands: Hands, s: number, use: readonly Finger[], down: readonly Finger[] = []): Pose {
  const base = hands.pose(s);
  const tips = Object.fromEntries(FINGERS.map((f) => [f, down.includes(f) ? hands.on(s, f) : hands.over(s, f, use.includes(f))])) as Record<Finger, Tip>;
  return { ...base, tips, used: FINGERS.filter((f) => down.includes(f)) };
}
const placed = (s: number, down: readonly Finger[] = []): Record<Finger, { s: number; down: boolean }> => Object.fromEntries(FINGERS.map((f) => [f, { s, down: down.includes(f) }])) as Record<Finger, { s: number; down: boolean }>;
const poised = (sc: Travel, t: number, use: readonly Finger[], down: readonly Finger[] = []): void => { for (const f of FINGERS) sc.look(t, f, down.includes(f) ? 'down' : use.includes(f) ? 'wait' : 'idle'); };

/** A minor pentatonic at fret 5: string and fret, from the bottom to the top */
const BOX: [number, number][] = [[0, 5], [0, 8], [1, 5], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [4, 5], [4, 8], [5, 5], [5, 8]];
export function boxClip(): Clip {
  return travelClip('box', L('The box: one finger to a fret', 'Der Kasten: ein Finger pro Bund'), L('A hand at fret 5. Index, ring and little finger play the A minor pentatonic, two notes on every string from the low E to the high e; the index finger always plays fret 5.', 'Eine Hand im 5. Bund. Zeige-, Ring- und kleiner Finger spielen die A-Moll-Pentatonik, zwei Töne auf jeder Saite von der tiefen E- bis zur hohen e-Saite; der Zeigefinger spielt immer den 5. Bund.'), () => {
    const hands = overStrings(5);
    const use: Finger[] = [1, 3, 4];
    const home = ready(hands, 0, use);
    const sc = new Travel(home, NOTHING);
    poised(sc, 1.0, use);
    sc.span = [fretX(4) - 20, fretX(10) + 12];
    sc.share = 0.36;
    const steps = (list: [number, number][], t: number, gap: number, wait: Record<number, number> = {}): Step[] => {
      let at = t - gap;
      return list.map(([s, fret], i) => ({ s, fret, f: (fret - 4) as Finger, t: (at += gap + (wait[i] ?? 0)) }));
    };
    // first the places alone, each with the number of its finger; then the hand comes
    sc.map = BOX.map(([s, fret]) => ({ s, x: hands.on(s, (fret - 4) as Finger).x, f: (fret - 4) as Finger, root: note(s, fret) === 'A' }));
    sc.mapA = (t) => 1 - ease((t - 0.75) / 0.45);
    sc.presence = (t) => ease((t - 0.7) / 0.6);
    sc.say(0.4, L('A minor pentatonic at fret 5: twelve places, the number is the finger. Blue is the A.', 'A-Moll-Pentatonik im 5. Bund: zwölf Plätze, die Zahl ist der Finger. Blau ist das A.'));
    sc.say(1.5, L('Index finger fret 5, little finger fret 8. The index finger stays down meanwhile.', 'Zeigefinger 5. Bund, kleiner Finger 8. Bund. Der Zeigefinger bleibt so lange liegen.'));
    const slow = steps(BOX, 2.0, 0.72, { 2: 0.9, 4: 0.7 });
    sc.play(slow, hands, placed(0), { keep: 1, use });
    sc.say(slow[1].t + 0.75, L('On the next string the ring finger plays fret 7. The middle finger waits over fret 6.', 'Auf der nächsten Saite spielt der Ringfinger den 7. Bund. Der Mittelfinger wartet über dem 6.'));
    sc.say(slow[3].t + 0.65, L('The hand stays where it is. Only the fingers go from string to string.', 'Die Hand bleibt in ihrer Lage. Nur die Finger gehen von Saite zu Saite.'));
    const last = slow[slow.length - 1].t;
    sc.length = last + 1.4;
    const f = sc.length + 0.02;
    sc.reset(f, home, []);
    poised(sc, f, use);
    const down = [...BOX].reverse().slice(1);
    const quick = steps([...BOX, ...down], f + 0.6, 0.23);
    sc.play(quick, hands, placed(0), { keep: 1, use });
    sc.fast = { from: f, to: quick[quick.length - 1].t + 1.4, rate: 1 };
    const cols = (list: Step[]): Col[] => list.map((n) => ({ t: n.t, notes: [{ s: n.s, fret: n.fret }] }));
    sc.pages = [{ from: -1, cols: cols(slow) }, { from: f, cols: cols(quick.slice(0, 12)) }, { from: quick[12].t - 0.1, cols: cols(quick.slice(12)) }];
    const p = f + 40;
    sc.reset(p, ready(hands, 1, use, [1, 3]), [1, 3]);
    poised(sc, p + 0.01, use, [1, 3]);
    sc.still(p, sc.pages[0].cols, 3);
    sc.poster = p + 30;
    return sc;
  });
}

/** A pattern of four fingers, string by string. frets: in the order they are played; the lowest is the index finger's. */
export function spiderClip(frets: number[] = [1, 2, 3, 4]): Clip {
  // a pattern given as steps from the index finger is shown at the fifth fret
  const low = Math.min(...frets);
  const list = low < 1 ? frets.map((v) => v - low + 5) : frets;
  const lo = Math.min(...list);
  const key = list.join('-');
  const finger = (fret: number): Finger => clamp(fret - lo + 1, 1, 4) as Finger;
  return travelClip(`spider|${key}`, L(`The spider: ${list.map(finger).join(' ')}`, `Die Spinne: ${list.map(finger).join(' ')}`), L(`Four fingers on four frets next to each other, from fret ${lo}. They play one after the other and then go over to the next string one by one; the others stay down until it is their turn.`, `Vier Finger auf vier Bünden nebeneinander, ab dem ${lo}. Bund. Sie spielen nacheinander und gehen dann einer nach dem anderen auf die nächste Saite; die übrigen bleiben liegen, bis sie dran sind.`), () => {
    const hands = overStrings(lo);
    const use = FINGERS.filter((f) => list.some((v) => finger(v) === f));
    const home = ready(hands, 0, use);
    const sc = new Travel(home, NOTHING);
    poised(sc, -1, use);
    sc.span = lo <= 2 ? [-13.5, fretX(lo + 5) + 8] : [fretX(lo - 1) - 20, fretX(lo + 5) + 12];
    sc.share = 0.36;
    const rows = [0, 1, 2];
    const steps = (t: number, gap: number, rest: number[]): Step[] => {
      let at = t - gap;
      return rows.flatMap((s, i) => list.map((fret, k): Step => ({ s, fret, f: finger(fret), t: (at += gap + (k ? 0 : rest[i])) })));
    };
    const up = list.every((v, i) => !i || v > list[i - 1]);
    const down = list.every((v, i) => !i || v < list[i - 1]);
    const slow = steps(1.0, 0.68, [0, 0.9, 0.75]);
    sc.play(slow, hands, placed(0), { use });
    const n = list.length;
    sc.say(0.5, L(`One finger to a fret: the index finger at ${lo}, the little finger at ${lo + 3}. Each waits close above its place.`, `Ein Finger pro Bund: der Zeigefinger im ${lo}., der kleine im ${lo + 3}. Jeder wartet dicht über seinem Platz.`));
    sc.say(slow[n - 1].t + 0.65, up ? L('All four are still down. Now only the index finger goes to the next string.', 'Alle vier liegen noch. Jetzt geht nur der Zeigefinger auf die nächste Saite.')
      : down ? L('A finger leaves only when the next lower one sounds. On to the next string.', 'Ein Finger geht erst, wenn der nächsttiefere klingt. Weiter auf die nächste Saite.')
        : L('Whoever is not in the way stays down. On to the next string.', 'Wer nicht im Weg ist, bleibt liegen. Weiter auf die nächste Saite.'));
    sc.say(slow[2 * n - 1].t + 0.6, up ? L('Finger by finger, the others stay until it is their turn. Small ways, no higher than the string.', 'Finger für Finger, die anderen bleiben, bis sie dran sind. Kleine Wege, kaum höher als die Saite.') : L('Small ways: no finger lifts higher than it has to.', 'Kleine Wege: Kein Finger hebt höher ab, als er muss.'));
    sc.length = slow[slow.length - 1].t + 1.3;
    const f = sc.length + 0.02;
    sc.reset(f, home, []);
    poised(sc, f, use);
    const quick = steps(f + 0.6, 0.26, [0, 0, 0]);
    sc.play(quick, hands, placed(0), { use });
    sc.fast = { from: f, to: quick[quick.length - 1].t + 1.5, rate: 1 };
    const cols = (a: Step[]): Col[] => a.map((q) => ({ t: q.t, notes: [{ s: q.s, fret: q.fret }] }));
    sc.pages = [{ from: -1, cols: cols(slow) }, { from: f, cols: cols(quick) }];
    // the still picture: all four on their frets
    const p = f + 40;
    sc.reset(p, hands.pose(1), use);
    sc.still(p, sc.pages[0].cols, 2 * n - 1);
    sc.poster = p + 30;
    return sc;
  });
}

/* ------------------------------------------------------------------ a change of position */
export function shiftClip(): Clip {
  return travelClip('shift', L('Changing position', 'Lagenwechsel'), L('A hand plays frets 3 and 5 on the A string, then slides along it with the index finger to fret 7 and plays on from there. A small picture shows the neck from behind: the thumb goes along.', 'Eine Hand spielt den 3. und 5. Bund auf der A-Saite, rutscht dann mit dem Zeigefinger zum 7. Bund und spielt von dort weiter. Ein kleines Bild zeigt den Hals von hinten: Der Daumen geht mit.'), () => {
    const s = 1;
    const A = overStrings(3);
    const B = overStrings(7);
    const use: Finger[] = [1, 3];
    const next: Finger[] = [1, 2, 4];
    const home = ready(A, s, use);
    const sc = new Travel(home, NOTHING);
    poised(sc, -1, use);
    sc.span = [fretX(2) - 14, fretX(11) + 14];
    sc.share = 0.32;
    sc.way = [A.hand(s)[0], B.hand(s)[0]];
    sc.showThumb(-2, 1e6);
    const from = ready(A, s, use, [1]);
    const to = ready(B, s, next, [1]);
    /** the ring finger lifts, the index finger leads along its string, and the thumb goes with the hand */
    const go = (t0: number, t1: number, a: Pose, b: Pose, who: readonly Finger[]): void => {
      sc.hush(t0 + 0.03, [s]);
      for (const f of FINGERS) if (f !== 1) sc.look(t0, f, 'idle');
      sc.look(t0, 1, 'move');
      sc.slide(t0, t1, 1, a, b, null);
      sc.carry(t0, t1, b, (f) => (f === 1 ? 'slide' : 'rise'));
      sc.look(t1, 1, 'down');
      sc.landings.push({ t: t1, f: 1 });
      for (const f of who) if (f !== 1) sc.look(t1, f, 'wait');
    };
    const line = (list: [number, Finger, number][]): Step[] => list.map(([fret, f, t]) => ({ s, fret, f, t }));
    const first = line([[3, 1, 1.0], [5, 3, 1.7]]);
    sc.say(0.4, L('The hand lies at fret 3: index finger 3, ring finger 5. The tune goes on at fret 7, out of reach.', 'Die Hand liegt im 3. Bund: Zeigefinger 3, Ringfinger 5. Weiter geht es im 7. Bund, außer Reichweite.'));
    sc.play(first, A, placed(s), { use });
    sc.rings.push({ f: 1, s, x: to.tips[1].x, kind: 'new', t0: 1.9, t1: 3.75, lead: true });
    sc.ways.push({ pts: [0, 0.5, 1].map((u): P3 => [lerp(from.tips[1].x, to.tips[1].x, u), stringY(s), 1.6]), solid: true, t0: 1.9, t1: 3.85 });
    sc.say(2.5, L('The index finger leads: it stays on its string, light, and slides to fret 7. The thumb goes along.', 'Der Zeigefinger führt: Er bleibt auf seiner Saite, ganz leicht, und rutscht in den 7. Bund. Der Daumen geht mit.'));
    go(2.8, 3.88, from, to, next);
    sc.play(line([[7, 1, 3.9], [8, 2, 5.0], [10, 4, 5.7]]), B, placed(s, [1]), { use: next });
    sc.say(4.5, L('Thumb and fingers lie opposite each other again, as before. From here the next notes are close.', 'Daumen und Finger liegen sich wieder gegenüber wie vorher. Von hier sind die nächsten Töne nah.'));
    sc.say(6.6, L('A thumb that stays behind usually makes the hand stretch and tire.', 'Bleibt der Daumen zurück, muss sich die Hand meistens strecken und wird müde.'));
    sc.length = 7.0;
    const f = sc.length + 0.02;
    sc.reset(f, home, []);
    poised(sc, f, use);
    const g = 0.36;
    const at = (i: number): number => f + 0.6 + i * g;
    sc.play(line([[3, 1, at(0)], [5, 3, at(1)]]), A, placed(s), { use });
    go(at(2) - 0.24, at(2) - 0.02, from, to, next);
    sc.play(line([[7, 1, at(2)], [8, 2, at(3)], [10, 4, at(4)], [8, 2, at(6)], [7, 1, at(7)]]), B, placed(s, [1]), { use: next });
    // back: the ring finger is already over its fret when the hand arrives
    go(at(8) - 0.26, at(8) - 0.02, to, ready(A, s, use, [1, 3]), use);
    sc.play(line([[5, 3, at(8)], [3, 1, at(9)]]), A, placed(s, [1, 3]), { use });
    sc.fast = { from: f, to: at(9) + 1.5, rate: 1 };
    const col = (fret: number, t: number): Col => ({ t, notes: [{ s, fret }] });
    sc.pages = [{ from: -1, cols: [col(3, 1.0), col(5, 1.7), col(7, 3.9), col(8, 5.0), col(10, 5.7)] }, { from: f, cols: [3, 5, 7, 8, 10, 8, 7, 5, 3].map((fret, i) => col(fret, at(i < 5 ? i : i + 1 > 9 ? 9 : i + 1))) }];
    const p = f + 40;
    sc.reset(p, to, [1]);
    poised(sc, p + 0.01, next, [1]);
    sc.still(p, sc.pages[0].cols, 2);
    sc.rings.push({ f: 1, s, x: from.tips[1].x, kind: 'old', t0: p, t1: p + 99 });
    sc.poster = p + 30;
    sc.turnsRound = true;
    sc.extra = thumbBehind(() => sc.shown!.thumb.x, sc.span[0] + 22, sc.span[1] - 40, () => L('The neck from behind', 'Der Hals von hinten'));
    return sc;
  });
}

/* ------------------------------------------------------------------ letting go to stop the strings */
export function dampClip(): Clip {
  return travelClip('damp', L('Let go, and it is silent', 'Loslassen, und es ist still'), L('A hand holds a power chord. When its fingers stop pressing but stay on the strings, the strings lift off the wires and fall silent. Open strings are stopped by the index finger, which lies down across them.', 'Eine Hand hält einen Powerchord. Wenn die Finger nicht mehr drücken, aber auf den Saiten bleiben, heben sich die Saiten von den Stäbchen und verstummen. Leere Saiten bremst der Zeigefinger, der sich quer darüberlegt.'), () => {
    const shape = five([5, 7, 7, -1, -1, -1], [1, 3, 4, 0, 0, 0]);
    const pose = fit(shape);
    const sc = start(pose, shape);
    sc.span = [fretX(4) - 20, fretX(9) + 14];
    sc.share = 0.42;
    const own = pose.used;
    const LIFT = 3.5;
    const press: { t: number; down: number }[] = [{ t: -1, down: 1 }];
    const grip = (t0: number, t1: number, down: boolean): void => {
      press.push({ t: t0, down: down ? 1 : 0 });
      for (const f of own) { sc.look(t0, f, down ? 'move' : 'wait'); sc.move(f, t0, t1, down ? pose.tips[f] : { ...pose.tips[f], z: pressZ(f) + LIFT, on: 0 }, 'rise'); if (down) sc.look(t1, f, 'down'); }
    };
    sc.sideOf = { s: 1, f: 3, fret: 7 };
    sc.say(0.4, L('Strum. Then only the pressure goes; the fingers stay on the strings.', 'Anschlagen. Dann geht nur der Druck weg; die Finger bleiben auf den Saiten.'));
    strike(sc, 0.8, shape.frets, 1.3);
    grip(2.0, 2.3, false);
    sc.say(3.0, L('The string has come off the wire, and the soft fingertip stops it.', 'Die Saite hat sich vom Stäbchen gelöst, und die weiche Fingerkuppe bremst sie.'));
    grip(3.3, 3.6, true);
    strike(sc, 3.8, shape.frets, 0.5);
    grip(4.25, 4.45, false);
    grip(4.8, 5.0, true);
    strike(sc, 5.2, shape.frets, 0.5);
    grip(5.65, 5.85, false);
    sc.say(6.4, L('That makes rests: press and let go in time, and the hand never leaves its place.', 'So entstehen Pausen: im Takt drücken und loslassen, und die Hand verlässt ihren Platz nie.'));
    // open strings are not held by anybody: the index finger lies down across all of them
    const flat = fit(five([5, 7, 7, 5, 5, 5], [1, 3, 4, 1, 1, 1]));
    const open = five([5, 7, 7, 0, 0, 0], [1, 3, 4, 0, 0, 0]);
    sc.shape(6.7, open);
    strike(sc, 6.9, [-1, -1, -1, 0, 0, 0], 1.75);
    sc.say(7.5, L('Open strings ring on, nobody holds them. The index finger lies down across them, without pressing.', 'Leere Saiten klingen weiter, sie hält ja keiner. Der Zeigefinger legt sich quer darüber, ohne zu drücken.'));
    for (const f of FINGERS) sc.move(f, 7.9, 8.6, { ...flat.tips[f], strings: pose.tips[f].strings, z: flat.tips[f].z + (own.includes(f) ? LIFT : 0), on: 0 }, 'rise');
    sc.turn(7.9, 8.6, flat.hand);
    sc.thumbTo(7.9, 8.6, thumbFor(flat));
    sc.look(7.9, 1, 'move');
    sc.look(8.6, 1, 'wait');
    sc.length = 9.4;
    const f = sc.length + 0.02;
    sc.reset(f);
    sc.shape(f, shape);
    press.push({ t: f, down: 1 });
    for (let i = 0; i < 6; i++) { const t = f + 0.4 + i * 0.55; if (i) grip(t - 0.12, t - 0.02, true); strike(sc, t, shape.frets, 0.24); grip(t + 0.2, t + 0.28, false); }
    sc.fast = { from: f, to: f + 0.4 + 6 * 0.55 + 0.5, rate: 1 };
    const p = f + 40;
    sc.reset(p);
    press.push({ t: p, down: 1 });
    sc.poster = p + 30;
    sc.beside = (g, box, t, look) => {
      const now = sc.at(t, look.still);
      let a = 1;
      let b = 1;
      let at = -9;
      for (const q of press) if (q.t <= t) { a = b; b = q.down; at = q.t; }
      if (now.side && now.sideSol) sideIn(g, { ...now.m, sol: { ...now.m.sol, 3: now.sideSol } }, { ...now.side, down: lerp(a, b, ease((t - at) / 0.25)) }, 7, box, look);
    };
    return sc;
  });
}
