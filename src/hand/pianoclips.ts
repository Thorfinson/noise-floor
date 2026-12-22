/**
 * The moving hand at the piano: every picture a screen can ask for, as a clip for the stage (ui/handstage.ts).
 *
 *   const { keyChangeClip } = await import('../hand/pianoclips');
 *   handStage(box, keyChangeClip('C', 'G'));
 *
 * Loading this file starts getting the hand ready; whoever knows that a picture is coming imports it early. A clip
 * draws at once, with keys, finger numbers and paths, and the hand comes up in it as soon as it can be painted
 * (piano/ready.ts). look.hand === false is that first version, for good.
 *
 * What is said is made from what the fingers do (music/keyway.ts for a change of chord). It says how something is
 * done, never that the player does it wrong: nobody here sees a hand. Where teachers disagree (how round the fingers,
 * the exact moment a joined note lets go) it shows a usual way and claims no more than that.
 *
 * Where the stops lie. The picture stands still for as long as a sentence is read, and a piano dies away meanwhile.
 * So a sentence comes just before the movement it speaks of, and never between two notes that are to be heard as one
 * going into the next, or as leaving a hole.
 */
import { L } from '../core/i18n';
import { nearWay, rootShape, sayMoves, type Side } from '../music/keyway';
import { chordName, isBlackKey, noteName, whiteStep, type KeyChord } from '../music/theory';
import type { Clip, Look, Sound, Stop } from '../ui/handstage';
import { change, fiveFrom, run, strike, track, type Movement, type Played } from './piano/motion';
import { bodyReady, forget, handExpected, handReady, handsNow, remember } from './piano/ready';
import { clamp, ease, grip, midiAtStep, type Grip } from './piano/skeleton';
import { sit } from './piano/skin';
import { COLOR, drawSide, drawSitting, drawStrokes, drawTop, drawWrist, makeRoom, planOf, text, type Rect, type SeatId, type SideLook, type TopScene } from './piano/view';

export { handReady };
if (typeof document !== 'undefined') void handReady();

type Hands = ReturnType<typeof handsNow>;
/**
 * Hands a clip its drawing, and keeps in mind what was drawn where, so that the hand can come up in it later. room:
 * whether the picture keeps a place free for what is shown only with the hand. That is settled when a clip is drawn
 * for the first time and stays so, because nothing may move when the hand comes, or goes.
 */
export function withHands(paint: (g: CanvasRenderingContext2D, t: number, look: Look, hands: Hands, room: boolean) => void): Clip['draw'] {
  let room: boolean | null = null;
  return function draw(g, t, look) {
    if (look.hand) remember(g, () => draw(g, t, look));
    else forget(g);
    paint(g, t, look, look.hand ? handsNow() : null, look.hand && (room ??= handExpected()));
  };
}
const list = (w: string[]): string => (w.length > 1 ? `${w.slice(0, -1).join(', ')} ${L('and', 'und')} ${w[w.length - 1]}` : w[0] ?? '');
/** the name of a key without its octave */
const key = (m: number): string => noteName(m).replace(/-?\d+$/, '');
const byFinger = (c: KeyChord): { f: number; name: string; midi: number }[] => c.midis.map((midi, i) => ({ midi, f: c.fingers[i], name: c.keys[i] })).sort((a, b) => a.f - b.f);
/** "thumb on C, 3 on E and 5 on G" */
const fingersOn = (c: KeyChord): string => list(byFinger(c).map((x) => `${x.f === 1 ? L('thumb', 'Daumen') : x.f} ${L('on', 'auf')} ${x.name}`));
const handWord = (hand: Side): string => (hand === 'left' ? L('left hand', 'linke Hand') : L('right hand', 'rechte Hand'));
const gripOf = (c: KeyChord, hand: Side): Grip => grip(c.midis.map((m, i) => ({ key: m, fg: c.fingers[i] })), hand === 'left');
const names = (...cs: KeyChord[]): Map<number, string> => new Map(cs.flatMap((c) => c.midis.map((m, i): [number, string] => [m, c.keys[i]])));

