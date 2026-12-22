/**
 * How the falling notes look: watercolour bars on a sheet of paper over a keyboard, with a strip of wine-red felt
 * between the two where the bars arrive. Draws a scene (ui/fall.ts); knows no rules.
 *
 * What stays the same from frame to frame is painted once and kept: the sheet, each size of bar, the keyboard as
 * long as no key changes. A frame of a take then lays pictures over each other and writes the numbers.
 */
import type { Hand } from '../music/falling';
import { whiteKey } from '../music/falling';
import { isBlackKey, noteName } from '../music/theory';
import { keyPlace, type FallGeo, type FallScene, type SceneBar } from './fall';

type RGB = [number, number, number];
interface Coat {
  fill: RGB;
  edge: RGB;
  stripe?: RGB;
  /** signs in this hand's colour: rings, arrows, threads */
  ink: string;
  /** the number on it */
  text: string;
}
const INK = '#26262e';
const PAPER = '#fffaf0';
const GOOD = '#2e8b6a';
/** The hands: the right one a full wash of ochre, the left one blue, outlined and striped. On black keys darker. */
const COAT: Record<Hand, { white: Coat; black: Coat }> = {
  right: { white: { fill: [243, 190, 92], edge: [176, 112, 22], ink: '#84560c', text: '#2a1f0c' }, black: { fill: [158, 101, 24], edge: [92, 54, 6], ink: '#84560c', text: '#fff8ea' } },
  left: { white: { fill: [214, 228, 240], edge: [35, 82, 126], stripe: [128, 168, 204], ink: '#23527e', text: '#132c44' }, black: { fill: [52, 98, 142], edge: [18, 50, 82], stripe: [104, 146, 184], ink: '#23527e', text: '#ffffff' } },
};
const coat = (hand: Hand, midi: number): Coat => COAT[hand][isBlackKey(midi) ? 'black' : 'white'];
const rgba = (c: RGB, a = 1): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const SANS = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
const TAU = Math.PI * 2;
const ease = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

