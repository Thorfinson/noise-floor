/**
 * Two pictures that show what the player's view hides, in the same ink and washes:
 *
 * - the neck cut through at a fret wire, seen from the body of the guitar: how steep a finger stands, whether its flesh
 *   touches the next string, how a string is hooked aside;
 * - one string from the side: how it bends down to the fret and where it starts to swing.
 *
 * In the cut the thin strings are on top, as in the player's view, and the finger comes over the thin edge.
 * It is the same hand as in the player's view, seen from the side: finger, knuckle, web and thumb hang together.
 */
import { BONES, EDGE, GAP, GAUGE, OPEN_Z, RAD, SCALE, THICK, WIRE, bodyOf, clamp, ease, flesh, fretX, lerp, neckBack, stringY, type Bent, type Finger, type Hand, type P3 } from './model';
import { INK, K, PAL, SKIN, bodyLimb, curve, dense, fadeTop, fingerShape, grain, noise1, own, paintFinger, paintLimbs, pen, pj, spot, view, type G, type Moment, type Sight, type XY } from './paint';
import type { Piece } from './relief';

/** what the cut needs to know beside the moment itself */
export interface CutState { /** the finger shown, and the one shown before it while they change */ f: Finger; old: Finger | null; mix: number; /** the wire at which the neck is cut */ fret: number; /** fret at which each string is held down, 0 for none */ press: number[]; thumbY: number; /** arrows in the plane of the cut: places across and up */ arrows: { pts: [number, number][]; a: number }[] }

/** millimetres in front of the wood and behind it, above the neck and below, that a cut shows */
export const CUT = { front: 56, behind: 62, up: 62, down: 6 };

/* ------------------------------------------------------------------ the hand from the side */
/** a place in the cut: across the neck and up from the wood */
type At = (y: number, z: number) => XY;
/** from the side the light comes over the strings, a little from where we look */
const SIDE_LIGHT: P3 = [0.55, 0.42, 0.72];

/**
 * The fretting hand cut off where the neck is cut: the finger in question with its knuckle, the back of the hand going
 * down to the wrist, and round behind the neck the thumb, tied to the finger by the web. The fingers in front of it are
 * cut away. It is the same hand as in the view from above, seen along the neck.
 */