/** The picture from above with a look from the side beside it for as long as it explains something. */
function drawBoth(g: CanvasRenderingContext2D, t: number, look: Look, hands: Hands, room: boolean, sc: TopScene, side: { mv: Movement; look: SideLook; show: number } | null): void {
  const plan = planOf(look.w, look.h, !!side && room);
  drawTop(g, plan, sc, t, look.dpr, hands);
  if (!side || !hands || !plan.side || side.show * hands.alpha <= 0) return;
  makeRoom(g, plan.side, side.show * hands.alpha, plan.wide ? 'left' : 'top');
  drawSide(g, plan.side, side.mv, t, look.dpr, hands, side.look, { label: sc.label, lit: sc.lit, wash: '#8fa7a8', alpha: side.show });
}

/**
 * One chord: touch the keys, sink through a loose wrist, stop pressing, let go. id: any chord the app has, with the
 * keys and fingers of pianoChord; the left hand plays the same chord an octave lower.
 */
export function keyChordClip(id: string, hand: Side = 'right'): Clip {
  const c = rootShape(id, hand), g = gripOf(c, hand), mv = strike(g), T = mv.T, name = chordName(id, true), black = c.midis.filter(isBlackKey).length;
  const sc: TopScene = { mv, label: names(c), lit: () => c.midis, busy: () => c.fingers.map((f) => f - 1), on: [T.float] };
  const stops: Stop[] = [
    { t: 0.3, say: L(`Touch all the keys first: ${fingersOn(c)}.`, `Berühr zuerst alle Tasten: ${fingersOn(c)}.`) },
    ...(black ? [{ t: 0.7, say: L(`For the black ${black > 1 ? 'keys' : 'key'} the whole hand slides in towards the lid.`, `Für die ${black > 1 ? 'schwarzen Tasten' : 'schwarze Taste'} rückt die ganze Hand zum Deckel hin.`) }] : []),
    { t: T.sink - 0.04, say: L('Let the arm sink through a loose wrist: one sound.', 'Lass den Arm sinken, das Handgelenk gibt locker nach: ein Klang.') },
    { t: T.float + 0.1, say: L('It sounds. Stop pressing, just hold the keys down.', 'Der Akkord klingt. Drück nicht weiter, halt die Tasten nur unten.') },
    { t: T.lift, say: L('Let go, all fingers at once.', 'Lass los, alle Finger zugleich.') },
  ];
  // what the wrist does is seen from the side only: that picture comes before the arm sinks and goes when the keys are held
  const show = (t: number): number => ease((t - 0.72) / 0.22) * (1 - ease((t - T.off + 0.4) / 0.3));
  const side: SideLook = { az: -98, el: 8, wide: 285, high: 140, cy: g.hand.o[1] + 42, cz: 24, before: 0, after: 2, keys: c.midis, level: g };
  const rest = T.off - 0.05;
  return {
    title: L(`${name} at the piano`, `${name} am Klavier`),
    alt: L(`The ${handWord(hand)} on the keys of ${name}: ${fingersOn(c)}.`, `Die ${handWord(hand)} auf den Tasten von ${name}: ${fingersOn(c)}.`),
    length: T.end, stops, rest,
    sounds: [{ t: T.down, midis: c.midis, kind: 'keys', dur: T.off - T.down }],
    fast: { from: T.sink - 0.2, to: T.off - 0.05, rate: 1.6 },
    draw: withHands((ctx, t, look, hands, room) => drawBoth(ctx, t, look, hands, room, sc, { mv, look: side, show: t === rest ? 0 : show(t) })),
  };
}