type Ctx = CanvasRenderingContext2D;
function sheet(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d')!];
}
/** Chance that comes out the same every time: a bar looks the same whenever it is painted. */
const chance = (seed: number) => (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** How pigment settles in a wash: cloudy, with specks. A small sister of the one in ui/scene.ts. */
let tile: HTMLCanvasElement | null = null;
function pigment(): HTMLCanvasElement {
  if (tile) return tile;
  const N = 256;
  const [c, x] = sheet(N, N);
  const img = x.createImageData(N, N);
  const r = chance(9);
  const layer = (n: number): ((u: number, v: number) => number) => {
    const g = Array.from({ length: n * n }, r);
    return (u, v) => {
      const fx = u * n;
      const fy = v * n;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const sx = ease(fx - i);
      const sy = ease(fy - j);
      const at = (a: number, b: number): number => g[(b % n) * n + (a % n)];
      const p = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
      const q = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
      return p + (q - p) * sy;
    };
  };
  const [a, b, d, e] = [layer(3), layer(7), layer(17), layer(43)];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const v = j / N;
      const cloud = 0.36 * a(u, v) + 0.3 * b(u, v) + 0.2 * d(u, v) + 0.14 * e(u, v);
      const thick = 255 - Math.max(0, Math.min(255, 228 + (cloud - 0.5) * 96 + (r() - 0.5) * 10 - (r() > 0.997 ? 30 : 0)));
      const k = (j * N + i) * 4;
      // warm, as thin colour on this paper is: never grey
      img.data[k] = 255 - thick * 0.42;
      img.data[k + 1] = 255 - thick * 0.78;
      img.data[k + 2] = 255 - thick * 1.2;
      img.data[k + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  return (tile = c);
}

function box(c: Ctx, x: number, y: number, w: number, h: number, top: number, bottom: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, [top, top, bottom, bottom]);
}

function stripes(c: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.strokeStyle = colour;
  c.lineWidth = 3;
  c.beginPath();
  for (let k = -h; k < w; k += 11) {
    c.moveTo(x + k, y + h);
    c.lineTo(x + k + h, y);
  }
  c.stroke();
  c.restore();
}

/** The bars, painted once for each size and kept. */
const skins = new Map<string, HTMLCanvasElement>();
function skin(hand: Hand, black: boolean, w: number, h: number, dpr: number, struck: boolean): HTMLCanvasElement {
  const key = `${hand}${black}|${w.toFixed(1)}|${h}|${dpr}|${struck}`;
  const kept = skins.get(key);
  if (kept) return kept;
  if (skins.size > 260) skins.clear();
  const H = COAT[hand][black ? 'black' : 'white'];
  const [c, x] = sheet(Math.ceil(w * dpr), h * dpr);
  x.scale(dpr, dpr);
  const rt = Math.min(5, w / 4, h / 3);
  const rb = Math.min(9, w / 3, h / 2);
  const r = chance(Math.round(w * 7) * 31 + h * 17 + (black ? 5 : 10));
  x.save();
  box(x, 0, 0, w, h, rt, rb);
  x.clip();
  // thin toward the end of the note, full where it begins: the colour ran down before it dried
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgba(H.fill, struck ? 0.96 : 0.66));
  g.addColorStop(Math.min(0.75, 34 / h), rgba(H.fill, struck ? 1 : 0.86));
  g.addColorStop(1, rgba(H.fill, 1));
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // where more water stood, a lighter bloom; where it gathered, a darker one
  for (let i = 0; i < Math.max(2, Math.round((w * h) / 1500)); i++) {
    const bx = r() * w;
    const by = r() * h;
    const br = 14 + r() * Math.max(18, w * 0.8);
    const light = i % 2 === 0;
    const b = x.createRadialGradient(bx, by, 0, bx, by, br);
    b.addColorStop(0, light ? `rgba(255,248,232,${H.stripe || black ? 0.1 : 0.26})` : rgba(H.edge, 0.09));
    b.addColorStop(0.75, light ? 'rgba(255,248,232,0.08)' : rgba(H.edge, 0.05));
    b.addColorStop(1, 'rgba(255,248,232,0)');
    x.fillStyle = b;
    x.fillRect(0, 0, w, h);
  }
  if (H.stripe) stripes(x, 0, 0, w, h, rgba(H.stripe, 0.7));
  x.globalCompositeOperation = 'multiply';
  x.globalAlpha = 0.6;
  const p = x.createPattern(pigment(), 'repeat')!;
  p.setTransform(new DOMMatrix().translate((w * 37 + h * 13) % 200, (h * 29) % 200).scale(0.6));
  x.fillStyle = p;
  x.fillRect(0, 0, w, h);
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  // the wet edge, where the colour gathered as it dried
  x.shadowColor = rgba(H.edge, 0.75);
  x.shadowBlur = 6 * dpr;
  x.strokeStyle = rgba(H.edge, H.stripe ? 0.95 : 0.55);
  x.lineWidth = H.stripe ? 4.6 : 2.2;
  box(x, 0, 0, w, h, rt, rb);
  x.stroke();
  x.restore();
  skins.set(key, c);
  return c;
}

function text(c: Ctx, s: string, x: number, y: number, size: number, colour: string, weight = 700, align: CanvasTextAlign = 'center'): void {
  c.font = `${weight} ${size}px ${SANS}`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillStyle = colour;
  c.fillText(s, x, y);
}
/** Capital letters and digits of the typeface are 0.7 of its size high. */
const mid = (y: number, size: number): number => y + size * 0.35;

function tick(c: Ctx, x: number, y: number, r: number, colour: string, width: number): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - r * 0.46, y + r * 0.04);
  c.lineTo(x - r * 0.1, y + r * 0.38);
  c.lineTo(x + r * 0.5, y - r * 0.36);
  c.stroke();
  c.lineCap = 'butt';
}

