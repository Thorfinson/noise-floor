/**
 * The moving pictures of the fretting hand: building a chord, getting from one to the next, hammer-on and pull-off, and
 * the usual repairs (a dead string, a rattle, the barre).
 *
 * A clip is a pure function of time: what stands where follows from t alone, so it can be stopped, stepped through and
 * shown still. The slow part runs from 0 to `length` with its stops; the same movement at full speed follows after it
 * (`fast`, drawn in its own time, so its rate is 1). Both begin and end with the finished shape, the picture that stands
 * before the player asks and after it is over: nothing ever cuts.
 *
 * What is said is worked out from the shapes, never kept per chord, and it says "usually" where the app cannot know.
 */
import { L, lang } from '../core/i18n';
import { CHORDS, OPEN_STRINGS, STRING_NAMES, stringName, type Chord } from '../music/theory';
import { planChange } from '../music/moves';
import type { Clip, Look, Sound, Stop } from '../ui/handstage';
import {
  EDGE, FINGERS, ROLL_FULL, air, alongAt, clamp, ease, fit, flesh, fretX, giveWay, knuckle, lerp, mustRing, pressZ, solveFinger, solveHand, spotsOf, stringY, thumbEdge, thumbFor, tipR,
  type Bent, type Finger, type Hand, type P3, type Pose, type Shape, type Spot, type Tip,
} from './model';
import { FOOT, K, NECK_H, PAL, aim, paintTop, roomOf, write, type Dot, type G, type Moment, type Ring, type Swing, type Tag, type Way } from './paint';
import { CUT, paintCut, paintSide, type CutState, type SideState } from './cut';

