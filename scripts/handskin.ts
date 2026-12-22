/**
 * Models the hand and the person on the bench for the moving pictures at the piano, and packs them into
 * src/hand/piano/hand.bin and body.bin:
 *
 *   npx vite-node scripts/handskin.ts
 *
 * Soft shapes are laid along each bone and melted together; a net is drawn over the result and tied to the bones,
 * and from then on (in the app) only the bones move. It takes some seconds, which is why the app does not do it.
 * Run it again after any change to the measures in src/hand/piano/skeleton.ts or to a pose of rest in skin.ts.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { clamp, ease, HAND, V, type Frame, type Vec } from '../src/hand/piano/skeleton';
import { bodyAtRest, handAtRest, pastJoint, sharesOf } from '../src/hand/piano/skin';

/** A stretched drop laid from a to b in the frame of a bone, with a flat cross section [half width, half height] at each end. */
interface Drop {
  frame: Frame;
  a: Vec;
  b: Vec;
  ra: [number, number];
  rb: [number, number];
  ry?: number;
  ball?: Vec;
  big?: number;
}
const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
function drop(p: Vec, s: Drop): number {
  const f = s.frame, d = V.sub(p, f.o), q: Vec = [V.dot(d, f.x), V.dot(d, f.y), V.dot(d, f.z)];
  const b = V.sub(s.b, s.a), ll = V.dot(b, b);
  const h = clamp(ll > 0 ? V.dot(V.sub(q, s.a), b) / ll : 0);
  const r = V.sub(V.sub(q, s.a), V.mul(b, h));
  const rx = s.ra[0] + (s.rb[0] - s.ra[0]) * h, rz = s.ra[1] + (s.rb[1] - s.ra[1]) * h, ry = s.ry ?? (rx + rz) / 2;
  const k0 = Math.hypot(r[0] / rx, r[1] / ry, r[2] / rz), k1 = Math.hypot(r[0] / (rx * rx), r[1] / (ry * ry), r[2] / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, rz) : (k0 * (k0 - 1)) / k1;
}
/** melts a list of drops together; one that is too far away to matter is not even measured */
function melt(p: Vec, drops: Drop[], k: number, d: number): number {
  for (const s of drops) {
    if (!s.ball) {
      const f = s.frame, m = V.lerp(s.a, s.b, 0.5);
      s.ball = V.add(f.o, V.add(V.mul(f.x, m[0]), V.add(V.mul(f.y, m[1]), V.mul(f.z, m[2]))));
      s.big = V.len(V.sub(s.b, s.a)) / 2 + Math.max(...s.ra, ...s.rb);
    }
    const t = d + k + s.big!;
    if (t > 0 && V.len(V.sub(p, s.ball)) > t) continue;
    d = smin(d, drop(p, s), k);
  }
  return d;
}