/** The sheet the notes fall over: paper, the ways of the black keys a little darker, a line at every C and F. */
function ground(c: Ctx, g: FallGeo, from: number): void {
  const x1 = g.x0 + g.whites * g.key;
  const sky = c.createLinearGradient(0, 0, 0, g.line);
  sky.addColorStop(0, 'rgba(250,246,248,0.72)');
  sky.addColorStop(0.55, 'rgba(254,251,244,0.86)');
  sky.addColorStop(1, 'rgba(255,250,238,0.95)');
  c.fillStyle = sky;
  c.fillRect(g.x0, 0, x1 - g.x0, g.line);
  c.save();
  c.beginPath();
  c.rect(g.x0, 0, x1 - g.x0, g.line);
  c.clip();
  for (let k = Math.floor(from) - 1; k <= Math.ceil(from + g.whites); k++) {
    const m = whiteKey(k);
    const left = keyPlace(g, from, m).mid - g.key / 2;
    if (isBlackKey(m + 1)) {
      const b = keyPlace(g, from, m + 1);
      c.fillStyle = 'rgba(112,84,70,0.055)';
      c.fillRect(b.mid - b.w / 2, 0, b.w, g.line);
    }
    const pc = ((m % 12) + 12) % 12;
    if (pc === 0 || pc === 5) {
      c.strokeStyle = pc === 0 ? 'rgba(95,90,102,0.42)' : 'rgba(95,90,102,0.2)';
      c.lineWidth = pc === 0 ? 1.5 : 1;
      c.beginPath();
      c.moveTo(left, 0);
      c.lineTo(left, g.line);
      c.stroke();
    }
  }
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = 0.3;
  const wash = c.createPattern(pigment(), 'repeat')!;
  wash.setTransform(new DOMMatrix().scale(2.6));
  c.fillStyle = wash;
  c.fillRect(g.x0, 0, x1 - g.x0, g.line);
  c.restore();
  c.strokeStyle = 'rgba(205,191,174,0.7)';
  c.lineWidth = 1;
  c.strokeRect(g.x0 + 0.5, -2, x1 - g.x0 - 1, g.line + 2);
}

function lines(c: Ctx, g: FallGeo, s: FallScene, y: (u: number) => number): void {
  const x1 = g.x0 + g.whites * g.key;
  for (const l of s.lines) {
    const at = y(l.u);
    if (at < -4 || at > g.line + 1) continue;
    c.strokeStyle = l.kind === 'phrase' ? 'rgba(60,54,66,0.62)' : l.kind === 'bar' ? 'rgba(95,90,102,0.5)' : 'rgba(95,90,102,0.16)';
    c.lineWidth = l.kind === 'phrase' ? 2.5 : l.kind === 'bar' ? 1.6 : 1;
    c.beginPath();
    c.moveTo(g.x0, at);
    c.lineTo(x1, at);
    c.stroke();
    // where the phrases of a piece begin, by the number they have in the band above
    if (l.label && at > 16 && at < g.line - 7) text(c, l.label, g.small ? x1 - 5 : x1 + 8, at + (g.small ? -5 : 5), g.small ? 13 : 15, '#6f6975', 600, g.small ? 'right' : 'left');
  }
  // the count comes down with the bars: each number touches the keys on its click
  for (const k of s.counts) {
    const at = y(k.u);
    if (at < -4 || at > g.line + 1) continue;
    const near = 1 - Math.min(1, Math.abs(g.line - at) / (0.12 * g.line));
    const size = Math.min(60, g.perBeat * 0.82);
    c.globalAlpha = 0.34 + 0.6 * ease(near);
    text(c, k.text, (g.x0 + x1) / 2, at - 6, size, '#4a4550');
    c.globalAlpha = 1;
  }
}

