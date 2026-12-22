/**
 * The plucking and the strumming hand, close up: one string with the pick, down and up in turn, thumb and three fingers,
 * the edge of the hand on the strings, the muted strum, and the peg that is turned while its string rings.
 *
 * Every movement is one line over time (where the tip of the pick is, how far a finger is through its stroke). From it
 * come the pose of the whole hand, the string that is drawn along and let go, and the sound: they cannot drift apart,
 * because a string sounds at the moment the same line passes its place.
 *
 * What the pictures say is how something is done, never that the player does it: nobody here sees a hand. The hand is a
 * real one with skin and nails (pluckview.ts); where it stands is worked out in pluckhand.ts.
 */
import { L } from '../core/i18n';
import type { Clip, Look, Sound, Stop } from '../ui/handstage';
import { clamp, ease, lerp } from '../ui/scene';
import { SCALE, stringV } from './bodymodel';
import { AT, fingerAt, fingerHand, flatHand, HEIGHT, moved, muting, OWN, pickHand, stringAt, V, type Bend, type Posed, type Vec } from './pluckhand';
import { HAND } from './piano/skeleton';
import { button, buttonBox, headBox, paintHead, pegHand } from './pluckpeg';
import { awaited, disc, handReady, neckBox, paintHands, paintSheet, viewOf, type Strings, type View } from './pluckview';
import { arrow, begin, blue, facing, mirrorNote, note, turned } from './sheet';
import { lay, layer, PAL, rgba, runOut, settle, type P2 } from './wash';

export { handReady };

/** The open strings, from the low E up, and E minor as the other hand holds it. */
const OPEN = [40, 45, 50, 55, 59, 64];
const EM = [40, 47, 52, 55, 59, 64];
/** How deep the tip of the pick is among the strings, above the top. */
const DEEP = HEIGHT - 2.5;
const NAMES = (): string[] => ['E', 'A', 'D', 'G', L('B', 'H'), 'e'];

/* ------------------------------------------------------------------ lines over time */
/** A value that rests at each of its marks and moves softly from one to the next. */
const line = (...marks: [number, number][]) => (t: number): number => {
  if (t <= marks[0][0]) return marks[0][1];
  for (let i = 1; i < marks.length; i++) {
    const [a, x] = marks[i - 1];
    const [b, y] = marks[i];
    if (t <= b) return lerp(x, y, ease((t - a) / Math.max(1e-6, b - a)));
  }
  return marks[marks.length - 1][1];
};
/** A string meeting the pick: touched at `on`, let go at `t`. dir: -1 on the way down, towards the thin strings, 1 on the way up. */
interface Hit {
  s: number;
  dir: 1 | -1;
  on: number;
  t: number;
}
/** How near the tip has to be to touch a string, and how far the string goes along before it slips off, in millimetres. */
const TOUCHES = 0.9;
const SLIPS = 1.2;
/** When a tip whose way across the strings is v(t) touches string s and lets go of it, on its way between two moments. */
function hit(v: (t: number) => number, s: number, dir: 1 | -1, from: number, to: number, u = AT): Hit {
  const at = (x: number): number => {
    let [a, b] = [from, to];
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if ((v(m) - x) * dir < 0) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };
  return { s, dir, on: at(stringV(s, u) - TOUCHES * dir), t: at(stringV(s, u) + SLIPS * dir) };
}
/** What the strings do at a moment: drawn along by the pick, or swinging by themselves. dies: how quickly a string dies away. */
function strung(hits: Hit[], v: (t: number) => number, t: number, u = AT, dies: (h: Hit) => number = () => 1.1, big = 2.6): Strings {
  const swing = [0, 0, 0, 0, 0, 0];
  let pull: Strings['pull'] = null;
  for (const h of hits) {
    if (t >= h.t) swing[h.s] = big * Math.exp(-(t - h.t) * dies(h)); // the last stroke counts
    else if (t >= h.on) {
      swing[h.s] = 0;
      pull = { s: h.s, u, dv: v(t) - stringV(h.s, u) + TOUCHES * h.dir, dw: 0 };
    }
  }
  return { swing, pull };
}