/* ------------------------------------------------------------------ words */
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const nameOf = (f: number): string => L(['', 'index finger', 'middle finger', 'ring finger', 'little finger'][f], ['', 'Zeigefinger', 'Mittelfinger', 'Ringfinger', 'kleiner Finger'][f]);
/** "The ring finger", "Der Ringfinger" */
const The = (f: number): string => L(`The ${nameOf(f)}`, f === 4 ? 'Der kleine Finger' : `Der ${nameOf(f)}`);
const the = (f: number): string => L(`the ${nameOf(f)}`, f === 4 ? 'der kleine Finger' : `der ${nameOf(f)}`);
const listed = (a: string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${L('and', 'und')} ${a[a.length - 1]}`);
/** "Middle and ring finger", "Mittel- und Ringfinger" */
function Names(fs: readonly number[]): string {
  const f = [...fs].sort();
  if (f.length === 1) return The(f[0]);
  const last = f[f.length - 1];
  const short = ['', L('index', 'Zeige-'), L('middle', 'Mittel-'), L('ring', 'Ring-'), ''];
  if (last === 4 && lang() === 'de') return cap(`${f.length > 2 ? `${listed([...f.slice(0, -2).map((x) => short[x]), nameOf(f[f.length - 2])]).replace(' und ', ', ')}` : nameOf(f[0])} und kleiner Finger`);
  return cap(listed([...f.slice(0, -1).map((x) => short[x]), nameOf(last)]));
}
const count = (n: number): string => L(['no', 'one', 'two', 'three', 'four'][n], ['kein', 'ein', 'zwei', 'drei', 'vier'][n]);
/** "A string, fret 2" */
const place = (s: number, fret: number): string => L(`${stringName(s)}, fret ${fret}`, `${stringName(s)}, ${fret}. Bund`);
/** "the low E and A strings", "die tiefe E- und A-Saite" */
const strings = (a: readonly number[]): string => {
  const own = a.map((s) => L(['low E', 'A', 'D', 'G', 'B', 'high e'][s], ['tiefe E-', 'A-', 'D-', 'G-', 'H-', 'hohe e-'][s]));
  return L(`the ${listed(own)} string${a.length > 1 ? 's' : ''}`, `die ${listed(own)}Saite`);
};

/* ------------------------------------------------------------------ a scene: what moves when */
export type How = 'lift' | 'drop' | 'rise' | 'slide' | 'roll' | 'strike' | 'hook';
export type State = 'idle' | 'wait' | 'move' | 'down' | 'stay';
interface Move { t0: number; t1: number; to: Tip; how: How; h: number }
interface Ringing { t: number; s: number; fret: number; a: number; tau: number; buzz?: boolean }
type Mode = 'top' | 'cut' | 'side';

const midi = (s: number, fret: number): number => OPEN_STRINGS[s] + fret;
/** how long the slow movements take, in seconds: slow enough to follow one finger, quick enough to stay a movement */
const SLOW = 1.0;

export class Scene {
  readonly track: Record<Finger, Move[]> = { 1: [], 2: [], 3: [], 4: [] };
  private turns: { t0: number; t1: number; to: Hand }[] = [];
  private thumbs: { t0: number; t1: number; to: { x: number; y: number } }[] = [];
  private thumbShown: [number, number][] = [];
  readonly rung: Ringing[] = [];
  private states: { t: number; f: Finger; state: State }[] = [];
  readonly stops: Stop[] = [];
  readonly sounds: Sound[] = [];
  private foci: { t: number; f: Finger; fret: number }[] = [];
  readonly cuts: [number, number][] = [];
  readonly rings: (Omit<Ring, 'a'> & { t0: number; t1: number })[] = [];
  readonly ways: (Omit<Way, 'a'> & { t0: number; t1: number })[] = [];
  readonly tags: { f: Finger; text: string; t0: number; t1: number }[] = [];
  readonly ties: { f: Finger[]; t0: number; t1: number }[] = [];
  readonly arrows: { pts: [number, number][]; t0: number; t1: number }[] = [];
  readonly deads: { s: number; t0: number; t1: number }[] = [];
  private picks: { t0: number; t1: number; a: number; b: number; hit: number }[] = [];
  private shapes: { t: number; shape: Shape }[] = [];
  mode: Mode = 'top';
  span: [number, number] = [-13.5, 128];
  /** how far the wood must reach, also when the cut takes its room: past the last finger that stands on it */
  wood = 120;
  /** the string shown from the side, and the finger on it */
  sideOf: { s: number; f: Finger; fret: number } | null = null;
  bendString: { s: number; f: Finger; from: number } | null = null;
  length = 0;
  fast: { from: number; to: number; rate: number } | undefined;
  /** a chord box that turns into the player's view: 1 upright, 0 lying; and how much of the hand is there */
  upright: ((t: number) => number) | null = null;
  presence: (t: number) => number = () => 1;

  constructor(readonly hand0: Hand, readonly tips0: Record<Finger, Tip>, private thumb0: { x: number; y: number }, shape: Shape) { this.shapes.push({ t: -1, shape }); }

  move(f: Finger, t0: number, t1: number, to: Tip, how: How, h = 12): void {
    const track = this.track[f];
    let i = track.length;
    while (i && track[i - 1].t0 > t0) i--;
    track.splice(i, 0, { t0, t1, to, how, h });
  }
  turn(t0: number, t1: number, to: Hand): void { this.turns.push({ t0, t1, to }); }
  thumbTo(t0: number, t1: number, to: { x: number; y: number }): void { this.thumbs.push({ t0, t1, to }); }
  showThumb(t0: number, t1: number): void { this.thumbShown.push([t0, t1]); }
  look(t: number, f: Finger, state: State): void { this.states.push({ t, f, state }); }
  say(t: number, say: string): void { this.stops.push({ t, say }); }
  focus(t: number, f: Finger, fret: number): void { this.foci.push({ t, f, fret }); }
  shape(t: number, shape: Shape): void { this.shapes.push({ t, shape }); }
  hush(t: number, which: readonly number[] = [0, 1, 2, 3, 4, 5]): void { for (const s of which) this.rung.push({ t, s, fret: 0, a: 0, tau: 1 }); }
  /** a string sounds, and is seen to swing */
  tone(t: number, s: number, fret: number, kind: Sound['kind'], a = 1, dur = 1.4): void {
    this.sounds.push({ t, midis: [midi(s, fret)], kind, dur });
    if (kind !== 'thud') this.rung.push({ t, s, fret, a, tau: dur * 0.75, buzz: kind === 'buzz' });
    else this.rung.push({ t, s, fret, a: 0.5, tau: 0.05 });
  }
  /** the pick at the end of the picture strikes a string */
  picked(t: number, s: number, to = s): void { this.picks.push({ t0: t - 0.35, t1: t + 0.14 + 0.03 * (to - s), a: stringY(s) - 7, b: stringY(to) + 6, hit: t }); }
  pluck(t: number, s: number, fret: number, dur = 1.4, kind: Sound['kind'] = 'pluck'): void { this.tone(t, s, fret, kind, 1, dur); this.picked(t, s); }
  strum(t: number, c: Chord, dur = 2): void {
    const on = [0, 1, 2, 3, 4, 5].filter((s) => c.frets[s] >= 0);
    this.sounds.push({ t, midis: on.map((s) => midi(s, c.frets[s])), kind: 'strum', dur });
    on.forEach((s, i) => this.rung.push({ t: t + i * 0.02, s, fret: c.frets[s], a: 1, tau: dur * 0.6 }));
    this.picked(t, on[0], on[on.length - 1]);
  }
  /** whether a finger lies flat across strings at any time of the scene */
  lies(f: Finger): boolean { return this.tips0[f].flat > 0.5 || this.track[f].some((m) => m.to.flat > 0.5); }
  /** every landing, so that a test can hold it against the sounds */
  readonly landings: { t: number; f: Finger }[] = [];
  land(f: Finger, t0: number, t1: number, tip: Tip, how: How, h = 12): void {
    this.look(t0, f, 'move');
    this.move(f, t0, t1, tip, how, h);
    this.look(t1, f, 'down');
    this.landings.push({ t: t1, f });
  }

  private tipAt(f: Finger, t: number): Tip {
    let cur = this.tips0[f];
    const track = this.track[f];
    for (let i = 0; i < track.length && t >= track[i].t0; i++) {
      // a movement that begins before the one before it is over takes the finger from where it is: never a jump
      const next = track[i + 1];
      cur = Scene.on(track[i], cur, next && next.t0 < t ? next.t0 : t);
    }
    return cur;
  }
  /** a finger so far into a movement that began at a */
  private static on(m: Move, a: Tip, t: number): Tip {
    const u = clamp((t - m.t0) / (m.t1 - m.t0 || 1e-6));
    if (u >= 1) return m.to;
    const b = m.to;
    const mix = (e: number, z: number, on: number): Tip => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z, flat: lerp(a.flat, b.flat, e), k: lerp(a.k, b.k, e), roll: lerp(a.roll, b.roll, e), on });
    const e = ease(u);
    switch (m.how) {
      case 'lift': { // up, over, down
        const over = ease((u - 0.1) / 0.72);
        const top = ease(u / 0.34) * (1 - Math.pow(clamp((u - 0.62) / 0.38), 1.7));
        return mix(over, lerp(a.z, b.z, u > 0.62 ? 1 : ease(u / 0.62)) + m.h * top, 0);
      }
      case 'slide': return { ...mix(e, lerp(a.z, b.z, u) + 0.5 * Math.sin(Math.PI * u), 0.6), strings: a.strings, fret: a.fret };
      case 'roll': return { ...mix(e, lerp(a.z, b.z, e), 1), strings: u < 0.6 ? a.strings : b.strings, fret: u < 0.6 ? a.fret : b.fret };
      case 'strike': return mix(u * u, lerp(a.z, b.z, u * u), 0);
      case 'hook': return { ...mix(e, lerp(a.z, b.z, u), 1), strings: a.strings, fret: a.fret };
      default: return mix(e, lerp(a.z, b.z, e), 0);
    }
  }

  private high = 0;
  /** the room above the neck, in millimetres: as much as the hand needs at its highest in the whole clip, and at least so much */
  room(least: number): number {
    if (!this.high) { const end = this.fast?.to ?? this.length; for (let t = 0; t <= end + 0.15; t += 0.15) this.high = Math.max(this.high, roomOf(this.at(t).m.sol)); }
    return Math.max(least, this.high);
  }

  /** everything at a moment: what the pictures are painted from */
  at(t: number, still = false): { m: Moment; cut: CutState | null; cutA: number; side: SideState | null; sideSol: Bent | null; tips: Record<Finger, Tip>; state: Record<Finger, State> } {
    let hand = this.hand0;
    for (const m of this.turns) { if (t < m.t0) break; const e = ease((t - m.t0) / (m.t1 - m.t0 || 1e-6)); hand = hand.map((v, i) => lerp(v, m.to[i], e)) as Hand; }
    let th = this.thumb0;
    for (const m of this.thumbs) { if (t < m.t0) break; const e = ease((t - m.t0) / (m.t1 - m.t0 || 1e-6)); th = { x: lerp(th.x, m.to.x, e), y: lerp(th.y, m.to.y, e) }; }
    const tips = giveWay(hand, { 1: this.tipAt(1, t), 2: this.tipAt(2, t), 3: this.tipAt(3, t), 4: this.tipAt(4, t) });
    const sol = solveHand(hand, tips);
    const state: Record<Finger, State> = { 1: 'idle', 2: 'idle', 3: 'idle', 4: 'idle' };
    for (const l of [...this.states].sort((a, b) => a.t - b.t)) if (l.t <= t + 1e-6) state[l.f] = l.state;
    // which strings are held where
    const press = [0, 0, 0, 0, 0, 0];
    for (const f of FINGERS) {
      const p = tips[f];
      if (p.on < 0.5 || p.z > (p.flat > 0.5 ? tipR(f) * 0.93 + 0.5 : pressZ(f) + 0.45)) continue;
      for (const s of p.strings ?? []) press[s] = Math.max(press[s], p.fret ?? 0);
    }
    // a still picture stands for the movement that follows, so it already has what is about to come up
    const seen = (t0: number, t1: number, d = 0.3): number => (still ? (t > t0 - 0.7 && t < t1 ? 1 : 0) : ease((t - t0) / d) * (1 - ease((t - t1) / d)));
    const vib: (Swing | null)[] = [null, null, null, null, null, null];
    for (const e of [...this.rung].sort((a, b) => a.t - b.t)) {
      if (e.t > t + 1e-6) break;
      vib[e.s] = { fret: e.fret, a: e.a * Math.exp(-(t - e.t) / e.tau), ph: still ? 1.2 + e.s : t * 31 + e.s * 1.7, buzz: e.buzz };
    }
    const shape = this.shapes.filter((s) => s.t <= t + 1e-6).at(-1)!.shape;
    const played = shape.frets.some((f) => f >= 0) && shape.fingers.length === 6;
    const dots: Dot[] = [];
    for (const f of FINGERS) {
      const p = tips[f];
      if (state[f] === 'idle') continue;
      const goal = p.strings ? p : (this.track[f].find((m) => m.t1 > t)?.to ?? p);
      const held = goal.strings ?? [];
      const across = held.length > 1 ? [0, 1, 2, 3, 4, 5].filter((s) => s >= Math.min(...held) && s <= Math.max(...held)) : held;
      dots.push({ f, state: state[f] === 'wait' ? 'air' : state[f] === 'move' ? 'moving' : state[f] === 'stay' ? 'stays' : 'down', strings: across, fret: goal.fret ?? 0, own: across.filter((s) => press[s] <= (goal.fret ?? 0) && shape.frets[s] >= 0) });
    }
    const dead = this.deads.filter((d) => t >= d.t0 && t < d.t1).map((d) => d.s);
    let bend: Moment['bend'] = null;
    if (this.bendString) {
      const { s, f, from } = this.bendString;
      const dy = tips[f].y - stringY(s);
      if (tips[f].on > 0.5 && tips[f].strings?.includes(s) && Math.abs(dy) > 0.05) bend = { s, x: tips[f].x, dy, from };
    }
    let pick: Moment['pick'] = null;
    for (const p of this.picks) if (t > p.t0 - 0.2 && t < p.t1 + 0.35) {
      const u = t < p.hit ? lerp(0, 0.2, ease((t - p.t0) / (p.hit - p.t0))) : lerp(0.2, 1, clamp((t - p.hit) / (p.t1 - p.hit)));
      pick = { y: lerp(p.a, p.b, u), a: ease((t - p.t0 + 0.2) / 0.2) * (1 - ease((t - p.t1) / 0.35)), tilt: u * 2 - 1 };
    }
    const cutA = this.mode === 'cut' ? 1 : Math.max(0, ...this.cuts.map(([a, b]) => seen(a, b, 0.4)));
    type Focus = { t: number; f: Finger; fret: number } | null;
    let fo: Focus = this.foci[0] ?? null;
    let old: Focus = null;
    for (const c of this.foci) if (c.t <= t) { if (fo && c.f !== fo.f) old = fo; fo = c; }
    const mix = fo && old ? ease((t - fo.t) / 0.45) : 1;
    const m: Moment = {
      hand, sol, fade: clamp(this.presence(t)), thumb: { ...th, a: Math.max(0, ...this.thumbShown.map(([a, b]) => seen(a, b))) }, vib,
      muted: shape.frets.map((f) => played && f < 0), open: played ? shape.frets.map((f) => f === 0) : null, dead, bend, dots,
      rings: this.rings.map((r) => ({ ...r, a: seen(r.t0, r.t1, 0.25) })).filter((r) => r.a > 0.01),
      ways: this.ways.map((r) => ({ ...r, a: seen(r.t0, r.t1, 0.25) })).filter((r) => r.a > 0.01),
      tags: this.tags.map((r): Tag => ({ f: r.f, text: r.text, a: seen(r.t0, r.t1, 0.25) })).filter((r) => r.a > 0.01),
      tie: this.ties.find((b) => t >= b.t0 && t < b.t1)?.f ?? [], pick, cutAt: fo?.fret ?? 0, cutA,
    };
    const cut: CutState | null = fo && cutA > 0.01 ? { f: fo.f, old: mix < 1 && old ? old.f : null, mix, fret: fo.fret, press, thumbY: th.y, arrows: this.arrows.map((a) => ({ pts: a.pts, a: seen(a.t0, a.t1, 0.25) })).filter((a) => a.a > 0.01) } : null;
    let side: SideState | null = null;
    let sideSol: Bent | null = null;
    if (this.sideOf) {
      const { s, f, fret } = this.sideOf;
      const b = sol[f];
      const x = b.flat > 0.5 ? alongAt(b, stringY(s)) : b.tip[0];
      side = { s, held: [{ fret, x }], fingers: [f], down: 1 };
      // from the side only the end of the finger matters: one that comes from far along the neck is shown upright, or its
      // root would hang in the picture without the hand it belongs to
      const p = tips[f];
      const k = knuckle(hand, f);
      sideSol = p.flat > 0.5 ? b : solveFinger(f, [p.x + clamp(k[0] - p.x, -4, 4), k[1], k[2]], p, p.flat, p.k, p.roll);
    }
    return { m, cut, cutA, side, sideSol, tips, state };
  }
}

/* ------------------------------------------------------------------ where the pictures stand on the sheet */
export interface Box { x: number; y: number; w: number; h: number }
/** what is seen above the neck: fingers, knuckles, the back of the hand down to the wrist; a clip whose hand stands higher has more */
const ROOM = 62;

/** the player's view inside a box: as large as the box allows, the neck running on as far as there is room */
export function topIn(g: G, scene: Scene, m: Moment, b: Box, look: Look, room: number, end: number | null, most = 1e9): void {
  const [x0, x1] = scene.span;
  const mm = Math.min(b.h / (room + NECK_H + FOOT), b.w / (x1 - x0), most);
  const s = mm / K;
  const up = clamp(b.h / mm - NECK_H - FOOT, room, room + 14);
  const H = up + NECK_H + FOOT;
  const W = b.w / s;
  aim({ W, H: H * K, x0, cy: (up + NECK_H / 2) * K, px: look.dpr * s, end: end === null ? W : W - end / s, big: clamp(4.4 / mm, 1, 1.45) });
  g.save();
  g.translate(b.x, b.y + (b.h - H * mm) / 2);
  g.scale(s, s);
  paintTop(g, m, look.lefty, look.hand);
  g.restore();
}
const LABEL = 22;
/** where the cut is the main picture the strings matter most: they are drawn larger, and the hand runs out of the picture sooner */
const CUT_NEAR = 40;
/** but a finger that lies down leaves the neck in a high bow, and that has to stay in the picture */
const CUT_BAR = 54;
function cutIn(g: G, m: Moment, st: CutState, b: Box, look: Look, alpha: number, up = CUT.up): void {
  const mm = Math.min((b.h - LABEL) / (up + 2 * EDGE + CUT.down), b.w / (CUT.front + CUT.behind));
  const s = mm / K;
  const H = up + 2 * EDGE + CUT.down;
  aim({ W: b.w / s, H: H * K, x0: 0, cy: 0, px: look.dpr * s, end: b.w / s, big: 1 });
  g.save();
  g.globalAlpha *= alpha;
  g.translate(b.x, b.y + (b.h - LABEL - H * mm) / 2);
  g.save();
  g.scale(s, s);
  paintCut(g, m, st, (b.w / mm / 2 + (CUT.front - CUT.behind) / 2) * K, (up + EDGE) * K, look.hand);
  g.restore();
  if (b.w > 150) write(g, look.lefty, b.w < 330 ? L('The neck cut through', 'Der Hals, durchgeschnitten') : L('The neck cut through, thin strings on top', 'Der Hals, durchgeschnitten, dünne Saiten oben'), b.w / 2, H * mm + LABEL * 0.55, 15, PAL.muted, 500);
  g.restore();
}
export function sideIn(g: G, m: Moment, st: SideState, fret: number, b: Box, look: Look): void {
  const wide = fretX(fret) - fretX(fret - 1);
  const mm = Math.min(b.w / (wide * 2.1), (b.h - LABEL) / 26);
  const s = mm / K;
  const H = (b.h - LABEL) / mm;
  const W = b.w / s;
  const mid = fretX(fret) - wide * 0.22;
  aim({ W, H: H * K, x0: mid - b.w / mm / 2, cy: (H - 5.5) * K, px: look.dpr * s, end: W, big: 1, tilt: 90 });
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  g.translate(b.x, b.y);
  g.save();
  g.scale(s, s);
  paintSide(g, m, st, look.hand);
  g.restore();
  write(g, look.lefty, L(`The ${stringName(st.s)} from the side`, `Die ${stringName(st.s)} von der Seite`), b.w / 2, b.h - LABEL * 0.45, 15, PAL.muted, 500);
  g.restore();
}

function paint(scene: Scene, g: G, t: number, look: Look): void {
  const { w, h } = look;
  // a box that is not laid out yet has no picture
  if (w < 40 || h < 40) return;
  const now = scene.at(t, look.still);
  const wide = w >= 460 && w > h * 1.35;
  // the neck makes room first, and then the cut comes: the two never lie over each other
  const room = ease(now.cutA / 0.6);
  const shown = clamp((now.cutA - 0.5) / 0.5);
  g.save();
  if (look.lefty) { g.translate(w, 0); g.scale(-1, 1); }
  if (scene.upright) paintTurn(scene, g, now.m, scene.upright(t), look);
  else if (scene.mode === 'top') {
    if (wide) {
      // the cut takes only the room the fingers leave, and the neck is never so large that too little is left for it
      const long = scene.wood - scene.span[0];
      const most = scene.cuts.length ? (w * 0.7) / long : 1e9;
      const high = scene.room(ROOM);
      const mm = Math.min(h / (high + NECK_H + FOOT), w / (scene.span[1] - scene.span[0]), most);
      const cw = Math.min(w * 0.4, (h - LABEL) * 1.24, w - long * mm - 8);
      // beside the cut the neck ends close behind the fingers: the pick would lie on their numbers there
      const pick = now.m.pick && { ...now.m.pick, a: now.m.pick.a * (1 - now.cutA) };
      topIn(g, scene, { ...now.m, pick }, { x: 0, y: 0, w, h }, look, high, room * (cw + 8), most);
      if (now.cut && shown) cutIn(g, now.m, now.cut, { x: w - cw, y: 0, w: cw, h }, look, shown);
    } else {
      // on a phone the cut stands below, and the neck makes room for it
      const [x0, x1] = scene.span;
      const high = scene.room(56);
      const need = Math.min(h, (w / (x1 - x0)) * (Math.max(ROOM, high) + 4 + NECK_H + FOOT));
      const low = Math.min(need, h * 0.55);
      const top = lerp(need, low, room);
      topIn(g, scene, now.m, { x: 0, y: lerp((h - top) / 2, 0, room), w, h: top }, look, high, null);
      if (now.cut && shown) cutIn(g, now.m, now.cut, { x: 0, y: low + 6, w, h: h - low - 6 }, look, shown);
    }
  } else {
    // the other picture is the main one, the player's view small beside it
    const main: Box = wide ? { x: w * 0.44, y: 0, w: w * 0.56, h } : { x: 0, y: h * 0.42, w, h: h * 0.58 };
    const small: Box = wide ? { x: 0, y: h * 0.06, w: w * 0.44 - 20, h: h * 0.82 } : { x: 0, y: 0, w, h: h * 0.42 - LABEL };
    topIn(g, scene, now.m, small, look, scene.room(50), null);
    write(g, look.lefty, L('Your view of the neck', 'Dein Blick auf den Hals'), small.w / 2, (wide ? h : small.h + LABEL) - LABEL * 0.45, 15, PAL.muted, 500);
    if (scene.mode === 'cut' && now.cut) cutIn(g, now.m, now.cut, main, look, 1, scene.lies(now.cut.f) ? CUT_BAR : CUT_NEAR);
    else if (now.side && now.sideSol && scene.sideOf) sideIn(g, { ...now.m, sol: { ...now.m.sol, [scene.sideOf.f]: now.sideSol } }, now.side, scene.sideOf.fret, main, look);
  }
  g.restore();
}
/** the player's view turned upright: the chord box, and every angle between the two */
function paintTurn(scene: Scene, g: G, m: Moment, k: number, look: Look): void {
  const { w, h } = look;
  const long = scene.span[1] - scene.span[0];
  const high = scene.room(ROOM);
  const across = high + NECK_H + FOOT;
  // lying it may be as wide as the sheet, upright as long as the sheet is high
  const lying = Math.min(w / long, h / across);
  const standing = Math.min(h / long, w / across);
  const angle = (k * Math.PI) / 2;
  // in between it stands askew and needs more room
  const [c, n] = [Math.cos(angle), Math.sin(angle)];
  const mm = Math.min(lerp(lying, standing, k), k > 0 && k < 1 ? Math.min(w / (long * c + across * n), h / (long * n + across * c)) : 1e9);
  const s = mm / K;
  const W = long * K;
  const H = across * K;
  aim({ W, H, x0: scene.span[0], cy: (high + NECK_H / 2) * K, px: look.dpr * Math.max(lying, standing) / K, end: W, big: clamp(4.4 / mm, 1, 1.45), turn: angle });
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(angle);
  g.scale(s, s);
  g.translate(-W / 2, -H / 2);
  paintTop(g, m, look.lefty, look.hand);
  g.restore();
}

/* ------------------------------------------------------------------ what the scenes share */
/** the tips of a fitted shape once more, for a finger that is lifted over its place */
const above = (tip: Tip, f: Finger, h = 13): Tip => ({ ...tip, z: (tip.flat ? tipR(f) : pressZ(f)) + h, y: tip.y + (tip.flat ? 10 : 3.5), flat: tip.flat ? 0.3 : 0, on: 0 });
/** which part of the neck a picture shows: from the nut if it can, and as far as the little finger */
function spanFor(...poses: Pose[]): [number, number] {
  const fr = poses.flatMap((p) => p.used.map((f) => p.spots[f]!.fret));
  const hi = Math.max(3, ...fr);
  const lo = Math.min(...fr);
  const right = Math.max(fretX(hi) + 22, ...poses.map((p) => p.tips[4].x + 14));
  const nut = nutEdge(poses.map((p) => ({ hand: p.hand, thumb: thumbFor(p) })));
  if (hi <= 5) return [nut, Math.max(126, right)];
  const a = lo <= 1 ? nut : fretX(lo - 1) - 14;
  return [a, Math.max(a + 140, right)];
}
/** the left edge of a picture that begins at the nut: with a piece of the headstock where the hand reaches beyond it */
export const nutEdge = (at: readonly { hand: Hand; thumb: { x: number; y: number } }[]): number => (at.some((p) => thumbEdge(p.hand, p.thumb) < -2) ? -30 : -13.5);
const woodFor = (...poses: Pose[]): number => Math.max(...poses.flatMap((p) => p.used.map((f) => fretX(p.spots[f]!.fret)))) + 12;
const isBar = (t: Tip | Spot | undefined): boolean => (t?.strings?.length ?? 0) > 1;
const NONE: Chord = { id: '', name: '', frets: [0, 0, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0] };
/** the order the fingers of a chord are shown to land in: one good way, a lying index finger first */
function landing(c: Chord): Finger[] {
  const sp = spotsOf(c);
  const all = planChange(NONE, c).order.flat() as Finger[];
  return [...all.filter((f) => isBar(sp[f])), ...all.filter((f) => !isBar(sp[f]))];
}
function ringAt(sc: Scene, f: Finger, tip: Tip, t0: number, t1: number, kind: 'old' | 'new', lead = false): void {
  (tip.strings ?? []).forEach((s, i) => sc.rings.push({ f, s, x: tip.x, kind, t0, t1, lead: lead && i === 0, small: i > 0 }));
}
/** the strings a barre has to hold by itself */
const alone = (c: Chord, sp: Spot): number[] => sp.strings.filter((s) => c.frets[s] === sp.fret);
/** every finger up from the finished shape, over its place */
function liftAll(sc: Scene, pose: Pose, t0: number, t1: number, h = 13): void {
  sc.hush(t0 + 0.05);
  for (const f of pose.used) { sc.move(f, t0, t1, above(pose.tips[f], f, h), 'rise'); sc.look(t0 + 0.1, f, 'wait'); }
}
/** never "low": in the player's view the side near the floor is the upper edge of the picture */
const thumbSay = (pose: Pose): string => {
  if (!pose.bar) return L('The thumb rests behind the neck, between index and middle finger.', 'Der Daumen liegt hinter dem Hals, zwischen Zeige- und Mittelfinger.');
  return thumbFor(pose).y > 4 ? L('The thumb lies behind the neck, opposite the index finger, a little towards the thin strings.', 'Der Daumen liegt hinter dem Hals, gegenüber dem Zeigefinger, etwas zu den dünnen Saiten hin.')
    : L('The thumb lies behind the neck, about opposite the index finger.', 'Der Daumen liegt hinter dem Hals, etwa gegenüber dem Zeigefinger.');
};
const close = (tip: Tip): string => ((tip.d ?? 0) > 9 ? L('a little further back, as there is no more room', 'etwas weiter hinten, weil vorn kein Platz mehr ist') : L('right behind the wire', 'dicht hinter dem Bundstäbchen'));

const cache = new Map<string, Clip>();
/** a clip is worked out when it is first asked for, and once more when the language changes */
function made(key: string, title: string, alt: string, build: () => Scene): Clip {
  const k = `${lang()}|${key}`;
  const known = cache.get(k);
  if (known) return known;
  const sc = build();
  const clip: Clip = {
    title, alt, length: sc.length, stops: sc.stops.sort((a, b) => a.t - b.t), sounds: sc.sounds.sort((a, b) => a.t - b.t),
    // the finished shape long after the last sound, when every string is still again
    rest: (sc.fast?.to ?? sc.length) + 60,
    ...(sc.fast ? { fast: sc.fast } : {}),
    draw: (g, t, look) => paint(sc, g, t, look),
  };
  cache.set(k, clip);
  scenes.set(clip, sc);
  return clip;
}
const scenes = new WeakMap<Clip, Scene>();
/** What a clip shows at a moment, in numbers: for the tests, which measure fingers and not pixels. */
export function insideOf(clip: Clip, t: number): { sol: Record<Finger, Bent>; tips: Record<Finger, Tip>; state: Record<Finger, State>; moment: Moment; landings: { t: number; f: Finger }[]; arrows: Scene['arrows'] } {
  const sc = scenes.get(clip)!;
  const s = sc.at(t);
  return { sol: s.m.sol, tips: s.tips, state: s.state, moment: s.m, landings: sc.landings, arrows: sc.arrows };
}
const sceneFor = (pose: Pose, shape: Shape): Scene => {
  const sc = new Scene(pose.hand, pose.tips, thumbFor(pose), shape);
  sc.span = spanFor(pose);
  sc.wood = woodFor(pose);
  for (const f of pose.used) sc.look(-1, f, 'down');
  return sc;
};
const chordAlt = (c: Chord): string => {
  const sp = spotsOf(c);
  return L(`A hand on the neck holds ${c.name}: `, `Eine Hand auf dem Hals greift ${c.name}: `) + FINGERS.filter((f) => sp[f]).map((f) => (isBar(sp[f]) ? L(`${nameOf(f)} flat across fret ${sp[f]!.fret}`, `${nameOf(f)} flach über den ${sp[f]!.fret}. Bund`) : `${nameOf(f)} ${place(sp[f]!.strings[0], sp[f]!.fret)}`)).join('; ') + '.';
};
/** the full-speed stretch of a chord: all fingers up, all down at once, on the strum */
function onceMore(sc: Scene, pose: Pose, c: Chord): void {
  const t0 = sc.length + 0.02;
  liftAll(sc, pose, t0 + 0.1, t0 + 0.55, 11);
  const hit = t0 + 1.35;
  for (const f of pose.used) sc.land(f, hit - 0.3, hit, pose.tips[f], 'drop');
  sc.strum(hit, c, 2);
  sc.fast = { from: t0, to: hit + 1.5, rate: 1 };
}

/* ------------------------------------------------------------------ building one chord */
/** a finger that must stand up for an open string beside it: the closest call of the shape */
function steepest(c: Chord, pose: Pose): { f: Finger; s: number } | null {
  const sol = solveHand(pose.hand, pose.tips);
  let best: { f: Finger; s: number; a: number } | null = null;
  for (const f of pose.used) if (!isBar(pose.spots[f])) for (const s of mustRing(c.frets, pose.spots[f]!)) {
    if (c.frets[s] !== 0 || s < pose.spots[f]!.strings[0]) continue;
    const a = air(flesh(sol[f], 24, 3), s);
    if (!best || a < best.a) best = { f, s, a };
  }
  return best;
}

/** Building one chord: finger by finger on its place, each with its tone, then all of it. */
export function chordClip(id: string): Clip {
  const c = CHORDS[id];
  return made(`chord|${id}`, c.name, chordAlt(c), () => {
    const pose = fit(c);
    const sc = sceneFor(pose, c);
    const order = landing(c);
    liftAll(sc, pose, 0.15, 0.9);
    for (const f of order) ringAt(sc, f, pose.tips[f], 0.2, 99, 'new');
    sc.showThumb(0.5, 1.7);
    sc.say(1.0, thumbSay(pose));
    let t = 1.5;
    let told = false;
    order.forEach((f, i) => {
      const sp = pose.spots[f]!;
      const tip = pose.tips[f];
      const bar = isBar(sp);
      sc.focus(t - 0.45, f, sp.fret);
      sc.say(t, bar
        ? L(`${cap(nameOf(f))}: flat across fret ${sp.fret}, close to the wire, turned a little towards the nut.`, `${cap(nameOf(f))}: flach über den ${sp.fret}. Bund, dicht ans Stäbchen, ein wenig zum Sattel gedreht.`)
        : `${cap(nameOf(f))}: ${place(sp.strings[0], sp.fret)}${(tip.d ?? 0) > 9 || !told ? `, ${close(tip)}` : ''}.`);
      if (!bar && (tip.d ?? 0) <= 9) told = true;
      const hit = t + 0.1 + SLOW;
      sc.land(f, t + 0.1, hit, tip, bar ? 'rise' : 'drop');
      for (const r of sc.rings) if (r.f === f && r.t1 === 99) r.t1 = hit - 0.15;
      if (bar) {
        sc.cuts.push([t - 0.45, hit + 0.9]);
        const own = sp.strings.filter((s) => !order.slice(0, i).some((g) => pose.spots[g]!.strings.includes(s)));
        own.forEach((s, k) => sc.pluck(hit + k * 0.22, s, sp.fret, 1.1));
        t = hit + own.length * 0.22 + 0.9;
      } else {
        sc.pluck(hit, sp.strings[0], sp.fret, 1.1);
        t = hit + 0.65;
      }
    });
    const bar = pose.bar;
    if (bar && order.length > 1) {
      const own = alone(c, pose.spots[bar]!);
      const others = order.filter((f) => f !== bar);
      const one = others.length === 1 ? others[0] : null;
      sc.say(t, own.length < pose.spots[bar]!.strings.length || Math.max(...pose.spots[bar]!.strings) - Math.min(...pose.spots[bar]!.strings) + 1 > own.length
        ? L(`The index finger only has to hold ${strings(own)}. ${one ? `${The(one)} holds` : 'The others hold'} the rest.`, `Der Zeigefinger muss nur ${strings(own)} halten. Den Rest ${one ? `hält ${the(one)}` : 'halten die anderen'}.`)
        : L(`The index finger holds ${strings(own)}, ${one ? `${the(one)} stands on its tip` : 'the others stand on their tips'}.`, `Der Zeigefinger hält ${strings(own)}, ${one ? `${the(one)} steht` : 'die anderen stehen'} auf der Kuppe.`));
      t += 0.5;
    } else {
      const st = steepest(c, pose);
      if (st) {
        sc.focus(t - 0.1, st.f, pose.spots[st.f]!.fret);
        sc.cuts.push([t - 0.1, t + 1.1]);
        sc.say(t + 0.3, L(`${The(st.f)} stands steep, so the open ${STRING_NAMES[st.s]} string beside it rings.`, `${The(st.f)} steht steil, damit die leere ${STRING_NAMES[st.s]}-Saite daneben klingt.`));
        sc.pluck(t + 0.7, st.s, 0, 1.4);
        t += 1.7;
      }
    }
    const out = [0, 1, 2, 3, 4, 5].filter((s) => c.frets[s] < 0);
    sc.say(t, out.length ? L(`Now all of it. Leave out ${strings(out)}.`, `Jetzt alles zusammen, ohne ${strings(out)}.`) : L('Now all six strings.', 'Jetzt alle sechs Saiten.'));
    sc.strum(t + 0.4, c, 2.2);
    sc.length = t + 1.9;
    onceMore(sc, pose, c);
    return sc;
  });
}

/* ------------------------------------------------------------------ from one chord to the next */
/** Getting from one chord to the next: once slowly, one group of fingers after another, then all at once. */
export function changeClip(from: string, to: string): Clip {
  const x = CHORDS[from];
  const y = CHORDS[to];
  const title = `${x.name} → ${y.name}`;
  return made(`change|${from}|${to}`, title, L(`A hand changes from ${x.name} to ${y.name}. ${chordAlt(y)}`, `Eine Hand wechselt von ${x.name} zu ${y.name}. ${chordAlt(y)}`), () => {
    const plan = planChange(x, y);
    const A = fit(x);
    const way = Object.fromEntries(plan.moves.map((m) => [m.finger, m])) as Partial<Record<Finger, (typeof plan.moves)[number]>>;
    // it stays where its tip stays, or as a barre in the same fret; one whose tip has to cross strings travels, and the
    // tip above the picture says so too
    const flatAll = (m: (typeof plan.moves)[number]): boolean => m.from!.strings.length > 1 && m.to!.strings.length > 1;
    const keeps = plan.moves.filter((m) => m.way === 'stays' || m.way === 'lies' || m.way === 'stands').filter((m) => m.from!.fret === m.to!.fret && (m.way === 'stays' || m.to!.strings[0] === m.from!.strings[0] || flatAll(m))).map((m) => m.finger as Finger);
    // a finger that stays must not creep, unless its new neighbours need the place it has
    const pin = Object.fromEntries(keeps.map((f) => [f, A.tips[f].d!])) as Partial<Record<Finger, number>>;
    const free = fit(y);
    const pinned = keeps.length ? fit(y, pin) : free;
    const B = pinned.cost < free.cost + 14 ? pinned : free;
    // the picture that stands before and after is the new chord, so the scene starts there and goes back first
    const sc = sceneFor(B, y);
    sc.span = spanFor(A, B);
    sc.wood = woodFor(A, B);
    const order = plan.order as Finger[][];
    const movers = order.flat();
    const leaving = plan.moves.filter((m) => m.way === 'leaves').map((m) => m.finger as Finger);
    const staying = plan.moves.filter((m) => m.way === 'stays').map((m) => m.finger as Finger);
    const lying = plan.moves.filter((m) => m.way === 'lies' && keeps.includes(m.finger as Finger)).map((m) => m.finger as Finger);
    /** a barre that stands up where it lay */
    const rising = plan.moves.find((m) => m.way === 'stands' && keeps.includes(m.finger as Finger));
    const sliding = plan.moves.filter((m) => m.way === 'slides').map((m) => m.finger as Finger);
    const silent = [0, 1, 2, 3, 4, 5].filter((s) => y.frets[s] !== x.frets[s] || y.frets[s] < 0);
    const howTo = (f: Finger, src: Pose, dst: Pose): How => (way[f]?.way === 'stays' ? 'roll' : keeps.includes(f) ? 'roll' : way[f]?.way === 'slides' ? 'slide' : dst.tips[f].on && src.tips[f].on ? 'lift' : dst.tips[f].on ? 'drop' : 'rise');
    /** all fingers at once from one shape to the other */
    const leap = (t0: number, t1: number, src: Pose, dst: Pose, shape: Chord, h: number): void => {
      sc.hush(t0 + 0.04, silent);
      for (const f of FINGERS) {
        const rest = !src.tips[f].on && !dst.tips[f].on;
        if (rest || way[f]?.way === 'stays') { sc.move(f, t0, t1, dst.tips[f], rest ? 'rise' : 'roll'); continue; }
        sc.look(t0 + 0.02, f, 'move');
        sc.move(f, t0, t1, dst.tips[f], howTo(f, src, dst), h);
        sc.look(t1, f, dst.tips[f].on ? 'down' : 'idle');
        if (dst.tips[f].on) sc.landings.push({ t: t1, f });
      }
      sc.turn(t0, t1, dst.hand);
      sc.thumbTo(t0, t1, thumbFor(dst));
      sc.shape((t0 + t1) / 2, shape);
    };
    leap(0.05, 0.75, B, A, x, 10);
    sc.strum(0.76, x, 1.6);

    // what stays, what keeps its form, or where to look
    let t = 1.9;
    const lead = plan.look as Finger | null;
    const all = (order.length === 1 && order[0].length === movers.length && order[0].length > 1 && !staying.length);
    const eyes = lead && way[lead]?.to ? L(`Look at the spot for ${the(lead)}: ${place(way[lead]!.to!.strings[0], way[lead]!.to!.fret)}.`, `Schau dorthin, wo ${the(lead)} landet: ${place(way[lead]!.to!.strings[0], way[lead]!.to!.fret)}.`) : '';
    const lines = [
      staying.length ? L(`${Names([...staying, ...lying])} ${staying.length + lying.length > 1 ? 'stay' : 'stays'}.`, `${Names([...staying, ...lying])} ${staying.length + lying.length > 1 ? 'bleiben' : 'bleibt'} liegen.`)
        : lying.length ? (order.length > 1 ? L(`${The(lying[0])} stays${flatAll(way[lying[0]]!) ? ' flat' : ''}. The others move first.`, `${The(lying[0])} bleibt${flatAll(way[lying[0]]!) ? ' flach' : ''}. Zuerst gehen die anderen.`) : L(`${The(lying[0])} stays and lies down.`, `${The(lying[0])} bleibt und legt sich hin.`))
          : rising ? L(`${The(rising.finger)} stays on the ${stringName(rising.to!.strings[0])}.`, `${The(rising.finger)} bleibt auf der ${stringName(rising.to!.strings[0], true)}.`)
          : all ? L('The hand keeps its shape.', 'Die Hand behält ihre Form.')
            : sliding.length > 1 ? L(`${Names(sliding)} stay on their strings.`, `${Names(sliding)} bleiben auf ihren Saiten.`)
              : sliding.length ? (isBar(B.tips[sliding[0]]) ? L(`${The(sliding[0])} stays flat.`, `${The(sliding[0])} bleibt flach.`) : L(`${The(sliding[0])} stays on its string.`, `${The(sliding[0])} bleibt auf seiner Saite.`))
                : movers.length ? L('No finger stays.', 'Kein Finger bleibt liegen.') : '',
      leaving.length && !movers.length ? L(`Only ${the(leaving[0])} lifts.`, `Nur ${the(leaving[0])} hebt ab.`) : eyes,
    ].filter(Boolean).join(' ');
    sc.say(t, lines || L(`${y.name} is the same shape.`, `${y.name} ist derselbe Griff.`));
    const show = t - 0.35;
    for (const f of staying) { sc.look(show, f, 'stay'); }
    for (const f of lying) sc.look(show, f, 'stay');
    for (const f of [...staying, ...lying, ...(rising ? [rising.finger as Finger] : [])]) sc.tags.push({ f, text: L('stays', 'bleibt'), t0: show, t1: 99 });
    for (const f of movers) {
      if (lying.includes(f)) { const [, ...more] = B.tips[f].strings!; more.filter((s) => !A.tips[f].strings!.includes(s)).forEach((s) => sc.rings.push({ f, s, x: B.tips[f].x, kind: 'new', small: true, t0: show, t1: 99 })); continue; }
      if (rising?.finger !== f) ringAt(sc, f, B.tips[f], show, 99, 'new', f === lead);
      if (A.tips[f].on && rising?.finger !== f) ringAt(sc, f, A.tips[f], show + 0.6, 99, 'old');
      if (A.tips[f].on && rising?.finger !== f) {
        const slides = way[f]?.way === 'slides';
        // a sliding barre is one path, along the thickest string it holds before and after
        const along = slides ? stringY(Math.max(Math.min(...A.tips[f].strings!), Math.min(...B.tips[f].strings!))) : null;
        const pts = Array.from({ length: 17 }, (_, i): P3 => [lerp(A.tips[f].x, B.tips[f].x, i / 16), along ?? lerp(A.tips[f].y, B.tips[f].y, i / 16), 1.6 + (slides ? 0 : 11 * Math.sin((i / 16) * Math.PI))]);
        sc.ways.push({ pts, solid: slides, t0: show, t1: 99 });
        if (slides) sc.tags.push({ f, text: L('slides', 'rutscht'), t0: show, t1: 99 });
      }
    }
    for (const f of leaving) ringAt(sc, f, A.tips[f], show + 0.6, 99, 'old');
    const thumbA = thumbFor(A);
    const thumbB = thumbFor(B);

    // up a little, and the new shape forms in the air
    t += 0.15;
    const go = t;
    sc.hush(go, silent);
    const waits: Partial<Record<Finger, boolean>> = {};
    const far = order.length > 1 && Math.abs(B.hand[0] - A.hand[0]) > 38;
    const steps = Math.max(1, order.length);
    const first = go + (order.length > 1 || leaving.length ? 0.95 : 0.1);
    const total = first + steps * (SLOW + 0.65);
    // the hand is there with the first finger, unless one that stays holds it back; over a long way it goes ahead of all
    const there = far ? go + 0.9 : staying.length || lying.length ? total - 0.65 : first + 0.1 + SLOW;
    for (const f of FINGERS) {
      if (staying.includes(f)) { sc.move(f, go, total, B.tips[f], 'roll'); continue; }
      if (leaving.includes(f)) {
        // up first, then along with the hand
        sc.look(go, f, 'move');
        if (!far) sc.move(f, go, go + 0.7, { ...A.tips[f], y: A.tips[f].y + 5, z: 24, flat: 0, roll: 0, on: 0 }, 'rise');
        sc.move(f, far ? go : go + 0.7, there, B.tips[f], 'rise');
        sc.look(far ? there : go + 0.7, f, 'idle');
        continue;
      }
      if (!movers.includes(f)) { sc.move(f, go, total, B.tips[f], 'rise'); continue; }
      const w = way[f]!.way;
      if (keeps.includes(f) || order.length < 2) continue;
      const a = A.tips[f];
      const b = B.tips[f];
      if (w === 'slides') {
        // along the string with the hand, light, and pressed when its turn comes
        if (far) sc.move(f, go, go + 0.9, { ...b, z: b.z + 1, on: 0.4 }, 'slide');
        continue;
      }
      const k = far ? 1 : 0.5;
      sc.move(f, go, go + 0.9, { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: (a.on ? 17 : 19), on: 0, flat: b.flat * 0.25, roll: 0 }, 'rise');
      sc.look(go, f, 'wait');
      waits[f] = true;
    }
    sc.turn(go, there, B.hand);
    sc.thumbTo(go, there, thumbB);
    sc.shape(first, y);
    t = first;
    order.forEach((group, i) => {
      const hit = t + 0.1 + SLOW;
      const f0 = group[0];
      const m0 = way[f0]!;
      const goal = m0.to!;
      const ds = goal.strings[0] - (m0.from?.strings[0] ?? goal.strings[0]);
      const df = goal.fret - (m0.from?.fret ?? goal.fret);
      const bar = goal.strings.length > 1;
      const words = (): string => {
        if (group.length > 1) {
          const far = [ds ? L(Math.abs(ds) === 1 ? 'to the next string' : `${count(Math.abs(ds))} strings over`, Math.abs(ds) === 1 ? 'auf die nächste Saite' : `${count(Math.abs(ds))} Saiten weiter`) + (ds > 0 ? L(', towards the thin ones', ', zu den dünnen hin') : L(', towards the thick ones', ', zu den dicken hin')) : '', df ? L(`${count(Math.abs(df))} fret${Math.abs(df) > 1 ? 's' : ''} ${df > 0 ? 'up' : 'back'}`, `${Math.abs(df) > 1 ? `${count(Math.abs(df))} Bünde` : 'einen Bund'} ${df > 0 ? 'höher' : 'zurück'}`) : ''].filter(Boolean).join(L(', ', ', '));
          return L(`${Names(group)} keep their shape: ${far}.`, `${Names(group)} behalten ihre Form: ${far}.`);
        }
        if (m0.way === 'slides') return bar ? L(`${The(f0)} stays flat and slides to fret ${goal.fret}.`, `${The(f0)} bleibt flach und rutscht in den ${goal.fret}. Bund.`) : L(`${The(f0)} keeps its string and slides ${count(Math.abs(df))} fret${Math.abs(df) > 1 ? 's' : ''} ${df > 0 ? 'up' : 'back'}.`, `${The(f0)} bleibt auf seiner Saite und rutscht ${Math.abs(df) > 1 ? `${count(Math.abs(df))} Bünde` : 'einen Bund'} ${df > 0 ? 'höher' : 'zurück'}.`);
        if (m0.way === 'lies' && keeps.includes(f0) && flatAll(m0)) return L(`${The(f0)} stays flat and reaches on to the ${stringName(goal.strings[0])}.`, `${The(f0)} bleibt flach und reicht weiter bis zur ${stringName(goal.strings[0], true)}.`);
        if (m0.way === 'lies' && keeps.includes(f0)) { const more = goal.strings.filter((s) => !m0.from!.strings.includes(s) && y.frets[s] === goal.fret); return L(`${The(f0)} lies down where it stands and takes ${strings(more)} too.`, `${The(f0)} legt sich hin, wo er steht, und nimmt ${strings(more)} dazu.`); }
        if (m0.way === 'stands' && keeps.includes(f0)) return L(`${The(f0)} stands up on its tip: ${place(goal.strings[0], goal.fret)}.`, `${The(f0)} richtet sich auf: ${place(goal.strings[0], goal.fret)}.`);
        if (bar) return L(`${cap(nameOf(f0))}: flat across fret ${goal.fret}, turned a little towards the nut.`, `${cap(nameOf(f0))}: flach über den ${goal.fret}. Bund, ein wenig zum Sattel gedreht.`);
        return m0.way === 'joins' ? L(`${The(f0)} joins: ${place(goal.strings[0], goal.fret)}.`, `${The(f0)} kommt dazu: ${place(goal.strings[0], goal.fret)}.`) : `${cap(nameOf(f0))}: ${place(goal.strings[0], goal.fret)}.`;
      };
      sc.say(t, words());
      // all of it is there when the picture stops for the sentence
      sc.focus(t - 0.45, f0, goal.fret);
      if (bar || m0.way === 'stands') sc.cuts.push([t - 0.45, hit + 0.45]);
      if (bar && Math.abs(thumbB.y - thumbA.y) > 5) sc.showThumb(t - 0.35, hit + 0.45);
      for (const f of group) {
        const how: How = keeps.includes(f) ? 'roll' : way[f]!.way === 'slides' ? 'slide' : waits[f] || !A.tips[f].on ? 'drop' : 'lift';
        sc.land(f, t + 0.1, hit, B.tips[f], how, 12);
        for (const r of [...sc.rings.filter((q) => q.f === f), ...sc.tags.filter((q) => q.f === f)]) if (r.t1 === 99) r.t1 = 'kind' in r && r.kind === 'old' ? total + 0.2 : hit - 0.12;
        if (lying.includes(f)) sc.tags.push({ f, text: flatAll(way[f]!) ? L('reaches on', 'reicht weiter') : L('lies down', 'legt sich hin'), t0: t, t1: hit + 0.2 });
      }
      if (group.length > 1) sc.ties.push({ f: group, t0: i ? go : t, t1: hit + 0.25 });
      const heard = [...new Set(group.flatMap((f) => (isBar(B.tips[f]) ? alone(y, B.spots[f]!) : B.spots[f]!.strings)))].sort((a, b) => a - b);
      sc.sounds.push({ t: hit, midis: heard.map((s) => midi(s, y.frets[s])), kind: 'pluck', dur: 1.1 });
      for (const s of heard) sc.rung.push({ t: hit, s, fret: y.frets[s], a: 1, tau: 0.8 });
      sc.picked(hit, heard[0], heard[heard.length - 1]);
      t = hit + 0.55;
    });
    if (!order.length) t = first + 0.3;
    for (const r of [...sc.rings, ...sc.ways, ...sc.tags]) if (r.t1 === 99) r.t1 = t;
    for (const f of staying) sc.look(t + 0.3, f, 'down');
    sc.say(t, order.length > 1 ? L(`${y.name}. This order is one good way; soon they land together.`, `${y.name}. Diese Reihenfolge ist ein guter Weg; bald landen alle zusammen.`) : L(`${y.name}.`, `${y.name}.`));
    sc.strum(t + 0.35, y, 2);
    sc.length = t + 1.8;

    // the same at full speed: back, once ringing, and over in one movement
    const f0 = sc.length + 0.02;
    leap(f0 + 0.05, f0 + 0.6, B, A, x, 10);
    sc.strum(f0 + 0.61, x, 1.2);
    leap(f0 + 1.35, f0 + 1.87, A, B, y, 10);
    sc.strum(f0 + 1.88, y, 2);
    sc.fast = { from: f0, to: f0 + 3.4, rate: 1 };
    return sc;
  });
}

/* ------------------------------------------------------------------ two notes from one pluck */
export interface Slur { s: number; frets: number[]; hows: ('h' | 'p')[]; fingers?: number[] }
/** which finger takes which fret of a slur, if nobody says: one finger to a fret, the lowest with the index finger */
function slurFingers(p: Slur): Map<number, Finger> {
  const out = new Map<number, Finger>();
  const held = [...new Set(p.frets.filter((f) => f > 0))].sort((a, b) => a - b);
  const open = p.frets.includes(0);
  held.forEach((fret) => {
    const given = p.fingers?.[p.frets.indexOf(fret)];
    // over an open string a single finger is free to choose: the middle one is the strongest
    const own = held.length === 1 && open ? clamp(fret <= 3 ? fret : 2, 1, 3) : clamp(fret - held[0] + 1, 1, 4);
    out.set(fret, (given && given > 0 ? given : own) as Finger);
  });
  return out;
}
const slurKey = (p: Slur): string => `${p.s}|${p.frets.join()}|${p.hows.join()}|${p.fingers?.join() ?? ''}`;
const slurTitle = (p: Slur): string => (p.hows.every((h) => h === 'h') ? L('Hammer-on', 'Hammer-on') : p.hows.every((h) => h === 'p') ? L('Pull-off', 'Pull-off') : L('Hammer-on and pull-off', 'Hammer-on und Pull-off'));

/** the hand over one string: who holds which fret, and the ways a finger strikes, hooks and waits */
function slurScene(p: Slur) {
  const who = slurFingers(p);
  const spots: Partial<Record<Finger, Spot>> = {};
  for (const [fret, f] of who) spots[f] = { strings: [p.s], fret };
  const shape: Shape = { frets: [-1, -1, -1, -1, -1, -1].map((_, s) => (s === p.s ? Math.max(...p.frets) : -1)), fingers: [], spots };
  const pose = fit(shape);
  const sc = new Scene(pose.hand, pose.tips, thumbFor(pose), shape);
  sc.mode = 'cut';
  const held = [...who.keys()];
  const lo = Math.min(...held);
  const hi = Math.max(...held);
  // the whole hand has to be on the picture, the little finger too
  const right = Math.max(fretX(hi) + 22, pose.tips[4].x + 15);
  sc.span = lo <= 3 ? [nutEdge([{ hand: pose.hand, thumb: thumbFor(pose) }]), Math.max(112, right)] : [Math.min(fretX(lo - 1) - 16, pose.tips[1].x - 22), right];
  const waiting = (f: Finger): Tip => ({ ...pose.tips[f], z: pressZ(f) + 13, y: pose.tips[f].y + 1.5, on: 0 });
  return { sc, pose, who, ...slurMoves(sc, pose, p.s, who, waiting) };
}
/** the ways a finger strikes a string and leaves it again, for a hand of its own and inside a chord */
function slurMoves(sc: Scene, pose: Pose, s: number, who: Map<number, Finger>, waiting: (f: Finger) => Tip) {
  const HOOK = 3.4;
  const tip = (f: Finger): Tip => pose.tips[f];
  return {
    waiting,
    /** the finger that holds the string at a moment is shown in the cut */
    show(t: number, fret: number): void { sc.focus(t, who.get(fret)!, fret); },
    raise(t0: number, t1: number, fret: number): void { const f = who.get(fret)!; sc.move(f, t0, t1, waiting(f), 'rise'); sc.look(t0, f, 'wait'); },
    lay(t0: number, t1: number, fret: number): void { const f = who.get(fret)!; sc.look(t0, f, 'move'); sc.move(f, t0, t1, tip(f), 'drop'); sc.look(t1, f, 'down'); },
    /** down to just above the string, slowly: the moment before the blow */
    near(t0: number, t1: number, fret: number): void { const f = who.get(fret)!; sc.look(t0, f, 'move'); sc.move(f, t0, t1, { ...tip(f), z: pressZ(f) + 6, on: 0 }, 'rise'); },
    strike(t0: number, t1: number, fret: number, a = 0.75, dur = 2.4): void { const f = who.get(fret)!; sc.look(t0, f, 'move'); sc.move(f, t0, t1, tip(f), 'strike'); sc.look(t1, f, 'down'); sc.landings.push({ t: t1, f }); sc.tone(t1, s, fret, 'hammer', a, dur); },
    /** sideways first, and the string goes with it */
    hook(t0: number, t1: number, fret: number, below: number): void { const f = who.get(fret)!; sc.look(t0, f, 'move'); sc.bendString = { s, f, from: below ? fretX(below) : 0 }; sc.move(f, t0, t1, { ...tip(f), y: tip(f).y + HOOK, k: 0.72 }, 'hook'); },
    /** and off, clear of the string that now rings: in a ringing chord also clear of the next one */
    snap(t0: number, t1: number, fret: number, below: number, a = 0.8, dur = 2.4): void { const f = who.get(fret)!; sc.move(f, t0, t1, { ...waiting(f), y: stringY(s) + 7.4, z: pressZ(f) + 6.5, k: 0.72 }, 'rise'); sc.look(t1, f, 'wait'); sc.tone(t0 + 0.01, s, below, 'pull', a, dur); },
    away(t0: number, t1: number, fret: number): void { const f = who.get(fret)!; sc.move(f, t0, t1, waiting(f), 'rise'); },
    down: (from: number): [number, number][] => { const y = Math.max(stringY(s) - 10.5, -EDGE - 3); return [[y, from], [y, from * 0.62], [y, 9]]; },
    /** along the strings to the thin ones first, and only then away from the wood: over the finger, for that is its way */
    out: (): [number, number][] => { const y = stringY(s); return [[y - 1, 6.5], [y + 5.5, 7.5], [y + 10.5, 11.5], [y + 13, 18]]; },
  };
}
type Moves = ReturnType<typeof slurMoves>;
/** the phrase once at the speed of music, from the place of waiting to the last note */
function slurAtSpeed(m: Moves, sc: Scene, p: Slur, t: number, gap = 0.42): number {
  sc.hush(t, [p.s]);
  sc.pluck(t + 0.45, p.s, p.frets[0], 1.4);
  let at = t + 0.45;
  p.hows.forEach((h, i) => {
    const a = p.frets[i];
    const b = p.frets[i + 1];
    at += gap;
    m.show(at - 0.3, h === 'h' ? b : a);
    if (h === 'h') m.strike(at - 0.09, at, b, 0.75, 1.6);
    else { m.hook(at - 0.12, at - 0.01, a, b); m.snap(at - 0.01, at + 0.05, a, b, 0.75, 1.6); m.away(at + 0.3, at + 0.6, a); }
  });
  return at + 1.0;
}
/** the hand at the start of the phrase: a finger that will strike waits, one that will be pulled off lies */
function slurStart(m: Moves, p: Slur, t0: number, t1: number): void {
  const done = new Set<number>();
  p.hows.forEach((h, i) => {
    const fret = h === 'h' ? p.frets[i + 1] : p.frets[i];
    if (done.has(fret) || fret === 0) return;
    done.add(fret);
    if (h === 'h') m.raise(t0, t1, fret);
    else m.lay(t0, t1, fret);
  });
}
const lowHold = (who: Map<number, Finger>, fret: number): string => (fret ? L(`${The(who.get(fret)!)} holds fret ${fret} and stays.`, `${The(who.get(fret)!)} hält den ${fret}. Bund und bleibt.`) : L('No finger is down yet.', 'Noch liegt kein Finger.'));

function slurPass(m: Moves, sc: Scene, p: Slur, who: Map<number, Finger>, t: number): number {
  const top = p.frets;
  const h0 = p.hows[0] === 'h';
  sc.say(t, h0
    ? L(`${lowHold(who, top[0])} ${The(who.get(top[1])!)} waits a finger's breadth above fret ${top[1]}.`, `${lowHold(who, top[0])} ${The(who.get(top[1])!)} wartet einen Fingerbreit über dem ${top[1]}. Bund.`)
    : top[1] ? L(`Both fingers are down first: fret ${top[1]} and fret ${top[0]}.`, `Erst liegen beide Finger: ${top[1]}. und ${top[0]}. Bund.`) : L(`${The(who.get(top[0])!)} holds fret ${top[0]}. No finger lies behind it.`, `${The(who.get(top[0])!)} hält den ${top[0]}. Bund. Dahinter liegt kein Finger.`));
  t += 0.5;
  sc.say(t, L('Pluck once.', 'Einmal zupfen.'));
  sc.pluck(t + 0.4, p.s, top[0], 7);
  t += 1.1;
  p.hows.forEach((h, i) => {
    const a = top[i];
    const b = top[i + 1];
    m.show(t - 0.35, h === 'h' ? b : a);
    if (h === 'h') {
      if (i) sc.look(t - 0.2, who.get(b)!, 'wait');
      m.near(t - 0.25, t + 0.35, b);
      sc.arrows.push({ pts: m.down(27), t0: t - 0.1, t1: t + 0.75 });
      sc.say(t + 0.4, L(`Now it drops, close behind the wire. Faster, not harder.`, 'Jetzt fällt er, dicht hinters Stäbchen. Schneller, nicht fester.'));
      m.strike(t + 0.75, t + 0.86, b, 0.78, 6);
      sc.say(t + 1.6, L('It stays down. A little softer is normal.', 'Er bleibt liegen. Etwas leiser ist normal.'));
      t += 2.3;
    } else {
      sc.arrows.push({ pts: m.out(), t0: t - 0.35, t1: t + 1.05 });
      sc.say(t, L(`${The(who.get(a)!)} plucks as it leaves: a small hook towards the thin strings.`, `${The(who.get(a)!)} zupft beim Gehen: ein kleiner Haken zu den dünnen Saiten hin.`));
      m.hook(t + 0.1, t + 1.0, a, b);
      m.snap(t + 1.0, t + 1.08, a, b, 0.85, 5);
      sc.say(t + 1.8, b ? L(`Fret ${b} sounds. ${The(who.get(b)!)} was there all the time.`, `Der ${b}. Bund klingt. ${The(who.get(b)!)} lag die ganze Zeit da.`) : L('The open string sounds.', 'Die leere Saite klingt.'));
      m.away(t + 1.9, t + 2.4, a);
      t += 2.6;
    }
  });
  return t;
}
const slurAlt = (p: Slur): string => L(`One string from the side, the neck cut through: ${slurTitle(p)} on the ${stringName(p.s)}, frets ${p.frets.join(', ')}.`, `Eine Saite von der Seite, der Hals durchgeschnitten: ${slurTitle(p)} auf der ${stringName(p.s, true)}, Bünde ${p.frets.join(', ')}.`);

