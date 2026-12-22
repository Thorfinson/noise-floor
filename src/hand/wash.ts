/**
 * Ink and watercolour for bodies: arms, hands and cloth painted as rows of balls. A limb is a chain of balls in
 * space; seen from anywhere its outline is the outline of them all together, so that a bent elbow, a finger
 * that points at the eye and a sleeve all come out right without a drawing made for each. Over that lie the
 * few clear steps of colour a wash leaves when it dries, a pen line heavier on the side away from the light,
 * and the grain of the paper.
 *
 * Nothing in here knows about guitars.
 */
import { clamp, hash, lerp, noise } from '../ui/scene';

export type P3 = [number, number, number];
export type P2 = [number, number];
/** A ball in the picture: where it is and how big. */
export interface Ball {
  x: number;
  y: number;
  r: number;
}

export const RAD = Math.PI / 180;
export const INK = '#33262b';
/** What the pictures need of the app's palette. */
export const PAL = { paper: '#f4eee6', line: '#cdbfae', text: '#26262e', muted: '#5f5a66', faint: '#8d8791', now: '#1e6aa8' };

/* ------------------------------------------------------------------ points in space, in millimetres */
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: P3): P3 => mul(a, 1 / (len(a) || 1));
export const mid = (a: P3, b: P3, t = 0.5): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** v turned about the axis k (length 1) by an angle in radians. */
export function turn(v: P3, k: P3, a: number): P3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c));
}
/** The angle between two directions, in degrees. */
export const between = (a: P3, b: P3): number => Math.acos(clamp(dot(unit(a), unit(b)), -1, 1)) / RAD;

/* ------------------------------------------------------------------ paper */
export const rgba = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
export const blend = (a: string, b: string, t: number): string =>
  '#' + [1, 3, 5].map((k) => Math.round(lerp(parseInt(a.slice(k, k + 2), 16), parseInt(b.slice(k, k + 2), 16), t)).toString(16).padStart(2, '0')).join('');

export function sheet(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

let tile: HTMLCanvasElement | null = null;
/** Pigment that settled in the hollows of the paper: a tile without a seam, worked out once. */
function settled(): HTMLCanvasElement {
  if (tile) return tile;
  const n = 320;
  const c = sheet(n, n);
  const g = c.getContext('2d')!;
  const d = g.createImageData(n, n);
  const layer = (cells: number, seed: number) => (x: number, y: number): number => {
    const u = (x / n) * cells;
    const v = (y / n) * cells;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const s = (t: number): number => t * t * (3 - 2 * t);
    const at = (p: number, q: number): number => hash((q % cells) * cells + (p % cells), seed);
    return lerp(lerp(at(i, j), at(i + 1, j), s(u - i)), lerp(at(i, j + 1), at(i + 1, j + 1), s(u - i)), s(v - j));
  };
  const ls = [layer(5, 1), layer(15, 2), layer(80, 3), layer(160, 4)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 0.42 * ls[0](x, y) + 0.28 * ls[1](x, y) + 0.18 * ls[2](x, y) + 0.12 * ls[3](x, y);
      const k = clamp((v - 0.5) * 2.6 + 0.5);
      const i = (y * n + x) * 4;
      d.data[i] = 104;
      d.data[i + 1] = 70;
      d.data[i + 2] = 66;
      d.data[i + 3] = Math.round(64 * k * k);
    }
  }
  g.putImageData(d, 0, 0);
  tile = c;
  return c;
}

