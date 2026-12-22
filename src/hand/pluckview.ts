/**
 * The picture of the plucking hand, close up: the guitar's top, the strings, a pick, and the hand of the piano's pictures
 * (its net and its painter, piano/skin.ts and piano/paint.ts) in the guitar's room, seen as in a mirror.
 *
 * What stands in front of what is worked out, not arranged: strings, pick, pegs and neck are handed to the painter as
 * things that can hide a part of the hand. So a string really lies over the fingertip that is about to pull it, and
 * the pick between thumb and index finger.
 *
 * The hand needs WebGL 2 and a moment to get ready (piano/ready.ts); it then comes up in the picture that already
 * stands. Where it can never be painted, the same bones are drawn as rows of balls (wash.ts): plainer, but a hand.
 */
import type { Look } from '../ui/handstage';
import { clamp, lerp } from '../ui/scene';
import { SCALE, STRAIGHT, stringV } from './bodymodel';
import { paintGuitar, type Eye } from './bodydraw';
import type { Camera } from './piano/paint';
import { forget, handExpected, handReady, handsNow, remember } from './piano/ready';
import { HAND, V, type Vec } from './piano/skeleton';
import { stringAt, type Pick, type Posed } from './pluckhand';
import { begin, facing, mirrorNote, turned } from './sheet';
import { curve, flat, INK, lay, layer, limb, PAL, pen, polygon, RAD, rgba, runOut, settle, SKIN, type Ball, type P2, type P3 } from './wash';

type G = CanvasRenderingContext2D;
export { handReady };
if (typeof document !== 'undefined') void handReady();

/** A clip's drawing that is done again when the hand has got ready meanwhile. */
export function awaited(paint: (g: G, t: number, look: Look) => void): (g: G, t: number, look: Look) => void {
  return function draw(g, t, look) {
    if (typeof HTMLCanvasElement === 'undefined') return paint(g, t, look);
    if (look.hand) remember(g, () => draw(g, t, look));
    else forget(g);
    paint(g, t, look);
  };
}

/* ------------------------------------------------------------------ the eye */
export interface View {
  cam: Camera;
  eye: Eye;
  /** pixels to the millimetre */
  k: number;
  at(p: Vec): P2;
}
/**
 * An eye without perspective, looking at the guitar as into a mirror: the nut on the left. az: how far it stands to the
 * side of the neck, el: how high, roll: how far the neck points up, all in degrees; the point `centre` of the guitar
 * lies at `on` of the sheet. mirror false: for the head of the guitar and the hand of the other side.
 */
export function viewOf(az: number, el: number, roll: number, k: number, centre: Vec, on: P2): View {
  const [a, e] = [az * RAD, el * RAD];
  const to: Vec = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const r0: Vec = [-Math.cos(a), 0, Math.sin(a)];
  const u0 = V.cross(r0, to); // up, for a picture that is a mirror's
  const [c, s] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
  const r = V.add(V.mul(r0, c), V.mul(u0, -s));
  const u = V.add(V.mul(u0, c), V.mul(r0, s));
  const at = (p: Vec): P2 => {
    const d = V.sub(p, centre);
    return [on[0] + V.dot(d, r) * k, on[1] - V.dot(d, u) * k];
  };
  const cam: Camera = { r, u, to, scale: k, centre, at: on, az, el, xy: at, depth: (p) => V.dot(V.sub(p, centre), to) };
  return { cam, k, at, eye: { k, back: to as P3, at, ball: (p, q) => { const [x, y] = at(p); return { x, y, r: q * k }; } } };
}