/** Hammer-on, pull-off, or several in a row on one string. frets: the notes in order, 0 for the open string; hows: how each next one comes. */
export function slurClip(p: Slur): Clip {
  return made(`slur|${slurKey(p)}`, slurTitle(p), slurAlt(p), () => {
    const { sc, who, ...m } = slurScene(p);
    for (const [, f] of who) sc.look(-1, f, 'down');
    m.show(-1, p.hows[0] === 'h' ? p.frets[1] : p.frets[0]);
    slurStart(m, p, 0.1, 0.7);
    let t = slurPass(m, sc, p, who, 1.0);
    settle(sc, who, t - 0.3, t + 0.1);
    sc.length = t + 0.3;
    t = sc.length + 0.02;
    slurStart(m, p, t + 0.02, t + 0.3);
    t = slurAtSpeed(m, sc, p, t + 0.2);
    slurStart(m, p, t, t + 0.3);
    const end = slurAtSpeed(m, sc, p, t + 0.2);
    settle(sc, who, end - 0.4, end);
    sc.fast = { from: sc.length + 0.02, to: end + 0.1, rate: 1 };
    return sc;
  });
}
/** all fingers of a slur down on their frets: the picture that stands */
function settle(sc: Scene, who: Map<number, Finger>, t0: number, t1: number): void {
  for (const [, f] of who) { sc.move(f, t0, t1, sc.tips0[f], 'rise'); sc.look(t1, f, 'down'); }
}