function bar(c: Ctx, g: FallGeo, s: FallScene, b: SceneBar, y: (u: number) => number, dpr: number): void {
  const p = keyPlace(g, s.from, b.midi);
  const x = p.mid - p.w / 2;
  const y1 = y(b.at);
  const y0 = y(b.at + b.len) + b.trim;
  if (y1 < 0 || y0 > g.line || x + p.w < g.x0 || x > g.x0 + g.whites * g.key) return;
  const H = coat(b.hand, b.midi);
  const black = isBlackKey(b.midi);
  const h = Math.max(4, Math.round(y1 - y0));
  c.globalAlpha = b.alpha;
  c.drawImage(skin(b.hand, black, p.w, h, dpr, b.struck), x, y0, p.w, h);
  // the finger, big, at the lower end; it waits above the line while a long note sinks.
  // a bar too short for the number gets a smaller number, never a number that sticks out
  const fs = Math.min(black ? g.numberBlack : g.number, (h - 2) / 0.74);
  const low = Math.min(y1, g.line);
  let cy = low - Math.min(fs * 0.86, h / 2);
  if (cy - fs * 0.42 < y0) cy = y0 + Math.min(fs * 0.62, h / 2);
  if (s.fingers && b.fg && fs >= 10) {
    if (b.moves && !b.struck) {
      // on a low bar the ring stands out over its edges a little: the number in it has to stay as large as the others
      const rad = Math.min(fs * 0.74, p.w / 2 - 1.5, h / 2 + 3);
      const size = Math.min(fs, rad * 1.5);
      c.fillStyle = PAPER;
      c.beginPath();
      c.arc(p.mid, cy, rad, 0, TAU);
      c.fill();
      c.strokeStyle = H.ink;
      c.lineWidth = 2;
      c.stroke();
      text(c, String(b.fg), p.mid, mid(cy, size), size, INK);
    } else text(c, String(b.fg), p.mid, mid(cy, fs), fs, H.text, 600);
  }
  // which hand: its letter once in a phrase, where it begins
  if (b.letter && !b.struck) {
    const rad = Math.min(g.small ? 9 : 11, p.w / 2 - 1);
    const ly = h > fs * 1.7 + rad * 2.2 ? y0 + rad + 4 : y0 - rad - 3;
    c.fillStyle = H.ink;
    c.beginPath();
    c.arc(p.mid, ly, rad, 0, TAU);
    c.fill();
    text(c, b.letter, p.mid, mid(ly, rad * 1.3), rad * 1.3, '#fff');
  }
  c.globalAlpha = 1;
}

/**
 * Something belongs here, but not said which key. The one whose turn it is has a dashed frame over all the keys;
 * the others are a pale stripe where they stand between bars, and one small mark each where nearly all are left
 * out: a wall of stripes would say less than nothing.
 */
function hole(c: Ctx, g: FallGeo, h: FallScene['gaps'][number], y: (u: number) => number): void {
  const y1 = Math.min(y(h.at), g.line) - 1;
  const y0 = y(h.at + h.len) + 4;
  if (y1 < 0 || y0 > g.line - 4) return;
  const x0 = g.x0 + 8;
  const w = g.whites * g.key - 16;
  const cx = x0 + w / 2;
  if (!h.now && !h.band) {
    c.fillStyle = 'rgba(95,86,96,0.42)';
    c.beginPath();
    c.arc(cx, y1 - 5, 4, 0, TAU);
    c.fill();
    return;
  }
  const high = h.band ? y1 - y0 : Math.min(y1 - y0, 38);
  box(c, x0, y1 - high, w, high, 8, 8);
  c.fillStyle = h.now ? 'rgba(255,253,247,0.9)' : 'rgba(222,208,190,0.42)';
  c.fill();
  if (h.now) {
    c.setLineDash([7, 6]);
    c.strokeStyle = '#4a4550';
    c.lineWidth = 2.2;
    c.stroke();
    c.setLineDash([]);
  }
  const size = h.now ? Math.min(24, high * 0.7) : Math.min(17, high * 0.6);
  text(c, '?', cx, mid(y1 - high / 2, size), size, h.now ? INK : '#8b7f72', 600);
}