interface Net {
  pos: number[];
  nrm: number[];
  /** four corners each */
  quads: number[];
}
/** draws a net over a shape given by its distance function (naive surface nets, looked at closely only near the surface) */
function net(dist: (p: Vec) => number, lo: Vec, hi: Vec, cell: number): Net {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const val = new Float32Array(nx * ny * nz).fill(1e3), at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const B = 4, rad = B * cell * 0.5 * Math.sqrt(3) * 1.35;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const d = dist([lo[0] + (i0 + 1.5) * cell, lo[1] + (j0 + 1.5) * cell, lo[2] + (k0 + 1.5) * cell]), far = Math.abs(d) > rad + cell * 1.5;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) val[at(i, j, k)] = far ? d : dist([lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell]);
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], nrm: number[] = [], quads: number[] = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  // four looks around a point give both its distance and which way the surface faces
  const T = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]] as Vec[];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map((c) => val[at(i + c[0], j + c[1], k + c[2])]);
    if (v.every((x) => x < 0) || v.every((x) => x >= 0)) continue;
    const s: Vec = [0, 0, 0];
    let cnt = 0;
    for (const [a, b] of E) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      for (let c = 0; c < 3; c++) s[c] += C[a][c] + (C[b][c] - C[a][c]) * t;
      cnt++;
    }
    const p: Vec = [lo[0] + (i + s[0] / cnt) * cell, lo[1] + (j + s[1] / cnt) * cell, lo[2] + (k + s[2] / cnt) * cell];
    let g: Vec = [0, 0, 0], m = 0;
    for (const e of T) {
      const d = dist(V.add(p, V.mul(e, cell * 0.3)));
      g = V.add(g, V.mul(e, d));
      m += d / 4;
    }
    g = V.norm(g);
    idx[at(i, j, k)] = pos.length / 3;
    pos.push(...V.sub(p, V.mul(g, clamp(m, -cell * 0.6, cell * 0.6))));
    nrm.push(...g);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (Math.min(a, b, c, d) >= 0) quads.push(...(flip ? [a, d, c, b] : [a, b, c, d]));
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[at(i, j, k)] < 0;
    if (a !== val[at(i + 1, j, k)] < 0) quad(idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i, j - 1, k)], !a);
    if (a !== val[at(i, j + 1, k)] < 0) quad(idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)], idx[at(i, j, k)], idx[at(i, j, k - 1)], !a);
    if (a !== val[at(i, j, k + 1)] < 0) quad(idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], idx[at(i, j, k)], idx[at(i - 1, j, k)], !a);
  }
  return { pos, nrm, quads };
}

/** the four bones that pull most at a point */
const heaviest = (w: Map<number, number>): [number, number][] => [...w].filter(([, v]) => v > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);

/** plane after plane, neighbours next to each other: what gzip packs best. unpack in src/hand/piano/skin.ts reads it. */
function pack(file: string, m: Net, bones: [number, number][][], planes: number[][], unit: number): void {
  const n = m.pos.length / 3, out: number[] = [];
  const zag = (v: number): number => (v < 0 ? -v * 2 - 1 : v * 2);
  for (let c = 0; c < 3; c++) {
    const lo: number[] = [], hi: number[] = [];
    for (let i = 0, was = 0; i < n; i++) {
      const v = Math.round(m.pos[i * 3 + c] / unit), d = zag(v - was);
      if (d > 65535) throw new Error('too fine a unit');
      lo.push(d & 255);
      hi.push(d >> 8);
      was = v;
    }
    for (const a of [lo, hi]) for (const x of a) out.push(x);
  }
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) out.push(Math.round(m.nrm[i * 3 + c] * 127) & 255);
  for (const b of bones) for (let k = 0; k < 4; k++) out.push(b[k]?.[0] ?? 0);
  for (const b of bones) {
    const all = b.reduce((s, q) => s + q[1], 0);
    for (let k = 0; k < 4; k++) out.push(Math.round(((b[k]?.[1] ?? 0) / all) * 255));
  }
  for (const p of planes) for (const x of p) out.push(x);
  const varint = (v: number): void => {
    let z = zag(v);
    while (z > 127) {
      out.push((z & 127) | 128);
      z >>>= 7;
    }
    out.push(z);
  };
  for (let q = 0, was = 0; q < m.quads.length; q += 4) {
    const [a, b, c, d] = m.quads.slice(q, q + 4);
    varint(a - was);
    varint(b - a);
    varint(c - a);
    varint(d - a);
    was = a;
  }
  const buf = Buffer.alloc(12 + out.length);
  buf.writeUInt32LE(n, 0);
  buf.writeUInt32LE(m.quads.length / 4, 4);
  buf.writeFloatLE(unit, 8);
  out.forEach((x, i) => (buf[12 + i] = x));
  const z = gzipSync(buf, { level: 9 });
  writeFileSync(new URL(`../src/hand/piano/${file}`, import.meta.url), z);
  console.log(file, n, 'points', m.quads.length / 4, 'faces', (z.length / 1024).toFixed(0), 'KB');
}

// ───────────────────────── the hand

