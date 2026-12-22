/**
 * A fretting hand that travels: what the pictures of slides, bends, position changes and scale patterns share
 * (frettech.ts). The hand itself, its movements and its sounds are the scene of clips.ts; this adds
 *
 * - a line of notes played one after the other: which finger lifts when, which stays, how the hand goes with them;
 * - a string pulled aside, with the fingers behind helping, the strings beside it pushed along, and its pitch;
 * - the sheet: the neck on the left, and where it runs out into the paper its strings go on as the lines of the tab, at
 *   the same height and the same way round. Above the tab there is room for one small second picture.
 */
import { lang } from '../core/i18n';
import type { Clip, Look, Sound } from '../ui/handstage';
import { Scene, topIn, type Box } from './clips';
import { FINGERS, GAP, clamp, ease, fit, fretX, lerp, pressZ, stringY, thumbFor, type Finger, type Hand, type Pose, type Shape, type Tip } from './model';
import { FOOT, INK, NECK_H, PAL, SKIN, curve, dense, grain, layer, noise1, pen, pj, spot, view, write, type G, type Moment, type XY } from './paint';

/* ------------------------------------------------------------------ the tab beside the neck */
/** how one column of the tab leads on to the next, or what happens to its note */
export type Joint = 'slide' | 'bend' | 'back' | 'wave';
export interface Col { t: number; notes: { s: number; fret: number }[]; join?: Joint; /** written over it: a chord, "goal" */ over?: string; /** written instead of the fret: a bent note stands in brackets */ text?: string; /** when it is over, if not with the next one */ end?: number }
/** the part of the tab that is seen during a stretch of the clip: it is read from left to right, never back */
export interface Page { from: number; cols: Col[] }

/** one string on its way aside and back, eased from one place to the next */
interface Pull { t0: number; t1: number; a: number; b: number }
/** a note of a line: string, fret, finger, when; stop: how long it rings if the next one does not end it */
export interface Step { s: number; fret: number; f: Finger; t: number }

/** a whole tone aside at the seventh fret, in millimetres: the string then lies beyond the place of its neighbour */
export const WHOLE = 9.5;
/** strings pushed together under a finger still keep this much between them */
const PACKED = 3;
/** what a place aside does to the pitch, in semitones: the tension grows with the square of the way */
export const semisOf = (dy: number): number => 2 * (dy / WHOLE) ** 2;

/** the second picture above the tab: what it draws at a time, in a box of its own size */
export type Extra = (g: G, w: number, h: number, t: number, look: Look) => void;

export class Travel extends Scene {
  pages: Page[] = [];
  extra: Extra | null = null;
  /** the second picture is turned round with the neck for a left-handed player; one that is read is not */
  turnsRound = false;
  /** a string that is pulled aside also shows where it lies at rest */
  atRest: number | null = null;
  /** places on the neck, shown before the hand comes: who plays what where */
  map: { s: number; x: number; f: Finger; root: boolean }[] = [];
  mapA: (t: number) => number = () => 0;
  /** first and last place of the hand along the neck: on a phone, where the whole way would be too small, the picture goes along */
  way: [number, number] | null = null;
  /** another picture instead of the tab: over the whole height */
  beside: ((g: G, box: Box, t: number, look: Look) => void) | null = null;
  /** how much of the sheet the neck leaves to it */
  share = 0.3;
  /** the time whose picture stands before and after */
  poster: number | null = null;
  /** the moment that is being painted, for the second picture */
  shown: Moment | null = null;
  mirrored = false;
  private pulls: Pull[] = [];

  constructor(readonly pose: Pose, shape: Shape = pose.shape) {
    super(pose.hand, pose.tips, thumbFor(pose), shape);
  }

  /** everything at once as at the start: for the beginning of the fast stretch, which the stage dissolves into */
  reset(t: number, pose: Pose = this.pose, held: Finger[] = pose.used): void {
    this.hush(t);
    this.pulls.push({ t0: t, t1: t + 0.001, a: this.aside(t), b: 0 });
    for (const f of FINGERS) {
      this.move(f, t, t + 0.001, pose.tips[f], 'rise');
      this.look(t, f, held.includes(f) ? 'down' : 'idle');
    }
    this.turn(t, t + 0.001, pose.hand);
    this.thumbTo(t, t + 0.001, thumbFor(pose));
  }
  /** a line on the way of a sound: its pitch moves with the finger */
  sound(t: number, midis: number[], kind: Sound['kind'], dur: number, more: Partial<Sound> = {}): void { this.sounds.push({ t, midis, kind, dur, ...more }); }

  /** the tab of the still picture: a line read as far as this note */
  still(from: number, cols: Col[], lit: number): void { this.pages.push({ from, cols: cols.map((c, i) => ({ ...c, end: undefined, t: i <= lit ? from : from + 1e4 })) }); }