/* ------------------------------------------------------------------ where the picture stands on the sheet */
const narrow = (look: Look): boolean => look.w < 700;
/** A row under the picture, read from left to right: what comes when. */
interface Cell {
  text?: string;
  dir?: 'D' | 'U';
  t: number;
}
function rowOf(look: Look): { top: number; h: number } {
  const h = clamp(look.h * 0.17, 54, 78);
  return { top: look.h - h, h };
}
function paintRow(g: CanvasRenderingContext2D, look: Look, cells: Cell[], t: number, till: number): void {
  const { top, h } = rowOf(look);
  const step = Math.min((look.w - 20) / cells.length, 74);
  const x0 = look.w / 2 - (step * cells.length) / 2;
  const now = t < till ? cells.filter((c) => t >= c.t - 0.06).length - 1 : -1;
  cells.forEach((c, i) => {
    const x = x0 + (i + 0.5) * step;
    const on = i === now;
    const both = !!c.dir && !!c.text;
    const y = top + h * (both ? 0.36 : 0.5);
    if (on) {
      g.beginPath();
      g.arc(x, y, Math.min(step * 0.46, h * (both ? 0.33 : 0.42)), 0, Math.PI * 2);
      g.fillStyle = PAL.now;
      g.fill();
    }
    const color = on ? '#fbf5ea' : PAL.text;
    if (c.dir) {
      const l = h * (both ? 0.2 : 0.26);
      const m = c.dir === 'D' ? 1 : -1;
      g.strokeStyle = g.fillStyle = color;
      g.lineCap = 'round';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(x, y - l * m);
      g.lineTo(x, y + l * 0.5 * m);
      g.stroke();
      g.beginPath();
      g.moveTo(x, y + l * 1.1 * m);
      g.lineTo(x - l * 0.55, y + l * 0.2 * m);
      g.lineTo(x + l * 0.55, y + l * 0.2 * m);
      g.closePath();
      g.fill();
    }
    if (c.text) {
      g.font = `700 ${h * (both ? 0.27 : 0.42)}px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = both ? (on ? PAL.now : PAL.muted) : color;
      g.fillText(c.text, x, both ? top + h * 0.84 : y + 1);
    }
  });
}
/** The names of the strings where they leave the picture on the left; lit: the ones that sound. */
function nameStrings(g: CanvasRenderingContext2D, look: Look, v: View, x: number, lit: readonly number[], owner?: string[]): void {
  const size = clamp(9.2 * v.k * 0.8, 12, 17);
  NAMES().forEach((n, s) => {
    // the place along the string where it reaches this x
    const [a, b] = [v.at(stringAt(s, 0)), v.at(stringAt(s, SCALE))];
    const y = a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    const on = lit.includes(s);
    g.save();
    g.font = `700 ${size}px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(247,241,232,.95)';
    const X = turned(look, x - 9);
    g.strokeText(n, X, y);
    g.fillStyle = on ? PAL.now : PAL.muted;
    g.fillText(n, X, y);
    if (owner) {
      const W = turned(look, x - 9 - size * 1.35);
      g.strokeText(owner[s], W, y);
      g.fillStyle = PAL.now;
      g.fillText(owner[s], W, y);
    }
    g.restore();
  });
}

/* ------------------------------------------------------------------ one string with the pick */
/** The view of the hand with the pick: from the side of the neck, a little from above, so that thumb, pick and index finger are seen. */
function pickView(look: Look, top: number, k: number, centre: Vec = [104, 6, 34]): View {
  return narrow(look) ? viewOf(56, 15, -20, k, centre, [look.w * 0.4, top * 0.52]) : viewOf(56, 15, -20, k, centre, [look.w * 0.5, top * 0.52]);
}
const fading = (look: Look, bottom: number): { left: P2; right: P2; bottom: P2 } => ({
  left: narrow(look) ? [40, 14] : [look.w * 0.5 - 330, look.w * 0.5 - 420],
  right: narrow(look) ? [look.w - 26, look.w] : [look.w * 0.5 + 330, look.w * 0.5 + 470],
  bottom: [bottom - 34, bottom],
});
const REST = pickHand([AT, 0, DEEP]);
/** A small arrow beside the tip that says where it goes. */
function wayMark(g: CanvasRenderingContext2D, look: Look, v: View, s: number, dir: 1 | -1, alpha: number): void {
  if (alpha <= 0.02) return;
  const p = (dv: number): P2 => v.at([AT + 34, stringV(s, AT) + dv, HEIGHT + 2]);
  g.save();
  g.globalAlpha = alpha;
  facing(g, look, () => {
    const [a, b] = [p(-8 * dir), p(8 * dir)];
    blue(g, [a, b], 4);
    arrow(g, a, b, 9);
  });
  g.restore();
}

export function pluckClip(): Clip {
  const s = 2;
  const V0 = stringV(s, AT);
  const above = V0 + TOUCHES + 0.05;
  const below = V0 - 5;
  const v = line([0, above], [0.8, above], [1.35, below], [2.3, below], [2.55, V0 - TOUCHES - 0.05], [2.9, V0 - TOUCHES - 0.05], [3.45, V0 + 5], [4.5, V0 + 5], [4.8, below], [5.1, V0 + 5], [5.4, below], [5.7, V0 + 5], [6.6, V0 + 5], [6.9, above]);
  const hits = [hit(v, s, -1, 0.8, 1.35), hit(v, s, 1, 2.3, 3.45), hit(v, s, -1, 4.5, 4.8), hit(v, s, 1, 4.8, 5.1), hit(v, s, -1, 5.1, 5.4), hit(v, s, 1, 5.4, 5.7)];
  const ends = [2.45, 4.6, hits[3].on, hits[4].on, hits[5].on, 6.9];
  return {
    title: L('One string with the pick', 'Eine Saite mit dem Plektrum'),
    alt: L('The strumming hand close up, as in a mirror, the pick between thumb and index finger. Its tip goes down through the D string and stops before the next one, then goes back up the same way.', 'Die Schlaghand aus der Nähe, wie im Spiegel, das Plektrum zwischen Daumen und Zeigefinger. Seine Spitze geht abwärts durch die D-Saite, hält vor der nächsten an und geht denselben Weg wieder hinauf.'),
    length: 7,
    stops: [
      { t: 0.7, say: L('Down: only the tip goes through the string, and stops before the next one.', 'Ab: Nur die Spitze geht durch die Saite und hält vor der nächsten an.') },
      { t: 2.7, say: L('Up: the same small way back.', 'Auf: denselben kleinen Weg zurück.') },
      { t: 4.4, say: L('The movement comes from the wrist. Thumb and index finger only hold the pick.', 'Die Bewegung kommt aus dem Handgelenk. Daumen und Zeigefinger halten das Plektrum nur.') },
      { t: 6.95, say: L('One small movement, one clear note.', 'Eine kleine Bewegung, ein klarer Ton.') },
    ],
    sounds: hits.map((h, i): Sound => ({ t: h.t, midis: [OPEN[s]], kind: 'pluck', dur: Math.max(0.2, ends[i] - h.t) })),
    rest: 7,
    fast: { from: 0.7, to: 3.6, rate: 1.8 },
    draw: awaited((g, t, look) => {
      const P = moved(REST, v(t), DEEP);
      const k = narrow(look) ? Math.min(look.w / 150, look.h / 200) : look.h / 150;
      const view = pickView(look, look.h, k);
      const st = strung(hits, v, t);
      // laid on the string again, the pick stops it
      if (t > 2.45 && t < hits[1].t) st.swing = [0, 0, 0, 0, 0, 0];
      if (t > 6.85) st.swing = [0, 0, 0, 0, 0, 0];
      paintSheet(g, look, { view, strings: st, hands: [{ hand: P, pick: P.pick }], fade: fading(look, look.h) });
      wayMark(g, look, view, s, -1, line([0, 1], [0.8, 1], [1.5, 0])(t) + line([6.8, 0], [7, 1])(t));
      wayMark(g, look, view, s, 1, line([2.3, 0], [2.6, 1], [2.9, 1], [3.5, 0])(t));
    }),
  };
}

/* ------------------------------------------------------------------ down and up in turn */
/** Eighths on two strings: when each one begins, and the way of the tip through all of them. */
function eighths(): { v: (t: number) => number; w: (t: number) => number; hits: Hit[]; T: number; at: number[] } {
  const T = 0.5;
  const HALF = 4.4;
  const at = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 0.7 + i * T + (i > 3 ? 0.55 : 0));
  const of = (i: number): number => stringV(i < 4 ? 2 : 3, AT);
  const marks: [number, number][] = [[0, of(0) + HALF]];
  at.forEach((x, i) => {
    const m = i % 2 ? 1 : -1;
    marks.push([x - T / 2, of(i) - m * HALF], [x + T / 2, of(i) + m * HALF]);
  });
  marks.push([at[7] + T, of(7) + HALF], [at[7] + T + 0.9, of(0) + HALF]);
  // a swing that never stands still: from one side of the string to the other and back
  const v = (t: number): number => {
    const i = at.findIndex((x) => Math.abs(t - x) <= T / 2 + 1e-9);
    if (i >= 0) return of(i) + (i % 2 ? 1 : -1) * HALF * Math.sin(((t - at[i]) / T) * Math.PI);
    return line(...marks)(t);
  };
  const over = at[3] + T / 2;
  const w = line([over, DEEP], [over + 0.27, DEEP + 7], [over + 0.55, DEEP], [at[7] + T, DEEP], [at[7] + T + 0.45, DEEP + 8], [at[7] + T + 0.9, DEEP]);
  return { v, w, T, at, hits: at.map((x, i) => hit(v, i < 4 ? 2 : 3, i % 2 ? 1 : -1, x - T / 2, x + T / 2)) };
}
export function alternateClip(): Clip {
  const { v, w, hits, T, at } = eighths();
  const length = at[7] + T + 1;
  const count = ['1', '+', '2', '+', '3', '+', '4', '+'].map((c) => (c === '+' ? L('+', 'u') : c));
  return {
    title: L('Down and up in turn', 'Ab und auf im Wechsel'),
    alt: L('The strumming hand close up, as in a mirror. The pick goes down and up in turn in even eighths, four on the D string and four on the G string; its tip only just clears the string.', 'Die Schlaghand aus der Nähe, wie im Spiegel. Das Plektrum geht in gleichmäßigen Achteln abwechselnd ab und auf, viermal auf der D-Saite und viermal auf der G-Saite; die Spitze geht nur knapp an der Saite vorbei.'),
    length,
    stops: [
      { t: 0.4, say: L('Down on the number, up on the “and” between. The hand swings on evenly.', 'Ab auf der Zahl, auf beim „und“ dazwischen. Die Hand schwingt gleichmäßig weiter.') },
      { t: at[3] + T / 2, say: L('On the next string it simply goes on: down, up.', 'Auf der nächsten Saite geht es einfach weiter: ab, auf.') },
      { t: at[7] + T / 2, say: L('The tip only just clears the string. The smaller its way, the easier it gets fast.', 'Die Spitze geht nur knapp an der Saite vorbei. Je kleiner der Weg, desto leichter wird es schnell.') },
    ],
    sounds: hits.map((h, i): Sound => ({ t: h.t, midis: [OPEN[h.s]], kind: 'pluck', dur: i === 3 || i === 7 ? 1.2 : Math.max(0.2, hits[i + 1].on - h.t) })),
    rest: 0,
    fast: { from: 0.4, to: at[7] + T / 2, rate: 2 },
    draw: awaited((g, t, look) => {
      const P = moved(REST, v(t), w(t));
      const { top } = rowOf(look);
      const k = narrow(look) ? Math.min(look.w / 150, top / 190) : top / 138;
      paintSheet(g, look, { view: pickView(look, top, k), strings: strung(hits, v, t), hands: [{ hand: P, pick: P.pick }], fade: fading(look, top + 8) });
      paintRow(g, look, count.map((text, i) => ({ text, dir: i % 2 ? 'U' : 'D', t: hits[i].on })), t, at[7] + T);
    }),
  };
}