function handFromSide(g: G, at: At, ox: number, oy: number, hand: Hand, sol: Bent, thumb: { x: number; y: number }, alpha: number): void {
  if (alpha <= 0.01) return;
  const { f } = sol;
  const body = flesh(sol, 40, 3);
  const pieces: Piece[] = [];
  for (let i = body.length - 1; i > 0; i -= 2) {
    const [a, b] = [body[i], body[Math.max(0, i - 2)]];
    pieces.push({ a: a.p, b: b.p, ra: a.r, rb: b.r, soft: 0.05, swell: false, ta: a.t, tb: i <= 2 ? undefined : b.t });
  }
  const bones = bodyOf(hand, thumb);
  const v: Sight = { r: [0, 0, -1], u: [0, 1, 0], e: [1, 0, 0], ox, oy };
  const [, , ip, tip] = bones.thumb;
  const done = paintLimbs([bodyLimb(bones, f === 1 ? { 1: sol.mcp.map((v, i) => v + (sol.pip[i] - v) * 0.42) as P3 } : {}, f), { id: f, pieces, melt: 9 }], v, SIDE_LIGHT, at(sol.mcp[1], sol.mcp[2]), (s) => {
    s.save();
    s.globalCompositeOperation = 'source-atop';
    const warm = (y: number, z: number, r: number, a: number): void => spot(s, at(y, z), r * K, SKIN.rose, a);
    warm(sol.tip[1], sol.tip[2], 10, 0.3); warm(sol.dip[1], sol.dip[2], 9, 0.14); warm(sol.pip[1], sol.pip[2], 11, 0.22); warm(sol.mcp[1], sol.mcp[2] + 4, 13, 0.16);
    warm(tip[1], tip[2], 9, 0.24); warm(ip[1], ip[2], 9, 0.12);
    nailFromSide(s, at, body, f);
    // creases: short ones on the back of the joints, longer ones where the inside folds
    const [P, M, D] = BONES[f];
    for (const [u, a0, a1, al, w] of [[D - 1.4, 8, 52, 0.55, 1.2], [D + 0.9, 6, 60, 0.7, 1.4], [D + 0.1, 176, 138, 0.7, 1.6], [D + M - 2.6, 8, 50, 0.45, 1.2], [D + M - 0.2, 6, 62, 0.7, 1.4], [D + M + 2.4, 8, 54, 0.45, 1.2], [D + M + 0.2, 176, 134, 0.75, 1.8], [D + M + P * 0.86, 174, 122, 0.55, 1.6]]) {
      const q = arc(at, body, u, a0 * RAD, a1 * RAD);
      if (q.length > 2) pen(s, dense(q, 3), (k) => w * Math.sin(Math.PI * clamp(k, 0.06, 0.94)), Math.round(u * 3) + f, `rgba(92,52,52,${al * 0.8})`);
    }
    // the thumb: its nail on the side away from the neck, seen from the edge, and folds at its end joint
    const l = Math.hypot(tip[1] - ip[1], tip[2] - ip[2]) || 1;
    const d: XY = [(tip[1] - ip[1]) / l, (tip[2] - ip[2]) / l];
    const o: XY = d[0] < 0 ? [-d[1], d[0]] : [d[1], -d[0]];
    const on = (k: number, h: number): XY => at(tip[1] + d[0] * k + o[0] * h, tip[2] + d[1] * k + o[1] * h);
    const nail = ([[6.4, 5.4], [4.6, 7], [1.6, 8], [-2, 8.5], [-6, 8.7], [-6.4, 7.7], [-2, 7], [2, 6.3], [5, 5]] as XY[]).map(([k, h]) => on(k, h));
    s.beginPath(); curve(s, [...nail, nail[0]]); s.closePath();
    s.fillStyle = '#f3cdbd'; s.fill(); s.strokeStyle = 'rgba(92,48,48,.85)'; s.lineWidth = 1.3; s.stroke();
    for (const [k, a] of [[2.5, 0.4], [0, 0.6], [-2.6, 0.4]]) pen(s, dense([on(-l + k, 8.6), on(-l + k - 0.4, 6.4), on(-l + k + 0.3, 4.4)], 5), (u) => 1.4 * Math.sin(Math.PI * clamp(u, 0.05, 0.95)), 7 + k, `rgba(92,52,52,${a})`);
    s.restore();
  });
  if (!done) return;
  // where the fingerboard is, there is no hand
  const [bx, by] = at(EDGE + 0.5, 0);
  g.save();
  g.globalAlpha *= alpha;
  for (const c of [done.wash, done.rim]) {
    c.getContext('2d')!.clearRect(bx, by, 6.6 * K, 2 * EDGE * K + K);
    g.drawImage(c, 0, 0, view().W, view().H);
  }
  g.restore();
}
/** a line on the skin across the finger, from angle a0 to a1 round it (0 = its back), as far as it faces the eye */
function arc(at: At, body: ReturnType<typeof flesh>, u: number, a0: number, a1: number, lift = 0): XY[] {
  const i = clamp((u / body[body.length - 1].u) * (body.length - 1), 0, body.length - 1.001);
  const A = body[Math.floor(i)];
  const B = body[Math.floor(i) + 1];
  const t = i % 1;
  const out: XY[] = [];
  for (let k = 0; k <= 10; k++) {
    const a = lerp(a0, a1, k / 10);
    const d = [0, 1, 2].map((q) => Math.cos(a) * lerp(A.n[q], B.n[q], t) + Math.sin(a) * lerp(A.b[q], B.b[q], t));
    if (d[0] < 0.02) continue;
    const r = lerp(A.r, B.r, t) + lift;
    out.push(at(lerp(A.p[1], B.p[1], t) + d[1] * r, lerp(A.p[2], B.p[2], t) + d[2] * r));
  }
  return out;
}
function nailFromSide(g: G, at: At, body: ReturnType<typeof flesh>, f: Finger): void {
  const R = THICK[f];
  // seen from the edge: a thin shell on the back of the last bone
  const place = (u: number, a: number, lift: number): XY | null => {
    const q = clamp((Math.max(0, u) / body[body.length - 1].u) * (body.length - 1), 0, body.length - 1.001);
    const A = body[Math.floor(q)];
    const B = body[Math.floor(q) + 1];
    const t = q % 1;
    const d = [0, 1, 2].map((i) => Math.cos(a) * A.n[i] + Math.sin(a) * A.b[i]);
    if (d[0] < -0.05) return null;
    const r = lerp(A.r, B.r, t) * (u < 0 ? 0.985 : 1) + lift;
    const back = Math.min(0, u);
    return at(lerp(A.p[1], B.p[1], t) + A.t[1] * back + d[1] * r, lerp(A.p[2], B.p[2], t) + A.t[2] * back + d[2] * r);
  };
  const pts: XY[] = [];
  for (let i = 0; i <= 10; i++) { const p = place(lerp(-R * 0.3, R * 1.15, i / 10), 0.02, 0.25); if (p) pts.push(p); }
  for (let i = 10; i >= 0; i--) { const p = place(lerp(-R * 0.2, R * 1.15, i / 10), (48 - 26 * Math.abs(i / 5 - 1) ** 3) * RAD, 0.1); if (p) pts.push(p); }
  if (pts.length < 8) return;
  g.beginPath(); curve(g, [...pts, pts[0]]); g.closePath();
  g.fillStyle = '#f3cdbd'; g.fill();
  g.strokeStyle = 'rgba(92,48,48,.85)'; g.lineWidth = 1.3; g.stroke();
}