  /** The whole hand goes to another shape; h: how far the fingers lift on the way. */
  carry(t0: number, t1: number, to: Pose, how: (f: Finger) => 'slide' | 'lift' | 'rise', h = 6): void {
    for (const f of FINGERS) this.move(f, t0, t1, to.tips[f], how(f), h);
    this.turn(t0, t1, to.hand);
    this.thumbTo(t0, t1, thumbFor(to));
  }

  /** The string s is pulled aside by dy millimetres (minus: towards the thick strings) by all fingers that stand on it. */
  pull(t0: number, t1: number, s: number, dy: number): void {
    const from = this.aside(t0);
    this.pulls.push({ t0, t1, a: from, b: dy });
    const { tips, hand, used } = this.pose;
    const far = Math.max(...used.map((f) => tips[f].x));
    this.bendString ??= { s, f: used[used.length - 1], from: 0 };
    // the string runs straight from the nut to the last finger: whoever stands behind it goes a little less far
    for (const f of FINGERS) this.move(f, t0, t1, { ...tips[f], y: tips[f].y + dy * (tips[f].on ? tips[f].x / far : 0.55) }, tips[f].on ? 'hook' : 'rise');
    this.turn(t0, t1, [hand[0] - dy * 0.12, hand[1] + dy * 0.5, hand[2], hand[3] - dy * 0.006, hand[4]] as Hand);
  }
  /** how far aside the string is at a moment, in millimetres */
  aside(t: number): number {
    let y = 0;
    for (const p of this.pulls) if (t >= p.t0) y = lerp(p.a, p.b, ease((t - p.t0) / (p.t1 - p.t0)));
    return y;
  }
  /** the pitch of a pulled string from a moment on: for its sound */
  glide(t: number, dur: number): [number, number][] {
    const out: [number, number][] = [];
    for (let u = 0; u <= dur; u += 0.03) {
      const v = semisOf(this.aside(t + u));
      // where nothing changes nothing needs to be said
      if (out.length > 1 && Math.abs(out[out.length - 1][1] - v) < 1e-4 && Math.abs(out[out.length - 2][1] - v) < 1e-4) out[out.length - 1][0] = u;
      else out.push([u, v]);
    }
    return out;
  }

  /**
   * A finger slides along its string from one fret to another, and the whole hand goes with it. The pitch steps up at
   * every wire it passes. began: when the string was plucked, null if the finger only keeps the touch of a silent one.
   * Gives back when the pitch reaches which fret; the movement itself is made by `carry`.
   */
  slide(t0: number, t1: number, f: Finger, a: Pose, b: Pose, began: number | null): [number, number][] {
    const x0 = a.tips[f].x;
    const x1 = b.tips[f].x;
    const from = a.tips[f].fret!;
    const goal = b.tips[f].fret!;
    const s = a.tips[f].strings![0];
    const steps: [number, number][] = [];
    const up = goal > from;
    for (let n = from; n !== goal; n += up ? 1 : -1) {
      const wire = fretX(up ? n : n - 1);
      // when the finger passes this wire
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if ((lerp(x0, x1, ease(m)) - wire) * (up ? 1 : -1) > 0) hi = m; else lo = m; }
      const at = t0 + (t1 - t0) * hi;
      const now = up ? n + 1 : n - 1;
      steps.push([at, now]);
      if (began !== null) this.rung.push({ t: at, s, fret: now, a: 0.85 * Math.exp(-(at - began) / 3), tau: 2.2 });
    }
    return steps;
  }
  /**
   * Notes one after the other. A finger moves when its note is next and lands on the beat; the others stay where they
   * are as long as they can: a finger leaves when it is needed elsewhere, when a lower one plays on its string, or after
   * so many further notes (keep). hands: the hand for each string, from `overStrings`.
   */
  play(steps: Step[], hands: Hands, at: Record<Finger, { s: number; down: boolean }>, o: { keep?: number; dur?: number; use?: Finger[] } = {}): void {
    const use = o.use ?? [...new Set(steps.map((q) => q.f))];
    const fretOf = (f: Finger): number => hands.lo + f - 1;
    const age: Record<Finger, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let hand = FINGERS.reduce((a, f) => a + at[f].s, 0) / 4;
    steps.forEach((n, i) => {
      const gap = i ? n.t - steps[i - 1].t : 0.6;
      const t0 = n.t - Math.min(0.5, gap * 0.66);
      const up = Math.min(0.24, gap * 0.4);
      const own = hands.on(n.s, n.f);
      const was = at[n.f];
      if (was.s === n.s && was.down) this.look(n.t, n.f, 'down');
      else {
        // it leaves its string only now, and that string is silent from then on
        if (was.down) this.hush(t0 + 0.02, [was.s]);
        this.land(n.f, was.down ? t0 : Math.max(t0, n.t - 0.34), n.t, own, was.down ? 'lift' : 'drop', was.s === n.s ? 5 : 7);
      }
      at[n.f] = { s: n.s, down: true };
      age[n.f] = 0;
      for (const g of FINGERS) if (g !== n.f) {
        age[g]++;
        const p = at[g];
        const leaves = p.down && ((p.s === n.s && fretOf(g) > n.fret) || (p.s !== n.s && age[g] > (o.keep ?? 99)));
        if (leaves) {
          this.look(n.t, g, use.includes(g) ? 'wait' : 'idle');
          this.move(g, n.t, n.t + up, hands.over(n.s, g, use.includes(g)), 'rise');
          at[g] = { s: n.s, down: false };
        } else if (!p.down && p.s !== n.s) {
          // one in the air goes along with the hand
          this.move(g, t0, n.t, hands.over(n.s, g, use.includes(g)), 'rise');
          at[g] = { s: n.s, down: false };
        }
      }
      const mean = FINGERS.reduce((a, f) => a + at[f].s, 0) / 4;
      if (Math.abs(mean - hand) > 1e-6) { this.turn(t0, n.t, hands.hand(mean)); this.thumbTo(t0, n.t, hands.thumb(mean)); }
      hand = mean;
      const dur = o.dur ?? Math.min(1.5, (steps[i + 1]?.t ?? n.t + 1.6) - n.t + 0.06);
      if (i && steps[i - 1].s !== n.s) this.hush(n.t, [steps[i - 1].s]);
      this.tone(n.t, n.s, n.fret, 'pluck', 1, dur);
    });
  }

  /** the picture at a moment, with the strings that a bent one pushes along */
  moment(t: number, still: boolean): Moment {
    const { m } = this.at(t, still);
    if (m.bend) {
      const { s, x, from, dy } = m.bend;
      const way = Math.sign(dy);
      m.pushed = [];
      for (let q = s + way, d = Math.abs(dy); q >= 0 && q < 6; q += way) {
        d -= GAP - PACKED;
        if (d <= 0.05) break;
        m.pushed.push({ s: q, x, from, dy: way * d });
      }
    }
    return m;
  }
}

