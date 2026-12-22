/**
 * Paints the seated player and the guitar of bodymodel.ts: the clothes as a quiet wash, the guitar and the bare
 * forearms and hands in full ink, because they are what the pictures are about. No face: the figure runs out into the paper.
 */
import { hash, lerp } from '../ui/scene';
import { BOARD_W, fretAt, HOLE, JOIN, local, neckBack, NUT_HALF, OUTLINE, SCALE, stringV, type Arm, type Chain, type Frame, type Hand, type Player } from './bodymodel';
import { add, around, blend, cloth, cross, curve, dot, flat, INK, lay, layer, limb, mid, mul, pen, polygon, RAD, rgba, SKIN, sub, tube, turn, unit, type Ball, type P2, type P3 } from './wash';

/** An eye somewhere in the room and the picture it sees, already turned round as in a mirror. */
export interface Eye {
  at(p: P3): P2;
  ball(p: P3, r: number): Ball;
  /** pixels to the millimetre near the guitar */
  k: number;
  /** the direction from the picture towards the eye */
  back: P3;
}
/** side: degrees the eye stands to the player's right of straight ahead; up: degrees above level. look is the middle of the picture. */
export function eye(side: number, up: number, look: P3, k: number, cx: number, cy: number, far = 2600, mirror = true, roll = 0): Eye {
  const back: P3 = [-Math.sin(side * RAD) * Math.cos(up * RAD), Math.sin(up * RAD), Math.cos(side * RAD) * Math.cos(up * RAD)];
  const f: P3 = [-back[0], -back[1], -back[2]];
  const level = unit(cross(f, [0, 1, 0]));
  const r = turn(level, f, roll * RAD);
  const u = cross(r, f);
  const from = add(look, back, far);
  const s = (p: P3): [number, number, number] => {
    const d = sub(p, from);
    return [dot(d, r), dot(d, u), (k * far) / Math.max(50, dot(d, f))];
  };
  const m = mirror ? -1 : 1;
  return {
    k,
    back,
    at: (p) => { const [x, y, z] = s(p); return [cx + m * x * z, cy - y * z]; },
    ball: (p, q) => { const [x, y, z] = s(p); return { x: cx + m * x * z, y: cy - y * z, r: q * z }; },
  };
}
const balls = (e: Eye, c: Chain, grow = 0): Ball[] => c.p.map((p, i) => e.ball(p, c.r[i] + grow));

/* ------------------------------------------------------------------ the guitar */
const WOOD = { top: '#e3bd85', side: '#8a5538', board: '#5d4741', neck: '#a8714a', guard: '#4a3431', metal: '#b9b2ab', dot: '#e9dfd0' };