/** From one chord to the next, the near way: what stays, where each finger goes, the stop over the new keys. */
export function keyChangeClip(from: string, to: string, hand: Side = 'right'): Clip {
  const [a, b] = nearWay(from, to, hand), A = chordName(from, true), B = chordName(to, true);
  const mv = change(gripOf(a, hand), gripOf(b, hand)), T = mv.T;
  const fa = a.fingers.map((f) => f - 1), fb = b.fingers.map((f) => f - 1), here = [0, 1, 2, 3, 4];
  const rest = T.end;
  const sc: TopScene = {
    mv, label: names(a, b), before: { until: T.look, label: names(b, a) },
    lit: (t) => (t < T.look ? a.midis : b.midis),
    busy: (t) => (t < T.up + 0.1 ? fa : fb),
    on: [T.down + 0.7, rest],
    ways: {
      from: T.down + 0.7, to: rest, stay: mv.keep, old: here.map((f) => fa.includes(f)), next: here.map((f) => fb.includes(f)),
      show: (t) => ease((t - T.look) / 0.3),
      quiet: (t) => 1 - 0.45 * ease((t - T.wait) / 0.3),
    },
  };
  return {
    title: L(`From ${A} to ${B}`, `Von ${A} zu ${B}`),
    alt: L(`The ${handWord(hand)} on ${B}: ${fingersOn(b)}. Coming from ${A}: ${sayMoves(a, b)}`, `Die ${handWord(hand)} auf ${B}: ${fingersOn(b)}. Von ${A} aus: ${sayMoves(a, b)}`),
    length: T.end, rest,
    stops: [
      { t: T.down + 0.3, say: L(`${A}: ${fingersOn(a)}.`, `${A}: ${fingersOn(a)}.`) },
      { t: T.look + 0.4, say: sayMoves(a, b) },
      { t: T.wait - 0.15, say: L('Stop over the new keys. Every finger there? Then play.', 'Halt über den neuen Tasten an. Sind alle Finger da? Dann spiel.') },
      { t: T.down2 + 0.3, say: L(`${B}, all fingers together. Make the stop shorter each time.`, `${B}, alle Finger zusammen. Mach den Halt jedes Mal kürzer.`) },
    ],
    sounds: [{ t: T.down, midis: a.midis, kind: 'keys', dur: T.off - T.down }, { t: T.down2, midis: b.midis, kind: 'keys', dur: T.end - T.down2 }],
    fast: { from: 0.1, to: T.end },
    draw: withHands((ctx, t, look, hands, room) => drawBoth(ctx, t, look, hands, room, sc, null)),
  };
}

// ───────────────────────── the scale of C, where five fingers have to do for eight keys

