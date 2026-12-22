/**
 * Puts a moment of a movement onto the page: the keyboard seen from above with the hand coming in from below, as the
 * player sees it; the look from the side, for what the hand itself hides; and the person on the bench.
 *
 * Rings and numbers lie on top of everything and are drawn without a hand just the same, at the same places: the
 * hand is painted under them as soon as it can be, and nothing moves when it comes.
 */
import { L } from '../../core/i18n';
import { isBlackKey, noteName, whiteStep } from '../../music/theory';
import { drawKeys } from './keys';
import type { Moment, Movement, Played } from './motion';
import { camera, rgb, type Actor, type Camera } from './paint';
import type { handsNow } from './ready';
import { beside, clamp, ease, HAND, KEY, keyX, lerp, midiAtStep, pose, topAt, V, type Grip, type Pose, type Vec } from './skeleton';
import { sit, type Seat, type Sitting } from './skin';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
type G = CanvasRenderingContext2D;
type HandsAt = ReturnType<typeof handsNow>;

export const INK = '#26262e', MUTED = '#5f5a66', CREAM = '#fffaf2', LINE = '#cdbfae';
export const FONT = '"IBM Plex Sans","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif';
/** the two hands: earth and blue, and the name of a key they play in a darker shade of the same */
export const COLOR = { right: '#b85c30', left: '#1e6aa8' };
export const NAME = { right: '#5b2a12', left: '#123e63' };
export const sideOf = (left: boolean): 'left' | 'right' => (left ? 'left' : 'right');

// ───────────────────────── small things

export function text(g: G, s: string, x: number, y: number, size: number, color: string, weight = 700, align: CanvasTextAlign = 'center', halo = 0): void {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  if (halo) {
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(252,247,240,.92)';
    g.lineWidth = halo;
    g.strokeText(s, x, y);
  }
  g.fillStyle = color;
  g.fillText(s, x, y);
}
const hash = (n: number, s = 0): number => {
  let t = (Math.imul(n | 0, 374761393) + Math.imul(s | 0, 668265263)) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, s: number): number => {
  const i = Math.floor(x);
  return lerp(hash(i, s), hash(i + 1, s), ease(x - i)) * 2 - 1;
};

const patches = new Map<string, HTMLCanvasElement>();
/** a pale wash on the paper behind a picture: uneven rim, a darker edge where it dried, grain; worked out once for each size */
function patch(g: G, r: Rect, color: string, seed: number): void {
  const w = Math.max(2, Math.round(r.w / 4)), h = Math.max(2, Math.round(r.h / 4)), id = [w, h, color, seed].join();
  let c = patches.get(id);
  if (!c) {
    const C = rgb(color).map((v) => v * 255);
    const n2 = (x: number, y: number, q: number): number => {
      const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), at = (a: number, b: number): number => hash(a + b * 57, q);
      return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
    };
    const f = (x: number, y: number, q: number): number => n2(x, y, q) * 0.55 + n2(x * 2.1, y * 2.1, q + 1) * 0.3 + n2(x * 4.3, y * 4.3, q + 2) * 0.15;
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const p = c.getContext('2d')!, im = p.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = Math.abs(x / w - 0.5) * 2, v = Math.abs(y / h - 0.5) * 2, d = Math.pow(u ** 3.4 + v ** 3.4, 1 / 3.4);
        const k = 0.86 - d + (f(x / 23, y / 23, seed) - 0.5) * 0.42, rim = ease(k / 0.04) * (1 - ease((k - 0.04) / 0.07));
        const al = ease(k / 0.06) * (0.13 + 0.22 * ease((f(x / 40 + 9, y / 40, seed + 5) - 0.3) / 0.45)) + rim * 0.1;
        im.data.set([C[0], C[1], C[2], al * 255], (y * w + x) * 4);
      }
    p.putImageData(im, 0, 0);
    if (patches.size > 24) patches.clear();
    patches.set(id, c);
  }
  g.save();
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, r.x, r.y, r.w, r.h);
  g.restore();
}

