/**
 * A phrase on the page: the keyboard from above with one hand or both, and on the paper beside the hand the fingers
 * of the whole phrase as one line to read from left to right, the one that plays marked. The line is what the player
 * takes along to the keys; the hand shows what it means.
 *
 * Which finger plays is said three times, so that nobody has to look for it: its key is dark, its number stands large
 * on its nail, and the line shows where in the phrase it is. The next one is there already, smaller and on a pale key.
 */
import { isBlackKey, whiteStep } from '../../music/theory';
import { drawKeys } from './keys';
import { camera } from './paint';
import type { handsNow } from './ready';
import type { Beat } from './score';
import type { Phrase } from './phrase';
import { clamp, KEY, keyX, midiAtStep, type Vec } from './skeleton';
import { actor, COLOR, disc, drawNames, INK, MUTED, NAME, nail, sideOf, sizesAt, soft, spot, text } from './view';

type G = CanvasRenderingContext2D;
type HandsAt = ReturnType<typeof handsNow>;
export interface PlayScene {
  /** one phrase of movement for each hand that plays */
  hands: Phrase[];
  names: Map<number, string>;
  /** the steps, for the line of fingers; none: no line */
  beats: Beat[];
  /** before this moment the keys under the fingers are lit, not only the next one: the hand is being placed */
  ready: number;
  /** a thumb that passes under the hand shows through as a broken line */
  xray?: boolean;
  /** what the picture has to have room for, in millimetres; found from the hands where it is left out */
  room?: { x0: number; x1: number };
}

// ───────────────────────── the line of fingers

interface Cell {
  /** what stands in the row of each hand: a finger, or a chord by its name */
  right?: { big: string; small: string; chord: boolean };
  left?: { big: string; small: string; chord: boolean };
  bar: boolean;
  t: number;
  end: number;
}
const cellsOf = (sc: PlayScene): Cell[] => sc.beats.map((b): Cell => {
  const one = (notes: Beat['right']): Cell['right'] => (!notes.length ? undefined : notes.length > 1 ? { big: '', small: notes.map((n) => n.fg).join(' '), chord: true } : { big: String(notes[0].fg), small: sc.names.get(notes[0].key) ?? '', chord: false });
  const right = one(b.right);
  if (right?.chord) right.big = b.right.length ? (sc.names.get(-b.step - 1) ?? '') : '';
  return { right, left: one(b.left), bar: b.bar, t: b.t, end: b.t + b.dur };
});

export interface Line {
  rows: Cell[][];
  /** the size of a figure, the width of a cell, the height of a row */
  size: number;
  cell: number;
  row: number;
  two: boolean;
}
/** Sets the line into this much room, bar by bar; null where it does not fit in a size that can be read. */
function setLine(cells: Cell[], w: number, h: number): Line | null {
  if (cells.length < 2) return null;
  const wide = cells.some((c) => c.right?.chord);
  // both rows in one cell only where both hands ever strike together; else each cell has its own hand
  const both = cells.some((c) => c.left && c.right);
  for (const size of [22, 20, 18, 16, 14.5, 13]) {
    const cell = size * (wide ? 2.35 : 1.62), row = size * (both ? 4.6 : 2.6), most = Math.floor(w / cell), fits = Math.floor(h / row);
    if (most < 4 || fits < 1) continue;
    const rows: Cell[][] = [[]];
    let i = 0;
    while (i < cells.length) {
      let j = i + 1;
      while (j < cells.length && !cells[j].bar) j++;
      const bar = cells.slice(i, j);
      i = j;
      if (rows[rows.length - 1].length + bar.length > most && rows[rows.length - 1].length) rows.push([]);
      for (const c of bar) {
        if (rows[rows.length - 1].length >= most) rows.push([]);
        rows[rows.length - 1].push(c);
      }
    }
    if (rows.length <= fits) return { rows, size, cell, row, two: both };
  }
  return null;
}
function drawLine(g: G, l: Line, x: number, y: number, t: number, alpha = 1): void {
  const { size, cell, row } = l, r = size * 0.72;
  g.save();
  g.globalAlpha = alpha;
  const mark = (c: Cell, q: NonNullable<Cell['right']>, side: 'left' | 'right', cx: number, cy: number): void => {
    const now = t >= c.t - 0.05 && t < c.end - 0.05, done = t >= c.end - 0.05;
    if (now) {
      g.beginPath();
      if (q.chord) g.roundRect(cx - cell * 0.44, cy - r, cell * 0.88, r * 2, r * 0.8);
      else g.arc(cx, cy, r, 0, 7);
      g.fillStyle = COLOR[side];
      g.fill();
    }
    const tight = q.chord ? Math.min(1, (cell * 0.8) / (q.big.length * size * 0.56 || 1)) : 1;
    text(g, q.big, cx, cy + size * 0.04, size * tight, now ? '#fffaf2' : done ? NAME[side] : INK, 700);
    text(g, q.small, cx, cy + size * 1.14, q.chord ? size * 0.6 : size * 0.64, now ? NAME[side] : MUTED, now ? 700 : 500);
  };
  l.rows.forEach((cells, k) => {
    const y0 = y + k * row;
    cells.forEach((c, i) => {
      const cx = x + (i + 0.5) * cell;
      if (c.bar && i > 0) {
        g.beginPath();
        g.moveTo(cx - cell / 2, y0 + size * 0.1);
        g.lineTo(cx - cell / 2, y0 + row - size * 0.75);
        g.strokeStyle = 'rgba(38,38,46,.28)';
        g.lineWidth = 1;
        g.stroke();
      }
      const top = y0 + size * 0.8;
      if (c.right) mark(c, c.right, 'right', cx, top);
      if (c.left) mark(c, c.left, 'left', cx, l.two ? top + size * 2.35 : top);
    });
  });
  g.restore();
}