/* ------------------------------------------------------------------ one finger to a fret, on any string */
export interface Hands { lo: number; hand(s: number): Hand; thumb(s: number): { x: number; y: number }; on(s: number, f: Finger): Tip; over(s: number, f: Finger, used?: boolean): Tip; pose(s: number): Pose }
/** all four fingers on one string, the index finger at fret lo */
const fourOn = (s: number, lo: number): Pose => {
  const at = (f: number) => ({ strings: [s], fret: lo + f - 1 });
  return fit({ frets: [0, 1, 2, 3, 4, 5].map((q) => (q === s ? lo + 3 : -1)), fingers: [], spots: { 1: at(1), 2: at(2), 3: at(3), 4: at(4) } });
};
/** The hand over every string of a position. It is worked out for the two outer strings; between them it is on its way. */
export function overStrings(lo: number): Hands {
  const a = fourOn(0, lo);
  const b = fourOn(5, lo);
  const hand = (s: number): Hand => a.hand.map((v, i) => lerp(v, b.hand[i], s / 5)) as Hand;
  const on = (s: number, f: Finger): Tip => ({ ...a.tips[f], x: lerp(a.tips[f].x, b.tips[f].x, s / 5), y: stringY(s), strings: [s], fret: lo + f - 1 });
  // one that waits hovers a finger's breadth over its fret; one that has nothing to do is further out of the way
  const over = (s: number, f: Finger, used = true): Tip => { const p = on(s, f); return { x: p.x, y: p.y + (used ? 2.5 : 5), z: pressZ(f) + (used ? 8.5 : 12.5), flat: 0, k: used ? p.k : 0.5, roll: 0, on: 0 }; };
  const thumb = (s: number): { x: number; y: number } => { const [p, q] = [thumbFor(a), thumbFor(b)]; return { x: lerp(p.x, q.x, s / 5), y: lerp(p.y, q.y, s / 5) }; };
  return { lo, hand, on, over, thumb, pose: (s) => ({ ...a, hand: hand(s), tips: { 1: on(s, 1), 2: on(s, 2), 3: on(s, 3), 4: on(s, 4) } }) };
}

/* ------------------------------------------------------------------ the sheet */
const cache = new Map<string, Clip>();
const scenes = new WeakMap<Clip, Travel>();
/** what a clip is made of, for the tests: they measure fingers and not pixels */
export const travelOf = (clip: Clip): Travel => scenes.get(clip)!;
/** a clip is worked out when it is first asked for, and once more when the language changes */
export function travelClip(key: string, title: string, alt: string, build: () => Travel): Clip {
  const k = `${lang()}|${key}`;
  const known = cache.get(k);
  if (known) return known;
  const sc = build();
  const clip: Clip = {
    title, alt, length: sc.length, stops: sc.stops.sort((a, b) => a.t - b.t), sounds: sc.sounds.sort((a, b) => a.t - b.t),
    rest: sc.poster ?? (sc.fast?.to ?? sc.length) + 60, cuts: true,
    ...(sc.fast ? { fast: sc.fast } : {}),
    draw: (g, t, look) => sheet(sc, g, t, look),
  };
  cache.set(k, clip);
  scenes.set(clip, sc);
  return clip;
}