/* ------------------------------------------------------------------ the neck cut through */
function polygon(p: Path2D, pts: XY[]): Path2D {
  let area = 0;
  pts.forEach((a, j) => { const b = pts[(j + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; });
  (area < 0 ? pts.slice().reverse() : pts).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}
/* nothing of the wood moves: painted once for a size and kept */
let woodKey = '';
let woodSheet: HTMLCanvasElement | null = null;
function woodCut(at: At, ox: number, oy: number): HTMLCanvasElement {
  const v = view();
  const key = [v.W, v.H, v.px, ox, oy].map((n) => n.toFixed(1)).join('|');
  if (woodSheet && woodKey === key) return woodSheet;
  const [c, g] = own('cutwood');
  const edge: XY[] = [];
  for (let i = 0; i <= 44; i++) { const y = EDGE * Math.sin(-Math.PI / 2 + (Math.PI * i) / 44); edge.push(at(y, -neckBack(y))); }
  const back = polygon(new Path2D(), [at(-EDGE, -5.6), ...edge, at(EDGE, -5.6)]);
  const x0 = at(0, -5.6)[0];
  const gr = g.createLinearGradient(x0, 0, at(0, -21.5)[0], 0);
  gr.addColorStop(0, '#d9b68f'); gr.addColorStop(0.6, '#cda47b'); gr.addColorStop(1, '#b78a64');
  g.fillStyle = gr;
  g.fill(back);
  g.save();
  g.clip(back);
  // the rings of the wood where it is cut
  for (let i = 0; i < 9; i++) { const q: XY[] = []; for (let k = 0; k <= 16; k++) { const a = lerp(-1.1, 1.1, k / 16); const rr = 26 + i * 5.4; q.push(at(Math.sin(a) * rr + 3, -rr * Math.cos(a) + 21 + noise1(k * 0.5 + i * 9) * 0.6)); } pen(g, q, () => 1.6, 80 + i, 'rgba(120,72,44,.32)'); }
  g.globalAlpha = 0.45;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(0, 0, v.W, v.H);
  g.restore();
  const board = polygon(new Path2D(), [at(EDGE, 0), at(EDGE - 0.2, -5.6), at(-EDGE + 0.2, -5.6), at(-EDGE, 0)]);
  g.fillStyle = '#a98f78'; g.fill(board);
  g.fillStyle = 'rgba(70,48,50,0.18)'; g.fill(board);
  const [rx, ry] = at(0, -11);
  for (const r of [2.6, 1.5]) { g.beginPath(); g.arc(rx, ry, r * K, 0, 7); g.fillStyle = 'rgba(244,238,230,.7)'; g.fill(); g.strokeStyle = 'rgba(51,38,43,.55)'; g.lineWidth = 1.4; g.stroke(); }
  pen(g, dense(edge.slice(1, -1), 2), () => 2.6, 47);
  pen(g, dense([at(EDGE, -5.6), at(0, -5.6), at(-EDGE, -5.6)], 12), () => 1.4, 48, 'rgba(51,38,43,.6)');
  for (const s of [1, -1]) pen(g, dense([at(s * EDGE, 0), at(s * EDGE, -6.4)], 8), () => 2.2, 49);
  // the wire that lies across it
  const [wx, wy] = at(EDGE - 0.9, WIRE);
  g.beginPath(); g.roundRect(wx, wy, WIRE * K, (2 * EDGE - 1.8) * K, [WIRE * K * 0.8, 0, 0, WIRE * K * 0.8]);
  g.fillStyle = '#efe8dd'; g.fill(); g.strokeStyle = '#6e6360'; g.lineWidth = 1.6; g.stroke();
  pen(g, dense([at(EDGE, 0), at(0, 0), at(-EDGE, 0)], 14), () => 2.0, 51);
  woodKey = key;
  return (woodSheet = c);
}

/** height of a string where the neck is cut: on the wire when it is held right there */
const heightAt = (st: CutState, s: number): number => { const held = st.press[s]; return held === st.fret ? WIRE + GAUGE[s] * 0.95 : held > st.fret ? WIRE + 0.5 + GAUGE[s] : held > 0 ? OPEN_Z - 0.4 : OPEN_Z; };

/** the neck cut through, with one finger from the side; ox, oy: where the middle of the fingerboard's surface stands, in units */
export function paintCut(g: G, m: Moment, st: CutState, ox: number, oy: number, withHand: boolean): void {
  const at: At = (y, z) => [ox - z * K, oy - y * K];
  if (withHand) {
    if (st.old && st.mix < 1) handFromSide(g, at, ox, oy, m.hand, m.sol[st.old], { x: m.thumb.x, y: st.thumbY }, m.fade * clamp(1 - 2 * st.mix));
    handFromSide(g, at, ox, oy, m.hand, m.sol[st.f], { x: m.thumb.x, y: st.thumbY }, m.fade * (st.old ? clamp(2 * st.mix - 1) : 1));
  }
  g.drawImage(woodCut(at, ox, oy), 0, 0, view().W, view().H);
  for (let s = 0; s < 6; s++) {
    const v = m.vib[s];
    const hooked = m.bend?.s === s;
    const [x, y] = at(stringY(s) + (hooked ? m.bend!.dy : 0), heightAt(st, s) + (hooked ? 0.3 : 0));
    const r = Math.max(GAUGE[s] * 1.15, 0.8) * K;
    const dead = m.dead.includes(s);
    if (v && v.a > 0.03 && !dead) {
      // the end of a string that swings: a streak, darkest where it turns round
      const A = 2.7 * K * Math.sqrt(v.a);
      const rgb = v.buzz ? '184,64,47' : '30,106,168';
      g.beginPath(); g.roundRect(x - r - 2, y - A - r, 2 * r + 4, 2 * (A + r), r + 2); g.fillStyle = 'rgba(251,246,238,.8)'; g.fill();
      g.beginPath(); g.roundRect(x - r, y - A - r, 2 * r, 2 * (A + r), r); g.fillStyle = `rgba(${rgb},.42)`; g.fill();
      for (const q of [-1, 1]) { g.beginPath(); g.arc(x, y + q * A, r, 0, 7); g.fillStyle = `rgba(${rgb},.75)`; g.fill(); }
      g.beginPath(); g.arc(x, y + Math.sin(v.ph) * A, r, 0, 7); g.fillStyle = `rgb(${rgb})`; g.fill();
    } else {
      if (dead) { g.beginPath(); g.arc(x, y, r + 8, 0, 7); g.strokeStyle = PAL.bad; g.lineWidth = 3; g.stroke(); }
      g.beginPath(); g.arc(x, y, r, 0, 7);
      g.fillStyle = dead ? PAL.bad : '#efe6d8'; g.fill();
      g.strokeStyle = dead ? PAL.bad : INK; g.lineWidth = 2; g.stroke();
    }
  }
  for (const a of st.arrows) arrowIn(g, a.pts.map(([y, z]) => at(y, z)), a.a);
}
function arrowIn(g: G, pts: XY[], a: number): void {
  const e = pts[pts.length - 1];
  const b = pts[Math.max(0, pts.length - 3)];
  const an = Math.atan2(e[1] - b[1], e[0] - b[0]);
  g.save();
  g.globalAlpha *= a;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, c] of [[12, 'rgba(251,246,238,.9)'], [5.5, PAL.now]] as [number, string][]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath(); curve(g, pts); g.stroke();
    g.beginPath(); g.moveTo(e[0] + Math.cos(an + 2.5) * 17, e[1] + Math.sin(an + 2.5) * 17); g.lineTo(...e); g.lineTo(e[0] + Math.cos(an - 2.5) * 17, e[1] + Math.sin(an - 2.5) * 17); g.stroke();
  }
  g.restore();
}
/** the lines that lead each string from the view above into the cut beside it */
export const cutString = (s: number, oy: number): number => oy - (s - 2.5) * GAP * K;

