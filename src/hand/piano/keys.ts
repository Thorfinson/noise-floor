/** The keyboard, drawn from any side, in the proportions of the app's own keys (ui/draw.ts): black ones 0.62 wide and 0.63 long. */
import { isBlackKey } from '../../music/theory';
import type { Camera } from './paint';
import { clamp, DEG, KEY, keyX, topAt, type Vec } from './skeleton';

const INK = '38,38,46';
type P2 = [number, number];

/** the eight corners of a key as it stands now, pressed by d (0..1): four below, four above, each round the same way */
export function keyBox(m: number, d: number): Vec[] {
  const b = isBlackKey(m), x = keyX(m), w = b ? KEY.blackW / 2 : KEY.W / 2 - 0.45, y0 = b ? KEY.front : 0, y1 = KEY.len;
  const h = b ? KEY.blackH : 0, low = b ? -12 : -21, z = (y: number): number => h + topAt(d, y);
  const s = b ? 1.6 : 0; // black keys lean back a little at the front and the sides
  return [[x - w, y0, low + topAt(d, y0)], [x + w, y0, low + topAt(d, y0)], [x + w, y1, low], [x - w, y1, low], [x - w + s, y0 + s * 2.2, z(y0)], [x + w - s, y0 + s * 2.2, z(y0)], [x + w - s, y1, z(y1)], [x - w + s, y1, z(y1)]];
}

const poly = (g: CanvasRenderingContext2D, pts: P2[]): void => {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
};
/** a four-cornered face with its two front corners rounded */
const plate = (g: CanvasRenderingContext2D, [a, b, c, d]: P2[], r: number): void => {
  const cut = (p: P2, q: P2): P2 => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = Math.min(r, l / 2) / l;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  g.beginPath();
  g.moveTo(...cut(a, b));
  g.lineTo(...cut(b, a));
  g.quadraticCurveTo(b[0], b[1], ...cut(b, c));
  g.lineTo(c[0], c[1]);
  g.lineTo(d[0], d[1]);
  g.lineTo(...cut(a, d));
  g.quadraticCurveTo(a[0], a[1], ...cut(a, b));
  g.closePath();
};

export interface KeyLook {
  from: number;
  to: number;
  press: (m: number) => number;
  /** the colour of a key that matters, null for the others */
  tint: (m: number) => string | null;
  /** leave the black keys away, where they would hide what the picture is about */
  noBlack?: boolean;
}

/** Draws the keys and gives back their boxes: the painter needs them to know what stands in front of the hand. */
export function drawKeys(g: CanvasRenderingContext2D, cam: Camera, o: KeyLook): { midi: number; box: Vec[] }[] {
  const all: { midi: number; box: Vec[]; d: number; black: boolean }[] = [];
  for (let m = o.from; m <= o.to; m++) {
    const black = isBlackKey(m);
    if (!(black && o.noBlack)) all.push({ midi: m, box: keyBox(m, o.press(m)), d: o.press(m), black });
  }
  const side = Math.sin(cam.az * DEG), back = Math.cos(cam.az * DEG) < -0.05, px = cam.scale;
  const near = Math.abs(side) > 0.05 ? (side > 0 ? [1, 2, 6, 5] : [0, 3, 7, 4]) : null;
  const front = back ? [3, 2, 6, 7] : [0, 1, 5, 4];
  const showFront = Math.abs(cam.el - 90) > 1 && (back ? cam.to[1] > 0 : cam.to[1] < 0);
  g.save();
  g.lineJoin = 'round';
  g.lineWidth = 1;
  for (const black of [false, true])
    for (const b of all.filter((x) => x.black === black).sort((p, q) => (keyX(p.midi) - keyX(q.midi)) * (side >= 0 ? 1 : -1))) {
      const P = b.box.map(cam.xy), t = o.tint(b.midi), top = [P[4], P[5], P[6], P[7]], pick = (f: number[]): P2[] => f.map((i) => P[i]);
      if (!black) {
        for (const [face, fill, line] of [[near, '#e6dccb', 0.45], [showFront ? front : null, '#e9dfce', 0.4]] as const) {
          if (!face) continue;
          poly(g, pick([...face]));
          g.fillStyle = fill;
          g.fill();
          g.strokeStyle = `rgba(${INK},${line})`;
          g.stroke();
          if (t && face === near) {
            g.globalAlpha = 0.3;
            g.fillStyle = t;
            g.fill();
            g.globalAlpha = 1;
          }
        }
        plate(g, top, 2.2 * px);
        g.fillStyle = '#fffdf8';
        g.fill();
        if (t) {
          g.globalAlpha = 0.24 + 0.36 * b.d;
          g.fillStyle = t;
          g.fill();
          g.globalAlpha = 1;
        }
        if (b.d > 0.02 && cam.el > 40) {
          // a key that is down lies in the shade of its neighbours
          g.save();
          g.clip();
          const q = g.createLinearGradient(P[4][0], 0, P[4][0] + 5 * px * b.d, 0);
          q.addColorStop(0, `rgba(60,45,60,${0.38 * b.d})`);
          q.addColorStop(1, 'rgba(60,45,60,0)');
          g.fillStyle = q;
          g.fillRect(P[7][0] - 2, P[7][1] - 2, P[5][0] - P[4][0] + 4, P[4][1] - P[7][1] + 4);
          g.restore();
        }
        plate(g, top, 2.2 * px);
        g.strokeStyle = `rgba(${INK},.42)`;
        g.stroke();
      } else {
        const w = KEY.blackW / 2, x = keyX(b.midi), foot = topAt(b.d, KEY.front) * 0.6;
        if (near) { poly(g, pick(near)); g.fillStyle = '#1c1c23'; g.fill(); }
        if (showFront) { poly(g, pick(front)); g.fillStyle = '#17171d'; g.fill(); }
        if (cam.el > 40) { poly(g, ([[x - w, KEY.front, foot], [x + w, KEY.front, foot], [x + w, KEY.len, 0], [x - w, KEY.len, 0]] as Vec[]).map(cam.xy)); g.fillStyle = '#1b1b22'; g.fill(); }
        plate(g, top, 1.6 * px);
        g.fillStyle = '#32323c';
        g.fill();
        if (t) {
          g.globalAlpha = clamp(0.55 + 0.3 * b.d);
          g.fillStyle = t;
          g.fill();
          g.globalAlpha = 1;
        }
        if (cam.el > 20) {
          g.strokeStyle = 'rgba(255,248,236,.22)';
          g.beginPath();
          g.moveTo(P[4][0] + px * 1.2, P[4][1] - px * 3);
          g.lineTo(P[7][0] + px * 1.2, P[7][1]);
          g.stroke();
        }
      }
    }
  g.restore();
  return all;
}
