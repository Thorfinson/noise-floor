/**
 * The head of the guitar close up, and the hand that turns a peg: thumb in front of the button, index finger behind it.
 * The peg turns about its own shaft, the hand goes round with it as far as a wrist does, and what stands in front
 * of what comes from the same places in space as everywhere (pluckview.ts).
 */
import { lerp } from '../ui/scene';
import { fretAt, SCALE, stringV } from './bodymodel';
import type { Vec } from './piano/skeleton';
import { bendBy, FORE, inHand, posed, reachTo, turnBy, turnOf, V, way, type Posed } from './pluckhand';
import type { View } from './pluckview';
import { around, curve, flat, INK, PAL, pen, polygon, rgba, type P2 } from './wash';

type G = CanvasRenderingContext2D;
/** A place on the head: u beyond the nut, v towards the thick strings, w out of its face. It leans back a little. */
const head = (u: number, v: number, w = 0): Vec => [SCALE + u, v, 6 - u * 0.2 + w];
/** Where the string is wound up: three pegs on each side. */
export const post = (s: number): { u: number; side: 1 | -1 } => ({ u: 48 + (s < 3 ? s : 5 - s) * 48, side: s < 3 ? 1 : -1 });
const SHAFT = 39;
const OUT = 62;
/** The middle of a peg's button. */
export const button = (s: number): Vec => { const { u, side } = post(s); return head(u, side * OUT, -9); };

/** The button as points on its skin, turned by so many degrees about the shaft: a flat oval paddle. */
function paddle(s: number, turn: number, grow = 1): Vec[] {
  const c = button(s);
  const a = (turn * Math.PI) / 180;
  const pts: Vec[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 20; j++) {
      const [p, q] = [((i / 8) - 0.5) * Math.PI, (j / 20) * 2 * Math.PI];
      const sg = (x: number, e: number): number => Math.sign(x) * Math.abs(x) ** e;
      const [x, y, z] = [sg(Math.cos(p), 0.6) * sg(Math.cos(q), 0.75) * 10.5, sg(Math.sin(p), 0.75) * 8.5, sg(Math.cos(p), 0.6) * sg(Math.sin(q), 0.75) * 3.1].map((v) => v * grow);
      pts.push([c[0] + x * Math.cos(a) + z * Math.sin(a), c[1] + y, c[2] - x * Math.sin(a) + z * Math.cos(a)]);
    }
  }
  return pts;
}
/** The button as a thing that can hide a part of the hand. */
export function buttonBox(s: number, turn: number): Vec[] {
  const c = button(s);
  const a = (turn * Math.PI) / 180;
  const p = (x: number, y: number, z: number): Vec => [c[0] + x * Math.cos(a) + z * Math.sin(a), c[1] + y, c[2] - x * Math.sin(a) + z * Math.cos(a)];
  return [-2.6, 2.6].flatMap((z): Vec[] => [p(-9, -7.4, z), p(9, -7.4, z), p(9, 7.4, z), p(-9, 7.4, z)]);
}
/** The head as something a hand behind it disappears from sight behind. */
export const headBox: Vec[] = [-14, 0].flatMap((w): Vec[] => [head(4, -26, w), head(184, -34, w), head(184, 34, w), head(4, 26, w)]);