/** The hand has to jump: a dotted arrow from the last key to the next, with the number of keys. */
function leap(c: Ctx, g: FallGeo, s: FallScene, j: FallScene['leaps'][number], y: (u: number) => number): void {
  const at = y(j.at);
  if (at < 14 || at > g.line + 2) return;
  const a = keyPlace(g, s.from, j.from).mid;
  const to = keyPlace(g, s.from, j.midi);
  const b = j.up ? to.mid - to.w / 2 - 4 : to.mid + to.w / 2 + 4;
  const ty = at - Math.min(g.number * 0.8, 20);
  const ink = COAT[j.hand].white.ink;
  c.strokeStyle = c.fillStyle = ink;
  c.globalAlpha = 0.85;
  c.lineWidth = 2;
  c.setLineDash([2, 5]);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(a, at - 3);
  c.quadraticCurveTo(a, ty, a + (b - a) * 0.35, ty);
  c.lineTo(b - (j.up ? 7 : -7), ty);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(b, ty);
  c.lineTo(b - (j.up ? 9 : -9), ty - 5.5);
  c.lineTo(b - (j.up ? 9 : -9), ty + 5.5);
  c.closePath();
  c.fill();
  c.lineCap = 'butt';
  const size = g.small ? 14 : 16;
  const tx = (a + (b - a) * 0.3 + b) / 2;
  c.font = `700 ${size}px ${SANS}`;
  const tw = c.measureText(j.text).width;
  if (Math.abs(b - a) > tw + 14) {
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(253,249,241,0.9)';
    box(c, tx - tw / 2 - 5, ty - size - 7, tw + 10, size + 5, 6, 6);
    c.fill();
    text(c, j.text, tx, ty - 7, size, ink);
  }
  c.globalAlpha = 1;
}

/** The next notes lie outside the stretch of keys on show: a tab at the edge says where. */
function flag(c: Ctx, g: FallGeo, f: FallScene['flags'][number], y: (u: number) => number): void {
  const at = Math.max(20, y(f.at) - 16);
  if (at > g.line) return;
  const x1 = g.x0 + g.whites * g.key;
  c.fillStyle = COAT[f.hand].white.ink;
  if (f.left) box(c, g.x0 - 8, at - 12, 54, 24, 7, 7);
  else box(c, x1 - 46, at - 12, 54, 24, 7, 7);
  c.fill();
  const tip = f.left ? g.x0 + 6 : x1 - 6;
  const d = f.left ? 5 : -5;
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(tip, at);
  c.lineTo(tip + d * 1.4, at - 5);
  c.lineTo(tip + d * 1.4, at + 5);
  c.fill();
  text(c, f.name, f.left ? g.x0 + 28 : x1 - 28, mid(at, 14), 14, '#fff');
}