/** The usual fault of a slur, then the right way: a hammer that comes down slowly, a pull-off that only lifts. */
export function slurFaultClip(p: Slur): Clip {
  return made(`slurfault|${slurKey(p)}`, slurTitle(p), slurAlt(p), () => {
    const { sc, who, ...m } = slurScene(p);
    for (const [, f] of who) sc.look(-1, f, 'down');
    const h = p.hows[0];
    const a = p.frets[0];
    const b = p.frets[1];
    m.show(-1, h === 'h' ? b : a);
    slurStart(m, p, 0.1, 0.7);
    let t = 1.0;
    sc.say(t, L('What usually happens when the second note is missing:', 'Was meistens passiert, wenn der zweite Ton fehlt:'));
    sc.pluck(t + 0.5, p.s, a, 5);
    t += 1.2;
    if (h === 'h') {
      const f = who.get(b)!;
      sc.say(t, L('The finger comes down slowly. It comes to rest on the string and stops it.', 'Der Finger kommt zu langsam. Er legt sich auf die Saite und bremst sie ab.'));
      sc.look(t, f, 'move');
      sc.move(f, t + 0.1, t + 1.3, { ...sc.tips0[f], z: pressZ(f) + 2.3, on: 0 }, 'rise');
      sc.tone(t + 1.3, p.s, b, 'thud');
      sc.deads.push({ s: p.s, t0: t + 1.32, t1: t + 2.6 });
      sc.move(f, t + 1.3, t + 1.7, sc.tips0[f], 'rise');
      sc.look(t + 1.7, f, 'down');
      t += 2.4;
      m.raise(t + 0.1, t + 0.6, b);
      sc.say(t + 0.7, L('Better: let it fall from the knuckle. Faster, not harder.', 'Besser: aus dem Grundgelenk fallen lassen. Schneller, nicht fester.'));
      t += 0.8;
      sc.pluck(t + 0.4, p.s, a, 6);
      sc.arrows.push({ pts: m.down(27), t0: t + 0.4, t1: t + 1.25 });
      m.strike(t + 1.25, t + 1.36, b, 0.8, 4);
      t += 2.6;
    } else {
      const f = who.get(a)!;
      sc.say(t, L('The finger only lifts. The string is left almost still.', 'Der Finger hebt nur ab. Die Saite steht fast still.'));
      sc.look(t, f, 'move');
      sc.move(f, t + 0.1, t + 0.9, { ...sc.tips0[f], z: pressZ(f) + 11, on: 0 }, 'rise');
      sc.look(t + 0.9, f, 'wait');
      sc.tone(t + 0.35, p.s, b, 'thud');
      sc.rung.push({ t: t + 0.4, s: p.s, fret: b, a: 0.07, tau: 0.6 });
      t += 1.8;
      m.lay(t + 0.1, t + 0.7, a);
      sc.say(t + 0.8, L('Better: take the string along, towards the thin strings, and let it go.', 'Besser: die Saite mitnehmen, zu den dünnen Saiten hin, und loslassen.'));
      t += 0.9;
      sc.pluck(t + 0.3, p.s, a, 5);
      sc.arrows.push({ pts: m.out(), t0: t + 0.4, t1: t + 1.8 });
      m.hook(t + 0.9, t + 1.7, a, b);
      m.snap(t + 1.7, t + 1.78, a, b, 0.85, 4);
      m.away(t + 2.4, t + 2.8, a);
      t += 3.0;
    }
    settle(sc, who, t - 0.1, t + 0.4);
    sc.length = t + 0.6;
    t = sc.length + 0.02;
    slurStart(m, p, t + 0.02, t + 0.3);
    const end = slurAtSpeed(m, sc, { ...p, frets: [a, b], hows: [h] }, t + 0.2);
    settle(sc, who, end - 0.4, end);
    sc.fast = { from: t, to: end + 0.1, rate: 1 };
    return sc;
  });
}