/* ------------------------------------------------------------------ thumb and three fingers */
const LETTERS = ['p', 'i', 'm', 'a'];
/** One stroke of a finger: at t its string lets go. */
interface Stroke {
  f: number;
  s: number;
  t: number;
}
/** Seconds: from waiting to touching, on the string, through into the hand, there, and back. */
const PLAN = { go: 0.3, rests: 0.12, through: 0.2, stays: 0.16, back: 0.55 };
/** How far a finger is through its stroke at a moment: 0 waits, 1 touches its string, 2 has pulled through. s: the string it is at. */
function strokeAt(list: Stroke[], f: number, t: number): { step: number; s: number; back: boolean } {
  const mine = list.filter((x) => x.f === f);
  if (!mine.length) return { step: 0, s: OWN[f], back: false };
  const i = Math.max(0, mine.findIndex((x, k) => k === mine.length - 1 || t < mine[k + 1].t - Math.min(PLAN.go + PLAN.rests, (mine[k + 1].t - x.t) * 0.45)));
  const x = mine[i];
  const gap = i + 1 < mine.length ? mine[i + 1].t - x.t : 9;
  const quick = Math.min(1, gap / 1.5); // a finger that is wanted again soon comes back sooner
  const { go, rests, through, stays, back } = PLAN;
  const slips = 0.3; // so far into the pull the string slips off
  const d = t - x.t;
  if (d < -rests) return { step: ease((d + rests + go) / go), s: x.s, back: false };
  if (d < 0) return { step: 1 + slips * ease((d + rests) / rests), s: x.s, back: false };
  if (d < through) return { step: lerp(1 + slips, 2, ease(0.3 + (0.7 * d) / through)), s: x.s, back: false };
  return { step: 2 * (1 - ease((d - through - stays * quick) / (back * quick))), s: x.s, back: true };
}
/** All fingers at a moment. A finger on its way back goes over the string, not through it: it opens again in the air. */
export function pluckingAt(list: Stroke[], t: number): { hand: Posed; at: ReturnType<typeof strokeAt>[] } {
  const at = [0, 1, 2, 3].map((f) => strokeAt(list, f, t));
  return { at, hand: fingerHand(at.map((a, f): Bend => fingerAt(f, a.s, a.step, a.back))) };
}

