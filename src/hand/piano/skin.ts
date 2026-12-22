/**
 * The skin over the bones, and the body on the bench: nets of a few thousand points, each tied to the bones near it.
 *
 * Modelling them takes some seconds of arithmetic (soft shapes laid along every bone, melted together, a net drawn
 * over them), so that is done once, by `npx vite-node scripts/handskin.ts`, and the result lies beside this file:
 * hand.bin and body.bin, packed small. Here they are only unpacked, in a few milliseconds. The pose a net was modelled
 * in is not stored but worked out again, by the same function for the sculptor and for the painter: change it, and
 * the script has to run again.
 */
import { bonesOf, clamp, DEG, ease, HAND, reach, rotHand, STYLES, toLocal, V, type Frame, type Vec } from './skeleton';
import bodyUrl from './body.bin?url';
import handUrl from './hand.bin?url';

export interface Mesh {
  pos: Float32Array;
  nrm: Float32Array;
  /** four bones for each point, and how much each of them pulls */
  bi: Uint8Array;
  bw: Float32Array;
  /** hand: finger (5 = none), then the place along, across and out of it. Body: 9, then how far shirt, trousers and shoes are */
  aux: Float32Array;
  /** hand: 0 skin, 1 sleeve. Body: how far the skin is */
  mat: Float32Array;
  tri: Uint32Array;
  /** the thumb's own faces, last in the list, so that it can be drawn once more by itself */
  thumbFrom: number;
  thumbCount: number;
  /** the bones in the pose the net was modelled in */
  rest: Frame[];
}

/** the pose the hand is modelled in: every joint about half way through what it does at the keys */
export function handAtRest(): Frame[] {
  const spread = [0, -14, -2, 9.5, 22];
  const F: Frame = { o: [0, 0, 0], ...rotHand(0, 0, 0) };
  const fingers = [0, 1, 2, 3, 4].map((f) => {
    if (f === 0) return bonesOf(reach(0, [-60, 107, -30], STYLES.arch));
    const u: Vec = [Math.sin(spread[f] * DEG), Math.cos(spread[f] * DEG), 0];
    const n: Vec = [Math.sin(HAND.roll[f] * DEG), 0, Math.cos(HAND.roll[f] * DEG)];
    return bonesOf({ f, u, n: V.norm(V.sub(n, V.mul(u, V.dot(n, u)))), knuckle: 14, middle: 38, end: 8 });
  });
  return [F, F, ...fingers.flat()];
}

/** how far a point is past a joint, along the direction half way between the two bones, faded over the joint */
export function pastJoint(B: Frame[], p: Vec, bone: number, prev: number, from: number, wide: number): number {
  return ease((V.dot(V.sub(p, B[bone].o), V.norm(V.add(B[bone].y, B[prev].y))) + from) / wide);
}
/** the shares of a finger's middle and end bone in a point of its skin */
export function sharesOf(B: Frame[], p: Vec, f: number): { m: number; e: number } {
  const b = 2 + f * 3;
  return { m: pastJoint(B, p, b + 1, b, f ? 6 : 8, f ? 12 : 16), e: pastJoint(B, p, b + 2, b + 1, f ? 5 : 6, f ? 10 : 12) };
}