/** Lays the settling of the pigment over what has been painted, and only there. */
export function settle(g: CanvasRenderingContext2D, w: number, h: number, a = 0.8): void {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = a;
  g.fillStyle = g.createPattern(settled(), 'repeat')!;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** A second sheet the size of the first, clean, with the same units: for things that must be finished before they are laid down. */
const sheets = new Map<string, HTMLCanvasElement>();
export function layer(g: CanvasRenderingContext2D, name: string, only?: Patch): CanvasRenderingContext2D {
  const { width, height } = g.canvas;
  let c = sheets.get(name);
  if (!c || c.width !== width || c.height !== height) {
    c = sheet(width, height);
    sheets.set(name, c);
  }
  const s = c.getContext('2d')!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalAlpha = 1;
  s.globalCompositeOperation = 'source-over';
  if (only) s.clearRect(only.x, only.y, only.w, only.h);
  else s.clearRect(0, 0, width, height);
  s.setTransform(g.getTransform());
  return s;
}
export function lay(g: CanvasRenderingContext2D, s: CanvasRenderingContext2D, alpha = 1, only?: Patch): void {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  if (only) g.drawImage(s.canvas, only.x, only.y, only.w, only.h, only.x, only.y, only.w, only.h);
  else g.drawImage(s.canvas, 0, 0);
  g.restore();
}
/** A piece of the sheet in the canvas's own pixels. A finger is a hundredth of the picture: wiping and laying down only its piece is what makes twenty limbs cheap enough for every frame. */
export interface Patch {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The piece that some balls and their ink take up; null when they are outside the picture. */
function patch(g: CanvasRenderingContext2D, balls: Ball[], room: number): Patch | null {
  const m = g.getTransform();
  const xs = balls.flatMap((b) => [b.x - b.r - room, b.x + b.r + room].map((x) => m.a * x + m.e));
  const ys = balls.flatMap((b) => [b.y - b.r - room, b.y + b.r + room].map((y) => m.d * y + m.f));
  const x = Math.max(0, Math.floor(Math.min(...xs)));
  const y = Math.max(0, Math.floor(Math.min(...ys)));
  const w = Math.min(g.canvas.width, Math.ceil(Math.max(...xs))) - x;
  const h = Math.min(g.canvas.height, Math.ceil(Math.max(...ys))) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/* ------------------------------------------------------------------ lines */
/** A smooth path through points. */
export function curve(p: Path2D, pts: P2[], start = true, closed = false): Path2D {
  const n = pts.length;
  const at = (i: number): P2 => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
  if (start) p.moveTo(...pts[0]);
  else p.lineTo(...pts[0]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (closed) p.closePath();
  return p;
}

/** Points along a smooth curve, close together. */
export function dense(pts: P2[], per = 8): P2[] {
  const o: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const q = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      o.push([q(0), q(1)]);
    }
  }
  o.push(pts[pts.length - 1]);
  return o;
}

const wander = noise(17);
/** A pen line: it swells and thins, runs out at both ends, and is never quite straight. */
export function pen(g: CanvasRenderingContext2D, points: P2[], w: number, { seed = 1, color = INK, alpha = 1, taper = 0.25 } = {}): void {
  const pts = dense(points, 7);
  const n = pts.length;
  const L: P2[] = [];
  const R: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    const u = i / (n - 1);
    const end = taper ? Math.min(1, u / taper, (1 - u) / taper) : 1;
    const h = (w / 2) * (0.85 + 0.3 * wander(i * 0.31 + seed * 7.7)) * (0.18 + 0.82 * Math.sqrt(Math.max(0, end)));
    const off = wander(i * 0.13 + seed * 3.1) * w * 0.2;
    L.push([pts[i][0] + nx * (off + h), pts[i][1] + ny * (off + h)]);
    R.push([pts[i][0] + nx * (off - h), pts[i][1] + ny * (off - h)]);
  }
  g.fillStyle = rgba(color, alpha);
  g.beginPath();
  g.moveTo(...L[0]);
  for (const q of L) g.lineTo(...q);
  for (const q of R.reverse()) g.lineTo(...q);
  g.closePath();
  g.fill();
}

/* ------------------------------------------------------------------ rows of balls */
/** The outline of a row of balls as a path: each ball, and the hull between it and the next. The row may be shrunk (k), grown and moved. */
export function tube(p: Path2D, balls: Ball[], grow: number | ((i: number) => number) = 0, k = 1, dx = 0, dy = 0): Path2D {
  const at = (i: number): Ball => {
    const b = balls[i];
    return { x: b.x + dx * b.r, y: b.y + dy * b.r, r: Math.max(0.1, b.r * k + (typeof grow === 'function' ? grow(i) : grow)) };
  };
  for (let i = 0; i < balls.length; i++) {
    const a = at(i);
    p.moveTo(a.x + a.r, a.y);
    p.arc(a.x, a.y, a.r, 0, Math.PI * 2);
    if (i + 1 === balls.length) break;
    const b = at(i + 1);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= Math.abs(a.r - b.r) + 0.01) continue;
    const an = Math.atan2(b.y - a.y, b.x - a.x);
    const be = Math.acos(clamp((a.r - b.r) / d, -1, 1));
    const q = ([[a, an + be], [b, an + be], [b, an - be], [a, an - be]] as [Ball, number][]).map(([c, t]): P2 => [c.x + Math.cos(t) * c.r, c.y + Math.sin(t) * c.r]);
    let area = 0;
    for (let j = 0; j < 4; j++) area += q[j][0] * q[(j + 1) % 4][1] - q[(j + 1) % 4][0] * q[j][1];
    if (area < 0) q.reverse(); // all pieces turn the same way, so that overlapping ones do not cut holes into each other
    p.moveTo(...q[0]);
    for (const c of q.slice(1)) p.lineTo(...c);
    p.closePath();
  }
  return p;
}