export function fingersClip(order = 'pima'): Clip {
  const asked = [...order.toLowerCase()].map((c) => LETTERS.indexOf(c)).filter((f) => f >= 0);
  const seq = asked.length ? asked : [0, 1, 2, 3];
  // the thumb has three strings: it takes one after the other
  const bass = [0, 2, 1, 2];
  let thumbs = 0;
  const string = (f: number): number => (f ? OWN[f] : bass[thumbs++ % bass.length]);
  const list: Stroke[] = [];
  const firsts = [...new Set(seq)];
  const A = 0.6;
  const slow = 1.5;
  firsts.forEach((f, i) => list.push({ f, s: f ? OWN[f] : 0, t: A + i * slow + PLAN.go + PLAN.rests + 0.1 }));
  const B = A + firsts.length * slow + 0.2;
  const T = 0.42;
  const rounds = seq.length > 5 ? 1 : 2;
  const flow = Array.from({ length: rounds * seq.length }, (_, i) => seq[i % seq.length]);
  thumbs = 0;
  flow.forEach((f, i) => list.push({ f, s: string(f), t: B + 0.55 + i * T }));
  const end = B + 0.55 + flow.length * T;
  const length = end + 1.2;
  const say: string[] = [
    L('p, the thumb: down through one of the three thick strings.', 'p, der Daumen: abwärts durch eine der drei dicken Saiten.'),
    L('i, the index finger: it has the G string and pulls up, into the hand.', 'i, der Zeigefinger: Er hat die G-Saite und zieht nach oben, in die Hand hinein.'),
    L('m, the middle finger: the B string.', 'm, der Mittelfinger: die H-Saite.'),
    L('a, the ring finger: the high e string.', 'a, der Ringfinger: die hohe e-Saite.'),
  ];
  const when = (f: number, i: number): number => list.slice(i + 1).find((x) => x.s === f)?.t ?? length;
  return {
    title: L('Thumb and fingers', 'Daumen und Finger'),
    alt: L('The plucking hand close up, as in a mirror, with the letters p, i, m, a at thumb, index, middle and ring finger. One after the other plucks its own string over an E minor chord; the hand itself stays still.', 'Die Zupfhand aus der Nähe, wie im Spiegel, mit den Buchstaben p, i, m, a an Daumen, Zeige-, Mittel- und Ringfinger. Einer nach dem anderen zupft seine eigene Saite zu einem E-Moll-Akkord; die Hand selbst bleibt ruhig.'),
    length,
    stops: [
      ...firsts.map((f, i): Stop => ({ t: A + i * slow, say: say[f] })),
      { t: B, say: L('Each finger moves from its big knuckle. The hand itself stays where it is.', 'Jeder Finger bewegt sich aus dem Grundgelenk. Die Hand selbst bleibt, wo sie ist.') },
      { t: length - 0.05, say: L(`${seq.map((f) => LETTERS[f]).join(' ')}: again and again, first slowly and evenly.`, `${seq.map((f) => LETTERS[f]).join(' ')}: immer wieder von vorn, erst langsam und gleichmäßig.`) },
    ],
    sounds: list.map((x, i): Sound => ({ t: x.t, midis: [EM[x.s]], kind: 'pluck', dur: clamp(when(x.s, i) - x.t, 0.3, 2.2) })),
    rest: length,
    fast: { from: B + 0.05, to: end, rate: 1.5 },
    draw: awaited((g, t, look) => {
      const { hand } = pluckingAt(list, t);
      const { top } = rowOf(look);
      const wide = !narrow(look);
      const k = wide ? top / 142 : Math.min(look.w / 172, top / 176);
      const view = viewOf(46, -24, 10, k, [114, 15, 40], [look.w * (wide ? 0.5 : 0.53), top * (wide ? 0.5 : 0.48)]);
      const swing = [0, 0, 0, 0, 0, 0];
      let pull: Strings['pull'] = null;
      for (const x of list) {
        if (t >= x.t) swing[x.s] = 2.7 * Math.exp(-(t - x.t) * 0.9);
        else if (t > x.t - PLAN.rests - 0.03) swing[x.s] = 0;
        const on = t - x.t + PLAN.rests;
        if (on > 0 && t < x.t) pull = { s: x.s, u: x.f ? hand.tips[x.f][0] : hand.tips[0][0], dv: (x.f ? 1 : -1) * 2.2 * ease(on / PLAN.rests), dw: 0.8 * ease(on / PLAN.rests) };
      }
      const f = fading(look, top + 8);
      paintSheet(g, look, { view, strings: { swing, pull }, hands: [{ hand }], fade: wide ? { ...f, left: [look.w * 0.5 - 250, look.w * 0.5 - 330] } : { ...f, left: [58, 36] }, step: 7 });
      const ringing = [0, 1, 2, 3, 4, 5].filter((s) => swing[s] > 0.5);
      nameStrings(g, look, view, wide ? look.w * 0.5 - 300 : 46, ringing, ['p', 'p', 'p', 'i', 'm', 'a']);
      // the letters ride on the fingers
      const r = clamp(6.4 * k, 11, 16);
      const lit = list.filter((x) => t >= x.t - PLAN.go - PLAN.rests && t < x.t + 0.5).map((x) => x.f);
      const now = lit.length ? lit[lit.length - 1] : -1;
      LETTERS.forEach((c, i) => {
        const b = hand.bones[2 + i * 3 + (i ? 0 : 1)];
        const p = V.add(V.add(b.o, V.mul(b.y, HAND.len[i][i ? 0 : 1] * (i ? 0.66 : 0.3))), V.mul(b.z, HAND.tipR[i] + 1));
        disc(g, look, view.at(p), r, c, { on: i === now });
      });
      const cells = flow.map((q, i): Cell => ({ text: LETTERS[q], t: B + 0.55 + i * T }));
      paintRow(g, look, cells, t < B ? -1 : t, end);
    }),
  };
}