/* ------------------------------------------------------------------ strings */
export interface Strings {
  /** how far each string swings, in millimetres */
  swing?: readonly number[];
  /** a string drawn out of its place by a pick or a finger: where along it, and how far across and out */
  pull?: { s: number; u: number; dv: number; dw: number } | null;
  /** strings that are shown in blue although they are still */
  lit?: readonly number[];
  /** a hand lies across the strings here: beyond it, towards the nut, nothing swings */
  till?: number;
}
/** The way of a string from the saddle to the nut as points in space. */
function lineOf(s: number, st: Strings): Vec[] {
  const p = st.pull;
  if (!p || p.s !== s) return [stringAt(s, 0), stringAt(s, SCALE)];
  const m = stringAt(s, p.u);
  return [stringAt(s, 0), [m[0], m[1] + p.dv, m[2] + p.dw], stringAt(s, SCALE)];
}
const THICK = [1.5, 1.35, 1.2, 1.05, 0.9, 0.75];
export function paintBridge(g: G, v: View): void {
  const { k } = v;
  pen(g, [v.at([0, 41, 11]), v.at([0, -41, 11])], Math.max(2, 3.2 * k), { taper: 0, color: '#efe6d6' });
  for (let s = 0; s < 6; s++) {
    const [x, y] = v.at([-11, stringV(s, 0), 7]);
    g.beginPath();
    g.arc(x, y, 2.7 * k, 0, Math.PI * 2);
    g.fillStyle = '#efe6d6';
    g.fill();
    g.lineWidth = Math.max(0.8, 0.7 * k);
    g.strokeStyle = rgba(INK, 0.8);
    g.stroke();
    g.beginPath();
    g.arc(x, y, 0.8 * k, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
  }
}
export function paintStrings(g: G, v: View, st: Strings = {}): void {
  for (let s = 0; s < 6; s++) {
    const pts = lineOf(s, st);
    const thick = Math.max(1, THICK[s] * v.k);
    const [a, b] = [v.at(stringAt(s, 0)), v.at(stringAt(s, SCALE))];
    // dark over the pale top, light over the hole and the dark board
    const gr = g.createLinearGradient(...a, ...b);
    const edge = 101 / SCALE;
    gr.addColorStop(0, '#6f5b4c');
    gr.addColorStop(edge, '#6f5b4c');
    gr.addColorStop(edge + 0.01, '#dccbae');
    gr.addColorStop(1, '#dccbae');
    const amp = st.swing?.[s] ?? 0;
    if (amp > 0.05) {
      const side = (m: number): P2[] => Array.from({ length: 25 }, (_, i) => v.at(stringAt(s, (i / 24) * (st.till ?? SCALE), m * amp * Math.sin((Math.PI * i) / 24))));
      g.fillStyle = rgba(PAL.now, 0.34);
      g.fill(polygon([...side(1), ...side(-1).reverse()]));
    }
    const line = new Path2D();
    [v.at([-11, stringV(s, 0), 7]), ...pts.map(v.at)].forEach((p, i) => (i ? line.lineTo(...p) : line.moveTo(...p)));
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.lineWidth = thick + 1.2;
    g.strokeStyle = 'rgba(40,24,24,.35)';
    g.stroke(line);
    g.lineWidth = thick;
    g.strokeStyle = gr;
    g.stroke(line);
    const blue = st.lit?.includes(s) ? 1 : clamp(amp / 1.2);
    if (blue > 0.04) {
      g.strokeStyle = rgba('#2f86c9', blue);
      if (st.till) {
        g.beginPath();
        g.moveTo(...a);
        g.lineTo(...v.at(stringAt(s, st.till)));
        g.stroke();
      } else g.stroke(line);
    }
  }
}
type Box = Vec[];
/** A straight thing with a square cross-section between two points. */
const rod = (a: Vec, b: Vec, r: number): Box => [-r, r].flatMap((dw) => ([[a, -r], [b, -r], [b, r], [a, r]] as [Vec, number][]).map(([p, dv]): Vec => [p[0], p[1] + dv, p[2] + dw]));
const stringBoxes = (st: Strings, to = 420): Box[] => [0, 1, 2, 3, 4, 5].flatMap((s) => {
  const pts = lineOf(s, st);
  pts[pts.length - 1] = V.lerp(pts[pts.length - 2], pts[pts.length - 1], (to - pts[pts.length - 2][0]) / (SCALE - pts[pts.length - 2][0]));
  return pts.slice(1).map((p, i) => rod(pts[i], p, THICK[s] * 0.42));
});

/** The neck, as something a thumb can hide behind. */
export const neckBox: Vec[] = [-17, 6].flatMap((w): Vec[] => [[203, -28, w], [SCALE + 6, -22.5, w], [SCALE + 6, 22.5, w], [203, 28, w]]);

/* ------------------------------------------------------------------ the pick */
/** Half its breadth at a distance from the tip. */
const PICK: P2[] = [[0, 0], [1, 2], [10, 7.5], [20, 11.5], [26, 11], [28.5, 4]];
function pickParts(k: Pick): { shape: Vec[]; boxes: Box[] } {
  const d = V.norm(V.sub(k.tip, k.grip));
  const s = V.norm(V.sub(k.wide, V.mul(d, V.dot(k.wide, d))));
  const n = V.cross(d, s);
  const q = (a: number, b: number, c = 0): Vec => V.add(V.add(V.add(k.tip, V.mul(d, -a)), V.mul(s, b)), V.mul(n, c));
  const half = (a: number): number => {
    const i = Math.max(1, PICK.findIndex(([x]) => x >= a));
    return lerp(PICK[i - 1][1], PICK[i][1], (a - PICK[i - 1][0]) / (PICK[i][0] - PICK[i - 1][0]));
  };
  const boxes: Box[] = [];
  for (let a = 0.7; a < (k.seen ?? 27); a += 1.4) {
    const [h, b, c] = [half(a) * 0.94, a + 1.45, 0.4]; // a little less than the drawn shape, or paper would show at its rim
    boxes.push([q(a, -h, -c), q(b, -h, -c), q(b, h, -c), q(a, h, -c), q(a, -h, c), q(b, -h, c), q(b, h, c), q(a, h, c)]);
  }
  return { shape: [...PICK.map(([a, b]) => q(a, b)), ...PICK.slice(1).reverse().map(([a, b]) => q(a, -b))], boxes };
}
const paintPick = (g: G, v: View, shape: Vec[]): void => flat(g, curve(new Path2D(), shape.map(v.at), true, true), '#c2662f', { rim: 0.35, w: 3 * v.k, ink: Math.max(1.3, 0.75 * v.k) });

/* ------------------------------------------------------------------ the hand */
export interface Shown {
  hand: Posed;
  pick?: Pick;
  /** the fretting hand: a right hand in a world whose u runs the other way */
  other?: boolean;
}
/** The same bones as rows of balls, for a browser that cannot paint the net. */
function plain(g: G, v: View, { hand, other }: Shown, pick?: () => void): void {
  const flip = (p: Vec): Vec => (other ? [-p[0], p[1], p[2]] : p);
  const ball = (p: Vec, r: number): Ball => v.eye.ball(flip(p) as P3, r);
  const { bones, o, elbow, tips } = hand;
  const joints = [0, 1, 2, 3, 4].map((f) => [0, 1, 2].map((i) => bones[2 + f * 3 + i].o).concat([tips[f]]));
  const finger = (f: number): void => {
    const j = joints[f];
    const R = HAND.tipR[f];
    const row = j.slice(1).flatMap((p, i) => [0, 0.34, 0.67].map((t) => ball(V.lerp(j[i], p, t), lerp(R * 1.42, R, (i + t) / 3)))).concat([ball(j[3], R)]);
    limb(g, [row], { tones: SKIN, ink: 1.7, seed: 40 + f, root: { x: row[0].x, y: row[0].y, r: row[0].r * 2, melt: true }, blush: [{ ...ball(j[3], 13), a: 0.28 }, { ...ball(j[1], 12), a: 0.18 }] });
  };
  const palm = (): void => {
    const rows = [1, 2, 3, 4].map((f) => [ball(o, 20), ball(V.lerp(o, joints[f][0], 0.5), 18), ball(joints[f][0], HAND.tipR[f] * 1.5)]);
    rows.push([ball(o, 20), ball(V.lerp(o, joints[0][0], 0.9), 18), ball(joints[0][1], 13)]);
    rows.push([0, 0.35, 0.7, 1].map((t) => ball(V.lerp(o, elbow, t), lerp(24, 40, t))));
    limb(g, rows, { tones: SKIN, ink: 1.8, seed: 51, blush: [1, 2, 3, 4].map((f) => ({ ...ball(joints[f][0], 15), a: 0.16 })) });
  };
  const deep = (p: Vec): number => v.cam.depth(flip(p));
  const parts: [number, () => void][] = [[deep(V.lerp(o, joints[2][0], 0.6)), palm], ...[0, 1, 2, 3, 4].map((f): [number, () => void] => [deep(joints[f][2]) + (f ? 0 : 6), () => finger(f)])];
  if (pick) parts.push([deep(tips[1]) + 3, pick]);
  parts.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());
}
/**
 * The hands of a picture, each with its pick. inWay: what else may stand in front of them. The light comes from the upper
 * left of the picture, as in all the app's pictures.
 */