let sheet: HTMLCanvasElement | null = null;
/** Paints on a sheet of its own whose edges run out softly (left, right, bottom, top: a share of the picture each), then lays it onto the page. */
export function soft(g: G, r: Rect, dpr: number, edge: [number, number, number, number], paint: (g: G) => void): void {
  const c = (sheet ??= document.createElement('canvas')), w = Math.ceil(r.w * dpr), h = Math.ceil(r.h * dpr);
  if (c.width < w || c.height < h) {
    c.width = Math.max(w, c.width);
    c.height = Math.max(h, c.height);
  }
  const s = c.getContext('2d')!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = 'source-over';
  s.globalAlpha = 1;
  s.clearRect(0, 0, c.width, c.height);
  s.setTransform(dpr, 0, 0, dpr, -r.x * dpr, -r.y * dpr);
  paint(s);
  s.globalCompositeOperation = 'destination-out';
  const [l, rt, b, t] = edge, x1 = r.x + r.w, y1 = r.y + r.h;
  for (const [on, ax, ay, bx, by, x, y, ww, hh] of [
    [l, r.x, 0, r.x + r.w * l, 0, r.x - 2, r.y - 2, r.w * l + 2, r.h + 4], [rt, x1, 0, x1 - r.w * rt, 0, x1 - r.w * rt, r.y - 2, r.w * rt + 2, r.h + 4],
    [b, 0, y1, 0, y1 - r.h * b, r.x - 2, y1 - r.h * b, r.w + 4, r.h * b + 2], [t, 0, r.y, 0, r.y + r.h * t, r.x - 2, r.y - 2, r.w + 4, r.h * t + 2],
  ]) {
    if (!on) continue;
    const q = s.createLinearGradient(ax, ay, bx, by);
    q.addColorStop(0, '#000');
    q.addColorStop(0.15, 'rgba(0,0,0,.92)');
    q.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = q;
    s.fillRect(x, y, ww, hh);
  }
  s.globalCompositeOperation = 'source-over';
  g.drawImage(c, 0, 0, w, h, r.x, r.y, w / dpr, h / dpr);
}
/** clears the paper for a second picture, with a soft edge towards the first */
export function makeRoom(g: G, r: Rect, alpha: number, from: 'left' | 'top'): void {
  const m = from === 'left' ? r.w * 0.14 : r.h * 0.12;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const q = from === 'left' ? g.createLinearGradient(r.x - m, 0, r.x + m, 0) : g.createLinearGradient(0, r.y - m, 0, r.y + m);
  q.addColorStop(0, 'rgba(0,0,0,0)');
  q.addColorStop(1, `rgba(0,0,0,${alpha})`);
  g.fillStyle = q;
  if (from === 'left') g.fillRect(r.x - m, r.y - 2, r.w + m + 4, r.h + 4);
  else g.fillRect(r.x - 2, r.y - m, r.w + 4, r.h + m + 4);
  g.restore();
}

// ───────────────────────── the hand in a picture

/** a place on a fingertip: so far along the last bone, so far out of its back; in the world of a right hand */
const onTip = (P: Pose, f: number, along: number, lift: number): Vec => {
  const b = P.bones[4 + f * 3];
  return V.add(b.o, V.add(V.mul(b.y, HAND.len[f][2] * along), V.mul(b.z, lift)));
};
/** where the number of a finger stands: on its nail */
export const nail = (P: Pose, f: number): Vec => onTip(P, f, f === 0 ? 0.62 : 0.56, f === 0 ? 7 : 6.5);
export const spot = (cam: Camera, left: boolean, p: Vec): [number, number] => cam.xy(left ? [-p[0], p[1], p[2]] : p);
export const actor = (hands: NonNullable<HandsAt>, P: Pose, cloth: Actor['cloth']): Actor => ({ mesh: hands.hand, bones: P.bones, mirror: P.left, cloth, bend: P.fingers.flatMap((j) => [j.knuckle, j.middle, j.end]) });

/** The number of a finger: a cream disc with a ring in the colour of the hand; lift: how high it hovers, shown by its shadow. */
export function disc(g: G, x: number, y: number, r: number, f: number, color: string, lift = 0): void {
  g.beginPath();
  g.arc(x + lift * 0.35, y + lift * 0.6 + 1, r, 0, 7);
  g.fillStyle = 'rgba(50,38,56,.24)';
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = CREAM;
  g.fill();
  g.lineWidth = Math.max(2, r * 0.17);
  g.strokeStyle = color;
  g.stroke();
  text(g, String(f + 1), x, y + r * 0.05, r * 1.38, INK);
}

/** What a picture from above shows. */
export interface TopScene {
  mv: Movement;
  /** the keys between which it all happens, and how those that matter are called */
  label: Map<number, string>;
  /** what they are called until then: the same key is C♯ in one chord and D♭ in the next */
  before?: { until: number; label: Map<number, string> };
  /** the keys that are lit at a moment, down or not */
  lit: (t: number) => number[];
  /** the fingers (0..4) that have something to do at a moment */
  busy: (t: number) => number[];
  /** a change of place: at from the old keys are held, at to the new ones; show: how strongly the way is drawn */
  ways?: { from: number; to: number; stay: boolean[]; old: boolean[]; next: boolean[]; show: (t: number) => number; quiet: (t: number) => number };
  xray?: boolean;
  /** the moments at which the fingers lie on the keys it is about: the picture leaves room above the deepest of them */
  on?: number[];
}
/** where a side picture goes, or null; the picture from above leaves that place free of anything that matters */
export interface Plan {
  main: Rect;
  side: Rect | null;
  wide: boolean;
}
export function planOf(w: number, h: number, side: boolean): Plan {
  const wide = w > h * 1.75;
  const main = { x: 0, y: 0, w, h };
  if (!side) return { main, side: null, wide };
  return { main, wide, side: wide ? { x: w * 0.62, y: 0, w: w * 0.38, h } : { x: 0, y: h * 0.61, w, h: h * 0.39 } };
}