// ───────────────────────── the picture

interface Room {
  scale: number;
  mid: number;
  front: number;
  seen: number;
  cx: number;
  line: { l: Line; x: number; y: number } | null;
}
/** how far the hands reach over the whole phrase: to both sides, and into the keys with a finger that has a number */
function extent(sc: PlayScene): { x0: number; x1: number; deep: number } {
  let x0 = Infinity, x1 = -Infinity, deep = 0;
  for (const h of sc.hands) {
    const sx = h.left ? -1 : 1;
    for (const s of h.strokes) {
      const P = h.pose(h.at(s.on)), knuckles = [1, 4].map((f) => P.bones[2 + f * 3].o[0]);
      for (const x of [...h.at(s.on).tips.map((q) => q.x), knuckles[0] - 12, knuckles[1] + 14]) {
        x0 = Math.min(x0, x * sx);
        x1 = Math.max(x1, x * sx);
      }
      for (const n of s.notes) deep = Math.max(deep, nail(P, n.fg - 1)[1]);
    }
  }
  return { x0: sc.room?.x0 ?? x0, x1: sc.room?.x1 ?? x1, deep };
}
const rooms = new WeakMap<PlayScene, Map<string, Room>>();
/** Settled once for each size of the picture: nothing about it may move while the phrase is played. */
function roomFor(sc: PlayScene, w: number, h: number): Room {
  let all = rooms.get(sc);
  if (!all) rooms.set(sc, (all = new Map()));
  const known = all.get(`${w}x${h}`);
  if (known) return known;
  const e = extent(sc), wide = w > h * 1.75, flat = Math.sin((102 * Math.PI) / 180), cells = cellsOf(sc), span = e.x1 - e.x0 + KEY.W * (wide ? 1.6 : 1.4);
  // upright: the line has the foot of the picture for itself
  const foot = wide ? null : setLine(cells, w - 20, h * 0.3), low = foot ? foot.rows.length * foot.row + 6 : 0, high = h - low, below = wide ? 88 : 92;
  let seen = 100, scale = 1;
  for (let i = 0; i < 5; i++) {
    scale = Math.min((high - 4) / ((seen + below) * flat), w / span, 3);
    const z = sizesAt(scale), need = e.deep + 5 + (discAt(scale) + z.big * 1.45) / scale;
    if (need <= seen) break;
    seen = Math.min(KEY.len - 1, need);
  }
  const cx = (e.x0 + e.x1) / 2, half = (span / 2) * scale;
  let mid = w / 2, line: Room['line'] = foot ? { l: foot, x: (w - Math.max(...foot.rows.map((q) => q.length)) * foot.cell) / 2, y: h - low + 2 } : null;
  const front = Math.max(0, high - (seen + below) * flat * scale) * 0.12 + seen * flat * scale;
  if (wide) {
    // the paper in front of the keys is free beside the hand: there the line stands, and the hand makes room for it
    const under = h - front - 14;
    for (const share of [0.5, 0.42, 0.36, 0.3, 0]) {
      const m = Math.max(half + 6, w * share), x = m + half + 22, l = setLine(cells, w - x - 16, under);
      if (!l || (share && (l.size < 20 || l.rows.length > 2))) continue;
      const used = Math.max(...l.rows.map((q) => q.length)) * l.cell;
      mid = m;
      line = { l, x: x + Math.max(0, Math.min(60, (w - x - 16 - used) / 2)), y: front + 14 + Math.max(0, (under - l.rows.length * l.row) / 2) };
      break;
    }
  }
  const room: Room = { scale, mid, front, seen, cx, line };
  all.set(`${w}x${h}`, room);
  return room;
}
/** a finger's disc: as large as can be read, but two fingers on neighbouring keys keep theirs apart */
const discAt = (scale: number): number => Math.min(Math.max(12.5, 8.6 * scale), KEY.W * scale * 0.56);