/** The keyboard: white keys with a lip, black ones shaded, the names, what is lit, and the strip of felt over them. */
function keyboard(c: Ctx, g: FallGeo, s: FallScene, names: Map<number, string>): void {
  const top = g.kb;
  const H = g.kbH;
  const x1 = g.x0 + g.whites * g.key;
  c.save();
  c.beginPath();
  c.rect(g.x0 - 1, g.line, x1 - g.x0 + 2, H + 40);
  c.clip();
  c.fillStyle = '#b9ab99';
  c.fillRect(g.x0, top, x1 - g.x0, H);
  const whites: number[] = [];
  const blacks: number[] = [];
  for (let k = Math.floor(s.from) - 1; k <= Math.ceil(s.from + g.whites); k++) {
    const m = whiteKey(k);
    whites.push(m);
    if (isBlackKey(m + 1)) blacks.push(m + 1);
  }
  const bh = H * 0.63;
  const at = (m: number): { x: number; w: number; mid: number } => {
    const p = keyPlace(g, s.from, m);
    return { x: p.mid - p.w / 2, w: p.w, mid: p.mid };
  };
  for (const m of whites) {
    const r = at(m);
    const k = s.keys.get(m);
    const lip = k?.down ? 2 : 6;
    const y = top + (k?.down ? 2 : 0);
    const round = Math.min(7, r.w * 0.14);
    box(c, r.x, y - 4, r.w, H + 3, 0, round);
    c.fillStyle = '#d3c5b1';
    c.fill();
    box(c, r.x, y - 4, r.w, H + 4 - lip, 0, round);
    const shade = c.createLinearGradient(0, top, 0, top + H);
    shade.addColorStop(0, k?.down ? '#e2d8c8' : '#f1e9db');
    shade.addColorStop(0.22, k?.down ? '#f3ecdf' : '#fffdf8');
    shade.addColorStop(1, '#fffdf8');
    c.fillStyle = shade;
    c.fill();
    if (k?.tint) {
      const T = COAT[k.hand].white;
      const a = k.down ? 0.85 : k.tint * 0.74;
      const t = c.createLinearGradient(0, top, 0, top + H);
      t.addColorStop(0, rgba(T.fill, a));
      t.addColorStop(1, rgba(T.fill, a * (k.down ? 0.8 : 0.55)));
      c.fillStyle = t;
      c.fill();
      if (T.stripe) stripes(c, r.x, y, r.w, H - lip, rgba(T.stripe, a * 0.6));
    }
  }
  // rings on top of the colour, so that neighbours do not cover them
  for (const m of whites) {
    const k = s.keys.get(m);
    if (!k || (!k.ring && !k.next)) continue;
    const r = at(m);
    c.strokeStyle = COAT[k.hand].white.ink;
    c.lineWidth = k.ring ? 3.5 : 2;
    c.setLineDash(k.ring ? [] : [6, 5]);
    c.globalAlpha = k.ring ? 1 : 0.8;
    box(c, r.x + 2, top + 2, r.w - 4, H - 9, 2, Math.min(6, r.w * 0.13));
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
  }
  for (const m of blacks) {
    const r = at(m);
    const k = s.keys.get(m);
    c.fillStyle = 'rgba(38,30,30,0.2)';
    box(c, r.x + 1, top - 4, r.w + (k?.down ? 1 : 3), bh + (k?.down ? 4 : 7), 0, 5);
    c.fill();
    const round = Math.min(5, r.w * 0.16);
    box(c, r.x, top - 4, r.w, bh + 4, 0, round);
    c.fillStyle = '#26262e';
    c.fill();
    const pad = Math.max(2, r.w * 0.1);
    const shade = c.createLinearGradient(0, top, 0, top + bh);
    shade.addColorStop(0, '#34333d');
    shade.addColorStop(0.8, '#45434f');
    shade.addColorStop(1, '#5a5764');
    box(c, r.x + pad, top - 4, r.w - 2 * pad, bh + 4 - (k?.down ? 4 : 9), 0, 3);
    c.fillStyle = shade;
    c.fill();
    if (k?.tint) {
      box(c, r.x, top - 4, r.w, bh + 4, 0, round);
      c.fillStyle = rgba(k.hand === 'right' ? [206, 142, 44] : [70, 122, 170], k.down ? 0.95 : k.tint * 0.85);
      c.fill();
      if (k.hand === 'left') stripes(c, r.x, top, r.w, bh, rgba(COAT.left.black.stripe!, 0.5));
    }
    if (k && (k.ring || k.next)) {
      c.strokeStyle = k.ring ? (k.hand === 'right' ? '#ffe6b0' : '#cfe3f5') : k.hand === 'right' ? '#f0c56e' : '#a9c8e4';
      c.lineWidth = k.ring ? 3 : 2;
      c.setLineDash(k.ring ? [] : [5, 4]);
      box(c, r.x + 2.5, top + 1, r.w - 5, bh - 4, 2, 3);
      c.stroke();
      c.setLineDash([]);
    }
  }
  // names: on the keys and nowhere else; the keys of the piece dark, the others pale. The one asked for is larger
  for (const m of whites) {
    const k = s.keys.get(m);
    const used = names.has(m);
    const isC = ((m % 12) + 12) % 12 === 0;
    const on = !!k && (k.ring || k.down || k.tint > 0.5);
    if (!s.names && !isC && !on) continue;
    const r = at(m);
    const size = on ? Math.min(g.name * 1.18, g.key * 0.56) : g.name;
    const ink = used || on ? INK : '#a69c90';
    const low = top + H - (k?.down ? 13 : 16);
    text(c, names.get(m) ?? noteName(m).replace(/\d+$/, ''), r.mid - (isC && g.key > 30 ? size * 0.2 : 0), low, size, ink, used || on ? 700 : 500);
    if (isC && g.key > 30) text(c, String(Math.floor(m / 12) - 1), r.mid + size * 0.42, low + 2, size * 0.62, ink, 600);
  }
  for (const m of blacks) {
    const k = s.keys.get(m);
    const on = !!k && (k.ring || k.down || k.next || k.tint > 0);
    if (!names.has(m) && !on) continue;
    const r = at(m);
    const size = Math.min(on ? 20 : 17, r.w * (on ? 0.62 : 0.52));
    text(c, names.get(m) ?? noteName(m).replace(/\d+$/, ''), r.mid, top + bh - 15, size, '#fffaf0', 700);
  }
  for (const k of s.marks) {
    const r = at(k.midi);
    const black = isBlackKey(k.midi);
    const rad = Math.min(H * 0.1, black ? r.w * 0.44 : g.key * 0.36);
    // over the name of the key, not on it
    const y = black ? top + bh * 0.42 : top + H * 0.5;
    c.globalAlpha = k.good ? 1 : 0.85;
    c.fillStyle = k.good ? GOOD : PAPER;
    c.beginPath();
    c.arc(r.mid, y, rad, 0, TAU);
    c.fill();
    if (k.good) tick(c, r.mid, y, rad, '#fff', Math.max(2.4, rad * 0.2));
    else {
      // heard, but another key: a quiet sign in ink
      c.strokeStyle = '#6f6975';
      c.lineWidth = 2;
      c.stroke();
      const q = rad * 0.34;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(r.mid - q, y - q);
      c.lineTo(r.mid + q, y + q);
      c.moveTo(r.mid + q, y - q);
      c.lineTo(r.mid - q, y + q);
      c.stroke();
      c.lineCap = 'butt';
    }
    c.globalAlpha = 1;
  }
  // from the wrong key to the right one
  if (s.point) {
    const a = at(s.point.from);
    const b = at(s.point.to);
    const y = top + bh + (H - bh) * 0.22;
    const d = Math.sign(b.mid - a.mid);
    const xa = a.mid + d * Math.min(18, g.key * 0.4);
    const xb = b.mid - d * Math.min(6, g.key * 0.1);
    if (d && (xb - xa) * d > 6) {
      for (const [width, colour] of [[7, PAPER], [3, INK]] as const) {
        c.strokeStyle = colour;
        c.lineWidth = width;
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(xa, y);
        c.lineTo(xb, y);
        c.moveTo(xb - d * 7, y - 6);
        c.lineTo(xb, y);
        c.lineTo(xb - d * 7, y + 6);
        c.stroke();
      }
      c.lineCap = 'butt';
    }
  }
  // the strip of felt between the keys and the fallboard: the line the bars come down to
  const felt = c.createLinearGradient(0, g.line, 0, top + 9);
  felt.addColorStop(0, '#6f3a40');
  felt.addColorStop(0.55, '#5c2f36');
  felt.addColorStop(0.62, 'rgba(38,24,26,0.34)');
  felt.addColorStop(1, 'rgba(38,24,26,0)');
  c.fillStyle = felt;
  c.fillRect(g.x0 - 1, g.line, x1 - g.x0 + 2, top + 9 - g.line);
  c.restore();
}