const CAPTION = 22;
/** millimetres of the neck a phone shows at once when the hand travels far */
const NARROW = 200;
function sheet(sc: Travel, g: G, t: number, look: Look): void {
  const { w, h } = look;
  // a box that is not laid out yet has no picture
  if (w < 40 || h < 40) return;
  const m = (sc.shown = sc.moment(t, look.still));
  sc.mirrored = look.lefty;
  const wide = w >= 460 && w > h * 1.35;
  const whole = sc.span;
  const side = wide ? clamp(w * sc.share, 190, sc.beside ? 460 : 400) : 0;
  // the whole way of the hand at once, or, where it would be too small, the part of the neck the hand is at
  const full = whole[1] - whole[0];
  // as much above the neck as the hand needs at its highest: a clip on the thin strings is a little smaller for it
  const high = sc.room(wide ? 50 : 46);
  const across = Math.max(114, high + NECK_H + FOOT);
  const fits = wide ? Math.max(NARROW, ((w - side) * across) / h) : NARROW;
  const long = sc.way && full - fits > 25 ? fits : full;
  g.save();
  if (look.lefty) { g.translate(w, 0); g.scale(-1, 1); }
  /** what is read from left to right stays so in a mirrored sheet */
  const upright = (b: Box, turned: boolean, draw: (lk: Look) => void): void => {
    g.save();
    g.translate(b.x, b.y);
    if (look.lefty && !turned) { g.translate(b.w, 0); g.scale(-1, 1); }
    draw(turned ? look : { ...look, lefty: false });
    g.restore();
  };
  // the picks and marks of the neck are painted in its own units; this is where a string ends up on the sheet
  const up = !!sc.extra;
  const nh = Math.min(h * (sc.beside ? 0.54 : up ? 0.44 : 0.6), (w / long) * across);
  // on a phone what stands below is as large as there is room, and all of it is in the middle
  const gap = wide ? 0 : clamp((h - nh - (up ? 108 : 0) - 26 - CAPTION - 24) / 5, 8, 22);
  const tabH = 30 + 5 * gap + CAPTION + 8;
  const extraH = up ? clamp(h - nh - tabH - 16, 70, 130) : 0;
  const box: Box = wide ? { x: 0, y: 0, w, h } : { x: 0, y: sc.beside ? 0 : Math.max(0, (h - nh - tabH - extraH - 12) / 2), w, h: nh };
  if (long < full) {
    const x0 = lerp(whole[0], whole[1] - long, clamp((m.hand[0] - sc.way![0]) / (sc.way![1] - sc.way![0])));
    sc.span = [x0, x0 + long];
    // no path runs out over the names of the strings
    for (const q of m.ways) q.pts = q.pts.map(([x, a, z]) => [clamp(x, x0 + 14, x0 + long - 4), a, z]);
  }
  topIn(g, sc, m, box, look, high, wide ? side : null, wide ? (w - side) / long : 1e9);
  sc.span = whole;
  const cam = view();
  const s = cam.px / look.dpr;
  const y0 = box.y + (box.h - cam.H * s) / 2;
  const rows = [0, 1, 2, 3, 4, 5].map((q) => y0 + pj([0, stringY(q), 1.6])[1] * s);
  marksOn(g, sc, m, t, cam.end * s, rows, s);
  if (wide) {
    const right: Box = { x: w - side + 16, y: 0, w: side - 32, h };
    if (sc.beside) sc.beside(g, { ...right, y: 4, h: h - 8 }, t, look);
    else {
      // in a flat sheet there is room for one of the two only, and that is the one that says more
      const flat = !!sc.extra && rows[5] < 118;
      if (sc.pages.length && !flat) upright(right, false, () => tab(g, sc, t, right.w, rows, true, h));
      if (sc.extra) { const b = { ...right, y: 6, h: flat ? h - 12 : rows[5] - (sc.pages.some((p) => p.cols.some((c) => c.over)) ? 58 : 34) }; upright(b, sc.turnsRound, (lk) => sc.extra!(g, b.w, b.h, t, lk)); }
    }
  } else {
    const low: Box = { x: 12, y: box.h + 10, w: w - 24, h: h - box.h - 14 };
    if (sc.beside) sc.beside(g, low, t, look);
    else {
      const at: Box = { x: low.x, y: low.y + extraH, w: low.w, h: tabH };
      const lines = [0, 1, 2, 3, 4, 5].map((q) => 30 + (5 - q) * gap);
      if (sc.pages.length) upright(at, false, () => tab(g, sc, t, at.w, lines, false, tabH));
      if (sc.extra) { const b: Box = sc.turnsRound ? { x: 0, y: low.y, w, h: extraH } : { ...low, h: extraH }; upright(b, sc.turnsRound, (lk) => sc.extra!(g, b.w, b.h, t, lk)); }
    }
  }
  g.restore();
}