export function drawPlay(g: G, w: number, h: number, sc: PlayScene, t: number, dpr: number, hands: HandsAt): void {
  const q = roomFor(sc, w, h), { scale, mid, front, seen, cx } = q, flat = Math.sin((102 * Math.PI) / 180), top = front - seen * flat * scale;
  const cam = camera(0, 102, scale, [cx, 0, 0], [mid, front]);
  const now = sc.hands.map((mv) => ({ mv, m: mv.at(t) })).map(({ mv, m }) => ({ mv, m, P: mv.pose(m), side: sideOf(mv.left) }));
  // what is down, what comes next, and for each key whose it is
  const whose = new Map<number, 'left' | 'right'>(), lit = new Set<number>(), press = new Map<number, number>();
  const busy = now.map(({ mv, m }): { down: Set<number>; next: Set<number> } => {
    const on = mv.strokes.filter((s) => t >= s.on - 0.08 && t < s.off), next = mv.strokes.find((s) => s.on - 0.08 > t), first = t < sc.ready ? mv.places[0].notes : [];
    // of several fingers only those that are over their key by now have a disc: the others are still on their way
    const soon = next && next.on - t < 2.2 ? next.fresh ?? next.notes : [];
    for (const n of [...first, ...soon]) { whose.set(n.key, sideOf(mv.left)); lit.add(n.key); }
    for (const s of on) for (const n of s.notes) { whose.set(n.key, sideOf(mv.left)); lit.add(n.key); }
    return { down: new Set(on.flatMap((s) => s.notes.map((n) => n.fg - 1))), next: new Set([...first, ...soon].filter((n, _, all) => all.length < 2 || Math.abs(m.tips[n.fg - 1].x - keyX(n.key) * mv.sx) < KEY.W * 0.62).map((n) => n.fg - 1)) };
  });
  for (const { m, side } of now) for (const [k, d] of m.down) { press.set(k, Math.max(press.get(k) ?? 0, d)); if (d > 0.02) whose.set(k, side); }
  const side = (m: number): 'left' | 'right' => whose.get(m) ?? 'right';
  const step = (x: number): number => whiteStep(60) + Math.round((cx + (x - mid) / scale) / KEY.W), s0 = step(0) - 1, s1 = step(w) + 1, run = w > h * 1.75 ? Math.min(0.1, 70 / w) : 0.065;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  let boxes: { midi: number; box: Vec[] }[] = [];
  const y0 = Math.max(0, top);
  soft(g, { x: 0, y: y0, w, h: h - y0 }, dpr, [run, run, 0, 0], (s) => (boxes = drawKeys(s, cam, { from: midiAtStep(s0), to: midiAtStep(s1), press: (m) => press.get(m) ?? 0, tint: (m) => (lit.has(m) || (press.get(m) ?? 0) > 0.02 ? COLOR[side(m)] : null) })));
  const keys = [...new Set(sc.hands.flatMap((x) => x.strokes.flatMap((s) => s.notes.map((n) => n.key))))];
  drawNames(g, cam, { x0: w * run, x1: w * (1 - run), from: s0, to: s1, seen, keys, label: sc.names, on: (m) => lit.has(m) || (press.get(m) ?? 0) > 0.3, side });
  // the arms run out of the picture; where the line of fingers has the foot of it, they end softly above it
  const end = q.line && w <= h * 1.75 ? q.line.y - 4 : h;
  if (hands) {
    g.save();
    g.globalAlpha = hands.alpha;
    const black = boxes.filter((b) => isBlackKey(b.midi)).map((b) => b.box);
    const paint = (s: G): void => now.forEach(({ P, side: c }, i) => hands.painter.draw(s, { x: 0, y: 0, w, h: end }, cam, [actor(hands, P, c)], { boxes: black, see: 0.92, shade: 0.42, xray: sc.xray, keyEdge: front, dpr, seed: 3 + i }));
    if (end < h) soft(g, { x: 0, y: 0, w, h: end }, dpr, [0, 0, 0.1, 0], paint);
    else paint(g);
    g.restore();
  }
  const R = discAt(scale);
  now.forEach(({ mv, m, P }, i) => {
    const at = (f: number): [number, number] => spot(cam, mv.left, nail(P, f)), color = COLOR[sideOf(mv.left)];
    const quiet = [0, 1, 2, 3, 4].filter((f) => !busy[i].down.has(f) && !busy[i].next.has(f));
    if (hands) for (const f of quiet) {
      const [x, y] = at(f);
      g.globalAlpha = hands.alpha;
      text(g, String(f + 1), x, y, clamp(8 * scale, 10, 19), 'rgba(38,38,46,.55)', 600, 'center', 2.4);
      g.globalAlpha = 1;
    }
    const lift = (f: number): number => (hands ? 0 : Math.max(0, m.tips[f].on == null ? m.tips[f].z : 0) * scale * 0.7);
    for (const f of busy[i].next) if (!busy[i].down.has(f)) disc(g, ...at(f), t < sc.ready ? R : R * 0.84, f, color, lift(f));
    for (const f of busy[i].down) disc(g, ...at(f), R, f, color, lift(f));
  });
  if (q.line) drawLine(g, q.line.l, q.line.x, q.line.y, t);
  g.restore();
}
