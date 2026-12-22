/**
 * The body of a hand as a relief: seen from anywhere, every spot of the picture knows how near it is to the eye, which
 * way the skin faces there and which limb it belongs to. From that one relief come the washes (paint.ts, cut.ts), the
 * shade one finger throws on the next, and the pen lines, which end by themselves where a finger grows out of the hand.
 *
 * Why not outlines alone: a hand is not a row of tubes. The fingers stand on knuckles, the knuckles on one back, the back
 * narrows to a wrist and the thumb is tied to it by a web. Those forms run into each other without an edge, and an edge is
 * all an outline can draw.
 *
 * A limb is a row of round-ended pieces of a cone. Pieces of one limb melt into each other, and a finger melts into the
 * hand at its root and nowhere else; two fingers never melt, however close they stand.
 */
import { clamp, type P3 } from './model';

/** one piece of a limb: from a to b, as thick as ra and rb; soft: over how many millimetres it melts into what is there */
export interface Piece { a: P3; b: P3; ra: number; rb: number; soft: number; /** false: it goes on where the one before it ends, and no flesh gathers between the two */ swell?: false; /** the way the limb runs at a and at b, where it bends: the skin turns with it and not in steps */ ta?: P3; tb?: P3 }
export interface Limb { id: number; pieces: Piece[]; /** over how many millimetres it melts into the hand it grows out of; 0: not at all */ melt: number }
/** where the eye is: to the right, up, and towards the eye; the place of the upper left corner; spots to a millimetre */
export interface Eye { r: P3; u: P3; e: P3; x: number; y: number; q: number; w: number; h: number }
/** ID of a spot where there is only paper */
export const NOTHING = 255;
const FAR = -1e6;

export interface Relief {
  eye: Eye;
  /** height towards the eye, in millimetres */
  z: Float32Array;
  /** where the skin faces: to the right, up, to the eye */
  nx: Float32Array; ny: Float32Array; nz: Float32Array;
  id: Uint8Array;
}

const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a place in the picture, in spots, and its height */
export const seenAt = (eye: Eye, p: P3): P3 => [(dot(p, eye.r) - eye.x) * eye.q, (eye.y - dot(p, eye.u)) * eye.q, dot(p, eye.e)];

/** kept and used again: a moving hand asks for sixty reliefs a second */
let store: { n: number; f: Float32Array[]; id: Uint8Array } | null = null;
function room(n: number): { n: number; f: Float32Array[]; id: Uint8Array } {
  if (!store || store.n < n) store = { n, f: Array.from({ length: 8 }, () => new Float32Array(n)), id: new Uint8Array(n) };
  return store;
}