/** A hammer-on inside a held chord: all fingers but one stay, that one falls on its string while it rings open. */
export function hammerInChordClip(chordId: string, s: number, finger: number): Clip {
  const c = CHORDS[chordId];
  const f = finger as Finger;
  return made(`hammer|${chordId}|${s}|${finger}`, `${c.name}: Hammer-on`, chordAlt(c), () => {
    const pose = fit(c);
    const sp = pose.spots[f];
    const sc = sceneFor(pose, c);
    if (!sp || isBar(sp)) { sc.length = 0.1; return sc; }
    const str = sp.strings.includes(s) ? s : sp.strings[0];
    sc.mode = 'cut';
    const fret = sp.fret;
    const m = slurMoves(sc, pose, str, new Map([[fret, f]]), (g) => ({ ...pose.tips[g], z: pressZ(g) + 13, y: pose.tips[g].y + 1.5, on: 0 }));
    m.show(-1, fret);
    m.raise(0.1, 0.8, fret);
    ringAt(sc, f, pose.tips[f], 0.2, 99, 'new');
    sc.say(1.0, L(`Hold ${c.name}, but leave ${the(f)} off.`, `Greif ${c.name}, aber lass den ${nameOf(f).replace('kleiner', 'kleinen')} weg.`));
    sc.say(1.5, L(`Pluck the ${stringName(str)}: it rings open.`, `Zupf die ${stringName(str)}: Sie klingt leer.`));
    sc.pluck(1.9, str, 0, 7);
    m.near(2.4, 3.1, fret);
    sc.arrows.push({ pts: m.down(27), t0: 2.6, t1: 3.5 });
    sc.say(3.2, L(`Now ${the(f)} drops onto fret ${fret}. Faster, not harder.`, `Jetzt fällt ${the(f)} in den ${fret}. Bund. Schneller, nicht fester.`));
    m.strike(3.5, 3.6, fret, 0.8, 4);
    for (const r of sc.rings) r.t1 = 3.5;
    sc.say(4.5, L('The others stay down. Strum on.', 'Die anderen bleiben liegen. Schlag weiter.'));
    sc.strum(4.9, c, 2);
    sc.length = 6.4;
    let t = sc.length + 0.02;
    for (let i = 0; i < 2; i++) {
      sc.hush(t + 0.05);
      m.raise(t + 0.05, t + 0.35, fret);
      sc.pluck(t + 0.6, str, 0, 1.2);
      m.strike(t + 0.91, t + 1.0, fret, 0.8, 1.2);
      sc.strum(t + 1.4, c, 1.4);
      t += i ? 2.7 : 2.1;
    }
    sc.fast = { from: sc.length + 0.02, to: t, rate: 1 };
    return sc;
  });
}