/** how much of a key the picture from above shows at least, in millimetres from its front edge */
const SEEN = 116;
/** the sizes in a picture of so many pixels a millimetre: the names of the keys, the discs of the fingers, "stays" */
export const sizesAt = (scale: number): { big: number; R: number; tag: number } => ({ big: clamp(10.5 * scale, 18, 26), R: Math.max(12.5, 8.6 * scale), tag: clamp(7.6 * scale, 13, 18) });
const deepest = new WeakMap<TopScene, number>();
/** how far into the keys the fingers go that have a number */
function reachOf(sc: TopScene): number {
  let d = deepest.get(sc);
  if (d === undefined) deepest.set(sc, (d = Math.max(0, ...(sc.on ?? []).flatMap((t) => { const P = sc.mv.pose(sc.mv.at(t)); return sc.busy(t).map((f) => nail(P, f)[1]); }))));
  return d;
}
/** The names of the keys at their far end: the ones that matter in bold, a black one that matters on a tag of its own. */
export function drawNames(g: G, cam: Camera, o: { x0: number; x1: number; from: number; to: number; seen: number; keys: number[]; label: Map<number, string>; on: (m: number) => boolean; side: (m: number) => 'left' | 'right' }): void {
  const { scale } = cam, { big } = sizesAt(scale), small = Math.min(16, Math.max(11, 7 * scale));
  const tags = o.keys.filter((m) => isBlackKey(m) && o.on(m)).map((m) => ({ m, x: cam.xy([keyX(m), 0, 0])[0], w: big * 1.46 }));
  for (let s = o.from; s <= o.to; s++) {
    const m = midiAtStep(s), on = o.on(m);
    let [x, y] = cam.xy([keyX(m) + beside(1, m, 60, 1).dx * 1.25, o.seen - (on ? big : small) / scale * 0.62 - 2.5, 0]);
    // a key that is played keeps its name where the keyboard already fades out
    const edge = on ? KEY.W * scale * 0.6 : 0;
    if (x < o.x0 - edge || x > o.x1 + edge) continue;
    // the tag of a black key beside it: a name that matters makes way, another one is left out
    const close = tags.filter((q) => Math.abs(q.x - x) < q.w / 2 + (on ? big : small) * 0.44);
    if (on) {
      if (close.length === 1) x = close[0].x + Math.sign(x - close[0].x) * (close[0].w / 2 + big * 0.44);
      // the pale rim: between two black keys a white one is narrower than its name
      text(g, o.label.get(m) ?? noteName(m).replace(/-?\d+$/, ''), x, y, big, NAME[o.side(m)], 700, 'center', 4);
    } else if (!close.length && small < KEY.W * scale * 0.55) text(g, noteName(m).replace(/-?\d+$/, ''), x, y, small, '#a59b92', 500);
  }
  for (const { m, x, w } of tags) {
    const y = cam.xy([keyX(m), o.seen - big / scale * 0.72 - 2.5, 0])[1];
    g.beginPath();
    g.roundRect(x - w / 2, y - big * 0.62, w, big * 1.24, big * 0.35);
    g.fillStyle = '#26262e';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = COLOR[o.side(m)];
    g.stroke();
    text(g, o.label.get(m) ?? noteName(m).replace(/-?\d+$/, ''), x, y + 1, big * 0.86, '#fff8ee');
  }
}
/** The keyboard from above, the hand coming in from below. */
export function drawTop(g: G, plan: Plan, sc: TopScene, t: number, dpr: number, hands: HandsAt): void {
  const r = plan.main, { mv } = sc, label = sc.before && t < sc.before.until ? sc.before.label : sc.label, left = mv.left, color = COLOR[sideOf(left)], now = mv.at(t), P = mv.pose(now);
  const keys = [...label.keys()], lo = Math.min(...keys), hi = Math.max(...keys);
  const el = 102, flat = Math.sin((el * Math.PI) / 180);
  // the player looks at fingertips and keys: of the arm only what the room allows, and of the keys not the last bit
  // under the lid. That makes everything else larger.
  const high = plan.side && !plan.wide ? r.h * 0.62 : r.h, below = plan.wide ? 66 : plan.side ? 60 : 84;
  const span = keyX(hi) - keyX(lo) + KEY.W * 3.4;
  // where fingers go deep between the black keys the picture shows more of the keys: a number never covers a name
  let seen = SEEN, scale = 1;
  for (let i = 0; i < 4; i++) {
    scale = Math.min((high - 4) / ((seen + below) * flat), (plan.wide && plan.side ? r.w * 0.62 : r.w) / span, 3);
    const z = sizesAt(scale), need = reachOf(sc) + 5 + (z.R + z.big * 1.45) / scale;
    if (need <= seen) break;
    seen = Math.min(KEY.len - 1, need);
  }
  const cx = (keyX(lo) + keyX(hi)) / 2, mid = r.x + r.w * (plan.wide && plan.side ? 0.33 : 0.5);
  const front = r.y + Math.max(0, high - (seen + below) * flat * scale) * 0.3 + seen * flat * scale, top = front - seen * flat * scale;
  const cam = camera(0, el, scale, [cx, 0, 0], [mid, front]);
  const step = (x: number): number => whiteStep(60) + Math.round((cx + (x - mid) / scale) / KEY.W);
  const s0 = step(r.x) - 1, s1 = step(r.x + r.w) + 1;
  const lit = new Set(sc.lit(t)), press = (m: number): number => now.down.get(m) ?? 0;
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  let boxes: { midi: number; box: Vec[] }[] = [];
  // the keyboard runs out into the paper on both sides
  const run = Math.min(0.1, 70 / r.w);
  const board = { ...r, y: Math.max(r.y, top), h: r.h - (Math.max(r.y, top) - r.y) };
  soft(g, board, dpr, [run, run, 0, 0], (s) => (boxes = drawKeys(s, cam, { from: midiAtStep(s0), to: midiAtStep(s1), press, tint: (m) => (lit.has(m) || press(m) > 0.02 ? color : null) })));
  const { big, R, tag } = sizesAt(scale);
  drawNames(g, cam, { x0: r.x + r.w * run, x1: r.x + r.w * (1 - run), from: s0, to: s1, seen, keys, label, on: (m) => lit.has(m) || press(m) > 0.3, side: () => sideOf(left) });
  if (hands) {
    g.save();
    g.globalAlpha = hands.alpha;
    hands.painter.draw(g, r, cam, [actor(hands, P, sideOf(left))], { boxes: boxes.filter((b) => isBlackKey(b.midi)).map((b) => b.box), see: 0.92, shade: 0.42, xray: sc.xray, keyEdge: front, dpr, seed: 3 });
    g.restore();
  }
  // rings, paths and numbers
  const at = (q: Pose, f: number): [number, number] => spot(cam, left, nail(q, f));
  const w = sc.ways, show = w ? w.show(t) : 0, busy = new Set(sc.busy(t));
  const rings: [number, number][] = [];
  if (w && show > 0) {
    const A = mv.pose(mv.at(w.from)), B = mv.pose(mv.at(w.to)), quiet = w.quiet(t);
    g.save();
    g.lineCap = 'round';
    for (let f = 0; f < 5; f++) {
      if (w.stay[f] || (!w.old[f] && !w.next[f])) continue;
      const a = at(A, f), b = at(B, f), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w.old[f] && w.next[f] && d > 1 && d < R * 2.12) {
        // only a black key further: the ring keeps clear of the finger's number until the finger is on its way
        const c = at(P, f), k = clamp(1 - Math.hypot(c[0] - a[0], c[1] - a[1]) / d) * Math.min(R * 2.12 - d, R * 0.6) / d;
        b[0] += (b[0] - a[0]) * k;
        b[1] += (b[1] - a[1]) * k;
      }
      if (w.next[f]) rings.push(b);
      g.globalAlpha = show * quiet;
      if (w.old[f]) {
        g.beginPath();
        g.arc(a[0], a[1], R * 0.86, 0, 7);
        g.fillStyle = 'rgba(255,250,242,.5)';
        g.fill();
        g.lineWidth = 2;
        g.setLineDash([]);
        g.strokeStyle = `${color}99`;
        g.stroke();
      }
      if (!w.next[f]) continue;
      const gap = R * (w.old[f] ? 0.95 : 0.3);
      if (d > gap + R + 3) {
        const u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
        g.beginPath();
        g.moveTo(a[0] + u[0] * gap, a[1] + u[1] * gap);
        g.lineTo(b[0] - u[0] * R, b[1] - u[1] * R);
        for (const [c, l, dash] of [['rgba(255,250,242,.9)', 5, []], [color, 2.6, [0.1, 6]]] as [string, number, number[]][]) {
          g.strokeStyle = c;
          g.lineWidth = l;
          g.setLineDash(dash);
          g.stroke();
        }
      }
      // the ring that waits for the finger; the finger's own number covers it when it has come
      g.globalAlpha = show;
      g.setLineDash([]);
      g.beginPath();
      g.arc(b[0], b[1], R, 0, 7);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = CREAM;
      g.stroke();
      text(g, String(f + 1), b[0], b[1] + 1, R * 1.38, '#fff');
    }
    g.restore();
  }
  for (let f = 0; f < 5; f++) if (!busy.has(f) && hands && !(w?.next[f] && show > 0.5)) {
    const [x, y] = at(P, f);
    if (show > 0.5 && rings.some((q) => Math.hypot(q[0] - x, q[1] - y) < R * 1.4)) continue;
    g.globalAlpha = hands.alpha;
    text(g, String(f + 1), x, y, clamp(8 * scale, 11, 20), 'rgba(38,38,46,.55)', 600, 'center', 2.4);
    g.globalAlpha = 1;
  }
  for (let f = 0; f < 5; f++) if (busy.has(f)) disc(g, ...at(P, f), R, f, color, hands ? 0 : Math.max(0, now.tips[f].on == null ? now.tips[f].z : 0) * scale * 0.7);
  if (w && show > 0) {
    // "stays", written on the key above the finger
    const size = tag;
    g.globalAlpha = show;
    for (let f = 0; f < 5; f++) if (w.stay[f] && now.tips[f].on != null) {
      // where the finger lies too deep for a word above it, the word stands below, on the finger
      const m = now.tips[f].on!, deep = Math.max(...[w.from, w.to].map((q) => nail(mv.pose(mv.at(q)), f)[1])), over = Math.max(88, deep + (R + size) / scale + 1), fits = over + (size * 0.82 + big * 1.45) / scale < seen;
      const [x, y] = fits ? cam.xy([keyX(m), over, isBlackKey(m) ? KEY.blackH : 0]) : [at(P, f)[0], at(P, f)[1] + R + size], s = L('stays', 'bleibt');
      g.font = `700 ${size}px ${FONT}`;
      const tw = g.measureText(s).width + size;
      g.beginPath();
      g.roundRect(x - tw / 2, y - size * 0.82, tw, size * 1.64, size * 0.82);
      g.fillStyle = color;
      g.fill();
      text(g, s, x, y + 1, size, '#fff');
    }
  }
  g.restore();
}