/** what is drawn on the neck beside the marks of the hand: the place a pulled string comes from, the map of a scale */
function marksOn(g: G, sc: Travel, m: Moment, t: number, end: number, rows: number[], s: number): void {
  const X = (x: number): number => pj([x, 0, 0])[0] * s;
  if (sc.atRest !== null && m.bend && Math.abs(m.bend.dy) > 0.3) {
    const y = rows[sc.atRest];
    g.save();
    g.globalAlpha *= clamp(Math.abs(m.bend.dy) / 2) * 0.9;
    g.setLineDash([5, 5]);
    g.lineWidth = 1.8;
    g.strokeStyle = '#7d6f6c';
    g.beginPath();
    g.moveTo(X(Math.max(0, view().x0 + 14)), y); g.lineTo(X(m.sol[1].tip[0] - 9), y);
    g.moveTo(X(m.bend.x + 9), y); g.lineTo(end - 30, y);
    g.stroke();
    g.restore();
  }
  const a = sc.map.length ? clamp(sc.mapA(t)) : 0;
  if (a < 0.01) return;
  g.save();
  g.globalAlpha *= a;
  const gap = Math.abs(rows[0] - rows[1]);
  for (const q of sc.map) {
    g.beginPath(); g.arc(X(q.x), rows[q.s], gap * 0.46, 0, 7);
    g.fillStyle = q.root ? PAL.now : PAL.text; g.fill();
    g.strokeStyle = 'rgba(252,248,242,.95)'; g.lineWidth = 1.4; g.stroke();
    write(g, sc.mirrored, String(q.f), X(q.x), rows[q.s] + 0.5, gap * 0.66, '#fff', 700);
  }
  g.restore();
}