/* ------------------------------------------------------------------ repairs */
/** which finger usually silences a string of a chord, and how: it leans over it, it lies hollow, or it does not reach the wood */
function culprit(c: Chord, s: number): { f: Finger; why: 'leans' | 'hollow' | 'light' } | null {
  const pose = fit(c);
  const sol = solveHand(pose.hand, pose.tips);
  const own = pose.used.find((f) => pose.spots[f]!.strings.includes(s) && c.frets[s] === pose.spots[f]!.fret) ?? null;
  if (own && isBar(pose.spots[own])) return { f: own, why: 'hollow' };
  // the finger comes over the thin edge: it passes every string between that edge and its own
  let best: { f: Finger; a: number } | null = null;
  for (const f of pose.used) {
    const sp = pose.spots[f]!;
    if (f === own || isBar(sp) || c.frets[s] >= sp.fret) continue;
    const a = air(flesh(sol[f], 24, 2.4), s) + (s < sp.strings[0] ? 1.5 : 0) + 0.6 * Math.max(0, Math.abs(s - sp.strings[0]) - 1);
    if (!best || a < best.a) best = { f, a };
  }
  if (best && (!own || best.a < 2.2)) return { f: best.f, why: 'leans' };
  return own ? { f: own, why: 'light' } : null;
}