/** The sheet and the keyboard of a picture as they were last painted, with what they were painted for. */
interface Kept {
  ground?: { key: string; c: HTMLCanvasElement };
  keys?: { key: string; c: HTMLCanvasElement };
}
const kept = new WeakMap<HTMLCanvasElement, Kept>();
function layer(k: Kept, which: keyof Kept, key: string, w: number, h: number, dpr: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const was = k[which];
  if (was?.key === key) return was.c;
  const [c, x] = sheet(w * dpr, h * dpr);
  x.scale(dpr, dpr);
  paint(x);
  k[which] = { key, c };
  return c;
}

/** One frame. */
export function paintFall(c: Ctx, g: FallGeo, s: FallScene, names: Map<number, string>, dpr: number): void {
  const k = kept.get(c.canvas) ?? {};
  kept.set(c.canvas, k);
  const size = `${g.w}x${g.h}|${dpr}|${s.from}`;
  const y = (u: number): number => g.line - (u - s.at) * g.perUnit;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, g.w, g.h);
  c.drawImage(layer(k, 'ground', size, g.w, g.line, dpr, (x) => ground(x, g, s.from)), 0, 0, g.w, g.line);
  const x1 = g.x0 + g.whites * g.key;
  c.save();
  // everything that falls ends at the line; in the margins stand the chords and the numbers of the phrases
  c.beginPath();
  c.rect(0, 0, g.w, g.line);
  c.clip();
  lines(c, g, s, y);
  c.save();
  c.beginPath();
  c.rect(g.x0, 0, x1 - g.x0, g.line);
  c.clip();
  // from the next bars down to their keys: the eye follows them from the picture to the hand
  for (const t of s.guides) {
    const from = y(t.at);
    if (from > g.line - 3) continue;
    const m = keyPlace(g, s.from, t.midi).mid;
    c.strokeStyle = COAT[t.hand].white.ink;
    c.globalAlpha = t.strength;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(m, Math.max(0, from));
    c.lineTo(m, g.line);
    c.stroke();
    c.globalAlpha = 1;
  }
  for (const h of s.gaps) hole(c, g, h, y);
  for (const b of s.bars) if (!isBlackKey(b.midi)) bar(c, g, s, b, y, dpr);
  for (const b of s.bars) if (isBlackKey(b.midi)) bar(c, g, s, b, y, dpr);
  for (const j of s.leaps) leap(c, g, s, j, y);
  for (const f of s.flags) flag(c, g, f, y);
  c.restore();
  // the name of a chord stands at the line as long as it lasts
  if (g.gut)
    s.chords.forEach((n, i) => {
      const next = s.chords[i + 1];
      const at = Math.min(y(n.at) - 7, g.line - 8);
      if (at < 12 || (next && y(next.at) - 7 > g.line - 8 - 22 && n.at <= s.at && y(next.at) - 7 >= at)) return;
      if (next && next.at > s.at && at - (y(next.at) - 7) < 20) return;
      text(c, n.name, g.x0 - 9, at, Math.min(g.small ? 17 : 24, (g.gut - 10) / Math.max(1.3, n.name.length * 0.62)), n.at <= s.at + 1e-6 ? INK : '#857e8b', 700, 'right');
    });
  c.restore();
  // the notes come out of the white of the paper
  c.globalCompositeOperation = 'destination-out';
  const fade = c.createLinearGradient(0, 0, 0, 34);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, g.w, 34);
  c.globalCompositeOperation = 'source-over';
  const state = `${size}|${s.names}|${[...s.keys].map(([m, v]) => `${m}${v.hand[0]}${v.tint}${+v.ring}${+v.next}${+v.down}`).join()}|${s.marks.map((v) => `${v.midi}${+v.good}`).join()}|${s.point ? `${s.point.from}>${s.point.to}` : ''}`;
  c.drawImage(layer(k, 'keys', state, g.w, g.h - g.line, dpr, (x) => {
    x.translate(0, -g.line);
    keyboard(x, g, s, names);
  }), 0, g.line, g.w, g.h - g.line);
}