const BEAT = 1.0;
/** away from the thumb: right hand upwards, left hand downwards; over: the way back */
function scale(hand: Side, over: boolean): Played[] {
  const fg = [1, 2, 3, 1, 2, 3, 4, 5], seq = fg.map((f, i) => ({ key: midiAtStep(whiteStep(60) + (hand === 'left' ? -i : i)), fg: f }));
  if (over) seq.reverse();
  return seq.map((n, i) => ({ ...n, on: 1 + i * BEAT, off: 1 + (i + 1) * BEAT }));
}
function crossing(hand: Side, over: boolean): Clip {
  const notes = scale(hand, over), mv = run(notes, { left: hand === 'left', beat: BEAT, tail: 0.9 }), n = notes.map((x) => key(x.key));
  const at = (i: number, f: number): number => notes[i].on + f * BEAT;
  // the step at which the hand crosses: the thumb plays the 4th key on the way out, the third finger the 6th on the way back
  const c = over ? 5 : 3, label = new Map(notes.map((x) => [x.key, key(x.key)]));
  const now = (t: number): Played[] => [...notes.filter((x) => t >= x.on - 0.1 && t < x.off), ...notes.filter((x) => x.on > t).slice(0, 1)];
  // out: the thumb sets out two keys early; back: it comes out from under the third finger. That is what the picture
  // is about, so the thumb has its number meanwhile, though it is not its turn to play
  const [setOut, there] = over ? [at(5, 0), at(5, 0.9)] : [at(1, 0.2), at(3, 0)], onWay = (t: number): boolean => t >= setOut && t < there;
  const sc: TopScene = { mv, label, xray: true, lit: (t) => now(t).map((x) => x.key), busy: (t) => [...now(t).map((x) => x.fg - 1), ...(onWay(t) ? [0] : [])] };
  const side: SideLook = { az: -64, el: 8, wide: 240, high: 128, cy: -30, cz: 22, before: 0, after: 0, keys: notes.map((x) => x.key), noBlack: true, follow: true, numbers: [0, 1, 2, 3, 4], more: (t) => (onWay(t) ? [0] : []) };
  const show = (t: number): number => ease((t - at(c - 2, 0.05)) / 0.3) * (1 - ease((t - at(c, 0.7)) / 0.3));
  const rest = over ? at(c - 1, 0.62) : at(c - 1, 0.6);
  const stops: Stop[] = over
    ? [
        { t: at(0, 0.3), say: L('Five fingers down to the thumb, and three keys are still to come.', 'Fünf Finger bis zum Daumen, und drei Tasten kommen noch.') },
        { t: at(4, 0.2), say: L(`The thumb holds ${n[4]} and stays down.`, `Der Daumen hält ${n[4]} und bleibt unten.`) },
        { t: at(4, 0.66), say: L(`The third finger crosses over to ${n[5]}, low over the thumb. The arm goes with it.`, `Der dritte Finger setzt über auf ${n[5]}, flach über den Daumen. Der Arm geht mit.`) },
        { t: at(5, 0.4), say: L(`Finger 3 plays ${n[5]}, and the thumb slips out.`, `Finger 3 spielt ${n[5]}, und der Daumen kommt darunter hervor.`) },
        { t: at(7, 0.3), say: L(`2, 1, and you are on ${n[7]}.`, `2, 1, und du bist auf ${n[7]}.`) },
      ]
    : [
        { t: at(0, 0.3), say: L(`Five fingers, but eight keys. After finger 3 the thumb has to be on ${n[3]}.`, `Fünf Finger, aber acht Tasten. Nach Finger 3 muss der Daumen auf ${n[3]} sein.`) },
        { t: at(1, 0.8), say: L(`While finger 2 plays ${n[1]}, the thumb is already on its way.`, `Während der zweite Finger ${n[1]} spielt, ist der Daumen schon unterwegs.`) },
        { t: at(2, 0.6), say: L(`While the third finger plays ${n[2]}, the thumb waits over ${n[3]}.`, `Während der dritte Finger ${n[2]} spielt, wartet der Daumen schon über ${n[3]}.`) },
        { t: at(2, 0.85), say: L('The thumb sinks. The arm glides along, nothing twists.', 'Der Daumen sinkt. Der Arm gleitet mit, nichts verdreht sich.') },
        { t: at(4, 0.4), say: L('And there are five keys under five fingers again.', 'Und schon liegen wieder fünf Tasten unter fünf Fingern.') },
      ];
  return {
    title: over ? L('The third finger crosses over', 'Der dritte Finger setzt über') : L('The thumb passes under', 'Der Daumen setzt unter'),
    alt: over
      ? L(`The ${handWord(hand)} in the scale of C: the thumb holds ${n[4]} while the third finger crosses over it to ${n[5]}.`, `Die ${handWord(hand)} in der C-Dur-Tonleiter: Der Daumen hält ${n[4]}, während der dritte Finger über ihn hinweg auf ${n[5]} geht.`)
      : L(`The ${handWord(hand)} in the scale of C: while the third finger plays ${n[2]}, the thumb waits under the hand over ${n[3]}.`, `Die ${handWord(hand)} in der C-Dur-Tonleiter: Während der dritte Finger ${n[2]} spielt, wartet der Daumen unter der Hand über ${n[3]}.`),
    length: mv.dur, stops, rest,
    sounds: notes.map((x) => ({ t: x.on, midis: [x.key], kind: 'keys' as const, dur: x.off - x.on })),
    fast: { from: 0.8, to: mv.dur - 0.4, rate: 2.2 },
    draw: withHands((g, t, look, hands, room) => drawBoth(g, t, look, hands, room, sc, { mv, look: side, show: show(t) })),
  };
}
/** The thumb passes under: right hand upwards, left hand downwards. */
export const thumbUnderClip = (hand: Side = 'right'): Clip => crossing(hand, false);
/** The third finger crosses over the thumb, on the way back. */
export const thirdOverClip = (hand: Side = 'right'): Clip => crossing(hand, true);