export function paintHands(g: G, look: Look, v: View, all: Shown[], inWay: Vec[][], shade = 0.4, step = 5): void {
  if (!look.hand) {
    for (const { pick } of all) if (pick) paintPick(g, v, pickParts(pick).shape); // no hand is wanted: what it holds still shows the way
    return;
  }
  const now = handsNow();
  const { cam } = v;
  const sun = V.add(V.add(V.mul(cam.r, -0.5), V.mul(cam.u, 0.62)), V.mul(cam.to, 0.62));
  for (const one of all) {
    const p = one.pick && pickParts(one.pick);
    if (!now) {
      if (!handExpected()) plain(g, v, one, p && ((): void => paintPick(g, v, p.shape)));
      else if (p) paintPick(g, v, p.shape);
      continue;
    }
    if (p) paintPick(g, v, p.shape);
    g.save();
    g.globalAlpha = now.alpha;
    now.painter.draw(g, { x: 0, y: 0, w: look.w, h: look.h }, cam, [{ mesh: now.hand, bones: one.hand.bones, mirror: !!one.other, cloth: 'figure', bend: one.hand.bends.flatMap((b) => [b.knuckle, b.middle, b.end]) }], {
      dpr: look.dpr, boxes: [...inWay, ...(p?.boxes ?? [])], shade, seed: 5, step, sun, lit: [0.4, 0.5, 0.8],
    });
    g.restore();
  }
}