/** How a picture from the side is taken. */
export interface SideLook {
  az: number;
  el: number;
  /** millimetres of the world that have to fit in, across and up */
  wide: number;
  high: number;
  /** the point in the middle of the picture: how far into the keys, how high */
  cy: number;
  cz: number;
  /** white keys drawn before the first and after the last that matters, seen from the eye */
  before: number;
  after: number;
  keys: number[];
  noBlack?: boolean;
  /** go along with the hand */
  follow?: boolean;
  /** fingers (0..4) whose numbers may be written: of those, the one that plays and the next */
  numbers?: number[];
  /** and at this moment these too */
  more?: (t: number) => number[];
  names?: boolean;
  give?: boolean;
  /** the bones of the finger that plays */
  bones?: boolean;
  /** the grip whose wrist height is marked as a level */
  level?: Grip;
}

/** whether another finger lies between the eye and this one's tip */
function hidden(cam: Camera, P: Pose, f: number): boolean {
  const W = (p: Vec): Vec => (P.left ? [-p[0], p[1], p[2]] : p), me = W(onTip(P, f, 0.6, 5)), a = cam.xy(me), d = cam.depth(me);
  for (let q = 0; q < 5; q++)
    if (q !== f)
      for (let i = 0; i < 3; i++)
        for (let s = 0; s <= 1; s += 0.25) {
          const b = P.bones[2 + q * 3 + i], p = W(V.add(b.o, V.mul(b.y, HAND.len[q][i] * s))), c = cam.xy(p);
          if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 8.5 * cam.scale && cam.depth(p) > d + 6) return true;
        }
  return false;
}