/** Colours of a thing from its shadow to its light, four of them. */
export type Tones = [string, string, string, string];
export const SKIN: Tones = ['#cb967e', '#e2b59b', '#f0cfb8', '#f9e4d3'];
/** The four tones of a cloth from its own colour. */
export const cloth = (c: string): Tones => [blend(c, '#2b2436', 0.42), blend(c, '#3c3346', 0.18), c, blend(c, '#fff6ea', 0.3)];

export interface Paint {
  tones: Tones;
  /** width of the pen line in pixels, 0 for none */
  ink?: number;
  inkColor?: string;
  /** a place where the part grows out of another one: there its line runs out, and with melt its colour as well */
  root?: { x: number; y: number; r: number; melt?: boolean };
  /** warm spots: joints and fingertips */
  blush?: { x: number; y: number; r: number; a: number }[];
  seed?: number;
  alpha?: number;
  /** cloth: the light falls across the whole piece, without the bright ridge of something round and firm */
  soft?: boolean;
  /** only what lies inside this is painted */
  within?: Path2D;
}
/** The light comes from the upper left of the picture, as in all the app's pictures. */
const LIGHT: P2 = [-0.62, -0.62];

/** Takes away what is painted round a place: all of it near the middle, less and less towards the rim. */
function fadeRound(g: CanvasRenderingContext2D, { x, y, r }: { x: number; y: number; r: number }, from: number, to: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const gr = g.createRadialGradient(x, y, r * from, x, y, r * to);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r * to, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Paints rows of balls as one body: pen line, the steps of a dried wash, warmth at the joints. */
export function limb(g: CanvasRenderingContext2D, rows: Ball[][], how: Paint): void {
  const piece = patch(g, rows.flat(), 6 + 3 * (how.ink ?? 1.6));
  if (!piece) return;
  const s = layer(g, 'limb', piece);
  const { tones, ink = 1.6, seed = 1 } = how;
  const path = (grow: number | ((i: number) => number) = 0, k = 1, m = 0): Path2D => {
    const p = new Path2D();
    for (const r of rows) tube(p, r, grow, k, LIGHT[0] * m, LIGHT[1] * m);
    return p;
  };
  s.save();
  if (how.within) s.clip(how.within);
  if (ink) {
    s.fillStyle = how.inkColor ?? INK;
    s.fill(path((i) => ink * (0.62 + 0.16 * wander(i * 0.5 + seed))));
    // heavier on the side away from the light
    s.save();
    s.translate(ink * 0.32, ink * 0.42);
    s.fill(path(ink * 0.45));
    s.restore();
  }
  if (how.root) fadeRound(s, how.root, 0.5, 1);
  const body = path();
  s.save();
  s.fillStyle = tones[0];
  s.fill(body);
  s.clip(body);
  const edge = (a: number, off: number) => (i: number): number => a * wander(i * 0.42 + seed * 5.3 + off);
  const big = Math.max(...rows.flat().map((b) => b.r));
  if (how.soft) {
    s.fillStyle = blend(tones[0], tones[1], 0.45);
    s.fill(body);
    s.fillStyle = tones[1];
    s.fill(path(edge(big * 0.12, 0), 0.96, 0.16));
    s.fillStyle = blend(tones[1], tones[2], 0.75);
    s.fill(path(edge(big * 0.16, 40), 0.84, 0.34));
    s.globalAlpha = 0.3;
    s.fillStyle = tones[3];
    s.fill(path(edge(big * 0.2, 80), 0.66, 0.6));
    s.globalAlpha = 1;
  } else {
  s.fillStyle = tones[1];
  s.fill(path(edge(big * 0.07, 0), 0.9, 0.2));
  s.fillStyle = tones[2];
  s.fill(path(edge(big * 0.09, 40), 0.68, 0.36));
  s.globalAlpha = 0.75;
  s.fillStyle = tones[3];
  s.fill(path(edge(big * 0.1, 80), 0.34, 0.5));
  s.globalAlpha = 1;
  }
  for (const b of how.blush ?? []) {
    const gr = s.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    gr.addColorStop(0, `rgba(206,88,74,${b.a})`);
    gr.addColorStop(1, 'rgba(206,88,74,0)');
    s.fillStyle = gr;
    s.fillRect(b.x - b.r, b.y - b.r, 2 * b.r, 2 * b.r);
  }
  s.restore();
  s.restore();
  if (how.root?.melt) fadeRound(s, how.root, 0.4, 0.8);
  lay(g, s, how.alpha ?? 1, piece);
}

/** A flat shape with a wash in it: colour thinner here and thicker there, darker where it dried at the rim. */
export function flat(g: CanvasRenderingContext2D, p: Path2D, color: string, { rim = 0.25, ink = 0, alpha = 1, w = 8 } = {}): void {
  g.save();
  g.fillStyle = rgba(color, alpha);
  g.fill(p);
  if (rim) {
    g.save();
    g.clip(p);
    for (const [q, a] of [[1, 0.35], [0.5, 0.5], [0.2, 0.7]]) {
      g.strokeStyle = rgba(blend(color, '#3a2630', 0.55), rim * a);
      g.lineWidth = w * q;
      g.stroke(p);
    }
    g.restore();
  }
  if (ink) {
    g.strokeStyle = INK;
    g.lineWidth = ink;
    g.lineJoin = 'round';
    g.stroke(p);
  }
  g.restore();
}

/** The edge of a picture that runs out into the paper: everything beyond the line from a to b is taken away, unevenly. */
export function runOut(g: CanvasRenderingContext2D, from: P2, to: P2, w: number, h: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const gr = g.createLinearGradient(...from, ...to);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(0.5, 'rgba(0,0,0,.42)');
  gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gr;
  g.fillRect(-w, -h, 3 * w, 3 * h);
  g.restore();
}

/** The outline round a cloud of points: what a cup, a cuff or a ring looks like from outside. */
export function around(pts: P2[]): P2[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]): P2[] => {
    const o: P2[] = [];
    for (const q of list) {
      while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop();
      o.push(q);
    }
    o.pop();
    return o;
  };
  return [...half(p), ...half(p.reverse())];
}
export const polygon = (pts: P2[]): Path2D => {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
  p.closePath();
  return p;
};
