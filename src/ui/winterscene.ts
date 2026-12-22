/**
 * The picture on the winter shelf: snow on the fields behind the coast, late in the afternoon. The sun stands low
 * over a wood in the mist, the bare trees throw long blue shadows toward the one who looks, the lighthouse has lit
 * its lamp, and somebody has already walked across. It is painted once for the size it is shown in and stands still.
 */
import { blot, clamp, css, finish, GLOW, grain, hash, land, mist, mix, noise, painted, pigment, prng, rgbs, rough, shape, stain, Surface, TAU, wash, type Pt, type RGB } from './scene';

const C = rgbs({
  paper: '#f8f1e6',
  high: '#8ba3c4',
  mid: '#c3c6d8',
  warm: '#f3c7a0',
  rose: '#e5a996',
  disc: '#fff7e4',
  farWood: '#a3aecb',
  wood: '#6f82aa',
  near: '#475a84',
  bark: '#33354c',
  snow: '#f6f6f8',
  lit: '#fde9d4',
  shade: '#a9bbd8',
  deep: '#6f8abb',
});

/** A bare tree that forks into fine twigs; snow lies along the upper side of what is thick enough to carry it. */
function tree(ctx: CanvasRenderingContext2D, x: number, foot: number, tall: number, c: RGB, seed: number, snow: number): void {
  const r = prng(seed);
  const limbs: { a: Pt; m: Pt; b: Pt; w: number }[] = [];
  const grow = (a: Pt, dir: number, len: number, w: number, level: number): void => {
    const bend = dir + (r() - 0.5) * 0.35;
    const m: Pt = [a[0] + Math.cos(dir) * len * 0.5, a[1] + Math.sin(dir) * len * 0.5];
    const b: Pt = [m[0] + Math.cos(bend) * len * 0.5, m[1] + Math.sin(bend) * len * 0.5];
    limbs.push({ a, m, b, w });
    if (level >= 7 || len < 2.4) return;
    // one bough goes on, others leave it to the sides; the outer ones reach up again
    const up = -Math.PI / 2;
    const side = r() < 0.5 ? -1 : 1;
    grow(b, bend * 0.86 + up * 0.14 + (r() - 0.5) * 0.3, len * (0.74 + 0.12 * r()), w * 0.74, level + 1);
    const turn = 0.45 + 0.45 * r();
    grow(b, (bend + side * turn) * 0.9 + up * 0.1, len * (0.6 + 0.18 * r()), w * 0.56, level + 1);
    if (level > 0 && r() < 0.55) grow(m, (bend - side * (0.55 + 0.4 * r())) * 0.9 + up * 0.1, len * (0.5 + 0.16 * r()), w * 0.42, level + 2);
  };
  grow([x, foot], -Math.PI / 2 + (r() - 0.5) * 0.14, tall * 0.24, tall * 0.036, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // the trunk widens into the ground
  ctx.fillStyle = css(c);
  const t = tall * 0.018;
  shape(ctx, [[x - t * 2.2, foot + 2], [x - t * 1.15, foot - tall * 0.05], [x - t * 0.9, foot - tall * 0.12], [x + t * 0.9, foot - tall * 0.12], [x + t * 1.15, foot - tall * 0.05], [x + t * 2.4, foot + 2]]);
  ctx.fill();
  for (const { a, m, b, w } of limbs) {
    ctx.strokeStyle = css(mix(c, C.wood, clamp(0.34 - w * 0.12)), w < 0.5 ? 0.72 : 1);
    ctx.lineWidth = Math.max(0.42, w);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(m[0], m[1], b[0], b[1]);
    ctx.stroke();
  }
  if (!snow) return;
  for (const { a, m, b, w } of limbs) {
    // only where it can lie: the bough is not too steep
    const flat = Math.abs(b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    if (w < 0.55 || flat < 0.4) continue;
    const up = w * 0.42 + 0.25;
    ctx.strokeStyle = css(C.snow, snow * (0.55 + 0.45 * flat));
    ctx.lineWidth = Math.max(0.5, w * 0.5);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - up);
    ctx.quadraticCurveTo(m[0], m[1] - up, b[0], b[1] - up);
    ctx.stroke();
  }
}

/** A fir in a wood seen from afar: a ragged spire, its boughs hanging a little. */
function fir(ctx: CanvasRenderingContext2D, x: number, foot: number, tall: number, c: RGB, r: () => number): void {
  const wide = tall * (0.17 + 0.06 * r());
  const n = 6 + Math.floor(r() * 3);
  const right: Pt[] = [];
  const left: Pt[] = [];
  for (let k = 1; k <= n; k++) {
    const y = foot - tall + tall * 0.94 * (k / n);
    const w = wide * Math.pow(k / n, 0.85);
    right.push([x + w * (0.8 + 0.4 * r()), y + tall * 0.02], [x + w * 0.45, y - tall * 0.015]);
    left.push([x - w * (0.8 + 0.4 * r()), y + tall * 0.02], [x - w * 0.45, y - tall * 0.015]);
  }
  ctx.fillStyle = css(c);
  shape(ctx, [[x, foot - tall], ...right, [x, foot + 2], ...left.reverse()]);
  ctx.fill();
}

/** Paints the picture into a canvas that has its size from the page; false while it has none. */
export function paintWinter(canvas: HTMLCanvasElement): boolean {
  if (canvas.clientWidth < 20 || canvas.clientHeight < 20) return false;
  const s = new Surface(canvas, 162, 0.4, 3);
  s.fit();
  const ctx = s.begin();
  const { w: W, h: H } = s;
  const r = prng(12);
  const skyline = H * 0.6;
  const sun: Pt = [W * 0.35, skyline - H * 0.13];

  ctx.fillStyle = css(C.paper);
  ctx.fillRect(0, 0, W, H);
  // the sky: cold above, warm where the sun goes down
  wash(ctx, [[-40, -40], [W + 40, -40], [W + 40, skyline + 12], [-40, skyline + 12]], C.mid, 0.72, 18, r, 12);
  wash(ctx, [[-40, -60], [W + 40, -60], [W + 40, H * 0.3], [W * 0.7, H * 0.26], [W * 0.4, H * 0.2], [W * 0.2, H * 0.2], [-40, H * 0.27]], C.high, 0.55, 22, r, 18);
  wash(ctx, [[-40, -60], [W + 40, -60], [W + 40, H * 0.16], [W * 0.5, H * 0.08], [-40, H * 0.12]], C.high, 0.6, 26, r, 18);
  mist(ctx, -10, W + 10, H * 0.52, H * 0.02, C.high, 0.5);
  blot(ctx, W * 0.86, H * 0.2, W * 0.26, H * 0.16, C.high, 0.42, 20, r);
  blot(ctx, sun[0], skyline - 2, W * 0.5, H * 0.17, C.warm, 0.85, 16, r, 18);
  blot(ctx, sun[0] + W * 0.12, skyline - H * 0.2, W * 0.26, H * 0.035, C.rose, 0.4, 8, r);
  blot(ctx, sun[0] - W * 0.2, skyline - H * 0.27, W * 0.17, H * 0.025, C.rose, 0.34, 7, r);
  blot(ctx, W * 0.72, skyline - H * 0.1, W * 0.2, H * 0.028, C.rose, 0.3, 7, r);
  stain(ctx, sun[0], sun[1], H * 0.42, C.lit, 0.75);
  const dr = H * 0.062;
  const rim: Pt[] = [];
  for (let i = 0; i < 40; i++) rim.push([sun[0] + Math.cos((i / 40) * TAU) * dr, sun[1] + Math.sin((i / 40) * TAU) * dr]);
  ctx.fillStyle = css(C.disc);
  shape(ctx, rough(rim, 1, 0.8, r));
  ctx.fill();

  // far hills, and on the last of them, where the sea begins, the lighthouse
  const hills = noise(21);
  ctx.fillStyle = css(mix(C.farWood, C.mid, 0.45), 0.8);
  land(ctx, -10, W + 10, skyline + 14, (x) => skyline - H * 0.045 - H * 0.05 * hills(x / 74), 4);
  ctx.fill();
  const lx = W * 0.185;
  const ly = skyline - H * 0.045 - H * 0.05 * hills(lx / 74) + 1;
  const k = H / 217;
  // the tower stands against the light: a dark shape, and its lamp
  ctx.fillStyle = css(mix(C.wood, C.near, 0.5));
  shape(ctx, [[lx - 2.7 * k, ly + 2], [lx - 1.7 * k, ly - 19 * k], [lx + 1.7 * k, ly - 19 * k], [lx + 2.7 * k, ly + 2]]);
  ctx.fill();
  ctx.fillRect(lx - 2.6 * k, ly - 20 * k, 5.2 * k, 1.1 * k);
  shape(ctx, [[lx - 2.1 * k, ly - 23.4 * k], [lx, ly - 25.8 * k], [lx + 2.1 * k, ly - 23.4 * k]]);
  ctx.fill();
  stain(ctx, lx, ly - 21.7 * k, 8 * k, GLOW, 0.9);
  ctx.fillStyle = css(C.disc);
  ctx.fillRect(lx - 1.4 * k, ly - 23.2 * k, 2.8 * k, 3 * k);

  // two rows of wood, the further one paler, their feet in the mist
  for (const [depth, c, n, tall] of [[0, C.farWood, 90, 0.13], [1, C.wood, 74, 0.17]] as [number, RGB, number, number][]) {
    const wood = noise(40 + depth);
    for (let i = 0; i < n; i++) {
      const x = ((i + r()) / n) * (W + 20) - 10;
      // the wood opens where the sun stands
      const gap = clamp((Math.abs(x - sun[0]) - W * (0.05 + 0.1 * depth)) / (W * 0.14));
      const t = H * tall * (0.55 + 0.45 * r()) * (0.75 + 0.35 * wood(x / 60)) * (0.3 + 0.7 * gap);
      if (gap > 0.05 || depth === 0) fir(ctx, x, skyline + 5 + depth * 3, t, c, r);
    }
    mist(ctx, -10, W + 10, skyline - H * (0.09 - 0.02 * depth), skyline + 9, mix(C.lit, C.mid, 0.3), depth ? 0.66 : 0.8);
  }

  // the snow: three drifts, each lit along its crest and blue in its hollow
  const drifts = [
    { y: skyline + H * 0.03, rise: H * 0.012, len: 120, seed: 3, a: 0.5 },
    { y: skyline + H * 0.12, rise: H * 0.03, len: 150, seed: 5, a: 0.62 },
    { y: skyline + H * 0.26, rise: H * 0.045, len: 210, seed: 8, a: 0.8 },
  ];
  drifts.forEach((d, i) => {
    const line = noise(d.seed);
    const top = (x: number): number => d.y - d.rise * line(x / d.len) * 2;
    const next = drifts[i + 1]?.y ?? H * 1.12;
    ctx.save();
    land(ctx, -10, W + 10, H + 10, top, 4);
    ctx.clip();
    const g = ctx.createLinearGradient(0, d.y - d.rise, 0, next + H * 0.02);
    g.addColorStop(0, css(mix(C.snow, C.lit, 0.7 - 0.2 * i)));
    g.addColorStop(0.3, css(mix(C.snow, C.shade, 0.12 + 0.05 * i)));
    g.addColorStop(1, css(mix(C.snow, C.shade, d.a)));
    ctx.fillStyle = g;
    ctx.fillRect(-10, 0, W + 20, H + 10);
    // where the wash pooled
    for (let q = 0; q < 5; q++) blot(ctx, W * r(), d.y + (next - d.y) * (0.45 + 0.5 * r()), W * (0.08 + 0.12 * r()), H * (0.012 + 0.018 * r()) * (1 + i * 0.5), q % 2 ? C.shade : C.deep, q % 2 ? 0.36 : 0.16, 9, r, 14);
    stain(ctx, sun[0], d.y - 4, W * (0.22 - 0.04 * i), C.lit, 0.75 - 0.2 * i);
    ctx.restore();
  });

  // what stands in the snow: where, how tall, how dark. Its shadow falls away from the sun, toward the viewer.
  const trees = [
    { x: 0.6, y: 0.7, tall: 0.24, c: C.wood, seed: 31, snow: 0 },
    { x: 0.05, y: 0.75, tall: 0.42, c: mix(C.near, C.bark, 0.3), seed: 14, snow: 0.5 },
    { x: 0.68, y: 0.75, tall: 0.44, c: mix(C.near, C.bark, 0.35), seed: 23, snow: 0.55 },
    { x: 0.85, y: 0.86, tall: 0.88, c: C.bark, seed: 71, snow: 0.95 },
  ];
  for (const t of trees) {
    const x = W * t.x;
    const y = H * t.y;
    const len = H * t.tall * 0.62;
    const away = (x - sun[0]) / (y - sun[1]);
    const w = H * t.tall * 0.02;
    const ex = x + away * len;
    const ey = y + len;
    const g = ctx.createLinearGradient(x, y, ex, ey);
    g.addColorStop(0, css(C.deep, 0.62));
    g.addColorStop(1, css(C.deep, 0));
    ctx.strokeStyle = g;
    ctx.lineCap = 'butt';
    const sr = prng(t.seed + 5);
    const cast = (ax: number, ay: number, bx: number, by: number, width: number): void => {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) / 2 + (sr() - 0.5) * 6, (ay + by) / 2, bx, by);
      ctx.stroke();
    };
    cast(x, y, ex, ey, w * 2.6);
    for (let q = 0; q < 9; q++) {
      const f = 0.3 + 0.6 * sr();
      const ax = x + (ex - x) * f;
      const ay = y + (ey - y) * f;
      const l = len * (0.14 + 0.3 * sr());
      const off = (q % 2 ? 1 : -1) * (0.3 + 0.5 * sr());
      cast(ax, ay, ax + (away + off) * l * 0.8, ay + l * 0.6, w * (0.4 + 0.7 * sr()));
    }
    tree(ctx, x, y, H * t.tall, t.c, t.seed, t.snow);
    // the snow has drifted against the trunk
    blot(ctx, x - w * 1.1, y + w * 0.7, w * 2.6, w * 0.6, C.snow, 0.75, 1.4, r, 7);
  }

  // the tracks of the one who went before: across the snow, toward the light
  for (let i = 0; i < 30; i++) {
    const t = i / 29;
    const d = Math.pow(1 - t, 1.9);
    const y = skyline + H * 0.045 + (H * 0.4) * d;
    const x = W * (0.29 + 0.17 * d) + 18 * Math.sin(t * 5) * (0.2 + d) + (i % 2 ? 1 : -1) * 3.4 * (0.12 + d);
    const z = 0.22 + 1.05 * d;
    ctx.fillStyle = css(C.deep, 0.35 + 0.35 * d);
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5 * z, 1.35 * z, 0.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(C.snow, 0.7);
    ctx.beginPath();
    ctx.ellipse(x - 0.5 * z, y + 1.3 * z, 2.2 * z, 0.5 * z, 0.2, 0, TAU);
    ctx.fill();
  }

  // dry grass that the snow has not covered
  ctx.lineCap = 'round';
  for (const [gx, gy, n] of [[0.17, 0.93, 13], [0.63, 0.96, 10], [0.95, 0.95, 12]] as [number, number, number][]) {
    for (let i = 0; i < n; i++) {
      const x = W * gx + (r() - 0.5) * 24;
      const y = H * gy + (r() - 0.5) * 3;
      const tall = H * (0.03 + 0.06 * r());
      const lean = (r() - 0.35) * 9;
      ctx.strokeStyle = css(mix(C.bark, C.rose, 0.35 * r()), 0.75);
      ctx.lineWidth = 0.5 + 0.4 * r();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean * 0.2, y - tall * 0.6, x + lean, y - tall);
      ctx.stroke();
    }
  }

  // two crows over the wood
  ctx.strokeStyle = css(C.bark, 0.85);
  for (const [bx, by, z] of [[0.52, 0.27, 1], [0.56, 0.235, 0.72]] as [number, number, number][]) {
    ctx.lineWidth = 1.1 * z;
    ctx.beginPath();
    ctx.moveTo(W * bx - 5.5 * z, H * by - 1.8 * z);
    ctx.quadraticCurveTo(W * bx - 2 * z, H * by - 2.6 * z, W * bx, H * by);
    ctx.quadraticCurveTo(W * bx + 2.4 * z, H * by - 3.2 * z, W * bx + 6 * z, H * by - 1.2 * z);
    ctx.stroke();
  }

  // the first flakes
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = css(C.snow, 0.35 + 0.5 * hash(i, 4));
    ctx.beginPath();
    ctx.arc(W * hash(i, 1), H * hash(i, 2), 0.45 + 0.75 * hash(i, 3), 0, TAU);
    ctx.fill();
  }

  finish(s, grain(), pigment());

  // the edge of the wash: it dries unevenly, and past it is bare paper
  const m = 7;
  const edge = painted(W, H, s.px, (x) => wash(x, [[m, m], [W * 0.33, m - 2], [W * 0.66, m + 1], [W - m, m], [W - m, H * 0.5], [W - m, H - m], [W * 0.6, H - m + 1], [W * 0.3, H - m - 1], [m, H - m], [m - 1, H * 0.5]], C.paper, 0.97, 7, prng(77), 14));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(edge, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  return true;
}