/** The same moment from the side of the thumb, the keys cut away in front of the first one that matters. */
export function drawSide(g: G, room: Rect, mv: Movement, t: number, dpr: number, hands: HandsAt, v: SideLook, o: { label: Map<number, string>; lit?: (t: number) => number[]; wash?: string; alpha?: number }): void {
  const left = mv.left, color = COLOR[sideOf(left)], now: Moment = mv.at(t), P = mv.pose(now, v.give), sx = mv.sx;
  const lo = Math.min(...v.keys), hi = Math.max(...v.keys), near = left ? hi : lo, far = left ? lo : hi, out = left ? -1 : 1;
  const scale = Math.min(room.w / v.wide, room.h / v.high);
  // a low wide picture would show where the sleeve ends: there it stays narrower and fades earlier
  const wide = Math.min(room.w, 600 * scale), r: Rect = { ...room, x: room.x + (room.w - wide) / 2, w: wide };
  const xc = v.follow ? lerp(keyX(near) * sx, P.hand.o[0], 0.75) : ((keyX(lo) + keyX(hi)) / 2) * sx;
  const cam = camera(v.az * out, v.el, scale, [xc * sx, v.cy, v.cz], [r.x + r.w / 2, r.y + r.h / 2]);
  const a = whiteStep(near) - v.before * out, b = whiteStep(far) + v.after * out;
  const lit = new Set(o.lit?.(t) ?? []), press = (m: number): number => now.down.get(m) ?? 0;
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  if (o.wash) patch(g, { x: r.x + r.w * 0.02, y: r.y + r.h * 0.02, w: r.w * 0.96, h: r.h * 0.96 }, o.wash, 41);
  const from = midiAtStep(Math.floor(Math.min(a, b))), to = midiAtStep(Math.ceil(Math.max(a, b)));
  const fade = Math.min(0.14, 60 / r.w);
  soft(g, r, dpr, [fade, fade, 0, 0], (s) => {
    const boxes = drawKeys(s, cam, { from, to, press, noBlack: v.noBlack, tint: (m) => (lit.has(m) || press(m) > 0.02 ? color : null) });
    if (!hands) return;
    s.globalAlpha = hands.alpha;
    hands.painter.draw(s, r, cam, [actor(hands, P, sideOf(left))], { boxes: boxes.map((q) => q.box), shade: 0.22, dpr, seed: 5 });
    s.globalAlpha = 1;
  });
  if (v.names) for (const m of v.keys) {
    const [x, y] = cam.xy([keyX(m), 96, topAt(press(m), 96)]);
    text(g, o.label.get(m) ?? '', x, y, clamp(11 * scale, 17, 30), press(m) > 0.3 ? NAME[sideOf(left)] : MUTED);
  }
  if (v.level && hands) {
    // how far the wrist gives
    const at = (z: number): [number, number] => spot(cam, left, [P.hand.o[0], P.hand.o[1] - 4, z]), rest = at(v.level.hand.o[2] + 21), q = at(P.hand.o[2] + 21);
    g.strokeStyle = MUTED;
    g.lineWidth = 1.6;
    g.setLineDash([5, 5]);
    g.beginPath();
    g.moveTo(rest[0] - 62, rest[1]);
    g.lineTo(rest[0] + 62, rest[1]);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(q[0], q[1], 5, 0, 7);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = CREAM;
    g.stroke();
    text(g, L('wrist', 'Handgelenk'), rest[0], rest[1] - 17, 15, MUTED, 600);
  }
  if (v.bones) {
    // the bones of the finger that plays, from the knuckle to the tip
    const down = now.tips.findIndex((q) => q.p > 0.5), next = mv.notes.find((n) => n.on > t) ?? mv.notes[mv.notes.length - 1], f = down >= 0 ? down : next.fg - 1;
    const pts = [0, 1, 2].map((i) => P.bones[2 + f * 3 + i].o).concat([onTip(P, f, 0.72, 0)]).map((p) => spot(cam, left, p));
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [c, w] of [['rgba(252,247,240,.85)', 8], [INK, 3]] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.stroke();
    }
    pts.forEach((p, i) => {
      const weak = i === 2 && v.give && now.tips[f].p > 0.4;
      g.beginPath();
      g.arc(p[0], p[1], weak ? 9 : 5, 0, 7);
      g.fillStyle = CREAM;
      g.fill();
      g.strokeStyle = weak ? '#a63d22' : INK;
      g.lineWidth = weak ? 3.6 : 2.4;
      g.stroke();
    });
  }
  const soon = new Set([...mv.notes.filter((n) => t > n.on - 0.55 && t < n.off + 0.1).map((n) => n.fg - 1), ...(v.more?.(t) ?? [])]);
  const R = Math.max(12.5, 7.4 * scale);
  const discs = (v.numbers ?? []).filter((f) => soon.has(f) && !(hands && hidden(cam, P, f))).map((f) => ({ f, at: spot(cam, left, onTip(P, f, 0.55, 5)) }));
  // fingers beside each other lie one behind the other from here: their numbers make room for each other
  for (let i = 1; i < discs.length; i++) {
    const a = discs[i - 1].at, b = discs[i].at, dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, lack = R * 2.1 - d;
    if (lack <= 0) continue;
    for (const [q, k] of [[a, -1], [b, 1]] as const) {
      q[0] += (dx / d) * k * lack * 0.5;
      q[1] += (dy / d) * k * lack * 0.5;
    }
  }
  for (const q of discs) disc(g, ...q.at, R, q.f, color);
  g.restore();
}