/* ------------------------------------------------------------------ the edge of the hand on the strings */
export function palmMuteClip(): Clip {
  const s = 0;
  const U = 129;
  const V0 = stringV(s, U);
  /** when each stroke passes its string, and how it sounds */
  const beats: { t: number; how: 'open' | 'short' | 'dead' }[] = [{ t: 0.9, how: 'open' }, { t: 4.2, how: 'short' }, { t: 4.8, how: 'short' }, { t: 5.4, how: 'short' }, { t: 7.5, how: 'dead' }, { t: 8.1, how: 'dead' }, { t: 10.4, how: 'open' }];
  const marks: [number, number][] = [[0, V0 + 5]];
  const lifts: [number, number][] = [[0, DEEP]];
  for (const { t } of beats) {
    marks.push([t - 0.14, V0 + 5], [t + 0.14, V0 - 4.6], [t + 0.4, V0 + 5]);
    lifts.push([t + 0.14, DEEP], [t + 0.27, DEEP + 7], [t + 0.4, DEEP]);
  }
  const v = line(...marks);
  const w = line(...lifts);
  /** 1: the edge of the hand is in the air, 0: it lies on the strings */
  const up = line([2.3, 1], [3.2, 0], [9, 0], [9.7, 1]);
  /** how far it lies from the bridge, in millimetres */
  const slid = line([6.2, 0], [7, 17], [9, 17], [9.7, 0]);
  const hits = beats.map((b) => hit(v, s, -1, b.t - 0.14, b.t + 0.14, U));
  const length = 11.4;
  const words = { edge: L('edge of the hand', 'Handkante'), far: L('too far from the bridge', 'zu weit weg vom Steg') };
  return {
    title: L('Palm mute', 'Abdämpfen mit der Handkante'),
    alt: L('The strumming hand from the side of the thin strings. First it hangs over the strings and the low E string rings. Then the edge of the hand lies on the strings right at the bridge, and the notes get short.', 'Die Schlaghand von der Seite der dünnen Saiten her. Zuerst hängt sie über den Saiten, und die tiefe E-Saite klingt. Dann liegt die Handkante direkt am Steg auf den Saiten, und die Töne werden kurz.'),
    length,
    stops: [
      { t: 0.5, say: L('Open: the hand is in the air, and the string rings on.', 'Offen: Die Hand ist in der Luft, und die Saite klingt weiter.') },
      { t: 2.2, say: L('The edge of the hand lies down right where the strings leave the bridge. It rests, it does not press.', 'Die Handkante legt sich dahin, wo die Saiten aus dem Steg kommen. Sie liegt auf, sie drückt nicht.') },
      { t: 3.6, say: L('The notes get short and warm, and each still has its pitch.', 'Die Töne werden kurz und warm, und jeder hat noch seine Höhe.') },
      { t: 6.1, say: L('Too far towards the neck, and nothing but a thud is left. It is a matter of millimetres.', 'Zu weit zum Hals hin, und es bleibt nur ein dumpfes Klopfen. Es geht um Millimeter.') },
      { t: 8.9, say: L('Lift the edge a little, and the string rings again.', 'Heb die Kante ein wenig, und die Saite klingt wieder.') },
    ],
    sounds: hits.map((h, i): Sound => {
      const how = beats[i].how;
      return how === 'open' ? { t: h.t, midis: [OPEN[s]], kind: 'pluck', dur: i ? 1.2 : 2 } : how === 'short' ? { t: h.t, midis: [OPEN[s]], kind: 'thud', ring: 0.17, dur: 0.5 } : { t: h.t, midis: [OPEN[s]], kind: 'thud', dur: 0.2 };
    }),
    rest: 3.7,
    cuts: true,
    fast: { from: 3.6, to: 5.7, rate: 1.6 },
    draw: awaited((g, t, look) => {
      const P = moved(muting([U + slid(t), V0, DEEP], up(t)), v(t), w(t), 0.3);
      const wide = !narrow(look);
      const k = wide ? look.h / 152 : Math.min(look.w / 200, look.h / 210);
      const view = viewOf(7, -73, 0, k, [wide ? 66 : 74, 0, 40], [look.w * (wide ? 0.46 : 0.5), look.h * (wide ? 0.54 : 0.5)]);
      const st = strung(hits, v, t, U, (h) => ({ open: 1, short: 7, dead: 26 })[beats[hits.indexOf(h)].how], 2.8);
      if (t > 3.05 && t < hits[1].on) st.swing = [0, 0, 0, 0, 0, 0]; // the edge has come down on it
      paintSheet(g, look, { view, strings: st, hands: [{ hand: P, pick: P.pick }], fade: wide ? { left: [look.w * 0.46 - 330, look.w * 0.46 - 430], right: [look.w * 0.46 + 370, look.w * 0.46 + 500] } : { left: [40, 14], right: [look.w - 26, look.w] }, from: L('From the side of the thin strings', 'Von den dünnen Saiten her gesehen'), step: 6 });
      // where the edge lies, or would lie
      const lies = 1 - up(t);
      const x = 7 + slid(t);
      const q = view.at([x, -26, 13]);
      const mark = (alpha: number, color: string): void => {
        g.save();
        g.globalAlpha = alpha;
        facing(g, look, () => {
          g.beginPath();
          g.moveTo(q[0] - 12 * k, q[1]);
          g.lineTo(q[0] + 12 * k, q[1]);
          g.lineWidth = 5;
          g.lineCap = 'round';
          g.strokeStyle = 'rgba(247,241,232,.95)';
          g.stroke();
          g.lineWidth = 3;
          g.strokeStyle = color;
          g.stroke();
        });
        g.restore();
      };
      if (lies > 0.6) {
        const a = clamp((lies - 0.6) / 0.4);
        const far = clamp(slid(t) / 14);
        mark(a, PAL.now);
        note(g, look, far > 0.5 ? words.far : words.edge, [q[0], q[1] + 19], { align: 'center', color: PAL.now, alpha: a * Math.abs(far * 2 - 1) });
      }
    }),
  };
}