export function paintGuitar(g: CanvasRenderingContext2D, e: Eye, f: Frame): void {
  const k = e.k;
  const at = (u: number, v: number, w = 0): P2 => e.at(local(f, u, v, w));
  const ring = (w: number, m = 1): P2[] => [...OUTLINE.map(([u, h]) => at(u, h * m, w)), ...OUTLINE.slice(1).reverse().map(([u, h]) => at(u, -h * m, w))];
  const closed = (pts: P2[]): Path2D => curve(new Path2D(), pts, true, true);
  // the sides: the same outline from the back to the front
  const hull = new Path2D();
  for (let w = -112; w <= -4; w += 9) hull.addPath(closed(ring(w)));
  g.save();
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 2.4;
  g.stroke(hull);
  g.fillStyle = WOOD.side;
  g.fill(hull);
  g.restore();
  // the top
  const top = closed(ring(0));
  flat(g, top, WOOD.top, { rim: 0.34, w: 26 * k, ink: 1.7 });
  g.save();
  g.clip(top);
  // the grain of spruce runs along the strings
  for (let i = -26; i <= 26; i++) {
    const v = i * 7.4 + 2 * hash(i, 5);
    pen(g, [at(-215, v), at(-60, v + 1.5 * hash(i, 6)), at(120, v), at(285, v)], 0.8 * k + 0.25, { seed: i, color: '#a9743f', alpha: 0.12 + 0.16 * hash(i, 7), taper: 0 });
  }
  // light from the upper left, shade towards the lower edge
  const [lx, ly] = at(40, 180);
  const [dx, dy] = at(-60, -200);
  const gr = g.createLinearGradient(lx, ly, dx, dy);
  gr.addColorStop(0, 'rgba(255,246,222,.42)');
  gr.addColorStop(0.45, 'rgba(255,240,214,0)');
  gr.addColorStop(1, 'rgba(112,58,44,.3)');
  g.fillStyle = gr;
  g.fill(top);
  g.restore();
  g.strokeStyle = rgba('#5a3526', 0.75);
  g.lineWidth = Math.max(0.7, 1.4 * k);
  g.stroke(closed(ring(0, 0.968)));
  // the pickguard, the rosette, the hole
  const circle = (u: number, v: number, r: number): Path2D => {
    const p = new Path2D();
    for (let i = 0; i < 90; i++) { const a = (i / 90) * Math.PI * 2; const q = at(u + Math.cos(a) * r, v + Math.sin(a) * r); if (i) p.lineTo(...q); else p.moveTo(...q); }
    p.closePath();
    return p;
  };
  flat(g, closed([at(200, -40), at(196, -66), at(160, -94), at(104, -112), at(62, -112), at(56, -92), at(84, -66), at(98, -34), at(120, -52), at(152, -58), at(184, -52)]), WOOD.guard, { rim: 0.4, w: 6 * k, alpha: 0.92 });
  g.lineWidth = Math.max(0.8, 2.2 * k);
  for (const [r, a] of [[62, 0.8], [58, 0.35], [55.5, 0.8]]) { g.strokeStyle = rgba('#6d3f2c', a); g.stroke(circle(HOLE.u, 0, r)); }
  flat(g, circle(HOLE.u, 0, HOLE.r), '#2e2023', { rim: 0.2, ink: 1.1 });
  // the bridge
  flat(g, closed([at(-22, 0), at(-20, 30), at(-13, 60), at(-6, 78), at(8, 78), at(9, 40), at(9, 0), at(9, -40), at(8, -78), at(-6, -78), at(-13, -60), at(-20, -30)]), WOOD.board, { rim: 0.4, w: 5 * k, ink: 1.1 });
  // the neck and the head
  const hv = 6;
  flat(g, polygon([at(JOIN - 2, 28, -4), at(SCALE + 4, 22, -4), at(SCALE + 4, -25, -14), at(JOIN - 2, -31, -14)]), WOOD.neck, { rim: 0.4, w: 6 * k, ink: 1.8 });
  const H = (u: number, v: number): P2 => at(SCALE + u, v, hv - u * 0.2);
  const pegs: P2[] = [];
  for (let i = 0; i < 6; i++) {
    const m = i < 3 ? 1 : -1;
    const u = 48 + (i % 3) * 48;
    pegs.push([u, m]);
    const a = H(u, m * 34);
    const b = H(u, m * 54);
    pen(g, [a, b], 4.4 * k, { taper: 0, color: '#6d6460' });
    limb(g, [[{ x: b[0], y: b[1], r: 7.5 * k }, { x: H(u + 5, m * 55)[0], y: H(u + 5, m * 55)[1], r: 7 * k }]], { tones: ['#8d8178', '#b3a9a0', '#d8cfc4', '#f2ece2'], ink: 1.2, seed: i });
  }
  flat(g, closed([H(0, 22), H(14, 25), H(30, 36), H(90, 37), H(160, 35), H(184, 30), H(188, 0), H(184, -30), H(160, -35), H(90, -37), H(30, -36), H(14, -25), H(0, -22)]), '#6f4836', { rim: 0.5, w: 9 * k, ink: 1.7 });
  // the fingerboard
  flat(g, polygon([at(203, 28.5, hv), at(SCALE, 22, hv), at(SCALE, -22, hv), at(203, -28.5, hv)]), WOOD.board, { rim: 0.35, w: 5 * k, ink: 1.3 });
  for (let i = 1; i <= 20; i++) {
    const u = fretAt(i);
    const h = lerp(28, 21.6, (u - 203) / (SCALE - 203));
    pen(g, [at(u, h, hv), at(u, -h, hv)], Math.max(0.9, 2 * k), { taper: 0, color: '#cfc5b8' });
  }
  for (const i of [3, 5, 7, 9, 12, 15]) {
    const u = (fretAt(i) + fretAt(i - 1)) / 2;
    g.fillStyle = WOOD.dot;
    for (const v of i === 12 ? [10, -10] : [0]) { const [x, y] = at(u, v, hv); g.beginPath(); g.arc(x, y, 2.9 * k, 0, 7); g.fill(); }
  }
  pen(g, [at(SCALE, 22.5, hv + 3), at(SCALE, -22.5, hv + 3)], 4.4 * k, { taper: 0, color: '#efe6d6' });
  for (const [u, m] of pegs) { const [x, y] = H(u, m * 21); g.fillStyle = '#cfc6bb'; g.beginPath(); g.arc(x, y, 4.6 * k, 0, 7); g.fill(); g.strokeStyle = rgba(INK, 0.8); g.lineWidth = 0.9; g.stroke(); }
}