/** Strokes of sound: one line for each key, as long as it sounds; holes and doublings lie in a grey field. */
export function drawStrokes(g: G, r: Rect, notes: Played[], keys: number[], t: number, color: string, label: Map<number, string>): void {
  const t0 = Math.min(...notes.map((n) => n.on)) - 0.25, t1 = Math.max(...notes.map((n) => n.off)) + 0.25;
  const x = (v: number): number => r.x + 44 + ((v - t0) / (t1 - t0)) * (r.w - 52), row = r.h / keys.length;
  g.save();
  const byOn = [...notes].sort((a, b) => a.on - b.on);
  for (let i = 1; i < byOn.length; i++) {
    const [p, q] = [byOn[i - 1].off, byOn[i].on].sort((a, b) => a - b);
    if (q - p < 0.2) continue;
    g.fillStyle = 'rgba(38,38,46,.12)';
    g.fillRect(x(p), r.y, x(q) - x(p), r.h);
  }
  keys.forEach((k, i) => {
    const y = r.y + row * (keys.length - 0.5 - i);
    text(g, label.get(k) ?? '', r.x + 18, y, clamp(row * 0.7, 16, 24), INK);
    g.strokeStyle = LINE;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x(t0), y);
    g.lineTo(x(t1), y);
    g.stroke();
    for (const n of notes.filter((q) => q.key === k)) {
      const a = x(n.on), b = x(n.off), h = Math.min(18, row * 0.56), done = t >= n.on;
      g.globalAlpha = done && t <= n.off ? 1 : done ? 0.62 : 0.3;
      g.fillStyle = color;
      g.beginPath();
      for (let j = 0; j <= 28; j++) {
        const up = j <= 14, u = (up ? j : 28 - j) / 14, half = (h / 2) * (1 - 0.42 * u) * (1 + 0.12 * noise(u * 7 + i * 9, up ? 3 : 5));
        g[j ? 'lineTo' : 'moveTo'](lerp(a, b, u), up ? y - half : y + half);
      }
      g.fill();
      g.globalAlpha = 1;
    }
  });
  if (t >= t0 && t <= t1) {
    g.strokeStyle = INK;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x(t), r.y - 4);
    g.lineTo(x(t), r.y + r.h + 4);
    g.stroke();
  }
  g.restore();
}