/* ------------------------------------------------------------------ the muted strum */
/** All six strings, down and back. */
export function chuckClip(): Clip {
  const REACH = 40;
  const beats: { t: number; dir: 1 | -1; open?: boolean }[] = [
    { t: 2.1, dir: -1 }, { t: 3.1, dir: -1 },
    { t: 4.8, dir: -1 }, { t: 5.6, dir: -1 }, { t: 6, dir: 1 }, { t: 6.4, dir: -1 }, { t: 7.2, dir: -1 }, { t: 7.6, dir: 1 },
    { t: 10, dir: -1, open: true },
  ];
  const marks: [number, number][] = [[0, REACH]];
  const lifts: [number, number][] = [[0, DEEP + 12]];
  beats.forEach((b, i) => {
    const wide = 0.2;
    const next = beats[i + 1];
    marks.push([b.t - wide, -b.dir * REACH], [b.t + wide, b.dir * REACH]);
    lifts.push([b.t - wide, DEEP], [b.t + wide, DEEP]);
    // back through the air, unless the next stroke goes the other way
    if (!next || next.dir === b.dir) {
      const gap = Math.min((next ? next.t : b.t + 1.2) - b.t - 2 * wide, 0.8);
      marks.push([b.t + wide + gap * 0.92, -b.dir * REACH]);
      lifts.push([b.t + wide + gap * 0.25, DEEP + 26], [b.t + wide + gap * 0.75, DEEP + 24], [b.t + wide + gap * 0.95, DEEP + 4]);
    }
  });
  const v = line(...marks);
  const w = line(...lifts);
  const hits = beats.flatMap((b) => (b.dir < 0 ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2]).map((s) => hit(v, s, b.dir, b.t - 0.2, b.t + 0.2)));
  const open = (h: Hit): boolean => h.t > 9;
  /** 1: the fretting hand is off the strings, 0: it lies on them */
  const off = line([0.45, 1], [1.25, 0], [8.7, 0], [9.5, 1]);
  const length = 11.6;
  const pattern = beats.slice(2, 8);
  return {
    title: L('The muted strum', 'Der gedämpfte Anschlag'),
    alt: L('Both hands on the guitar, as in a mirror. The fretting hand lies flat across all strings; the strumming hand strums, and only a short dry sound comes. When the fretting hand lifts, the same strum rings.', 'Beide Hände an der Gitarre, wie im Spiegel. Die Greifhand liegt flach über allen Saiten; die Schlaghand schlägt an, und es kommt nur ein kurzes, trockenes Geräusch. Hebt sich die Greifhand, klingt derselbe Anschlag.'),
    length,
    stops: [
      { t: 0.4, say: L('The fretting hand lies down flat across all the strings. It only touches them, it does not press.', 'Die Greifhand legt sich flach über alle Saiten. Sie berührt sie nur, sie drückt nicht.') },
      { t: 1.4, say: L('Strum as always. What comes is short and dry: no note, only the stroke.', 'Schlag an wie immer. Es kommt etwas Kurzes, Trockenes: kein Ton, nur der Anschlag.') },
      { t: 4.2, say: L('Now a pattern: nothing is left but the rhythm. Nobody hears a chord that is late.', 'Jetzt ein Muster: Übrig bleibt nur der Rhythmus. Keiner hört einen Griff, der zu spät kommt.') },
      { t: 8.6, say: L('Lift the hand, and the same strum rings.', 'Heb die Hand, und derselbe Anschlag klingt.') },
    ],
    sounds: beats.map((b): Sound => {
      const mine = hits.filter((h) => Math.abs(h.t - b.t) < 0.21);
      return { t: mine[0].t, midis: mine.map((h) => OPEN[h.s]), kind: b.open ? 'strum' : 'thud', dur: b.open ? 2 : 0.3 };
    }),
    rest: 1.3,
    cuts: true,
    fast: { from: 4.3, to: 8.1, rate: 1.5 },
    draw: awaited((g, t, look) => {
      const P = moved(REST, v(t), w(t), 0.62);
      const { top } = rowOf(look);
      const wide = !narrow(look);
      const U = wide ? 392 : 322;
      const k = wide ? top / 186 : look.w / 300;
      const view = viewOf(wide ? 36 : 40, 9, -6, k, [wide ? 236 : 208, wide ? -8 : 0, 26], [look.w * (wide ? 0.46 : 0.46), top * (wide ? 0.48 : 0.46)]);
      const st = strung(hits, v, t, AT, (h) => (open(h) ? 1.1 : 24), 2.4);
      paintSheet(g, look, {
        view, strings: { ...st, till: off(t) < 0.3 ? U : undefined }, inWay: [neckBox], step: 6,
        hands: [{ hand: flatHand(U, off(t)), other: true }, { hand: P, pick: P.pick }],
        fade: wide ? { left: [70, 8], right: [look.w * 0.46 + 420, look.w * 0.46 + 540], bottom: [top - 26, top + 8] } : { left: [26, 4], right: [look.w - 26, look.w], bottom: [top - 34, top + 6] },
      });
      if (t > 3.9 && t < 8.4) paintRow(g, look, pattern.map((b) => ({ dir: b.dir < 0 ? 'D' : 'U', t: b.t - 0.12 })), t, 8);
    }),
  };
}