/** The strings, from the pins to the pegs. swing: how far each one swings, in millimetres. */
export function paintStrings(g: CanvasRenderingContext2D, e: Eye, f: Frame, swing: readonly number[] = []): void {
  for (let s = 0; s < 6; s++) {
    const w = (u: number): number => lerp(13, 8, u / SCALE);
    const p = (u: number, d = 0): P2 => e.at(local(f, u, stringV(s, u) + d, w(u)));
    const thick = Math.max(0.7, lerp(1.5, 0.75, s / 5) * Math.max(e.k, 0.75));
    // dark over the pale top, light over the dark board
    const line = new Path2D();
    line.moveTo(...p(-10));
    line.lineTo(...p(SCALE));
    const [ax, ay] = p(0);
    const [bx, by] = p(SCALE);
    const gr = g.createLinearGradient(ax, ay, bx, by);
    const at = 100 / SCALE;
    gr.addColorStop(0, '#6f5b4c');
    gr.addColorStop(at, '#6f5b4c');
    gr.addColorStop(at + 0.01, '#d9c8ab');
    gr.addColorStop(1, '#d9c8ab');
    g.strokeStyle = gr;
    const a = swing[s] ?? 0;
    if (a > 0.05) {
      const blur = new Path2D();
      const N = 24;
      for (let i = 0; i <= N; i++) { const u = (i / N) * SCALE; const q = p(u, a * Math.sin((Math.PI * i) / N)); if (i) blur.lineTo(...q); else blur.moveTo(...q); }
      for (let i = N; i >= 0; i--) blur.lineTo(...p((i / N) * SCALE, -a * Math.sin((Math.PI * i) / N)));
      g.fillStyle = rgba('#1e6aa8', 0.32);
      g.fill(blur);
    }
    g.lineWidth = thick;
    g.stroke(line);
    if (a > 0.05) {
      g.strokeStyle = rgba('#1e6aa8', Math.min(1, a / 1.4));
      g.lineWidth = thick * 1.25;
      g.stroke(line);
    }
    // on to its peg
    const m = s < 3 ? 1 : -1;
    const u = 48 + (s < 3 ? s : 5 - s) * 48;
    g.strokeStyle = '#a59a8c';
    g.lineWidth = thick * 0.8;
    g.beginPath();
    g.moveTo(...p(SCALE));
    g.lineTo(...e.at(local(f, SCALE + u, m * 21, 6 - u * 0.2)));
    g.stroke();
  }
}

/* ------------------------------------------------------------------ clothes */
export const SHIRT = '#94a5b0';
export const TROUSERS = '#77717d';