export function relief(limbs: Limb[], eye: Eye): Relief {
  const { w, h, q } = eye;
  const { f, id } = room(w * h);
  const [z, nx, ny, nz, tz, tx, ty, tn] = f;
  z.fill(FAR, 0, w * h);
  id.fill(NOTHING, 0, w * h);
  tz.fill(FAR, 0, w * h);
  for (const limb of limbs) {
    let X0 = w;
    let X1 = -1;
    let Y0 = h;
    let Y1 = -1;
    for (const p of limb.pieces) {
      const [ax, ay, az] = seenAt(eye, p.a);
      const [bx, by, bz] = seenAt(eye, p.b);
      // everything in spots, so that a slope is a slope
      const Az = az * q;
      const Bz = bz * q;
      const ra = p.ra * q;
      const rb = p.rb * q;
      const m = Math.max(ra, rb) + 1;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - m));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + m));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - m));
      const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + m));
      if (x1 < x0 || y1 < y0) continue;
      if (x0 < X0) X0 = x0;
      if (x1 > X1) X1 = x1;
      if (y0 < Y0) Y0 = y0;
      if (y1 > Y1) Y1 = y1;
      const lx = bx - ax;
      const ly = by - ay;
      const lz = Bz - Az;
      const len = Math.hypot(lx, ly, lz) || 1e-6;
      const dx = lx / len;
      const dy = ly / len;
      const dz = lz / len;
      const flat = 1 - dz * dz;
      const soft = Math.max(0.01, p.soft * q);
      const way = (t: P3 | undefined): P3 | null => (t ? [dot(t, eye.r), -dot(t, eye.u), dot(t, eye.e)] : null);
      const ta = way(p.ta);
      const tb = way(p.tb);
      const [t0, t1] = [ta ?? tb, tb ?? ta];
      // the skin of a cone leans with its taper
      const lean = (ra - rb) / len;
      // what already lies higher than this piece reaches anywhere needs no look at it
      const top = Math.max(Az + ra, Bz + rb) + soft;
      const reach = (Math.max(ra, rb) + 0.5) ** 2;
      const along2 = lx * lx + ly * ly || 1e-6;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        const was = tz[i];
        if (was > top) continue;
        const px = x + 0.5 - ax;
        const py = y + 0.5 - ay;
        // too far to the side of it
        let near = (px * lx + py * ly) / along2;
        near = near < 0 ? 0 : near > 1 ? 1 : near;
        const sx = px - lx * near;
        const sy = py - ly * near;
        if (sx * sx + sy * sy > reach) continue;
        const g = px * dx + py * dy;
        const c2 = px * px + py * py;
        let hit = FAR;
        let s = 0;
        let r = 0;
        if (flat > 0.02) {
          r = (ra + rb) / 2;
          for (let it = 0; it < 2; it++) {
            const disc = g * g * dz * dz - flat * (c2 - g * g - r * r);
            if (disc < 0) { hit = FAR; break; }
            hit = (g * dz + Math.sqrt(disc)) / flat;
            s = (g + hit * dz) / len;
            r = ra + (rb - ra) * (s < 0 ? 0 : s > 1 ? 1 : s);
          }
          if (hit !== FAR && (s < 0 || s > 1)) hit = FAR;
        }
        if (hit === FAR) {
          // one of the round ends
          const ea = ra * ra - c2;
          const qx = px - lx;
          const qy = py - ly;
          const eb = rb * rb - qx * qx - qy * qy;
          const ha = ea > 0 ? Math.sqrt(ea) : FAR;
          const hb = eb > 0 ? lz + Math.sqrt(eb) : FAR;
          if (ha === FAR && hb === FAR) continue;
          if (ha >= hb) { hit = ha; s = 0; r = ra; } else { hit = hb; s = 1; r = rb; }
        }
        let ux = (px - dx * len * s) / r + dx * lean;
        let uy = (py - dy * len * s) / r + dy * lean;
        let uz = (hit - dz * len * s) / r + dz * lean;
        if (t0 && t1 && (s <= 0 ? ta : s >= 1 ? tb : true)) {
          const k = s < 0 ? 0 : s > 1 ? 1 : s;
          const vx = t0[0] + (t1[0] - t0[0]) * k;
          const vy = t0[1] + (t1[1] - t0[1]) * k;
          const vz = t0[2] + (t1[2] - t0[2]) * k;
          const o = ux * vx + uy * vy + uz * vz;
          ux -= vx * o; uy -= vy * o; uz -= vz * o;
        }
        let v = Az + hit;
        if (was !== FAR) {
          let t = 0.5 + (0.5 * (v - was)) / soft;
          if (t > 1) t = 1;
          if (t <= 0) continue;
          if (t < 1) {
            v = p.swell === false ? Math.max(v, was) : was + (v - was) * t + soft * t * (1 - t);
            ux = tx[i] + (ux - tx[i]) * t;
            uy = ty[i] + (uy - ty[i]) * t;
            uz = tn[i] + (uz - tn[i]) * t;
          }
        }
        tz[i] = v; tx[i] = ux; ty[i] = uy; tn[i] = uz;
      }
    }
    // the limb is whole: into the picture with it
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const i = y * w + x;
      if (tz[i] === FAR) continue;
      const was = z[i];
      let t = was === FAR ? 1 : tz[i] > was ? 1 : 0;
      if (was !== FAR && limb.melt && id[i] === 0) {
        t = clamp(0.5 + (0.5 * (tz[i] - was)) / (limb.melt * q));
        if (t > 0) {
          z[i] = was + (tz[i] - was) * t + limb.melt * q * 0.4 * t * (1 - t);
          nx[i] += (tx[i] - nx[i]) * t;
          ny[i] += (ty[i] - ny[i]) * t;
          nz[i] += (tn[i] - nz[i]) * t;
          if (t > 0.5) id[i] = limb.id;
        }
      } else if (t) { z[i] = tz[i]; nx[i] = tx[i]; ny[i] = ty[i]; nz[i] = tn[i]; id[i] = limb.id; }
      tz[i] = FAR;
    }
  }
  const n = w * h;
  for (let i = 0; i < n; i++) if (id[i] !== NOTHING) {
    z[i] /= q;
    const l = Math.sqrt(nx[i] * nx[i] + ny[i] * ny[i] + nz[i] * nz[i]) || 1;
    nx[i] /= l; ny[i] /= l; nz[i] /= l;
  }
  return { eye, z, nx, ny, nz, id };
}

/**
 * Closes what is too thin to be seen as paper between the hand and a finger that hangs beside it (thinner than gap
 * millimetres), and holes smaller than spot square millimetres: a sliver of light with a pen line on either side reads as a
 * scratch. What is closed lies in the shade below both.
 */