/* ------------------------------------------------------------------ the peg */
/** How many semitones the string is below its note at a moment, and how far the peg is turned. */
const flatBy = line([1.9, -1.3], [3.7, -0.55], [4.7, -0.55], [6.3, 0]);
const turnedBy = line([1.9, 42], [3.7, 0], [4.7, 0], [6.3, -34]);
export const pegAt = (t: number): { away: number; turn: number } => ({ away: flatBy(t), turn: turnedBy(t) });

export function pegClip(): Clip {
  const s = 3;
  const plucks = [1.7, 4.5, 7.2];
  const V0 = stringV(s, AT);
  const v = line([0, V0 + 4.4], ...plucks.flatMap((t): [number, number][] => [[t - 0.12, V0 + 4.4], [t + 0.12, V0 - 4.6], [t + 0.5, V0 + 4.4]]));
  const w = line([0, DEEP + 3], ...plucks.flatMap((t): [number, number][] => [[t - 0.3, DEEP + 3], [t - 0.12, DEEP], [t + 0.12, DEEP], [t + 0.3, DEEP + 8], [t + 0.5, DEEP + 3]]));
  const hits = plucks.map((t) => hit(v, s, -1, t - 0.12, t + 0.12));
  const open = line([0.4, 6], [1.1, 0]);
  const length = 9.2;
  /** the glide of a pluck: what the peg does while it rings */
  const glide = (from: number, dur: number): [number, number][] => Array.from({ length: 13 }, (_, i): [number, number] => [(i / 12) * dur, flatBy(from + (i / 12) * dur)]);
  const words = { low: L('too low', 'zu tief'), there: L('there', 'stimmt') };
  return {
    title: L('Turning a peg', 'Einen Wirbel drehen'),
    alt: L('The head of the guitar, as in a mirror. Thumb and index finger turn the peg of the G string while the other hand plucks it. A mark climbs from below up to the line of the note.', 'Der Kopf der Gitarre, wie im Spiegel. Daumen und Zeigefinger drehen den Wirbel der G-Saite, während die andere Hand sie zupft. Eine Markierung steigt von unten bis zur Linie des Tons.'),
    length,
    stops: [
      { t: 0.3, say: L('Follow the string to its peg. Thumb and index finger take hold of it.', 'Folge der Saite bis zu ihrem Wirbel. Daumen und Zeigefinger fassen ihn.') },
      { t: 1.3, say: L('Pluck, and turn slowly while it rings: the note climbs.', 'Zupf an und dreh langsam, während es klingt: Der Ton steigt.') },
      { t: 4.1, say: L('It has died away? Pluck again and go on, up to the note from below.', 'Verklungen? Zupf noch einmal und dreh weiter, von unten bis zum Ton.') },
      { t: 6.7, say: L('There it is. Stop, and pluck once more to check.', 'Da ist er. Halt an und zupf zur Probe noch einmal.') },
      { t: 9, say: L('Gone too far? Loosen the string until it is too low, and come up again.', 'Zu weit gedreht? Lockere die Saite, bis sie zu tief ist, und komm wieder von unten.') },
    ],
    sounds: hits.map((h, i): Sound => ({ t: h.t, midis: [OPEN[s]], kind: 'pluck', dur: 2.4, ...(i < 2 ? { glide: glide(h.t, 2.3) } : {}) })),
    rest: length,
    cuts: true,
    fast: { from: 1.4, to: 6.5, rate: 1.4 },
    draw: awaited((g, t, look) => {
      begin(g, look);
      const wide = !narrow(look);
      const { away, turn } = pegAt(t);
      const swing = Math.max(0, ...hits.map((h) => (t >= h.t ? 2.4 * Math.exp(-(t - h.t) * 0.8) : 0)));
      // the head with the hand at its peg
      const kh = wide ? look.h / 214 : look.w / 262;
      const hv = viewOf(0, 0, 5, kh, [SCALE + 92, -31, 0], wide ? [look.w * 0.28, look.h * 0.5] : [look.w * 0.45, look.h * 0.33]);
      const pic = layer(g, 'player');
      facing(pic, look, () => {
        paintHead(pic, hv, s, turn, swing * 1.6);
        paintHands(pic, look, hv, [{ hand: pegHand(s, turn, open(t)), other: true }], [buttonBox(s, turn), headBox], 0, 5);
      });
      const cut = wide ? look.w * 0.55 : look.w;
      runOut(pic, [turned(look, cut - 60), 0], [turned(look, cut), 0], look.w, look.h);
      if (!wide) runOut(pic, [0, look.h * 0.58], [0, look.h * 0.64], look.w, look.h);
      settle(pic, look.w, look.h, 0.4);
      lay(g, pic);
      // the other hand at the same string
      const P = moved(REST, v(t), w(t));
      const kp = wide ? look.h / 176 : look.w / 230;
      const pv = viewOf(56, 15, -20, kp, [100, 8, 34], wide ? [look.w * 0.84, look.h * 0.5] : [look.w * 0.34, look.h * 0.84]);
      const st: Strings = { ...strung(hits, v, t), lit: [s] };
      paintSheet(g, look, {
        view: pv, strings: st, hands: [{ hand: P, pick: P.pick }], bare: true,
        fade: wide ? { left: [look.w * 0.72, look.w * 0.67], right: [look.w - 40, look.w] } : { left: [30, 6], right: [look.w * 0.62, look.w * 0.74], top: [look.h * 0.68, look.h * 0.62] },
      });
      // which way it goes round: the side with the thumb towards the neck
      const goes = line([1.1, 0], [1.3, 1], [3.7, 1], [3.9, 0.6], [4.5, 1], [6.2, 1], [6.5, 0])(t);
      if (goes > 0.02) {
        const [x, y] = hv.at(button(s));
        g.save();
        g.globalAlpha = goes;
        facing(g, look, () => {
          const arc = Array.from({ length: 13 }, (_, i): P2 => { const a = (200 - i * 9) * (Math.PI / 180); return [x + 2 * kh + Math.cos(a) * 25 * kh, y + 4 * kh + Math.sin(a) * 21 * kh]; });
          blue(g, arc, 4);
          arrow(g, arc[10], [arc[12][0] + 3, arc[12][1]], 9);
        });
        g.restore();
      }
      mirrorNote(g, look, true);
      pitchMark(g, look, wide ? [look.w * 0.575, look.h * 0.16, look.h * 0.68] : [look.w * 0.8, look.h * 0.69, look.h * 0.24], away, swing, words);
    }),
  };
}
/** A small upright scale: the line of the note, and a dot that climbs up to it from below. */
function pitchMark(g: CanvasRenderingContext2D, look: Look, [x0, y0, h]: [number, number, number], away: number, loud: number, words: { low: string; there: string }): void {
  const x = turned(look, x0);
  const y = (semi: number): number => y0 + h * 0.16 - (semi / 1.5) * h * 0.74;
  const there = away > -0.03;
  const color = there ? '#2f7d4f' : PAL.now;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = PAL.line;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x, y(0.12));
  g.lineTo(x, y(-1.45));
  g.stroke();
  // the way it has come
  g.strokeStyle = rgba(color, 0.4);
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x, y(-1.3));
  g.lineTo(x, y(away));
  g.stroke();
  g.strokeStyle = there ? color : PAL.text;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x - 24, y(0));
  g.lineTo(x + 24, y(0));
  g.stroke();
  g.beginPath();
  g.arc(x, y(away), 9 + 2.2 * Math.min(1, loud), 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = '#fbf5ea';
  g.stroke();
  g.restore();
  note(g, look, 'G', [x0 + 32, y(0)], { size: 1.35, color: there ? color : PAL.text });
  if (there) note(g, look, words.there, [x0 + 32, y(0) + 26], { color });
  else note(g, look, words.low, [x0 + 20, y(away)], { color, alpha: away < -0.2 ? 1 : clamp((-away - 0.03) / 0.17) });
}
/** For the test: where the button is, and what holds it. */
export const pegParts = (t: number): { hand: Posed; button: Vec } => ({ hand: pegHand(3, turnedBy(t), t > 1.1 ? 0 : 6), button: button(3) });