// ───────────────────────── one key after the other, and what lies between them

/**
 * Joined notes: D stays down until E has sounded. fault: afterwards the same with a gap between the notes, or with
 * the old one held so long that both sound. Seen from the side, with the sound of each key as a stroke below.
 */
export function joinedClip(fault?: 'gap' | 'smear'): Clip {
  const beat = 1.35, pre = 0.6, RAMP = 0.24;
  const make = (hold: number): Played[] => [62, 64, 62].map((k, i) => ({ key: k, fg: k === 62 ? 2 : 3, on: pre + i * beat, off: pre + i * beat + beat * (i === 2 ? 0.9 : hold) }));
  const play = (notes: Played[]): Movement => run(notes, { beat, tail: 0.7, ramp: RAMP, rest: { 0: [-80, 84, -22] }, hold: fiveFrom(60, false) });
  // the old key begins to rise a moment after the new one has reached the bottom
  const good = make(1.05), bad = fault ? make(fault === 'gap' ? 0.55 : 1.6) : null, first = play(good), second = bad && play(bad);
  const half = first.dur, label = new Map([[62, key(62)], [64, key(64)]]), D = key(62), E = key(64);
  const side: SideLook = { az: -68, el: 21, wide: 235, high: 128, cy: -6, cz: 18, before: 0, after: 2, keys: [62, 64], noBlack: true, numbers: [1, 2], more: () => [1, 2], names: true };
  const named = { gap: L('With gaps', 'Mit Lücken'), smear: L('Smeared', 'Verschmiert') };
  const stops: Stop[] = [
    { t: pre - RAMP - 0.02, say: L(`Finger 2 is on ${D}, and finger 3 already waits on ${E}.`, `Finger 2 liegt auf ${D}, und Finger 3 wartet schon auf ${E}.`) },
    { t: pre + beat + 0.03, say: L(`Let go of ${D} only when ${E} sounds.`, `Lass ${D} erst los, wenn ${E} klingt.`) },
    { t: pre + beat * 2 + 0.03, say: L('One note runs into the next.', 'Ein Ton geht in den nächsten über.') },
    // the first hole is heard as long as it is; the picture stands in the second one
    ...(fault === 'gap' ? [{ t: half + pre + beat * 1.78, say: L('With a gap: each key comes up too early, and there are holes in the tune.', 'Mit Lücken: Jede Taste kommt zu früh hoch, und die Melodie hat Löcher.') }] : []),
    ...(fault === 'smear' ? [{ t: half + pre + beat * 1.3, say: L(`Smeared: ${D} stays down too long, and both notes sound at once.`, `Verschmiert: ${D} bleibt zu lange unten, und beide Töne klingen zugleich.`) }] : []),
  ];
  const sounds = [...good, ...(bad ?? []).map((n) => ({ ...n, on: n.on + half, off: n.off + half }))].map((n): Sound => ({ t: n.on, midis: [n.key], kind: 'keys', dur: n.off + RAMP / 2 - n.on }));
  const rest = pre + beat + 0.03;
  return {
    title: fault === 'gap' ? L('Joined, and with gaps', 'Gebunden und mit Lücken') : fault === 'smear' ? L('Joined, and smeared', 'Gebunden und verschmiert') : L('Joined notes', 'Gebundene Töne'),
    alt: L(`Two keys from the side: ${E} is down, and only now ${D} begins to rise.`, `Zwei Tasten von der Seite: ${E} ist unten, und erst jetzt beginnt ${D} sich zu heben.`),
    length: half + (second?.dur ?? 0), stops, sounds, rest,
    fast: { from: 0.4, to: half - 0.4 },
    draw: withHands((g, t, look, hands) => {
      const late = !!second && t >= half, mv = late ? second! : first, notes = late ? bad! : good, tt = late ? t - half : t;
      const lane = clamp(look.h * 0.24, 56, 96), pad = look.w * 0.04, w = Math.min(look.w - pad * 2, 900), x = (look.w - w) / 2;
      drawSide(g, { x: 0, y: 0, w: look.w, h: look.h - lane - 12 }, mv, tt, look.dpr, hands, side, { label, wash: late ? '#8fa7a8' : '#c9a27c' });
      if (second) text(g, late ? named[fault!] : L('Joined', 'Gebunden'), 18, 24, clamp(look.h * 0.06, 20, 28), '#26262e', 700, 'left', 5);
      drawStrokes(g, { x, y: look.h - lane - 4, w, h: lane }, notes, [62, 64], tt, COLOR.right, label);
    }),
  };
}