export function closeSlits(rl: Relief, gap: number, spot: number): void {
  const { w, h, q } = rl.eye;
  const { z, nx, ny, nz, id } = rl;
  const most = Math.max(1, Math.round(gap * q));
  const fill = (i: number, deep: number): void => { id[i] = 0; z[i] = deep - 1; nx[i] = 0.62; ny[i] = 0.3; nz[i] = 0.72; };
  for (let y = 0; y < h; y++) {
    let last = -1;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (id[i] === NOTHING) continue;
      const a = i - (x - last);
      const n = x - last - 1;
      if (last >= 0 && n > 0 && n <= most && id[a] !== id[i] && (id[a] === 0 || id[i] === 0)) { const deep = Math.min(z[a], z[i]); for (let k = a + 1; k < i; k++) fill(k, deep); }
      last = x;
    }
  }
  const small = spot * q * q;
  const seen = new Uint8Array(w * h);
  const row: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || id[s] !== NOTHING) continue;
    row.length = 0;
    row.push(s);
    seen[s] = 1;
    let open = false;
    let deep = 1e6;
    for (let k = 0; k < row.length; k++) {
      const i = row[k];
      const x = i % w;
      if (x === 0 || x === w - 1 || i < w || i >= w * (h - 1)) open = true;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w < w * h ? i + w : -1]) {
        if (j < 0) continue;
        if (id[j] !== NOTHING) { if (z[j] < deep) deep = z[j]; } else if (!seen[j]) { seen[j] = 1; row.push(j); }
      }
    }
    if (open || row.length >= 4 * small) continue;
    if (row.length < small) { for (const i of row) fill(i, deep); continue; }
    // one that is not much larger closes from its narrow ends, the more the smaller it is: nothing goes out at once
    const reach = most * (1 + 2.2 * (1 - (row.length - small) / (3 * small)));
    const at = new Set(row);
    for (const i of row) { if (at.has(i - 1)) continue; let n = 1; while (at.has(i + n)) n++; if (n <= reach) for (let k = 0; k < n; k++) fill(i + k, deep); }
  }
}

/** a place on an edge of the hand: in spots, whose edge it is, whether the picture itself cuts it off there */
export interface EdgeAt { x: number; y: number; id: number; z: number; cut: boolean }
/** Every edge of the hand against the paper, all the way round, with the hand on the right: one row of places for each. */
export function edges(rl: Relief): EdgeAt[][] {
  const { w, h } = rl.eye;
  const { id, z } = rl;
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && id[y * w + x] !== NOTHING;
  const seen = new Uint8Array(w * h);
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];
  // the spot on the right of a step from a corner, and the one on the left
  const RX = [0, -1, -1, 0];
  const RY = [0, 0, -1, -1];
  const LX = [0, 0, -1, -1];
  const LY = [-1, 0, 0, -1];
  const loops: EdgeAt[][] = [];
  for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
    if (seen[y0 * w + x0] || !on(x0, y0) || on(x0, y0 - 1)) continue;
    const loop: EdgeAt[] = [];
    let x = x0;
    let y = y0;
    let d = 0;
    do {
      if (d === 0) seen[y * w + x] = 1;
      const i = (y + RY[d]) * w + x + RX[d];
      loop.push({ x: x + DX[d] / 2, y: y + DY[d] / 2, id: id[i], z: z[i], cut: d === 0 ? y === 0 : d === 1 ? x === w : d === 2 ? y === h : x === 0 });
      x += DX[d];
      y += DY[d];
      const open = (k: number): boolean => on(x + RX[k], y + RY[k]) && !on(x + LX[k], y + LY[k]);
      d = open((d + 3) & 3) ? (d + 3) & 3 : open(d) ? d : open((d + 1) & 3) ? (d + 1) & 3 : (d + 2) & 3;
    } while ((x !== x0 || y !== y0 || d !== 0) && loop.length < 60000);
    loops.push(loop);
  }
  return loops;
}

/** how near the skin is at a place of the picture (in millimetres of the view), and whose it is */
export function skinAt(rl: Relief, x: number, y: number): { z: number; id: number } {
  const X = Math.floor((x - rl.eye.x) * rl.eye.q);
  const Y = Math.floor((rl.eye.y - y) * rl.eye.q);
  if (X < 0 || Y < 0 || X >= rl.eye.w || Y >= rl.eye.h) return { z: FAR, id: NOTHING };
  const i = Y * rl.eye.w + X;
  return { z: rl.z[i], id: rl.id[i] };
}