/** the lines of the tab, high e on top; the note that sounds now is lit. names: the strings are not named beside it already */
function tab(g: G, sc: Travel, t: number, w: number, rows: number[], wide: boolean, bottom: number): void {
  const page = sc.pages.filter((p) => p.from <= t + 1e-6).at(-1) ?? sc.pages[0];
  const gap = Math.abs(rows[0] - rows[1]);
  const n = page.cols.length;
  const x0 = 10;
  const step = Math.min(Math.max(gap * 3.4, 56), (w - 2 * x0 - 12) / Math.max(n, 3));
  // the first number does not sit on the frame
  const X = (i: number): number => x0 + Math.max(6, 16 - step / 2) + step * (i + 0.5);
  // a single note with a wave over it has the room of three
  const x1 = Math.min(w, X(Math.max(n, page.cols.some((c) => c.join === 'wave') ? 3 : 1) - 1) + step * 0.75);
  // numbers one above the other have the height of a line; a single one may be larger than that
  const size = page.cols.some((c) => c.notes.length > 1) ? clamp(gap * 0.92, 10, 26) : Math.max(10, Math.min(clamp(gap * 1.1, 14, 26), step));
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(93,82,87,.5)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (const y of rows) { g.moveTo(x0, y); g.lineTo(x1, y); }
  g.moveTo(x0, rows[5]); g.lineTo(x0, rows[0]);
  g.moveTo(x1, rows[5]); g.lineTo(x1, rows[0]);
  g.stroke();
  let now = -1;
  page.cols.forEach((c, i) => { if (c.t <= t + 0.02) now = i; });
  // the lit one last: its neighbours are not to cut into it
  const order = page.cols.map((c, i) => [c, i] as const).sort((a, b) => +(a[1] === now) - +(b[1] === now));
  order.forEach(([c, i]) => {
    const lit = i === now && t <= (c.end ?? 1e9);
    const hue = lit ? PAL.now : i <= now ? PAL.text : PAL.faint;
    for (const q of c.notes) {
      const text = c.text ?? String(q.fret);
      g.font = `700 ${size}px sans-serif`;
      const r = Math.max(size * 0.62, g.measureText(text).width / 2 + size * 0.2);
      g.beginPath();
      // numbers one above the other each keep to their own line
      const high = c.notes.length > 1 ? Math.min(size * 1.32, gap * 0.94) : size * 1.32;
      g.roundRect(X(i) - r, rows[q.s] - high / 2, 2 * r, high, high * 0.38);
      g.fillStyle = lit ? PAL.now : PAL.paper;
      g.fill();
      write(g, false, text, X(i), rows[q.s] + 1, size, lit ? '#fff' : hue, 700);
    }
    const y = rows[c.notes[0].s];
    if (c.join) joint(g, c.join, X(i) + size * 0.8, c.join === 'wave' ? (i === n - 1 ? x1 - size : X(i + 1) - size * 1.4) : X(i) + Math.max(step - size * 0.8, size * 0.9), y, gap, c, page.cols[i + 1], hue, size);
    if (c.over) write(g, false, c.over, X(i), rows[5] - Math.max(18, gap * 0.95), clamp(size * 0.86, 13, 20), hue, 600);
  });
  const under = rows[0] + (wide ? clamp(gap * 1.35, 24, 40) : 27);
  if (under + 8 <= bottom) write(g, false, 'Tab', (x0 + x1) / 2, under, 15, PAL.muted, 500);
  g.restore();
}
/** what stands between two numbers: the stroke of a slide, the arrow of a bend, the wave of a vibrato */
function joint(g: G, how: Joint, a: number, b: number, y: number, gap: number, c: Col, next: Col | undefined, hue: string, size: number): void {
  g.save();
  g.strokeStyle = hue;
  g.lineWidth = 2.4;
  g.beginPath();
  if (how === 'slide') {
    const up = (next?.notes[0].fret ?? 0) > c.notes[0].fret ? 1 : -1;
    const dy = gap * 0.3;
    // the ground of the line is cleared so that the stroke is not mistaken for a part of it
    g.moveTo(a, y + dy * up); g.lineTo(b, y - dy * up); g.stroke();
  } else if (how === 'wave') {
    const top = y - size * 1.05;
    g.moveTo(a - size * 0.7, top);
    for (let x = a - size * 0.7; x <= b; x += 1.5) g.lineTo(x, top - Math.sin((x - a) * 0.42) * gap * 0.17);
    g.stroke();
  } else {
    const up = how === 'bend';
    const top = y - gap * 1.7;
    const [ya, yb] = up ? [y, top] : [top, y];
    g.moveTo(a - size * 0.15, ya);
    g.quadraticCurveTo(b - size * 0.1, ya, b - size * 0.1, yb + (up ? 6 : -10));
    g.stroke();
    const d = up ? 1 : -1;
    const ye = up ? yb : yb - 6;
    g.beginPath(); g.moveTo(b - size * 0.1 - 5.5, ye + 9 * d); g.lineTo(b - size * 0.1, ye); g.lineTo(b - size * 0.1 + 5.5, ye + 9 * d); g.stroke();
  }
  g.restore();
}