// ───────────────────────── the shape of the fingers

/** Round fingers and flat ones, one after the other in the same picture: the last joint holds, or it gives way. */
export function curveClip(): Clip {
  const beat = 1.4, pre = 0.9, seq = [2, 3].map((fg, i): Played => ({ key: midiAtStep(whiteStep(60) + fg - 1), fg, on: pre + i * beat, off: pre + i * beat + beat * 0.8 }));
  const round = run(seq, { beat, tail: 0.8, ramp: 0.24, lift: 7 });
  // the same position with the hand a little nearer to its keys: flat fingers, but not pulled straight as a stick
  const f = grip([1, 2, 3, 4].map((i) => ({ key: midiAtStep(whiteStep(60) + i), fg: i + 1 })), false, 'flat');
  const flat = run(seq, { beat, tail: 0.8, ramp: 0.24, lift: 9, style: 'flat', hold: { ...f, tips: f.tips.map((s) => (s.key == null ? { ...s, y: s.y - 4 } : s)), hand: { ...f.hand, o: [f.hand.o[0], f.hand.o[1] + 1, f.hand.o[2]] } } });
  const half = round.dur, keys = seq.map((n) => n.key), label = new Map(keys.map((k) => [k, key(k)]));
  // in a tall narrow picture less of the arm, so that the fingers stay large
  const side = (give: boolean, tall: boolean): SideLook => ({ az: -94, el: 5, wide: tall ? 215 : 285, high: 128, cy: tall ? -27 : -62, cz: 22, before: 1, after: 2, keys, bones: true, give });
  const rest = pre + 0.5;
  return {
    title: L('The curve of the fingers', 'Die Rundung der Finger'),
    alt: L('The hand from the side: round fingers, the last joint of the one that presses holds.', 'Die Hand von der Seite: runde Finger, das letzte Gelenk des Fingers, der drückt, hält.'),
    length: half + flat.dur, rest,
    stops: [
      { t: pre - 0.4, say: L('Round, the way your hand hangs when it is loose. No claw.', 'Rund, so wie deine Hand locker herabhängt. Keine Kralle.') },
      { t: pre + 0.5, say: L('The finger moves from the knuckle, and the last joint holds.', 'Der Finger bewegt sich aus dem Grundgelenk, und das letzte Gelenk hält.') },
      { t: half + pre + 0.5, say: L('Flat: the last joint gives way, and every key costs a push.', 'Flach: Das letzte Gelenk knickt ein, und jede Taste kostet Kraft.') },
    ],
    sounds: [0, half].flatMap((by) => seq.map((n): Sound => ({ t: n.on + by, midis: [n.key], kind: 'keys', dur: n.off - n.on }))),
    draw: withHands((g, t, look, hands) => {
      // one hand turns into the other: for a moment both are there
      const mix = ease((t - half + 0.25) / 0.5), r: Rect = { x: 0, y: 0, w: look.w, h: look.h }, tall = look.w < look.h * 1.2;
      if (mix < 1) drawSide(g, r, round, Math.min(t, half), look.dpr, hands, side(false, tall), { label, wash: '#c9a27c', alpha: 1 - mix });
      if (mix > 0) drawSide(g, r, flat, Math.max(0, t - half), look.dpr, hands, side(true, tall), { label, wash: '#8fa7a8', alpha: mix });
      text(g, mix < 0.5 ? L('Round', 'Rund') : L('Flat', 'Flach'), 18, 24, clamp(look.h * 0.06, 20, 28), '#26262e', 700, 'left', 5);
    }),
  };
}