function hand(cell: number): void {
  const B = handAtRest(), SIZE = [1, 1, 1.03, 0.98, 0.86];
  const S = (bone: number, a: Vec, b: Vec, ra: [number, number], rb: [number, number], ry?: number): Drop => ({ frame: B[bone], a, b, ra, rb, ry });
  const fingers = [0, 1, 2, 3, 4].map((f): Drop[] => {
    const b = 2 + f * 3, k = SIZE[f], [l1, l2, l3] = HAND.len[f], r = HAND.tipR[f], R = (x: number, z: number): [number, number] => [x * k, z * k];
    if (f === 0) return [
      S(b, [0, 8, -1], [0, l1 * 0.6, -1], [12.5, 13], [11.4, 12]), S(b, [0, l1 * 0.6, -1], [0, l1, 0], [11.4, 12], [10.6, 10.4]),
      S(b + 1, [0, 2, 0], [0, l2 * 0.52, 0], [10.4, 10.2], [9, 9.2]), S(b + 1, [0, l2 * 0.52, 0], [0, l2 * 0.98, 0.2], [9, 9.2], [9.9, 9]),
      S(b + 2, [0, 1, 0], [0, l3 * 0.42, -0.6], [9.9, 9], [10.2, 8.4]), S(b + 2, [0, l3 * 0.42, -0.6], [0, l3 - r * 0.86, -0.4], [10.2, 8.4], [7.4, 6.4], 7.4),
    ];
    return [
      S(b, [0, -2, -1.5], [0, l1 * 0.5, -0.6], R(9.6, 11), R(8.6, 9)), S(b, [0, l1 * 0.5, -0.6], [0, l1 * 0.97, 0.3], R(8.6, 9), R(8.9, 8.6)),
      S(b + 1, [0, 0.5, 0.3], [0, l2 * 0.56, -0.3], R(8.9, 8.6), R(7.75, 7.6)), S(b + 1, [0, l2 * 0.56, -0.3], [0, l2, 0], R(7.75, 7.6), R(7.7, 6.9)),
      S(b + 2, [0, 0.5, 0], [0, l3 * 0.45, -0.7], R(7.7, 6.9), R(7.5, 6.7)), S(b + 2, [0, l3 * 0.45, -0.7], [0, l3 - r * 0.95, -0.4], R(7.5, 6.7), R(5.9, 5.2), r * 0.95),
    ];
  });
  const palm: Drop[] = [];
  const carp = [[-13, 12], [-3, 11], [7, 11], [16, 12]];
  for (let f = 1; f < 5; f++) {
    const m = HAND.base[f];
    palm.push(S(1, [carp[f - 1][0], carp[f - 1][1], -2], [m[0], m[1] - 2, m[2] - 5], [12, 14.5], f === 4 ? [10.2, 11.6] : [11, 12.6]));
    palm.push(S(1, [m[0], m[1] - 3, m[2] - 0.2], [m[0], m[1] + 1, m[2] - 0.2], [8.6, 9.6], [8.6, 9.4]));
  }
  // the ball of the thumb, the outer edge of the hand, and the web from the thumb to the first finger
  const midThumb = V.add(B[2].o, V.add(V.mul(B[2].y, 37), V.mul(B[2].z, -2)));
  palm.push(S(1, [-13, 18, -13], [-17, 44, -14], [13, 13], [13, 11]), S(1, [20, 12, -9], [31, 56, -11], [12, 13], [11.5, 11]));
  palm.push(S(1, midThumb, [-20, 60, -5], [7, 9], [8, 9]), S(1, V.lerp(midThumb, B[2].o, 0.45), [-18, 42, -6], [9, 10], [9, 11]));
  // the webs between the fingers: skin reaches almost half way along the first bones
  const bridge = [1, 2, 3].map((f) => {
    const p = V.lerp(V.add(B[2 + f * 3].o, V.mul(B[2 + f * 3].y, 19)), V.add(B[5 + f * 3].o, V.mul(B[5 + f * 3].y, f === 3 ? 16 : 18)), 0.5);
    return S(1, V.add(V.lerp(B[2 + f * 3].o, B[5 + f * 3].o, 0.5), [0, -4, -5]), V.add(p, [0, -1, -5]), [8.5, 11], [6.4, 6.6]);
  });
  const arm = [S(0, [-1, 8, -1], [0, -16, -0.5], [25.5, 17.5], [25.5, 18]), S(0, [0, -16, -0.5], [0, -72, 0], [25.5, 18], [30, 23]), S(0, [0, -72, 0], [0, -150, 0], [30, 23], [37, 32]), S(0, [19, -13, 8.5], [18, -24, 7], [7.5, 9.5], [6.5, 8])];
  // a rolled sleeve, so that the arm ends in something and tells the hands apart
  const sleeve = [S(0, [0, -104, 0], [0, -122, 0], [39, 32.5], [40.5, 34.5], 7), S(0, [0, -126, 0], [0, -360, 0], [39, 33.5], [47, 43], 12)];
  const parts = (p: Vec): { palm: number; arm: number; F: number[]; sleeve: number } => ({ palm: melt(p, bridge, 6, melt(p, palm, 8, 1e3)), arm: melt(p, arm, 9, 1e3), F: fingers.map((s) => melt(p, s, 2.2, 1e3)), sleeve: p[1] > -80 ? 1e3 : Math.min(drop(p, sleeve[0]), drop(p, sleeve[1])) });
  const skin = (q: ReturnType<typeof parts>): number => {
    const base = smin(q.palm, q.arm, 15);
    return Math.min(base, ...q.F.map((d, f) => smin(base, d, f === 0 ? 11 : 5)));
  };
  const m = net((p) => { const q = parts(p); return Math.min(skin(q), q.sleeve); }, [-92, -285, -52], [82, 190, 42], cell);
  const bones: [number, number][][] = [], kind: number[] = [];
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: Vec = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], q = parts(p), w = new Map<number, number>();
    const put = (b: number, v: number): void => void w.set(b, (w.get(b) ?? 0) + v);
    const cloth = q.sleeve < skin(q), fore = 1 - ease((p[1] + 15) / 26);
    let f = 5;
    if (cloth || fore > 0.98) put(0, 1);
    else {
      const order = [0, 1, 2, 3, 4].sort((a, b) => q.F[a] - q.F[b]), g = order[1];
      f = order[0];
      const chain = (f: number, share: number): void => {
        const b = 2 + f * 3, { m, e } = sharesOf(B, p, f);
        const a = f === 0 ? pastJoint(B, p, b, 1, 12, 42) * ease((q.palm - q.F[0] + 14) / 24) : pastJoint(B, p, b, 1, 8, 19) * ease((14 - q.F[f]) / 9);
        put(b, share * a * (1 - m));
        put(b + 1, share * a * m * (1 - e));
        put(b + 2, share * a * m * e);
      };
      const sh = f > 0 && g > 0 && Math.abs(f - g) === 1 ? 0.5 + 0.5 * ease((q.F[g] - q.F[f]) / 9) : 1;
      chain(f, sh * (1 - fore));
      if (sh < 1) chain(g, (1 - sh) * (1 - fore));
      const sum = [...w.values()].reduce((s, v) => s + v, 0);
      put(0, fore);
      put(1, Math.max(0, 1 - sum - fore));
    }
    bones.push(heaviest(w));
    kind.push(f + (cloth ? 8 : 0));
  }
  pack('hand.bin', m, bones, [kind], 1 / 64);
}