/* ------------------------------------------------------------------ the pitch of a string, drawn beside it */
export interface Curve { from: number; to: number; /** the name of the note itself */ name: string; /** the one it is to reach, and how many semitones that is; null: only back to itself */ goal: { name: string; at: number } | null; /** null while nothing sounds */ semi(t: number): number | null; /** semitones from the bottom to the top of the picture, if there is no goal */ high?: number }
/** The pitch as a line that rises and falls; what is still to come is a thin dotted line. */
export function pitchPicture(curves: Curve[], title: () => string): Extra {
  return (g, w, h, t) => {
    g.save();
    const all = Math.min(h, Math.max(110, w * 0.52));
    g.translate(0, h - all);
    h = all;
    const c = curves.filter((q) => q.from <= t + 1e-6).at(-1) ?? curves[0];
    const titled = h > 84;
    const top = titled ? CAPTION + 14 : 12;
    const bottom = h - 16;
    const high = c.goal?.at ?? c.high ?? 1;
    const left = 34;
    const Y = (v: number): number => lerp(bottom, top, v / high);
    const X = (q: number): number => lerp(left + 6, w - 10, (q - c.from) / (c.to - c.from));
    if (titled) write(g, false, title(), 2, 11, 15, PAL.muted, 500, 'left');
    g.save();
    g.strokeStyle = 'rgba(93,82,87,.42)';
    g.lineWidth = 1.5;
    for (const [v, name] of [[0, c.name], ...(c.goal ? [[c.goal.at, c.goal.name]] : [])] as [number, string][]) {
      g.setLineDash(v ? [7, 6] : []);
      g.beginPath(); g.moveTo(left, Y(v)); g.lineTo(w - 6, Y(v)); g.stroke();
      const here = Math.abs((c.semi(t) ?? -9) - v) < 0.12;
      write(g, false, name, 14, Y(v) + 1, clamp((bottom - top) * 0.6, 12, 21), here ? PAL.now : PAL.text, 700);
    }
    g.setLineDash([]);
    const run = (a: number, b: number): void => {
      let on = false;
      g.beginPath();
      for (let i = 0; i <= 160; i++) {
        const q = lerp(a, b, i / 160);
        const v = c.semi(q);
        if (v === null) { on = false; continue; }
        if (on) g.lineTo(X(q), Y(v)); else g.moveTo(X(q), Y(v));
        on = true;
      }
      g.stroke();
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(30,106,168,.4)';
    g.lineWidth = 2;
    g.setLineDash([1, 6]);
    run(c.from, c.to);
    g.setLineDash([]);
    const till = clamp(t, c.from, c.to);
    if (till > c.from) { g.strokeStyle = PAL.now; g.lineWidth = 4.5; run(c.from, till); }
    const v = c.semi(till);
    if (v !== null) { g.beginPath(); g.arc(X(till), Y(v), 7, 0, 7); g.fillStyle = PAL.now; g.fill(); g.strokeStyle = PAL.paper; g.lineWidth = 2.4; g.stroke(); }
    g.restore();
    g.restore();
  };
}

/* ------------------------------------------------------------------ the thumb behind the neck */
/**
 * The neck from behind, as from the player's own chest: the nut is on the left here too, but the thick strings are on
 * top now. The thumb rests with its pad on the wood, so its nail is seen; the hand comes up from below. x: the place of
 * its tip along the neck; from, to: the stretch of the neck that is shown.
 */
export function thumbBehind(x: (t: number) => number, from: number, to: number, title: () => string): Extra {
  return (g, w, h, t, look) => {
    const head = CAPTION + 18;
    const k = Math.min(w / (to - from), (h - head) / 68);
    // close to the tab under it, whatever room there is above
    const all = Math.min(h, head + 84 * k);
    g.save();
    g.translate(0, h - all);
    h = all;
    const px = (mm: number): number => (mm - from) * k + (w - (to - from) * k) / 2;
    const y = head;
    const deep = 44.8 * k;
    write(g, look.lefty, title(), w / 2, 11, 15, PAL.muted, 500);
    const [sheetOf, s] = layer('behind', w * look.dpr, h * look.dpr);
    s.setTransform(look.dpr, 0, 0, look.dpr, 0, 0);
    // the wood, round: light in the middle, darker to its edges
    const wood = s.createLinearGradient(0, y, 0, y + deep);
    wood.addColorStop(0, '#b78a64'); wood.addColorStop(0.3, '#d9b68f'); wood.addColorStop(0.62, '#d2ab81'); wood.addColorStop(1, '#9c7150');
    s.fillStyle = wood;
    s.fillRect(0, y, w, deep);
    s.save();
    s.beginPath(); s.rect(0, y, w, deep); s.clip();
    for (let i = 0; i < 9; i++) pen(s, dense([0, 0.25, 0.5, 0.75, 1].map((u): XY => [u * w, y + deep * (0.06 + 0.11 * i) + (noise1(i * 5 + u * 4) - 0.5) * 5]), 6), () => 1.1, 30 + i, 'rgba(120,72,44,.28)');
    s.restore();
    pen(s, dense([[0, y], [w / 2, y], [w, y]], 24), () => 1.8, 61);
    pen(s, dense([[0, y + deep], [w / 2, y + deep], [w, y + deep]], 24), () => 2.2, 62);
    const thumbX = px(x(t));
    behindHand(s, thumbX, y + deep * 0.36, k, h);
    // the neck goes on to both sides
    s.globalCompositeOperation = 'destination-out';
    for (const [a, b] of [[0, 30], [w, w - 30]]) { const f = s.createLinearGradient(a, 0, b, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); s.fillStyle = f; s.fillRect(Math.min(a, b), 0, 30, h); }
    const foot = s.createLinearGradient(0, h, 0, h - 20);
    foot.addColorStop(0, '#000'); foot.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = foot;
    s.fillRect(0, h - 20, w, 20);
    g.drawImage(sheetOf, 0, 0, w, h);
    // the frets on the other side, to find the place again
    let free = 22;
    for (let n = 1; n <= 15; n++) {
      const q = px((fretX(n) + fretX(n - 1)) / 2);
      if (q < free || q > w - 22) continue;
      free = q + 21;
      write(g, look.lefty, String(n), q, y - 11, 14, PAL.faint, 600);
    }
    g.restore();
  };
}
/** the thumb with its nail, and the hand it grows out of; (x, y) is the middle of its pad, k the pixels to a millimetre */
function behindHand(g: G, x: number, y: number, k: number, h: number): void {
  const P = (dx: number, dy: number): XY => [x + dx * k, y + dy * k];
  const low = (h - y) / k + 4;
  // round the tip, down its right side into the hollow, and the heel of the hand further away
  const left: XY[] = [P(0, -10.5), P(-6, -8.4), P(-8.8, -2), P(-9, 7), P(-9.8, 16), P(-9.6, 24), P(-11.6, 34), P(-15, 45), P(-15.5, low)];
  const right: XY[] = [P(0, -10.5), P(6, -8.4), P(8.7, -2), P(9, 7), P(9.6, 15), P(9.2, 23), P(12, 32), P(17, 41), P(19, low)];
  const edge = 44.8 * 0.64;
  const far: XY[] = [P(4, edge - 8), P(46, edge - 8), P(51, edge), P(54, edge + 7), P(53.5, edge + 16), P(50, edge + 27), P(47, Math.max(low, edge + 34)), P(4, Math.max(low, edge + 34))];
  const shape = (pts: XY[][]): Path2D => { const p = new Path2D(); const all = pts.flat(); p.moveTo(...all[0]); for (const q of all.slice(1)) p.lineTo(...q); p.closePath(); return p; };
  // the palm behind it, in the shade, only below the neck
  const palm = shape([dense(far, 6)]);
  g.save();
  g.beginPath(); g.rect(-9999, y + edge * k, 19999, 9999); g.clip();
  g.fillStyle = SKIN.base; g.fill(palm);
  g.clip(palm);
  // the hollow beside the thumb, the shade of the neck, and the ball of the little finger turned away from the light
  const wash = (x0: number, y0: number, x1: number, y1: number, rgb: string, a: number): void => { const q = g.createLinearGradient(...P(x0, y0), ...P(x1, y1)); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fill(palm); };
  wash(8, 40, 38, 44, '120,62,66', 0.62);
  wash(30, edge, 30, edge + 13, '92,60,86', 0.42);
  wash(56, 40, 40, 38, '188,102,82', 0.4);
  spot(g, P(39, edge + 17), 13 * k, '255,246,234', 0.5);
  g.globalAlpha = 0.5;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fill(palm);
  g.globalAlpha = 1;
  // the line of the palm round the ball of the thumb
  pen(g, dense([P(22, edge + 1), P(27, edge + 12), P(26, edge + 24), P(22, edge + 36)], 6), (u) => 1.7 * Math.sin(Math.PI * clamp(u, 0.04, 0.96)), 60, 'rgba(92,52,52,.5)');
  g.restore();
  g.save();
  g.beginPath(); g.rect(-9999, y + edge * k, 19999, 9999); g.clip();
  pen(g, dense(far.slice(1, 7), 6), () => 2.3, 63);
  g.restore();
  // what it throws on the wood
  const body = shape([dense(left, 5).reverse(), dense(right, 5)]);
  g.save();
  g.translate(3.4, 4);
  g.fillStyle = 'rgba(74,51,64,.24)';
  g.fill(body);
  g.restore();
  g.save();
  g.fillStyle = SKIN.base;
  g.fill(body);
  g.clip(body);
  const band = (a: number, b: number, color: string): void => {
    const e = dense(right, 5);
    g.beginPath();
    curve(g, e.map(([px, py]): XY => [px - a * k, py]));
    curve(g, e.map(([px, py]): XY => [px + b * k, py]).reverse(), false);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  band(9, 4, SKIN.g1); band(5.6, 4, SKIN.g2); band(2.6, 4, SKIN.g3);
  spot(g, P(0, 1), 11 * k, SKIN.rose, 0.26);
  spot(g, P(0, 24), 10 * k, SKIN.rose, 0.16);
  spot(g, P(-4, 20), 5 * k, '255,246,234', 0.5, 1.5);
  g.globalAlpha = 0.5;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fill(body);
  g.restore();
  const outline = [...dense(left, 5).reverse(), ...dense(right, 5).slice(1)];
  pen(g, outline, (u) => 1.5 + 1.1 * ease(u), 64, INK);
  // the nail, and the folds over the joint
  const nail = new Path2D();
  const nk = 5.1 * k;
  nail.roundRect(x - nk, y - 9 * k, 2 * nk, 12.2 * k, [nk * 0.9, nk * 0.9, nk * 0.72, nk * 0.72]);
  g.fillStyle = '#f3cdbd'; g.fill(nail);
  g.save(); g.clip(nail); g.fillStyle = 'rgba(255,250,242,.85)'; g.fillRect(x - nk, y - 9.4 * k, 2 * nk, 2.1 * k); g.fillStyle = 'rgba(255,255,250,.5)'; g.fillRect(x - nk * 0.62, y - 6 * k, nk * 0.42, 7 * k); g.restore();
  g.strokeStyle = 'rgba(92,48,48,.85)'; g.lineWidth = 1.2; g.stroke(nail);
  for (const [dy, a, b] of [[14, -5, 5.5], [16.4, -6.4, 6.6], [18.8, -5.4, 6]]) pen(g, dense([P(a, dy + 0.8), P((a + b) / 2, dy - 0.5), P(b, dy + 0.7)], 5), (u) => 1.4 * Math.sin(Math.PI * clamp(u, 0.05, 0.95)), 65 + dy, 'rgba(92,52,52,.6)');
}