/* ------------------------------------------------------------------ the whole picture */
export interface Sheet {
  view: View;
  strings: Strings;
  hands: Shown[];
  /** how far the picture runs out into the paper on the left, on the right and below, in pixels */
  fade: { left?: P2; right?: P2; top?: P2; bottom?: P2 };
  inWay?: Vec[][];
  shade?: number;
  /** see PaintOptions.step */
  step?: number;
  /** where one looks from, if it is not a mirror */
  from?: string;
  /** a second picture beside one that is there already: the sheet is not wiped, and nothing is written into the corner */
  bare?: boolean;
  /** painted over the strings, under the hands */
  under?: (g: G) => void;
}
export function paintSheet(g: G, look: Look, s: Sheet): void {
  if (!s.bare) begin(g, look);
  const { view: v, strings: st } = s;
  const pic = layer(g, 'player');
  facing(pic, look, () => {
    paintGuitar(pic, v.eye, STRAIGHT);
    paintBridge(pic, v);
    paintStrings(pic, v, st);
    s.under?.(pic);
    paintHands(pic, look, v, s.hands, [...stringBoxes(st), ...(s.inWay ?? [])], s.shade, s.step);
  });
  const { left, right, top, bottom } = s.fade;
  for (const e of [left, right]) if (e) runOut(pic, [turned(look, e[0]), 0], [turned(look, e[1]), 0], look.w, look.h);
  for (const e of [top, bottom]) if (e) runOut(pic, [0, e[0]], [0, e[1]], look.w, look.h);
  settle(pic, look.w, look.h, 0.4);
  lay(g, pic);
  if (!s.bare) mirrorNote(g, look, false, s.from);
}

/* ------------------------------------------------------------------ what is written at it */
/** A letter on a disc, readable for everybody. */
export function disc(g: G, look: Look, [x, y]: P2, r: number, text: string, { on = true, alpha = 1 } = {}): void {
  g.save();
  g.globalAlpha = alpha;
  g.beginPath();
  g.arc(turned(look, x), y, r, 0, Math.PI * 2);
  g.fillStyle = on ? PAL.now : '#fbf5ea';
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = on ? '#fbf5ea' : PAL.now;
  g.stroke();
  g.fillStyle = on ? '#fbf5ea' : PAL.now;
  g.font = `700 ${r * 1.35}px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, turned(look, x), y + r * 0.06);
  g.restore();
}