// ───────────────────────── the person on the bench

export type SeatId = 'level' | 'low' | 'high' | 'near' | 'far';
export interface SitScene {
  grip: Grip;
  /** seat, and what it does to the wrist */
  state: Seat & { dz: number; pitch: number };
  which: SeatId;
}
function figure(sc: SitScene): { P: Pose; body: Sitting; wrist: Vec } {
  const h = sc.grip.hand, wrist: Vec = [h.o[0], h.o[1], h.o[2] + sc.state.dz], body = sit(sc.state, wrist, h.o[0] - 110);
  return { body, wrist, P: pose({ ...h, o: wrist, pitch: h.pitch + sc.state.pitch }, sc.grip.tips.map((x) => ({ x: x.x, y: x.y, z: 0 })), false, 'arch', body.elbow) };
}
const GOOD = '#1e6aa8', BAD = '#a63d22';

/** a flat painted shape: three thin layers whose rims do not meet, and a pen line */
function shape(g: G, X: (y: number, z: number) => [number, number], pts: number[][], fill: string, alpha: number, w = 1.3): void {
  const p = pts.map(([y, z]) => X(y, z));
  const path = (j: number): void => {
    g.beginPath();
    p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + noise(i * 3.1 + j, 11) * j, y + noise(i * 2.3 + j, 17) * j));
    g.closePath();
  };
  g.save();
  g.lineJoin = 'round';
  g.fillStyle = fill;
  [0.8, 0.5, 0.4].forEach((k, i) => {
    path(i * 1.4);
    g.globalAlpha = alpha * k;
    g.fill();
  });
  path(0);
  g.globalAlpha = 0.8;
  g.strokeStyle = INK;
  g.lineWidth = w;
  g.stroke();
  g.restore();
}

/** The person from the side, from the shoulders down: bench, elbow and forearm carry the message. */
export function drawSitting(g: G, r: Rect, sc: SitScene, dpr: number, hands: HandsAt): void {
  // the whole figure where the picture is upright, bench to shoulders where it is flat
  const whole = r.h > r.w * 0.95, top = 395, low = whole ? -740 : -470;
  const scale = Math.min(r.h / (top - low), r.w / 1290);
  const cam = camera(90, 0, scale, [0, -290, (top + low) / 2], [r.x + r.w * 0.5, r.y + r.h * 0.5]);
  const X = (y: number, z: number): [number, number] => cam.xy([0, y, z]), s = sc.state, f = figure(sc);
  patch(g, { x: r.x, y: r.y - r.h * 0.02, w: r.w, h: r.h * 1.04 }, '#8fa7a8', 21);
  soft(g, r, dpr, [0, 0, whole ? 0 : 0.1, 0.13], (q) => {
    const wood = '#7b4a32', dark = '#4a2f28', leg = '#5b4036';
    shape(q, X, [[168, -730], [470, -730], [470, 520], [250, 520], [236, 96], [168, 60]], wood, 0.42);
    shape(q, X, [[-22, -26], [210, -26], [210, -86], [-14, -92]], wood, 0.62);
    shape(q, X, [[20, -92], [70, -92], [62, -660], [28, -660]], wood, 0.4);
    shape(q, X, [[8, -660], [180, -660], [180, -730], [0, -730]], dark, 0.5);
    shape(q, X, [[0, 0], [150, 0], [150, -22], [0, -22]], '#fffdf8', 1, 1);
    shape(q, X, [[50, 12], [150, 12], [150, 0], [47, 0]], '#1d1d24', 1, 1);
    shape(q, X, [[150, 4], [176, 4], [196, 120], [180, 128]], dark, 0.75);
    shape(q, X, [[214, 150], [224, 150], [246, 404], [238, 406]], '#fffdf8', 1, 1.1);
    shape(q, X, [[190, 138], [250, 138], [250, 150], [192, 150]], dark, 0.7);
    const z = s.seat - 8, y = s.hipY - 60;
    shape(q, X, [[y - 120, z - 58], [y - 98, z - 58], [y - 112, -730], [y - 132, -730]], leg, 0.6);
    shape(q, X, [[y + 138, z - 58], [y + 160, z - 58], [y + 172, -730], [y + 152, -730]], leg, 0.6);
    shape(q, X, [[y - 134, z - 30], [y + 174, z - 30], [y + 170, z - 62], [y - 130, z - 62]], leg, 0.72);
    shape(q, X, [[y - 140, z - 26], [y - 136, z - 4], [y - 110, z + 6], [y + 150, z + 6], [y + 176, z - 4], [y + 180, z - 26], [y + 168, z - 32], [y - 128, z - 32]], '#7d8a86', 0.7);
    if (hands?.body) {
      q.globalAlpha = hands.bodyAlpha;
      hands.painter.draw(q, r, cam, [{ mesh: hands.body, bones: f.body.bones, mirror: false, cloth: 'figure' }, actor(hands, f.P, 'figure')], { shade: 0, dpr, seed: 8 });
      q.globalAlpha = 1;
      // nobody's head: the neck runs out into the paper just above the collar, however high the seat puts it
      const [, ny, nz] = f.body.bones[1].o, [x0, y0] = X(ny - 130, nz + 88), [x1, y1] = X(ny + 130, nz + 8);
      const fade = q.createLinearGradient(0, y0, 0, y1);
      fade.addColorStop(0, '#000');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      q.globalCompositeOperation = 'destination-out';
      q.fillStyle = fade;
      q.fillRect(x0, r.y - 4, x1 - x0, y1 - r.y + 4);
      q.globalCompositeOperation = 'source-over';
    }
  });
  const there = hands?.body ? hands.bodyAlpha : 0;
  if (there < 1) {
    // until the person is painted, or where nobody can be: back and leg as plain strokes, for the words speak of them
    const [hip, , , , thigh, shank, foot] = f.body.bones.map((b) => b.o), sh = f.body.shoulder;
    g.save();
    g.globalAlpha = (1 - there) * 0.5;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = MUTED;
    g.lineWidth = Math.max(5, scale * 30);
    for (const line of [[[0, sh[1], sh[2]], hip], [thigh, shank, foot, V.add(foot, [0, 130, -50])]] as Vec[][]) {
      g.beginPath();
      line.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...X(p[1], p[2])));
      g.stroke();
    }
    g.restore();
  }
  const pt = (p: Vec): [number, number] => X(p[1], p[2]), sh = pt(f.body.shoulder), el = pt(f.body.elbow), wr = pt(f.wrist);
  const good = sc.which === 'level', reach = sc.which === 'near' || sc.which === 'far', line = good ? GOOD : BAD, lv = X(0, 43)[1], x0 = Math.max(r.x + 8, X(-980, 0)[0]);
  const w = clamp(scale * 11, 3.4, 6);
  g.save();
  g.lineCap = 'round';
  g.setLineDash([8, 7]);
  g.lineWidth = 2;
  g.strokeStyle = good ? GOOD : MUTED;
  g.beginPath();
  g.moveTo(X(0, 0)[0], lv);
  g.lineTo(x0, lv);
  if (reach) {
    // distance shows in the upper arm: where the elbow hangs, measured from the shoulder
    g.moveTo(sh[0], sh[1]);
    g.lineTo(sh[0], sh[1] + 330 * scale);
  }
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = line;
  g.lineWidth = w;
  g.beginPath();
  if (reach || !hands?.body) {
    g.moveTo(...sh);
    g.lineTo(...el);
  }
  if (!reach || !hands?.body) {
    g.moveTo(...el);
    g.lineTo(...wr);
  }
  g.stroke();
  for (const p of reach ? [sh, el] : [el, wr]) {
    g.beginPath();
    g.arc(p[0], p[1], w * 1.5, 0, 7);
    g.fillStyle = CREAM;
    g.fill();
    g.lineWidth = w * 0.75;
    g.stroke();
  }
  text(g, L('level of the keys', 'Höhe der Tasten'), x0, lv - 16, 16, good ? GOOD : MUTED, 600, 'left', 4);
  g.restore();
}