/** Shoulders, chest and hips, seen from the front: a quiet wash with a light line. */
export function paintTorso(g: CanvasRenderingContext2D, e: Eye): void {
  // the neck, bare, running out towards a head that is not drawn
  limb(g, [[e.ball([0, 780, 8], 56), e.ball([0, 690, 0], 55), e.ball([0, 640, -8], 62)]], { tones: SKIN, ink: 1.3, inkColor: blend(INK, '#8a6f68', 0.4), seed: 4, root: { ...e.ball([0, 800, 0], 170), melt: true } });
  const half: P3[] = [[60, 650, -10], [118, 626, -12], [176, 600, -8], [212, 566, 0], [214, 500, 10], [186, 420, 20], [172, 320, 26], [162, 220, 26], [160, 120, 30], [150, 30, 30]];
  const pts = [...half.map((p) => e.at(p)), ...half.slice().reverse().map(([x, y, z]) => e.at([-x, y, z]))];
  const p = new Path2D();
  curve(p, pts);
  // the round of the collar
  const c = [[-60, 650, -10], [-44, 626, 40], [0, 608, 62], [44, 626, 40], [60, 650, -10]].map((q) => e.at(q as P3));
  curve(p, c, false);
  p.closePath();
  const t = cloth(SHIRT);
  flat(g, p, t[2], { rim: 0.3, w: 34 * e.k, ink: 1.4 });
  g.save();
  g.clip(p);
  // the chest turns away from the light on the right of the picture; folds hang from the shoulders
  const [x0, y0] = e.at([150, 500, 60]);
  const [x1, y1] = e.at([-210, 300, 0]);
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, rgba(t[3], 0.55));
  gr.addColorStop(0.4, rgba(t[1], 0));
  gr.addColorStop(1, rgba(t[0], 0.55));
  g.fillStyle = gr;
  g.fill(p);
  g.restore();
  pen(g, c, 1.8, { color: INK, alpha: 0.7, taper: 0.1 });
  pen(g, c.map(([x, y]): P2 => [x, y + 9 * e.k]), 1.1, { color: INK, alpha: 0.35, taper: 0.1, seed: 3 });
}