/** Why a string of a chord stays silent, usually, and the repair: for this chord and this string. */
export function deadStringClip(chordId: string, s: number): Clip {
  const c = CHORDS[chordId];
  const str = stringName(s);
  return made(`dead|${chordId}|${s}`, L(`${c.name}: the ${str} is silent`, `${c.name}: Die ${str} schweigt`), chordAlt(c), () => {
    const pose = fit(c);
    const sc = sceneFor(pose, c);
    const who = c.frets[s] < 0 ? null : culprit(c, s);
    if (!who) {
      // nothing can lean on it: it is not part of the chord, or no finger comes near
      const played = [0, 1, 2, 3, 4, 5].filter((q) => c.frets[q] >= 0);
      const first = played[0];
      const last = played[played.length - 1];
      const leave = s < first ? L(`Start the strum on the ${stringName(first)}.`, `Fang den Schlag erst bei der ${stringName(first, true)} an.`)
        : s > last ? L(`End the strum on the ${stringName(last)}.`, `Hör mit dem Schlag bei der ${stringName(last, true)} auf.`)
          : L('Let the finger beside it touch it lightly, so that it stays silent.', 'Der Finger daneben soll sie leicht berühren, dann bleibt sie stumm.');
      sc.say(0.5, c.frets[s] < 0 ? L(`The ${str} is not part of ${c.name}. ${leave}`, `Die ${str} gehört nicht zu ${c.name}. ${leave}`) : L(`Nothing should touch the ${str}. Lift the hand and pluck it once alone.`, `Nichts soll die ${str} berühren. Nimm die Hand weg und zupf sie einmal allein.`));
      sc.strum(0.9, c, 2);
      sc.length = 2.4;
      return sc;
    }
    const { f, why } = who;
    const sp = pose.spots[f]!;
    const tip = pose.tips[f];
    const fret = c.frets[s];
    sc.mode = 'cut';
    sc.focus(-1, f, sp.fret);
    /** the hand with the finger as it is when the string is silent */
    const low: Hand = [pose.hand[0], pose.hand[1] + 6, pose.hand[2] - 6, pose.hand[3], pose.hand[4]];
    const bad: Tip = why === 'leans' ? leaning(pose, f, s, low) : why === 'hollow' ? { ...tip, flat: 0.62, roll: 0, z: tip.z + 0.3 } : { ...tip, z: pressZ(f) + 1.9, x: tip.x - 4 };
    if (why === 'leans') sc.turn(0.2, 1.1, low);
    sc.move(f, 0.2, 1.1, bad, 'roll');
    sc.look(0.2, f, 'move');
    sc.say(1.2, why === 'leans' ? (s < sp.strings[0] ? L(`Usually ${the(f)} slips a little over and its tip touches the ${str}.`, `Meistens rutscht ${the(f)} ein wenig hinüber, und seine Kuppe berührt die ${str}.`)
      : s === sp.strings[0] + 1 ? L(`Usually ${the(f)} leans over and its flesh touches the ${str}.`, `Meistens kippt ${the(f)}, und seine Unterseite berührt die ${str}.`)
        : L(`Usually ${the(f)} lies too flat, and its underside touches the ${str}.`, `Meistens liegt ${the(f)} zu flach, und seine Unterseite berührt die ${str}.`))
      : why === 'hollow' ? L(`Usually the index finger arches a little, and the ${str} lies in the hollow.`, `Meistens wölbt sich der Zeigefinger ein wenig, und die ${str} liegt in der Mulde.`)
        : L(`Usually the string is not pressed all the way down to the wire.`, 'Meistens ist die Saite nicht ganz bis aufs Stäbchen gedrückt.'));
    sc.deads.push({ s, t0: 1.1, t1: 3.2 });
    sc.tone(1.7, s, fret, 'thud');
    sc.picked(1.7, s);
    sc.say(3.0, why === 'leans' ? L('Stand it up on its tip. More arch, not more force.', 'Stell ihn auf die Kuppe. Mehr Bogen, nicht mehr Kraft.')
      : why === 'hollow' ? L('Straighten it and roll it a little towards the nut, onto its bony side.', 'Streck ihn und roll ihn ein wenig zum Sattel, auf die knochige Seite.')
        : L('Closer to the wire first, then a little more pressure.', 'Erst näher ans Stäbchen, dann etwas mehr Druck.'));
    if (why === 'leans') sc.turn(3.2, 4.3, pose.hand);
    sc.move(f, 3.2, 4.3, tip, 'roll');
    sc.look(4.3, f, 'down');
    sc.pluck(4.5, s, fret, 3);
    sc.say(4.4, L(`Now the ${str} rings. Check it by plucking it alone.`, `Jetzt klingt die ${str}. Prüf sie, indem du sie einzeln zupfst.`));
    sc.length = 6.2;
    return sc;
  });
}
/** the finger tipped over just as far as it takes to touch the string */
function leaning(pose: Pose, f: Finger, s: number, hand: Hand): Tip {
  const tip = pose.tips[f];
  const own = pose.spots[f]!.strings[0];
  let out: Tip = tip;
  for (let k = tip.k; k >= -0.6; k -= 0.06) {
    // a string on the far side of its own is touched by the very tip that slips over it
    out = { ...tip, k, y: tip.y - (s < own ? (tip.k - k) * 5 : 0) };
    if (air(flesh(solveFinger(f, knuckle(hand, f), out, 0, k), 30, 3), s) < -0.4) break;
  }
  return out;
}