// ───────────────────────── the bench

/** How high the bench and how far away: what it does to the forearm. The height that suits is found, not set in centimetres. */
export function benchClip(): Clip {
  bodyReady();
  const g0 = gripOf(rootShape('C'), 'right');
  const S: Record<SeatId, number[]> = { low: [-108, -478, 5, -9, 8], level: [0, -478, 5, 0, 0], high: [97, -478, 7, 9, -9], near: [0, -300, -2, 4, -3], far: [0, -640, 15, -4, 3] };
  const order: SeatId[] = ['level', 'low', 'level', 'high', 'level', 'near', 'level', 'far', 'level'], stay = 0.4, go = 0.9;
  const marks: [number, number[]][] = order.flatMap((k, i): [number, number[]][] => [[i * (stay + go), S[k]], [i * (stay + go) + stay, S[k]]]);
  const way = track(marks), at = (i: number): number => i * (stay + go) + stay / 2, length = marks[marks.length - 1][0];
  // the height that suits: up or down until elbow and wrist are level
  let lo = -400, hi = -100;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (sit({ seat: mid, hipY: -478, lean: 5 }, g0.hand.o, g0.hand.o[0] - 110).elbow[2] < g0.hand.o[2]) lo = mid;
    else hi = mid;
  }
  const LEVEL = (lo + hi) / 2;
  const say: Record<SeatId, string> = {
    level: L('Elbow and keys on one level. Sit on the front half of the bench, feet flat.', 'Ellbogen und Tasten auf einer Höhe. Sitz auf der vorderen Hälfte des Hockers, Füße flach.'),
    low: L('Too low: the forearm climbs, and the fingers have to carry the arm. Raise the bench.', 'Zu tief: Der Unterarm steigt an, und die Finger müssen den Arm tragen. Stell den Hocker höher.'),
    high: L('Too high: the arm presses from above, and the wrist gets tight. Lower the bench.', 'Zu hoch: Der Arm drückt von oben, und das Handgelenk wird fest. Stell den Hocker tiefer.'),
    near: L('Too near: the elbows are pushed back. Move the bench away from the keys.', 'Zu nah: Die Ellbogen werden nach hinten gedrückt. Rück den Hocker weg von den Tasten.'),
    far: L('Too far: arms stretched, back bent. Move the bench, not the back.', 'Zu weit weg: Arme gestreckt, Rücken krumm. Rück den Hocker, nicht den Rücken.'),
  };
  return {
    title: L('The bench: how high, how far', 'Der Hocker: wie hoch, wie weit weg'),
    alt: L('A person at the piano from the side. The forearm lies level, at the height of the keys.', 'Eine Person am Klavier von der Seite. Der Unterarm liegt waagerecht, auf Höhe der Tasten.'),
    length, rest: length, sounds: [],
    stops: [...[0, 1, 3, 5, 7].map((i) => ({ t: at(i), say: say[order[i]] })), { t: length - 0.1, say: L('Elbows a little in front of the body, shoulders loose.', 'Ellbogen ein wenig vor dem Körper, Schultern locker.') }],
    draw: withHands((g, t, look, hands, room) => {
      const [seat, hipY, lean, dz, pitch] = way(t), i = clamp(Math.round((t - stay / 2) / (stay + go)), 0, order.length - 1);
      const sc = { grip: g0, state: { seat: LEVEL + seat, hipY, lean, dz, pitch }, which: order[i] };
      const wide = look.w > look.h * 1.75 && room, w = look.w, h = look.h;
      drawSitting(g, wide ? { x: 0, y: 0, w: w * 0.54, h } : { x: 0, y: 0, w, h }, sc, look.dpr, hands);
      // the wrist close up where there is room beside, and paler where the wrist is not what it is about
      const about = sc.which === 'near' || sc.which === 'far' ? 0.35 : 1;
      if (wide) drawWrist(g, { x: w * 0.55, y: h * 0.12, w: w * 0.44, h: h * 0.76 }, sc, look.dpr, hands, about);
    }),
  };
}