// ───────────────────────── the person on the bench, up to the neck: the picture is about bench, elbow and forearm

function body(cell: number): void {
  const B = bodyAtRest();
  const S = (bone: number, a: Vec, b: Vec, ra: [number, number], rb: [number, number], ry?: number): Drop => ({ frame: B[bone], a, b, ra, rb, ry });
  // cloth: 0 skin, 1 shirt, 2 trousers, 3 shoe
  const groups: { bone: number; cloth: number; k: number; drops: Drop[] }[] = [
    { bone: 0, cloth: 1, k: 60, drops: [S(0, [-70, 20, 8], [70, 20, 8], [95, 100], [95, 100], 105), S(0, [-55, 190, -2], [55, 190, -2], [100, 92], [100, 92], 130), S(0, [-72, 340, -4], [72, 340, -4], [100, 108], [100, 108], 125), S(0, [-128, 446, 6], [128, 446, 6], [58, 54], [58, 54], 48), S(0, [0, 455, 6], [0, 512, 2], [70, 62], [58, 58], 34)] },
    { bone: 2, cloth: 1, k: 30, drops: [S(2, [0, 0, 0], [0, 150, 0], [58, 60], [50, 52]), S(2, [0, 150, 0], [0, 290, 0], [50, 52], [45, 47])] },
    { bone: 3, cloth: 1, k: 24, drops: [S(3, [0, 0, 0], [0, 70, 0], [46, 47], [47, 46]), S(3, [0, 70, 0], [0, 128, 0], [47, 46], [42, 38], 14)] },
    { bone: 1, cloth: 0, k: 20, drops: [S(1, [0, -30, 12], [0, 130, 0], [50, 52], [48, 51])] },
    { bone: 4, cloth: 2, k: 40, drops: [S(4, [0, 0, 0], [0, 200, 0], [88, 88], [78, 76]), S(4, [0, 200, 0], [0, 425, 0], [78, 76], [62, 62])] },
    { bone: 0, cloth: 2, k: 40, drops: [S(0, [-60, -20, 6], [60, -20, 6], [112, 112], [112, 112], 74)] },
    { bone: 5, cloth: 2, k: 30, drops: [S(5, [0, 0, 0], [0, 180, 0], [62, 62], [58, 60]), S(5, [0, 180, 0], [0, 384, 0], [58, 60], [56, 58], 20)] },
    { bone: 6, cloth: 3, k: 24, drops: [S(6, [0, -40, -44], [0, 40, -48], [36, 34], [41, 30]), S(6, [0, 40, -48], [0, 150, -58], [41, 30], [40, 21])] },
    { bone: 5, cloth: 0, k: 5, drops: [S(5, [0, 384, 0], [0, 410, 0], [34, 36], [34, 36])] },
  ];
  const each = (p: Vec): number[] => groups.map((g) => g.drops.reduce((d, s) => smin(d, drop(p, s), g.k), 1e4));
  const dist = (p: Vec): number => {
    const d = each(p), trunk = smin(smin(d[0], d[1], 34), d[2], 22), legs = smin(smin(d[4], d[5], 40), d[6], 26);
    return Math.min(trunk, d[3], legs, d[7], d[8]);
  };
  const m = net(dist, [-330, -760, -750], [330, 130, 470], cell);
  const across = (p: Vec, bone: number, prev: number, r: number): number => pastJoint(B, p, bone, prev, r, 2 * r);
  const bones: [number, number][][] = [], cloth: number[][] = [[], [], [], []];
  for (let i = 0; i < m.pos.length; i += 3) {
    const p: Vec = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], d = each(p);
    const g = d.indexOf(Math.min(...d)), w = new Map<number, number>();
    const put = (b: number, v: number): void => void w.set(b, (w.get(b) ?? 0) + v);
    const { bone, cloth: c } = groups[g];
    if (bone === 2 || bone === 3) {
      const e = across(p, 3, 2, 42), s = ease((d[0] - Math.min(d[1], d[2]) + 30) / 70);
      put(0, 1 - s); put(2, s * (1 - e)); put(3, s * e);
    } else if (bone === 0 && c === 1) {
      const s = ease((d[0] - d[1] + 30) / 70);
      put(0, 1 - s); put(2, s);
    } else if (c === 2) {
      const h = ease((d[5] - d[4] + 40) / 90), k = across(p, 5, 4, 60);
      put(0, 1 - h); put(4, h * (1 - k)); put(5, h * k);
    } else put(bone, 1);
    bones.push(heaviest(w));
    // how far each cloth is from here: the painter draws the seam where two of them are equally near
    for (let k = 0; k < 4; k++) cloth[k].push(Math.round((Math.min(90, ...groups.map((q, j) => (q.cloth === k ? Math.max(-90, d[j]) : 90))) + 95) / 0.75));
  }
  pack('body.bin', m, bones, cloth, 1 / 16);
}

hand(Number(process.argv[2]) || 2.3);
body(12);