/** Head, nut, strings and pegs; the peg of string s turned by so many degrees, that string swinging. */
export function paintHead(g: G, v: View, s: number, turn: number, swing: number): void {
  const { k } = v;
  const at = (u: number, y: number, w = 0): P2 => v.at(head(u, y, w));
  const side: P2[] = [[0, 22], [14, 25], [30, 36], [90, 37], [160, 35], [184, 30], [188, 0], [184, -30], [160, -35], [90, -37], [30, -36], [14, -25], [0, -22]];
  // shafts and buttons first: they come out from under the head
  const peg = (i: number): void => {
    const { u, side: m } = post(i);
    pen(g, [at(u, m * 30, -9), at(u, m * (OUT - 5), -9)], 5 * k, { taper: 0, color: '#6d6460' });
    pen(g, [at(u, m * 30, -8), at(u, m * (OUT - 5), -8)], 1.6 * k, { taper: 0, color: '#d8cfc4', alpha: 0.8 });
    flat(g, polygon([at(u - 5, m * SHAFT, -9), at(u + 5, m * SHAFT, -9), at(u + 4, m * (SHAFT + 5), -9), at(u - 4, m * (SHAFT + 5), -9)]), '#a59a90', { rim: 0.4, w: 3 * k, ink: 1.1 });
    const p = polygon(around(paddle(i, i === s ? turn : 24 * (i % 3) - 12).map(v.at)));
    flat(g, p, i === s ? '#efe7da' : '#cfc6bb', { rim: 0.42, w: 6 * k, ink: Math.max(1.3, 0.8 * k) });
    // its edge catches the light, and shows that it turns
    const a = ((i === s ? turn : 24 * (i % 3) - 12) * Math.PI) / 180;
    const c = button(i);
    const rib = (y: number): P2 => v.at([c[0] + Math.sin(a) * 3.1, c[1] + y, c[2] + Math.cos(a) * 3.1]);
    pen(g, [rib(-6), rib(0), rib(6)], 1.5 * k, { color: '#ffffff', alpha: 0.75 });
  };
  for (let i = 0; i < 6; i++) peg(i);
  // the neck, as far as it is in the picture
  const n = (u: number, y: number, w = 6): P2 => v.at([u, y, w]);
  flat(g, polygon([n(250, 27), n(SCALE, 22), n(SCALE, -24, -8), n(250, -30, -8)]), '#a8714a', { rim: 0.4, w: 6 * k, ink: 1.6 });
  const thick = curve(new Path2D(), side.map(([u, y]) => at(u, y * 1.005 - 2, -10)), true, true);
  flat(g, thick, '#50332a', { rim: 0.3, w: 6 * k, ink: 1.6 });
  const face = curve(new Path2D(), side.map(([u, y]) => at(u, y)), true, true);
  flat(g, face, '#7a5040', { rim: 0.5, w: 9 * k, ink: Math.max(1.5, 0.9 * k) });
  g.save();
  g.clip(face);
  for (let i = -9; i <= 9; i++) pen(g, [at(-4, i * 4), at(70, i * 4 + 1.5 * Math.sin(i * 3)), at(130, i * 4 - 1), at(192, i * 4)], 0.6 * k + 0.3, { seed: i, color: '#3a221c', alpha: 0.28, taper: 0 });
  g.restore();
  flat(g, polygon([n(250, 27), n(SCALE, 22), n(SCALE, -22), n(250, -27)]), '#5d4741', { rim: 0.35, w: 5 * k, ink: 1.4 });
  for (let i = 1; i <= 14; i++) { const u = fretAt(i); const h = lerp(27.4, 21.8, (u - 250) / (SCALE - 250)); pen(g, [n(u, h), n(u, -h)], Math.max(1, 2 * k), { taper: 0, color: '#cfc5b8' }); }
  pen(g, [n(SCALE, 22.5, 9), n(SCALE, -22.5, 9)], 4.6 * k, { taper: 0, color: '#efe6d6' });
  // the strings, over the nut to their posts
  for (let i = 0; i < 6; i++) {
    const { u, side: m } = post(i);
    const w = Math.max(1, lerp(1.5, 0.75, i / 5) * k);
    const end = at(u - 1, m * (21 - 5), 6);
    const line = (dv: number): P2[] => Array.from({ length: 21 }, (_, j) => n(SCALE - (j / 20) * 398, stringV(i, SCALE - (j / 20) * 398) + dv * Math.sin((Math.PI * j * 398) / 20 / SCALE), 9));
    const on = i === s && swing > 0.05;
    if (on) { g.fillStyle = rgba(PAL.now, 0.34); g.fill(polygon([...line(swing), ...line(-swing).reverse()])); }
    const p = new Path2D();
    [end, ...line(0)].forEach((q, j) => (j ? p.lineTo(...q) : p.moveTo(...q)));
    g.lineJoin = 'round';
    for (const [q, c] of [[w + 1.2, 'rgba(40,24,24,.4)'], [w, i === s ? '#5fb0ea' : '#dccbae']] as [number, string][]) { g.lineWidth = q; g.strokeStyle = c; g.stroke(p); }
    // the post with its windings; its slot turns, far more slowly than the button
    const [x, y] = at(u, m * 21, 6);
    const r = 5.2 * k;
    g.beginPath(); g.arc(x, y, r * 1.35, 0, 7); g.fillStyle = '#a59a90'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = rgba(INK, 0.8); g.stroke();
    for (const q of [1.18, 1.02]) { g.beginPath(); g.arc(x, y, r * q, 0, 7); g.lineWidth = Math.max(0.8, w * 0.8); g.strokeStyle = i === s ? '#5fb0ea' : '#dccbae'; g.stroke(); }
    g.beginPath(); g.arc(x, y, r * 0.86, 0, 7); g.fillStyle = '#e4dcd2'; g.fill(); g.lineWidth = 1; g.strokeStyle = rgba(INK, 0.8); g.stroke();
    const a = 0.5 * i + (i === s ? (turn * Math.PI) / 180 / 14 : 0);
    pen(g, [[x - Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7], [x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7]], 1.7 * k, { taper: 0, color: INK, alpha: 0.75 });
  }
}

/**
 * The fretting hand at the button of string s, turned by so many degrees. Posed like every left hand as a right one in
 * a world whose first number runs the other way. open: how far thumb and index finger are off the button, in millimetres.
 */
export function pegHand(s: number, turn: number, open = 0): Posed {
  const b = button(s);
  const B: Vec = [-b[0], b[1], b[2]];
  // with the first number the other way round, a turn goes the other way as well
  const a = (-turn * Math.PI) / 180;
  const about = (p: Vec, q: number): Vec => V.add(B, turnBy(V.sub(p, B), [0, 1, 0], q));
  const y = V.norm([-0.42, 0.88, 0.1]);
  const z = V.norm([0.8, 0.34, 0.42]);
  const share = 0.6;
  const R = turnOf(turnBy(y, [0, 1, 0], a * share), turnBy(z, [0, 1, 0], a * share));
  const middle: Vec = [-34, 116, -52];
  const o = V.sub(V.add(B, [0, -3, 0]), way(R, middle));
  const arm = V.norm([0.62, -0.78, -0.14]);
  const front = about(V.add(B, [0, -2, 3.1 + 7.2 + open]), a);
  const back = about(V.add(B, [0, -3, -3.1 - 6.2 - open]), a);
  const bends = [
    reachTo(0, inHand(R, o, front), [-0.75, -0.1, 0.66]),
    reachTo(1, inHand(R, o, back)),
    bendBy(2, 1, 42, 58, 24), bendBy(3, 7, 50, 60, 26), bendBy(4, 15, 54, 58, 24),
  ];
  return posed(R, o, V.add(o, V.mul(arm, FORE)), bends);
}