const zip = (n: number): number => (n >>> 1) ^ -(n & 1);
/** What the script wrote: numbers of points and four-cornered faces, then plane after plane. See scripts/handskin.ts. */
export function unpack(buf: ArrayBuffer, rest: Frame[], hand: boolean): Mesh {
  const u8 = new Uint8Array(buf), head = new DataView(buf);
  const n = head.getUint32(0, true), quads = head.getUint32(4, true), unit = head.getFloat32(8, true);
  let at = 12;
  const plane = (k = 1): Uint8Array => u8.subarray(at, (at += n * k));
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), bw = new Float32Array(n * 4), aux = new Float32Array(n * 4), mat = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    const lo = plane(), hi = plane();
    for (let i = 0, v = 0; i < n; i++) {
      v += zip(lo[i] | (hi[i] << 8));
      pos[i * 3 + c] = v * unit;
    }
  }
  for (let c = 0; c < 3; c++) {
    const a = plane();
    for (let i = 0; i < n; i++) nrm[i * 3 + c] = ((a[i] << 24) >> 24) / 127;
  }
  const bi = plane(4).slice(), share = plane(4);
  for (let i = 0; i < n * 4; i += 4) {
    const all = share[i] + share[i + 1] + share[i + 2] + share[i + 3] || 1;
    for (let k = 0; k < 4; k++) bw[i + k] = share[i + k] / all;
  }
  const kind = plane();
  if (hand)
    for (let i = 0; i < n; i++) {
      const f = kind[i] & 7;
      mat[i] = kind[i] >> 3;
      aux.set([f, -50, 0, 0], i * 4);
      if (f > 4) continue;
      // where the point lies along, across and above its finger: the folds, the flush and the nail are painted by it
      const p: Vec = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], b = 2 + f * 3, L = HAND.len[f];
      const { m, e } = sharesOf(rest, p, f), w = [1 - m, m * (1 - e), m * e];
      for (let k = 0; k < 3; k++) {
        if (!w[k]) continue;
        const l = toLocal(rest[b + k], rest[b + k].o, p);
        aux[i * 4 + 1] += w[k] * ((k > 0 ? L[0] : 0) + (k > 1 ? L[1] : 0) + l[1]);
        aux[i * 4 + 2] += w[k] * l[0];
        aux[i * 4 + 3] += w[k] * l[2];
      }
      aux[i * 4 + 1] += 50;
    }
  else {
    const d = [0, 1, 2].map(() => plane());
    for (let i = 0; i < n; i++) {
      mat[i] = kind[i] * 0.75 - 95;
      aux.set([9, d[0][i] * 0.75 - 95, d[1][i] * 0.75 - 95, d[2][i] * 0.75 - 95], i * 4);
    }
  }
  const next = (): number => {
    let v = 0, s = 0, b = 0;
    do {
      b = u8[at++];
      v |= (b & 127) << s;
      s += 7;
    } while (b & 128);
    return zip(v);
  };
  const body: number[] = [], thumb: number[] = [];
  const own = (v: number): boolean => aux[v * 4] === 0 && mat[v] === 0 && aux[v * 4 + 1] > HAND.len[0][0] * 0.72;
  for (let q = 0, a = 0; q < quads; q++) {
    a += next();
    const b = a + next(), c = a + next(), d = a + next();
    for (const t of [[a, b, c], [a, c, d]]) (hand && t.every(own) ? thumb : body).push(...t);
  }
  return { pos, nrm, bi, bw, aux, mat, tri: Uint32Array.from(body.concat(thumb)), thumbFrom: body.length, thumbCount: thumb.length, rest };
}

async function load(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export const loadHand = async (): Promise<Mesh> => unpack(await load(handUrl), handAtRest(), true);
export const loadBody = async (rest: Frame[]): Promise<Mesh> => unpack(await load(bodyUrl), rest, false);

/** the bones of the person on the bench */
export const BODY = { torso: 470, upper: 292, fore: 252, thigh: 425, shank: 415, ankle: 82 };
/** Where somebody sits: the height of the seat (mm under the keys), how far back the hips are, how far the back leans. */
export interface Seat {
  seat: number;
  hipY: number;
  lean: number;
}
export interface Sitting {
  bones: Frame[];
  elbow: Vec;
  shoulder: Vec;
}
const frame = (o: Vec, along: Vec): Frame => {
  const y = V.norm(along), z = V.norm(V.cross([1, 0, 0], y));
  return { o, x: V.cross(y, z), y, z };
};
/** two bones from a to b, bending towards hint: where the joint between them lies */
function joint(a: Vec, b: Vec, la: number, lb: number, hint: Vec): Vec {
  const d = V.sub(b, a), D = clamp(V.len(d), 20, la + lb - 1), u = V.norm(d);
  const h = V.norm(V.sub(hint, V.mul(u, V.dot(hint, u)))), x = (la * la - lb * lb + D * D) / (2 * D);
  return V.add(a, V.add(V.mul(u, x), V.mul(h, Math.sqrt(Math.max(0, la * la - x * x)))));
}
/** Trunk, neck, upper arm, forearm, thigh, shank, foot, for a seat and for where the wrist has to be. */
export function sit({ seat, hipY, lean }: Seat, wrist: Vec, midX: number): Sitting {
  const hip: Vec = [midX, hipY, seat + 88], up: Vec = [0, Math.sin(lean * DEG), Math.cos(lean * DEG)];
  const top = V.add(hip, V.mul(up, BODY.torso)), shoulder = V.add(top, [178, 14, -12]);
  const elbow = joint(shoulder, wrist, BODY.upper, BODY.fore, [0.34, -0.5, -0.8]);
  const hipR = V.add(hip, [88, 10, -8]), ankle: Vec = [midX + 105, clamp(hipY + 385, -200, -62), -730 + BODY.ankle];
  const knee = joint(hipR, ankle, BODY.thigh, BODY.shank, [0, 0.6, 0.8]);
  return {
    elbow,
    shoulder,
    bones: [frame(hip, up), frame(V.add(top, V.mul(up, 34)), [0, Math.sin((lean + 8) * DEG), Math.cos((lean + 8) * DEG)]), frame(shoulder, V.sub(elbow, shoulder)), frame(elbow, V.sub(wrist, elbow)), frame(hipR, V.sub(knee, hipR)), frame(knee, V.sub(ankle, knee)), frame(ankle, [0, 1, -0.02])],
  };
}
/** the seat the body is modelled on */
export const bodyAtRest = (): Frame[] => sit({ seat: -240, hipY: -480, lean: 5 }, [70, -108, 43], -40).bones;