/** From the middle of the fret up to the wire: for a string of a chord that rattles. */
export function wireClip(chordId: string, s: number): Clip {
  const c = CHORDS[chordId];
  // an open string has no finger to move: there a neighbour brushes it
  if (c.frets[s] <= 0) return deadStringClip(chordId, s);
  return made(`wire|${chordId}|${s}`, L(`${c.name}: close to the wire`, `${c.name}: nah ans Stäbchen`), chordAlt(c), () => {
    const pose = fit(c);
    const sc = sceneFor(pose, c);
    const f = pose.used.find((q) => pose.spots[q]!.strings.includes(s) && pose.spots[q]!.fret === c.frets[s])!;
    const fret = c.frets[s];
    const tip = pose.tips[f];
    const wide = fretX(fret) - fretX(fret - 1);
    const beside = pose.used.filter((g) => pose.spots[g]!.fret === fret && isBar(pose.tips[g]) === isBar(tip));
    // back into the middle of the fret, and whoever stands beside it goes along: they need the same room
    const back = Math.min(Math.max(wide * 0.58 - tip.d!, 6), wide - 5 - Math.max(...beside.map((g) => pose.tips[g].d!)));
    const mid = (g: Finger): Tip => ({ ...pose.tips[g], x: pose.tips[g].x - back });
    const crowded = tip.d! > 9;
    sc.mode = 'side';
    sc.sideOf = { s, f, fret };
    sc.look(0.1, f, 'move');
    for (const g of beside) sc.move(g, 0.1, 0.9, mid(g), 'slide');
    // a finger that lies across goes with the whole hand, or it would lie askew
    const shifted = (x: number): Hand => (isBar(tip) ? [pose.hand[0] + x - tip.x, pose.hand[1], pose.hand[2], pose.hand[3], pose.hand[4]] : pose.hand);
    sc.turn(0.1, 0.9, shifted(tip.x - back));
    sc.look(0.9, f, 'down');
    sc.say(1.0, L('In the middle of the fret the string lies loosely on the wire: it rattles.', 'Mitten im Bund liegt die Saite nur lose auf dem Stäbchen: Sie schnarrt.'));
    sc.pluck(1.4, s, fret, 2, 'buzz');
    sc.rings.push({ f, s, x: tip.x, kind: 'new', t0: 0.65, t1: 4.0 });
    sc.say(3.1, L('Closer to the wire, with the same pressure.', 'Näher ans Stäbchen, mit demselben Druck.'));
    sc.hush(3.2, [s]);
    sc.look(3.2, f, 'move');
    for (const g of beside) sc.move(g, 3.2, 4.2, pose.tips[g], 'slide');
    sc.turn(3.2, 4.2, pose.hand);
    sc.look(4.2, f, 'down');
    sc.pluck(4.4, s, fret, 3);
    sc.say(4.3, crowded ? L('As close as its neighbours let it. It rings clean, and it takes less force.', 'So nah, wie die Nachbarn es zulassen. Sie klingt sauber und braucht weniger Kraft.')
      : L('Right behind the wire it rings clean, and it takes less force.', 'Dicht hinter dem Stäbchen klingt sie sauber und braucht weniger Kraft.'));
    sc.length = 6.2;
    return sc;
  });
}

/** The barre: the index finger lies down, turns to its bony side, and holds only what no other finger holds. */
export function barreClip(chordId: string): Clip {
  const c = CHORDS[chordId];
  const pose = fit(c);
  const f = pose.bar;
  if (!f) return chordClip(chordId);
  return made(`barre|${chordId}`, L(`${c.name}: the index finger lies down`, `${c.name}: Der Zeigefinger legt sich hin`), chordAlt(c), () => {
    const sc = sceneFor(pose, c);
    const sp = pose.spots[f]!;
    const tip = pose.tips[f];
    const rest = landing(c).filter((g) => g !== f);
    const own = alone(c, sp);
    const across = [0, 1, 2, 3, 4, 5].filter((s) => s >= Math.min(...sp.strings) && s <= Math.max(...sp.strings));
    const over = across.filter((s) => !own.includes(s));
    sc.focus(-1, f, sp.fret);
    liftAll(sc, pose, 0.1, 0.9, 14);
    ringAt(sc, f, tip, 0.3, 2.4, 'new');
    sc.cuts.push([0.55, 5.4]);
    sc.say(1.0, L(`First the index finger alone: flat across fret ${sp.fret}, close to the wire.`, `Erst der Zeigefinger allein: flach über den ${sp.fret}. Bund, dicht ans Stäbchen.`));
    // it comes down on its soft side first, then turns
    const soft: Tip = { ...tip, roll: 0 };
    sc.look(1.2, f, 'move');
    sc.move(f, 1.2, 2.4, soft, 'rise');
    sc.look(2.4, f, 'down');
    sc.tone(2.4, Math.min(...sp.strings), sp.fret, 'pluck', 1, 1);
    sc.say(3.0, L('Roll it a little towards the nut: the bony side presses, not the soft one.', 'Roll ihn ein wenig zum Sattel: Die knochige Seite drückt, nicht die weiche.'));
    sc.look(3.2, f, 'move');
    sc.move(f, 3.2, 4.1, tip, 'roll');
    sc.look(4.1, f, 'down');
    const full = tip.roll <= ROLL_FULL + 0.01;
    sc.showThumb(4.6, 6.4);
    sc.say(4.9, full ? L('The thumb lies opposite the index finger, a little towards the thin strings. The weight of the arm helps.', 'Der Daumen liegt gegenüber dem Zeigefinger, etwas zu den dünnen Saiten hin. Das Armgewicht hilft mit.') : thumbSay(pose));
    let t = 6.0;
    if (rest.length) {
      sc.say(t, over.length ? L(`${rest.length > 1 ? 'The others take' : `${The(rest[0])} takes`} over ${strings(over)}. The index finger only has to hold ${strings(own)}.`, `${rest.length > 1 ? 'Die anderen übernehmen' : `${The(rest[0])} übernimmt`} ${strings(over)}. Der Zeigefinger muss nur ${strings(own)} halten.`)
        : rest.length === 1 ? L(`${The(rest[0])} stands on its tip beside it.`, `${The(rest[0])} steht daneben auf der Kuppe.`)
          : L(`${Names(rest)} stand on their tips beside it.`, `${Names(rest)} stehen daneben auf der Kuppe.`));
      for (const g of rest) sc.land(g, t + 0.2, t + 1.2, pose.tips[g], 'drop');
      const heard = rest.flatMap((g) => pose.spots[g]!.strings).sort((a, b) => a - b);
      sc.sounds.push({ t: t + 1.2, midis: heard.map((s) => midi(s, c.frets[s])), kind: 'pluck', dur: 1 });
      for (const s of heard) sc.rung.push({ t: t + 1.2, s, fret: c.frets[s], a: 1, tau: 0.7 });
      sc.picked(t + 1.2, heard[0], heard[heard.length - 1]);
      t += 2.0;
      const test = rest.filter((g) => g >= 3);
      if (test.length) {
        sc.say(t, L(`The test: lift ${test.length > 1 ? 'ring and little finger' : the(test[0])}. ${cap(strings(own))} must still ring.`, `Die Probe: Heb ${test.length > 1 ? 'Ring- und kleinen Finger' : `den ${nameOf(test[0]).replace('kleiner', 'kleinen')}`} ab. ${cap(strings(own))} ${own.length > 1 ? 'müssen' : 'muss'} weiterklingen.`));
        sc.hush(t + 0.25, test.flatMap((g) => pose.spots[g]!.strings));
        // written at the finger, so that the picture says it too while it still stands
        sc.tags.push({ f: test[test.length - 1], text: test.length > 1 ? L('both up', 'beide hoch') : L('up', 'hoch'), t0: t - 0.4, t1: t + 1.1 });
        for (const g of test) { sc.look(t + 0.2, g, 'wait'); sc.move(g, t + 0.2, t + 0.9, above(pose.tips[g], g, 14), 'rise'); }
        own.forEach((s, i) => sc.pluck(t + 1.2 + i * 0.5, s, sp.fret, 1.5));
        t += 1.2 + own.length * 0.5 + 0.6;
        for (const g of test) sc.land(g, t, t + 0.6, pose.tips[g], 'drop');
        t += 0.7;
      }
    }
    sc.say(t, L('Then all of it.', 'Dann alles zusammen.'));
    sc.strum(t + 0.4, c, 2.2);
    sc.length = t + 1.9;
    onceMore(sc, pose, c);
    return sc;
  });
}

/** The upright chord box, a hand on it, and one continuous turn into what the player sees. */
export function boxToNeckClip(chordId: string): Clip {
  const c = CHORDS[chordId];
  return made(`box|${chordId}`, L(`${c.name}: from the chord box to your hand`, `${c.name}: vom Griffbild zu deiner Hand`), chordAlt(c), () => {
    const pose = fit(c);
    const sc = sceneFor(pose, c);
    const [a, b] = sc.span;
    sc.span = [a, Math.min(b, a + 140)];
    sc.presence = (t) => (t < 0.8 ? 1 - ease(t / 0.5) : ease((t - 1.6) / 0.8));
    sc.upright = (t) => (t < 0.8 ? ease(t / 0.8) : 1 - ease((t - 3.4) / 1.8));
    sc.say(1.0, L('A chord box: the nut on top, each upright line is a string.', 'Ein Griffbild: oben der Sattel, jede senkrechte Linie ist eine Saite.'));
    sc.say(2.5, L('The same with a hand on it, as somebody opposite sees it.', 'Dasselbe mit einer Hand darauf, wie es jemand gegenüber sieht.'));
    sc.say(3.3, L('Now it turns the way you see it.', 'Jetzt dreht es sich so, wie du es siehst.'));
    sc.say(5.3, L('Your own view: the thin strings on top, as in tab.', 'Dein eigener Blick: die dünnen Saiten oben, wie im Tab.'));
    sc.strum(5.8, c, 2);
    sc.length = 7.2;
    return sc;
  });
}