/** The lap, behind the guitar. */
export function paintLap(g: CanvasRenderingContext2D, e: Eye): void {
  limb(g, [[-1, -0.4, 0.4, 1].map((m) => e.ball([m * 92, 66, 30], 84))], { tones: cloth(TROUSERS), soft: true, ink: 1.5, seed: 33 });
}
/** A thigh and what follows it. raise: how much higher the knee stands, in millimetres; open: how far it is turned out. */
export function paintLeg(g: CanvasRenderingContext2D, e: Eye, side: 1 | -1, raise = 0, open = 0): void {
  const hip: P3 = [side * 92, 74, 30];
  const knee: P3 = [side * (158 + open), 84 + raise, 430];
  const foot: P3 = [side * (160 + open), -360 + raise, 420];
  const rows = [
    [0, 0.25, 0.5, 0.75, 1].map((t) => e.ball(mid(hip, knee, t), lerp(84, 64, t))),
    [0, 0.2, 0.5, 1].map((t) => e.ball(mid(knee, foot, t), lerp(66, 55, Math.min(1, t * 2)))),
  ];
  limb(g, rows, { tones: cloth(TROUSERS), soft: true, ink: 1.5, seed: 30 + side });
  const k = (dx: number, dy: number, dz = 60): P2 => e.at([knee[0] + dx, knee[1] + dy, knee[2] + dz * 0.4]);
  pen(g, [k(-44, 8), k(-14, -10), k(26, -4)], 1.3, { alpha: 0.4, seed: 2 });
  pen(g, [k(-36, -24), k(-4, -36), k(34, -26)], 1.2, { alpha: 0.33, seed: 5 });
}
/** A strap over the fretting shoulder, down to the heel of the neck: a flat band. Its way round the back is not in the picture. */
export function paintStrap(g: CanvasRenderingContext2D, e: Eye, f: Frame, alpha: number): void {
  const heel = (v: number): P3 => local(f, JOIN + 4, v, -74);
  const bands: [P3[], P3[]][] = [
    [[[78, 645, -14], [84, 606, 60], [96, 520, 100], mid([96, 520, 100], heel(30), 0.6), heel(24)], [[128, 624, -14], [136, 584, 54], [146, 506, 92], mid([146, 506, 92], heel(-20), 0.6), heel(-24)]],
  ];
  g.save();
  g.globalAlpha = alpha;
  for (const [a, b] of bands) {
    const [A, B] = [a, b].map((q) => dense3(q).map((p) => e.at(p)));
    flat(g, polygon([...A, ...B.slice().reverse()]), '#8a6950', { rim: 0.35, w: 10 * e.k, ink: 1.5 });
    for (const k of [0.13, 0.87]) pen(g, A.map((p, i): P2 => [lerp(p[0], B[i][0], k), lerp(p[1], B[i][1], k)]), 1, { color: '#e2cba8', alpha: 0.7, taper: 0 });
  }
  g.restore();
}
/** A line through points in space, with more points. */
const dense3 = (p: P3[]): P3[] => p.flatMap((a, i) => (i + 1 < p.length ? [0, 0.25, 0.5, 0.75].map((t) => {
  const [z, b, d] = [p[Math.max(0, i - 1)], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
  return [0, 1, 2].map((k) => 0.5 * (2 * a[k] + (b[k] - z[k]) * t + (2 * z[k] - 5 * a[k] + 4 * b[k] - d[k]) * t * t + (3 * a[k] - z[k] - 3 * b[k] + d[k]) * t ** 3)) as P3;
}) : [a]));

/* ------------------------------------------------------------------ arms and hands */
/** A circle in space round a line, as the picture shows it. */
function hoop(e: Eye, c: P3, axis: P3, r: number): P2[] {
  const a = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const b = cross(axis, a);
  return Array.from({ length: 28 }, (_, i) => e.at(add(add(c, a, Math.cos((i / 28) * 2 * Math.PI) * r), b, Math.sin((i / 28) * 2 * Math.PI) * r)));
}
/** The sleeve from the shoulder to the elbow. */
export function paintSleeve(g: CanvasRenderingContext2D, e: Eye, a: Arm): void {
  const m = a.shoulder[0] > 0 ? 1 : -1;
  const top = add(a.shoulder, [-10 * m, -12, 0]);
  const up = [0, 0.18, 0.4, 0.65, 0.88, 1].map((t, i) => e.ball(mid(top, a.elbow, t), [57, 57, 54, 51, 49, 48][i]));
  up.push(e.ball(mid(a.elbow, a.wrist, 0.12), 47));
  limb(g, [up], { tones: cloth(SHIRT), soft: true, ink: 1.6, seed: 11, root: { ...e.ball(add(a.shoulder, [-62 * m, -16, 0]), 118), melt: true } });
  const E = e.ball(a.elbow, 49);
  const S = e.ball(a.shoulder, 60);
  const l = Math.hypot(E.x - S.x, E.y - S.y) || 1;
  const d: P2 = [(E.x - S.x) / l, (E.y - S.y) / l];
  if (l > 60 * e.k) {
    for (const [q, w, o] of [[0.55, 0.8, 1], [0.72, 0.9, 2], [0.86, 0.7, 3]]) {
      const c: P2 = [lerp(S.x, E.x, q), lerp(S.y, E.y, q)];
      const r = 48 * e.k;
      pen(g, [[c[0] - d[1] * r * 0.9, c[1] + d[0] * r * 0.9], [c[0] + d[0] * 9 * e.k - d[1] * r * 0.2, c[1] + d[1] * 9 * e.k + d[0] * r * 0.2], [c[0] + d[1] * r * (w - 0.55), c[1] - d[0] * r * (w - 0.55)]], 1.2, { alpha: 0.42, seed: o });
    }
  }
}
export function forearm(a: Arm): Chain {
  const { elbow, wrist } = a;
  const t = [0.1, 0.32, 0.5, 0.7, 0.86, 1];
  return { p: t.map((q) => mid(elbow, wrist, q)), r: [42, 42, 38, 31, 27, 25.5] };
}
/** The rolled-up edge of the sleeve: a short cuff round the arm. Tells whether one looks into its opening. */
const CUFF = [0.1, 0.24];
function paintCuff(g: CanvasRenderingContext2D, e: Eye, a: Arm): void {
  const axis = unit(sub(a.wrist, a.elbow));
  const [p, q] = CUFF.map((t) => mid(a.elbow, a.wrist, t));
  const band = polygon(around([...hoop(e, p, axis, 48), ...hoop(e, q, axis, 49)]));
  const t = cloth(blend(SHIRT, '#ffffff', 0.1));
  flat(g, band, t[2], { rim: 0.3, w: 12 * e.k, ink: 1.5 });
  const b = e.ball(mid(p, q), 50);
  g.save();
  g.clip(band);
  const gr = g.createLinearGradient(b.x - b.r * 0.7, b.y - b.r * 0.7, b.x + b.r * 0.7, b.y + b.r * 0.7);
  gr.addColorStop(0, rgba(t[3], 0.5));
  gr.addColorStop(0.45, rgba(t[1], 0));
  gr.addColorStop(1, rgba(t[0], 0.8));
  g.fillStyle = gr;
  g.fill(band);
  g.restore();
  if (dot(axis, e.back) > 0) flat(g, polygon(hoop(e, q, axis, 49)), t[0], { rim: 0.3, w: 6 * e.k, ink: 1.2 });
}

const knuckleBlush = (e: Eye, h: Hand, f: number): { x: number; y: number; r: number; a: number }[] =>
  [[1, 0.2, 15], [3, 0.3, 13]].map(([j, a, r]) => ({ ...e.ball(h.joints[f][j], r), a }));

/** The back of a finger's last bone: what is left of the bone before it when its direction is taken away. */
const dorsal = (j: P3[]): P3 => {
  const d = unit(sub(j[3], j[2]));
  const b = unit(sub(j[2], j[1]));
  return unit(sub(b, mul(d, dot(b, d))));
};
/** The nail, as far as it faces the eye, and the creases over a joint. */
function paintNail(g: CanvasRenderingContext2D, e: Eye, j: P3[], r: number, out: P3): void {
  if (dot(out, e.back) < 0.35) return; // from the side a nail is no more than the edge of the finger
  const d = unit(sub(j[3], j[2]));
  const side = cross(d, out);
  const pts = Array.from({ length: 22 }, (_, i): P2 => {
    const t = (i / 22) * Math.PI * 2;
    const c = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.7;
    const s = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.7;
    const a = c * 0.86;
    const m = lerp(-0.72, 0.86, (s + 1) / 2) * r;
    return e.at(add(add(add(j[3], d, m), side, Math.sin(a) * r * 0.98), out, Math.cos(a) * r * (m > 0 ? Math.sqrt(1 - (m / (r * 1.5)) ** 2) : 1)));
  });
  const p = polygon(pts);
  g.fillStyle = '#f7dccf';
  g.fill(p);
  g.strokeStyle = rgba('#6a4040', 0.7);
  g.lineWidth = Math.max(0.6, 0.55 * e.k);
  g.stroke(p);
}
function crease(g: CanvasRenderingContext2D, e: Eye, at: P3, d: P3, out: P3, r: number, seed: number): void {
  if (dot(out, e.back) < 0.1 || e.k < 0.8) return;
  const side = cross(d, out);
  for (const [m, a0, a1, w] of [[-1.6, -0.5, 0.35, 0.5], [0, -0.7, 0.6, 0.7], [1.7, -0.4, 0.55, 0.5]]) {
    const pts = [0, 0.33, 0.66, 1].map((t): P2 => { const a = lerp(a0, a1, t); return e.at(add(add(add(at, d, m + Math.sin(t * Math.PI) * 0.7), side, Math.sin(a) * r), out, Math.cos(a) * r)); });
    pen(g, pts, w * e.k + 0.3, { color: '#7a4644', alpha: 0.5, taper: 0.5, seed: seed + m });
  }
}
export function paintFinger(g: CanvasRenderingContext2D, e: Eye, h: Hand, f: number, melt = true, ink = 1.5): void {
  const b = balls(e, h.fingers[f]);
  limb(g, [b], { tones: SKIN, ink, seed: 40 + f, root: { x: b[0].x, y: b[0].y, r: b[0].r * 2.3, melt }, blush: knuckleBlush(e, h, f) });
  const j = h.joints[f];
  const r = h.fingers[f].r[h.fingers[f].r.length - 1];
  const out = dorsal(j);
  crease(g, e, j[2], unit(sub(j[3], j[1])), unit(add(out, unit(sub(j[2], mid(j[1], j[3]))))), r * 1.16, f);
  crease(g, e, j[1], unit(sub(j[2], j[0])), unit(sub(j[1], mid(j[0], j[2]))), r * 1.3, f + 5);
  paintNail(g, e, j, r, out);
}
export function paintThumb(g: CanvasRenderingContext2D, e: Eye, h: Hand, ink = 1.5): void {
  const b = balls(e, h.thumb);
  limb(g, [b], { tones: SKIN, ink, seed: 47, root: { x: b[0].x, y: b[0].y, r: b[0].r * 2.6, melt: true }, blush: [{ ...e.ball(h.tj[3], 13), a: 0.28 }, { ...e.ball(h.tj[2], 13), a: 0.14 }] });
  const out = dorsal(h.tj);
  crease(g, e, h.tj[2], unit(sub(h.tj[3], h.tj[1])), out, 11, 9);
  paintNail(g, e, h.tj, 9.4, out);
}
/** The pick, a rounded triangle: its flat side towards the stroke, only its tip beyond thumb and finger. */
export function paintPick(g: CanvasRenderingContext2D, e: Eye, grip: P3, tip: P3, wide: P3): void {
  const d = unit(sub(tip, grip));
  const s = unit(sub(wide, mul(d, dot(wide, d))));
  const q = (a: number, b: number): P2 => e.at(add(add(tip, d, -a), s, b));
  const p = curve(new Path2D(), [q(0, 0), q(1, 2), q(10, 7.5), q(20, 11.5), q(26, 11), q(28.5, 4), q(28.5, -4), q(26, -11), q(20, -11.5), q(10, -7.5), q(1, -2)], true, true);
  flat(g, p, '#c2662f', { rim: 0.35, w: 3 * e.k, ink: 1.3 });
}
/** The bare forearm and the palm in one piece, so that no line runs across the wrist, and the cuff it comes out of. */
export function paintPalm(g: CanvasRenderingContext2D, e: Eye, a: Arm, ink = 1.6): void {
  const axis = unit(sub(a.wrist, a.elbow));
  const at = mid(a.elbow, a.wrist, CUFF[1]);
  const towards = dot(axis, e.back) > 0;
  if (towards) paintCuff(g, e, a); // one looks into the sleeve: the arm begins inside its opening
  const [x, y] = e.at(at);
  const [x1, y1] = e.at(add(at, axis, 60));
  const l = Math.hypot(x1 - x, y1 - y) || 1;
  const d: P2 = [(x1 - x) / l, (y1 - y) / l];
  const far = 4000;
  const within = polygon([[x - d[1] * far, y + d[0] * far], [x + d[1] * far, y - d[0] * far], [x + d[1] * far + d[0] * far, y - d[0] * far + d[1] * far], [x - d[1] * far + d[0] * far, y + d[0] * far + d[1] * far]]);
  if (towards) within.addPath(polygon(hoop(e, at, axis, 43)));
  const rows = [balls(e, forearm(a)), ...a.hand.palm.map((c) => balls(e, c))];
  limb(g, rows, { tones: SKIN, ink, seed: 51, within, blush: [...a.hand.joints.map((j) => ({ ...e.ball(j[0], 17), a: 0.18 })), { ...e.ball(add(at, mul(axis, 20)), 46), a: 0.1 }] });
  if (!towards) paintCuff(g, e, a);
}

/** The shadow an arm throws on the top of the guitar: close beside it where it lies on, further off the higher it is. */
export function paintShadow(g: CanvasRenderingContext2D, e: Eye, f: Frame, a: Arm, tip?: P3): void {
  const down = (p: P3, r: number): Ball => {
    const d = sub(p, f.o);
    const w = Math.max(0, dot(d, f.w) - r * 0.6);
    return e.ball(local(f, dot(d, f.u) - 0.42 * w, dot(d, f.v) - 0.5 * w, 0), r * 0.96);
  };
  const s = layer(g, 'shadow');
  const p = new Path2D();
  for (const c of [forearm(a), ...a.hand.palm, ...a.hand.fingers, a.hand.thumb]) tube(p, c.p.map((q, i) => down(q, c.r[i])));
  if (tip) tube(p, [down(a.hand.tj[3], 7), down(tip, 1.5)]);
  s.fillStyle = '#5a3040';
  s.fill(p);
  const top = curve(new Path2D(), [...OUTLINE.map(([u, h]) => e.at(local(f, u, h))), ...OUTLINE.slice(1).reverse().map(([u, h]) => e.at(local(f, u, -h)))], true, true);
  g.save();
  g.clip(top);
  lay(g, s, 0.26);
  g.restore();
}
/** The strumming arm, from the sleeve to the thumb. */
export function paintStrummer(g: CanvasRenderingContext2D, e: Eye, a: Arm, pick?: () => void): void {
  paintSleeve(g, e, a);
  for (const f of [3, 2, 1, 0]) paintFinger(g, e, a.hand, f);
  paintPalm(g, e, a);
  pick?.();
  paintThumb(g, e, a.hand);
}
/** The whole player with the guitar, from the back of the picture to its front. off: the fretting hand has let go of the neck. */
export function paintPlayer(g: CanvasRenderingContext2D, e: Eye, p: Player, { leg = 0, strap = 0, off = false } = {}): void {
  paintTorso(g, e);
  if (strap) paintStrap(g, e, p.g, strap);
  const fingers = (): void => [3, 2, 1, 0].forEach((f) => paintFinger(g, e, p.left.hand, f, off));
  paintSleeve(g, e, p.left);
  if (off) fingers();
  paintPalm(g, e, p.left);
  paintThumb(g, e, p.left.hand);
  paintLap(g, e);
  paintGuitar(g, e, p.g);
  paintStrings(g, e, p.g);
  paintLeg(g, e, 1, 74 * leg);
  paintLeg(g, e, -1, 0, 46 * leg);
  if (!off) fingers();
  paintShadow(g, e, p.g, p.right);
  paintStrummer(g, e, p.right);
}

/* ------------------------------------------------------------------ the neck cut through */
/** The hand round the neck, seen from the head of the guitar, and the neck cut through in front of it. */
export function paintGrip(g: CanvasRenderingContext2D, e: Eye, h: Hand, elbow: P3, damped: number): void {
  const a: Arm = { shoulder: elbow, elbow, wrist: h.frame.o, hand: h };
  for (const f of [3, 2, 1]) paintFinger(g, e, h, f, true, 2);
  // further away from the eye than the index finger: a veil of paper
  const rows = [balls(e, forearm(a)), ...h.palm.map((c) => balls(e, c))];
  limb(g, rows, { tones: SKIN, ink: 2.2, seed: 51, blush: h.joints.map((j) => ({ ...e.ball(j[0], 17), a: 0.16 })) });
  paintFinger(g, e, h, 0, true, 2.2);
  paintThumb(g, e, h, 2.2);
  const at = (v: number, w: number): P2 => e.at([632, v, w]);
  const back = Array.from({ length: 25 }, (_, i): P2 => { const b = neckBack(i / 24); return at(b.v, b.w); });
  flat(g, polygon(back), '#b98a5f', { rim: 0.4, w: 5 * e.k, ink: 2.2 });
  g.save();
  g.clip(polygon(back));
  for (let i = 0; i < 7; i++) pen(g, [at(-22, -3 - i * 2.6), at(-8, -1.4 - i * 2.7), at(6, -2.6 - i * 2.5), at(22, -1.6 - i * 2.8)], 0.9, { color: '#7c4e33', alpha: 0.35, taper: 0, seed: i });
  g.restore();
  flat(g, polygon([at(NUT_HALF, 0), at(NUT_HALF, BOARD_W), at(-NUT_HALF, BOARD_W), at(-NUT_HALF, 0)]), WOOD.board, { rim: 0.4, w: 3 * e.k, ink: 2 });
  flat(g, polygon([at(NUT_HALF - 0.8, BOARD_W), at(NUT_HALF - 0.8, BOARD_W + 1.1), at(-NUT_HALF + 0.8, BOARD_W + 1.1), at(-NUT_HALF + 0.8, BOARD_W)]), '#d8d0c4', { rim: 0.2, w: 2, ink: 1.1 });
  for (let s = 0; s < 6; s++) {
    const [x, y] = at(stringV(s, 620), BOARD_W + 3.2);
    g.beginPath();
    g.arc(x, y, Math.max(2, lerp(1.35, 0.7, s / 5) * e.k), 0, Math.PI * 2);
    g.fillStyle = '#efe6d6';
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = s === 0 && damped > 0.5 ? '#1e6aa8' : INK;
    g.stroke();
  }
}

/** The strumming hand with its pick, big: from the fingers furthest away to the thumb. */
export function paintPickHand(g: CanvasRenderingContext2D, e: Eye, h: Hand, elbow: P3, pick: () => void): void {
  const a: Arm = { shoulder: elbow, elbow, wrist: h.frame.o, hand: h };
  for (const f of [3, 2, 1]) paintFinger(g, e, h, f, true, 2);
  paintPalm(g, e, a, 2.2);
  paintFinger(g, e, h, 0, true, 2.2);
  pick();
  paintThumb(g, e, h, 2.2);
}