/* ------------------------------------------------------------------ one string from the side */
/** which string, where it is held (fret and place), and the fingers to paint */
export interface SideState { s: number; held: { fret: number; x: number }[]; fingers: Finger[]; /** how far the string is pressed to the wood, 0 to 1 */ down: number }

/** a finger that lies across the string, seen from its tip: an oval on the wood, the nail turned towards the nut */
function lyingFinger(wc: G, ic: G, at: (x: number, z: number) => XY, x: number, roll: number): void {
  const [rx, rz] = [8.6, 7];
  const [cx, cy] = at(x, 0.5 + rz);
  // a little flat where it presses
  const rim = (a: number, k = 1): XY => { const w = 1 + 0.03 * (noise1(a * 2.1 + 9) - 0.5); return [cx + Math.sin(a) * rx * K * k * w, cy - Math.max(-0.93, Math.cos(a)) * rz * K * k * w]; };
  const ring = (k: number, a0 = 0, a1 = Math.PI * 2): XY[] => Array.from({ length: 41 }, (_, i) => rim(lerp(a0, a1, i / 40), k));
  const outline = (g: G): void => { g.beginPath(); ring(1).forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); };
  wc.save();
  outline(wc);
  wc.fillStyle = SKIN.base;
  wc.fill();
  wc.clip();
  // the same three steps of colour as on the other fingers, on the side away from the light
  ([[0.3, SKIN.g1], [0.62, SKIN.g2], [0.95, SKIN.g3]] as [number, string][]).forEach(([k, color]) => {
    wc.beginPath();
    curve(wc, [...ring(1.1, 0.2, Math.PI + 0.5), ...ring(1, 0.2, Math.PI + 0.5).reverse().map(([px, py]): XY => [px - (1.15 - k) * 6.5 * K, py - (1.15 - k) * 2 * K])]);
    wc.closePath();
    wc.fillStyle = color;
    wc.fill();
  });
  spot(wc, [cx, cy + 2 * K], 6 * K, SKIN.rose, 0.3);
  wc.globalAlpha = 0.5;
  wc.fillStyle = wc.createPattern(grain(), 'repeat')!;
  wc.fill();
  wc.restore();
  pen(ic, ring(1), (k) => 2.2 + 1.5 * Math.sin(Math.PI * k) ** 2, 71);
  // rolled towards the nut, the nail goes with it
  const nail = [...ring(1.03, roll - 0.86, roll + 0.86), ...ring(0.84, roll - 0.74, roll + 0.74).reverse()];
  ic.beginPath();
  nail.forEach((q, i) => (i ? ic.lineTo(...q) : ic.moveTo(...q)));
  ic.closePath();
  ic.fillStyle = '#f3cdbd';
  ic.fill();
  ic.strokeStyle = 'rgba(92,48,48,.85)';
  ic.lineWidth = 1.8;
  ic.stroke();
}
/** The string from the side, over the wood and its wires. The picture must be aimed with a tilt of 90. */
export function paintSide(g: G, m: Moment, st: SideState, withHand: boolean): void {
  const v = view();
  const at = (x: number, z: number): XY => pj([x, 0, z]);
  const xa = Math.max(v.x0, 0);
  const xb = v.x0 + v.W / K;
  const y0 = at(0, 0)[1];
  // the wood
  const gr = g.createLinearGradient(0, y0, 0, y0 + 9 * K);
  gr.addColorStop(0, '#cdb9a1'); gr.addColorStop(0.35, '#b99f86'); gr.addColorStop(1, 'rgba(185,159,134,0)');
  g.fillStyle = gr;
  g.fillRect(at(xa, 0)[0], y0, v.W, 9 * K);
  g.save();
  g.globalAlpha *= 0.3;
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(at(xa, 0)[0], y0, v.W, 6 * K);
  g.restore();
  pen(g, dense([at(xa, 0), at((xa + xb) / 2, 0), at(xb, 0)], 20), () => 1.8, 52);
  if (v.x0 < 0) { const [x, y] = at(0, 0); g.fillStyle = '#3b3136'; g.fillRect(x - 5 * K, y - OPEN_Z * K, 5 * K, 9 * K); }
  for (let n = 1; n <= 19; n++) {
    const x = fretX(n);
    if (x < xa - 2 || x > xb) continue;
    const [px, py] = at(x, 0);
    g.beginPath();
    g.moveTo(px - 1.35 * K, py);
    g.bezierCurveTo(px - 1.2 * K, py - WIRE * 1.33 * K, px + 1.2 * K, py - WIRE * 1.33 * K, px + 1.35 * K, py);
    g.closePath();
    g.fillStyle = '#efe8dd'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
  }
  // the string: down to the wood under a finger, up over the wire in front of it, and on to the bridge
  const held = st.held.slice().sort((a, b) => a.fret - b.fret);
  const P: XY[] = [at(v.x0 - 4, held.length && held[0].fret > 1 ? lerp(OPEN_Z, WIRE + 0.3, 0.4) : OPEN_Z)];
  if (v.x0 < 0) P[0] = at(0, OPEN_Z);
  const back = st.down;
  let last = 0;
  for (const h of held) {
    const behind = Math.max(last ? h.x - 14 : 0, fretX(h.fret - 1));
    if (h.fret > 1 && behind > v.x0) P.push(at(behind, lerp(OPEN_Z, WIRE + 0.5, back)));
    P.push(at(h.x, lerp(OPEN_Z, 0.8, back)));
    P.push(at(fretX(h.fret), lerp(OPEN_Z, WIRE + 0.5, back)));
    last = h.fret;
  }
  const end: XY = at(xb + 6, OPEN_Z + 0.5);
  const vib = m.vib[st.s];
  const live = !!vib && vib.a > 0.03;
  const w = GAUGE[st.s] * K * 1.1;
  const rope = (halo: boolean): void => {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    if (!live) g.lineTo(...end);
    if (halo) { g.strokeStyle = 'rgba(251,246,238,.8)'; g.lineWidth = w + 3; g.stroke(); }
    g.strokeStyle = '#4b3f44'; g.lineWidth = w; g.stroke();
  };
  const stands = st.fingers.some((f) => m.sol[f].flat <= 0.5);
  // the string runs under a fingertip, whose flesh closes round it down to the wood; a lying finger rests on it
  if (stands) rope(true);
  if (withHand) {
    const [wc, wg] = own('sidewash');
    const [ic, ig] = own('sideink');
    for (const f of st.fingers) {
      if (m.sol[f].flat > 0.5) lyingFinger(wg, ig, at, st.held[0].x, m.sol[f].roll);
      else paintFinger(wg, ig, fingerShape(m.sol[f]));
    }
    fadeTop(wg);
    fadeTop(ig, true);
    // nothing of it goes into the wood
    if (stands) for (const x of [wg, ig]) { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.fillRect(0, y0, v.W, v.H); x.restore(); }
    g.save();
    g.globalAlpha *= m.fade;
    g.drawImage(wc, 0, 0, v.W, v.H);
    g.drawImage(ic, 0, 0, v.W, v.H);
    g.restore();
  }
  if (!stands) rope(true);
  else {
    // and is still made out under it
    g.save();
    g.globalAlpha *= 0.3;
    rope(false);
    g.restore();
  }
  if (live) {
    const from = P[P.length - 1];
    const n = 60;
    const len = (SCALE - fretX(vib.fret)) * K;
    const dx = end[0] - from[0];
    const slope = (end[1] - from[1]) / dx;
    const amp = (x: number): number => (Math.sin((Math.PI * x) / len) / Math.sin(Math.PI * Math.min(0.5, dx / len))) * 3.2 * K * Math.sqrt(vib.a) * (vib.buzz ? 0.35 + 0.35 * noise1(x * 0.06) : 1);
    const rgb = vib.buzz ? '184,64,47' : '30,106,168';
    const row = (k: number): XY[] => Array.from({ length: n + 1 }, (_, i): XY => { const x = (dx * i) / n; return [from[0] + x, from[1] + slope * x - amp(x) * k]; });
    const up = row(1);
    // it cannot swing into the wood
    const dn = row(-0.75);
    g.beginPath(); up.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); for (const p of dn.slice().reverse()) g.lineTo(...p); g.closePath();
    g.fillStyle = `rgba(${rgb},.2)`; g.fill();
    g.strokeStyle = `rgba(${rgb},.6)`; g.lineWidth = 1.6;
    for (const q of [up, dn]) { g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); }
    const now = row(Math.sin(vib.ph) * 0.9);
    g.strokeStyle = `rgb(${rgb})`; g.lineWidth = w;
    g.beginPath(); now.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
    if (vib.buzz) {
      // where it rattles
      const [bx, by] = at(fretX(vib.fret), WIRE + 0.5);
      g.lineWidth = 3.2;
      for (let i = 0; i < 5; i++) { const a = -2.7 + i * 0.55; const k = 1 + 0.12 * ease(noise1(vib.ph + i)); g.beginPath(); g.moveTo(bx + Math.cos(a) * 14, by + Math.sin(a) * 14); g.lineTo(bx + Math.cos(a) * 27 * k, by + Math.sin(a) * 27 * k); g.stroke(); }
    }
  }
}