/** The hand of the same person, close up: what the bench does to the wrist. */
export function drawWrist(g: G, r: Rect, sc: SitScene, dpr: number, hands: HandsAt, alpha: number): void {
  if (!hands || alpha <= 0) return;
  const f = figure(sc), keys = sc.grip.notes.map((n) => n.key), scale = Math.min(r.w / 330, r.h / 185), out = Math.max(...keys);
  const cam = camera(96, 6, scale, [keyX(out), -86, 34], [r.x + r.w * 0.54, r.y + r.h * 0.5]);
  const good = sc.which === 'level', P = (p: Vec): [number, number] => cam.xy(p), to = V.lerp(f.wrist, f.body.elbow, 0.52);
  g.save();
  g.globalAlpha = alpha * hands.alpha;
  patch(g, r, '#c9a27c', 43);
  soft(g, r, dpr, [0.12, 0.12, 0.08, 0.08], (s) => {
    const boxes = drawKeys(s, cam, { from: midiAtStep(whiteStep(out) - 6), to: out, press: () => 0, tint: () => null });
    hands.painter.draw(s, r, cam, [actor(hands, f.P, 'figure')], { boxes: boxes.map((b) => b.box), shade: 0.2, dpr, seed: 6 });
  });
  const wr = P(f.wrist), dir = P([f.wrist[0], to[1], to[2]]), lv = P([f.wrist[0], f.wrist[1], 43]);
  g.lineCap = 'round';
  g.setLineDash([8, 7]);
  g.strokeStyle = good ? GOOD : MUTED;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(...lv);
  g.lineTo(P([f.wrist[0], f.wrist[1] - 158, 43])[0], lv[1]);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = good ? GOOD : BAD;
  g.lineWidth = 4.4;
  g.beginPath();
  g.moveTo(...wr);
  g.lineTo(...dir);
  g.stroke();
  g.beginPath();
  g.arc(wr[0], wr[1], 7, 0, 7);
  g.fillStyle = CREAM;
  g.fill();
  g.lineWidth = 3.2;
  g.stroke();
  g.restore();
}

