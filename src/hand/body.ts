/**
 * Holding the guitar, and the strumming hand: moving pictures of what the microphone can never hear. Each one shows the one
 * thing its sentence says, and hands the check to the player: the app does not see a wrist, a thumb or a thigh and
 * does not pretend to.
 *
 * The player is seen as in a mirror: the fretting hand on the left of the picture, where the player's own is, and the
 * nut to the left as in every other picture of the app. For a left-handed player the whole picture is turned round; what
 * is written in it stays readable. The words say "fretting" and "strumming" hand, never left and right.
 */
import { L } from '../core/i18n';
import { clamp, lerp } from '../ui/scene';
import type { Clip, Look, Stop } from '../ui/handstage';
import { grip, guitarFrame, local, meets, neckBack, NUT_HALF, passes, player, SCALE, STRING_W, strumArm, swing, THUMB_AT, touched, type Arm, type Frame, type Pass, type Player, type Pose, type Strummer } from './bodymodel';
import { eye, paintGrip, paintPlayer, type Eye } from './bodydraw';
import { moved, pickHand, takingPick } from './pluckhand';
import { awaited, paintHands, paintSheet, viewOf } from './pluckview';
import { arrow, begin, blue, dotAt, facing, mirrorNote, note, over, turned } from './sheet';
import { add, lay, layer, mid, PAL, runOut, settle, type P2, type P3 } from './wash';

/** What of the room is in the picture: from headstock to elbow, from below the knees to the throat, in millimetres. */
interface Crop {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const MIRROR = { side: 14, up: 6, look: [90, 330, 150] as P3 };
/** The mirror: large enough that the crop fills the sheet, whichever way that is longer. */
function mirrorEye(look: Look, c: Crop): Eye {
  const k = Math.min(look.w / (c.x1 - c.x0), look.h / (c.y1 - c.y0));
  const x = look.w / 2 + ((c.x0 + c.x1) / 2 - 90) * k; // the picture is mirrored: the player's left is on the left
  const y = look.h / 2 + ((c.y0 + c.y1) / 2 - 330) * k;
  return eye(MIRROR.side, MIRROR.up, MIRROR.look, k, x, y);
}
/** The seated player in one pose, painted and running out into the paper towards the shins. */
function seated(g: CanvasRenderingContext2D, look: Look, e: Eye, p: Player, more: { leg?: number; strap?: number; off?: boolean; foot?: number; side?: boolean } = {}): void {
  const s = layer(g, 'player');
  facing(s, look, () => paintPlayer(s, e, p, more));
  const foot = more.foot ?? 0;
  runOut(s, [0, e.at([0, 66 - foot, 300])[1]], [0, e.at([0, -26 - foot, 300])[1]], look.w, look.h);
  // on a narrow sheet the far elbow runs out as well, rather than being cut
  if (more.side) runOut(s, [turned(look, look.w - 44), 0], [turned(look, look.w), 0], look.w, look.h);
  settle(s, look.w, look.h, 0.5);
  lay(g, s);
  mirrorNote(g, look, true);
}
/** The outline of the neck where it was before: a pale trace, so that the picture tells the way also when it stands still. */
function wasThere(g: CanvasRenderingContext2D, e: Eye, f: Frame, alpha: number): void {
  const at = (u: number, v: number): P2 => e.at(local(f, u, v, 4));
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = PAL.faint;
  g.lineWidth = 1.5;
  g.setLineDash([2, 6]);
  g.lineCap = 'round';
  g.beginPath();
  [at(330, 27), at(SCALE + 20, 24), at(SCALE + 34, 36), at(SCALE + 186, 34), at(SCALE + 186, -34), at(SCALE + 34, -36), at(SCALE + 20, -24), at(330, -29)].forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
  g.stroke();
  g.restore();
}

/* ------------------------------------------------------------------ the neck goes up, the wrist unfolds */
const LEVEL = 0;
const RAISED = 28;
export const neckAt = (t: number): number => lerp(LEVEL, RAISED, over(t, 1.6, 5));

export function neckAngleClip(): Clip {
  const words = { bent: L('bent', 'geknickt'), straight: L('almost straight', 'fast gerade') };
  const stops: Stop[] = [
    { t: 1.2, say: L('The neck lies level, so the wrist has to bend under it.', 'Der Hals liegt waagerecht, darum muss sich das Handgelenk darunter knicken.') },
    { t: 5.2, say: L('The neck goes up, and the wrist unfolds by itself.', 'Der Hals geht hoch, und das Handgelenk streckt sich von allein.') },
    { t: 6, say: L('Wrist bent? Raise the neck first.', 'Handgelenk geknickt? Heb zuerst den Hals.') },
  ];
  return {
    title: L('Neck and wrist', 'Hals und Handgelenk'),
    alt: L('A seated player as in a mirror. The guitar’s neck rises from level to clearly upwards; the fretting wrist, sharply bent before, becomes almost straight.', 'Ein sitzender Spieler wie im Spiegel. Der Hals der Gitarre steigt von waagerecht nach schräg oben; das vorher stark geknickte Handgelenk der Greifhand wird fast gerade.'),
    length: 6.4,
    stops,
    sounds: [],
    rest: 6.4,
    cuts: true,
    fast: { from: 1.2, to: 5.4 },
    draw(g, t, look) {
      begin(g, look);
      const e = mirrorEye(look, look.w < 700 ? { x0: -270, x1: 742, y0: 20, y1: 730 } : { x0: -440, x1: 660, y0: 40, y1: 735 });
      const neck = neckAt(t);
      const p = player({ neck });
      seated(g, look, e, p, { side: look.w < 700 });
      const up = (neck - LEVEL) / (RAISED - LEVEL);
      facing(g, look, () => {
        if (up > 0.02) {
          wasThere(g, e, guitarFrame(LEVEL), 0.9 * clamp(up * 4));
          // the way of the head of the guitar
          const tip = (n: number): P2 => e.at(local(guitarFrame(n), SCALE + 205, 0, 0));
          const way = Array.from({ length: 13 }, (_, i) => tip(lerp(LEVEL + 3, Math.max(LEVEL + 3, neck - 1), i / 12)));
          blue(g, way, 2.5, 0.9 * clamp(up * 4), [1, 7]);
          if (up > 0.15) arrow(g, way[11], way[12], 9);
        }
        // forearm, wrist, knuckles: the bend itself
        const h = p.left.hand;
        const pts = [mid(p.left.elbow, p.left.wrist, 0.36), p.left.wrist, mid(h.joints[1][0], h.joints[2][0])].map((q) => e.at(q));
        blue(g, pts, 4);
        for (const q of pts) dotAt(g, q, 5.5);
      });
      const [wx, wy] = e.at(p.left.wrist);
      const k = e.k;
      const bent = 1 - clamp((up - 0.1) / 0.2);
      const flat = clamp((up - 0.75) / 0.2);
      const place: P2 = [wx - 34 * k, wy + 44 * k];
      if (bent > 0) note(g, look, words.bent, place, { align: 'right', color: PAL.now, alpha: bent });
      if (flat > 0) note(g, look, words.straight, [wx - 40 * k, wy + 26 * k], { align: 'right', color: PAL.now, alpha: flat });
    },
  };
}
/* ------------------------------------------------------------------ let go: the guitar stays */
/** The pose at a time: the fretting hand leaves; later the forearm lifts, the neck sinks; it lies down again, the neck is back. */
export function letGoPose(t: number): Pose {
  const hold = 20;
  const lift = over(t, 4.4, 5.3) - over(t, 8, 9.6);
  const sink = over(t, 5, 6.9) - over(t, 8, 9.4);
  return { neck: hold - 30 * sink, fret: 1 - over(t, 0.9, 2.5), lift };
}
export function letGoClip(): Clip {
  const here = L('held here', 'hier gehalten');
  return {
    title: L('Let go of the neck', 'Lass den Hals los'),
    alt: L('A seated player as in a mirror. The fretting hand leaves the neck and the guitar stays where it is, because the strumming forearm lies on its body. When the forearm is lifted, the neck sinks.', 'Ein sitzender Spieler wie im Spiegel. Die Greifhand verlässt den Hals, und die Gitarre bleibt, wo sie ist, weil der Unterarm der Schlaghand auf dem Korpus liegt. Hebt sich der Unterarm, sinkt der Hals.'),
    length: 10.4,
    stops: [
      { t: 0.6, say: L('Take the fretting hand off the neck.', 'Nimm die Greifhand vom Hals.') },
      { t: 3.2, say: L('The guitar stays: the other forearm lies on its body and holds it.', 'Die Gitarre bleibt: Der andere Unterarm liegt auf dem Korpus und hält sie.') },
      { t: 7.2, say: L('Without the forearm the neck sinks, and the fretting hand would have to carry it.', 'Ohne den Unterarm sinkt der Hals, und die Greifhand müsste ihn tragen.') },
      { t: 10, say: L('Try it: let go for two seconds. Does the neck stay up?', 'Probier es: Lass zwei Sekunden los. Bleibt der Hals oben?') },
    ],
    sounds: [],
    rest: 10.4,
    cuts: true,
    fast: { from: 0.8, to: 3.4 },
    draw(g, t, look) {
      begin(g, look);
      const e = mirrorEye(look, look.w < 700 ? { x0: -500, x1: 762, y0: -70, y1: 716 } : { x0: -460, x1: 680, y0: -70, y1: 716 });
      const pose = letGoPose(t);
      const p = player(pose);
      const k = e.k;
      const off = 1 - (pose.fret ?? 1);
      seated(g, look, e, p, { off: off > 0.4, foot: 84 });
      const lift = pose.lift ?? 0;
      const sunk = 20 - pose.neck;
      facing(g, look, () => {
        if (sunk > 0.5) wasThere(g, e, guitarFrame(20), clamp(sunk / 5));
        // where the arm rests on the edge
        const a = clamp(over(t, 2.4, 3.1) * (1 - lift * 2.5));
        if (a > 0.01) {
          const [x, y] = e.at(add(mid(p.right.elbow, p.right.wrist, 0.42), [0, -34, 18]));
          g.save();
          g.globalAlpha = a;
          g.strokeStyle = 'rgba(247,241,232,.9)';
          for (const [q, c] of [[7, 'rgba(247,241,232,.9)'], [3.4, PAL.now]] as [number, string][]) {
            g.strokeStyle = c;
            g.lineWidth = q;
            g.beginPath();
            g.ellipse(x, y, 62 * k, 15 * k, -0.42, 0.15 * Math.PI, 0.95 * Math.PI);
            g.stroke();
          }
          g.restore();
        }
        if (sunk > 6) {
          const tip = (n: number): P2 => e.at(local(guitarFrame(n), SCALE + 205, 0, 0));
          const way = Array.from({ length: 9 }, (_, i) => tip(lerp(18, pose.neck + 1, i / 8)));
          blue(g, way, 2.5, clamp((sunk - 6) / 6), [1, 7]);
          if (t < 8) arrow(g, way[7], way[8], 9);
        }
      });
      const a = clamp(over(t, 2.4, 3.1) * (1 - lift * 2.5));
      if (a > 0.01 && off > 0.9) {
        // right under the mark, so that nobody has to look for what "here" means
        const [x, y] = e.at(add(mid(p.right.elbow, p.right.wrist, 0.42), [0, -34, 18]));
        note(g, look, here, [x + 24 * k, y + 15 * k + 25], { align: 'center', color: PAL.now, alpha: a });
      }
    },
  };
}

/* ------------------------------------------------------------------ sitting: two ways, both right */
export function sittingClip(): Clip {
  return {
    title: L('Sitting with the guitar', 'Sitzen mit der Gitarre'),
    alt: L('A seated player as in a mirror. First the guitar lies on the thigh of the strumming side, the neck a little up; then on the other thigh, which is raised, the neck higher; then a strap is added.', 'Ein sitzender Spieler wie im Spiegel. Zuerst liegt die Gitarre auf dem Oberschenkel der Schlaghandseite, der Hals zeigt etwas nach oben; dann auf dem anderen, erhöhten Oberschenkel, der Hals zeigt höher; dann kommt ein Gurt dazu.'),
    length: 7.6,
    stops: [
      { t: 0.8, say: L('On the thigh of the strumming side. The neck points a little up.', 'Auf dem Oberschenkel der Schlaghandseite. Der Hals zeigt etwas nach oben.') },
      { t: 4.2, say: L('Or on the other thigh, a little raised: the neck points higher. Both are right.', 'Oder auf dem anderen Oberschenkel, etwas erhöht: Der Hals zeigt höher. Beides ist richtig.') },
      { t: 7, say: L('A strap keeps the guitar in its place, sitting as well as standing.', 'Ein Gurt hält die Gitarre an ihrem Platz, im Sitzen wie im Stehen.') },
    ],
    sounds: [],
    rest: 7.6,
    cuts: true,
    draw(g, t, look) {
      begin(g, look);
      const e = mirrorEye(look, look.w < 700 ? { x0: -508, x1: 712, y0: -10, y1: 850 } : { x0: -440, x1: 660, y0: 6, y1: 850 });
      const leg = over(t, 1.2, 3.8);
      seated(g, look, e, player({ neck: lerp(18, 38, leg), leg }), { leg, strap: over(t, 4.8, 6.2) });
    },
  };
}

/* ------------------------------------------------------------------ the hand keeps swinging */
/** Seconds for one slot of the bar when it is shown slowly. The stage shows the bar once more two and a half times as fast: a quarter of a second. */
const SLOT = 0.62;
const LEAD = 0.9;
/** What sounds: E minor, held by the other hand, from the low E string up. */
const EM = [40, 47, 52, 55, 59, 64];

/** Where in the bar the clip is at a time, in slots: it begins above the strings before the first stroke and ends there again. */
export function strumTime(slots: readonly string[]): { list: Pass[]; from: number; to: number; at(t: number): number; when(x: number): number; length: number } {
  const list = passes(slots);
  const n = slots.length;
  const before = (n + list[0].at - list[list.length - 1].at) / 2;
  const from = list[0].at - before;
  const to = n + list[0].at - before;
  const when = (x: number): number => LEAD + (x - from) * SLOT;
  const length = when(to) + 0.7;
  return { list, from, to, when, length, at: (t) => clamp(from + (t - LEAD) / SLOT, from, to) };
}
const REST = ((): { g: Frame; arm: Arm } => {
  const p = player({ neck: 10 });
  return { g: p.g, arm: p.right };
})();
/** The strumming arm at a moment of the bar. The hand hangs behind the forearm a little, as anything loose does. */
export function strumPose(list: Pass[], n: number, x: number): { arm: Arm; strum: Strummer; v: number; w: number; pass: Pass; near: number } {
  const { v, w, pass, near } = swing(list, x, n);
  const speed = (swing(list, x + 0.04, n).v - swing(list, x - 0.04, n).v) / 0.08;
  return { ...strumArm(REST.g, REST.arm, v, w, clamp(speed / 170, -1, 1) * 13), v, w, pass, near };
}

/** The hand at the strings, from which it swings out. */
const STRUMMING = pickHand([118, 0, STRING_W]);
export function strumClip(slots: readonly string[]): Clip {
  const n = slots.length;
  const time = strumTime(slots);
  const { list, when } = time;
  const gapAfter = (p: Pass): number => {
    const i = list.indexOf(p);
    return (list[(i + 1) % list.length].at - p.at + n) % n || n;
  };
  const gapBefore = (p: Pass): number => {
    const i = list.indexOf(p);
    return (p.at - list[(i + list.length - 1) % list.length].at + n) % n || n;
  };
  /** the slot time at which a swing meets a string */
  const hit = (p: Pass, s: number): number => {
    const early = meets(p, s, 1) < 0;
    return p.at + meets(p, s, early ? gapBefore(p) : gapAfter(p));
  };
  const firstAir = list.find((p) => !p.sounds);
  const firstUp = list.find((p) => p.sounds && p.dir === 'U');
  const stops: Stop[] = [{ t: 0.4, say: L('The forearm swings, the wrist stays loose and follows.', 'Der Unterarm schwingt, das Handgelenk bleibt locker und folgt.') }];
  if (firstAir) stops.push({ t: when(firstAir.at), say: L('No stroke here: the hand still swings, past the strings without touching them.', 'Hier kein Anschlag: Die Hand schwingt weiter, an den Saiten vorbei, ohne sie zu berühren.') });
  if (firstUp) stops.push({ t: when(firstUp.at + gapAfter(firstUp) * 0.3), say: L('Up: it only catches the thin strings.', 'Auf: Sie erwischt nur die dünnen Saiten.') });
  stops.push({ t: time.length - 0.2, say: L('The hand never stops. It touches the strings only where the pattern says so.', 'Die Hand hält nie an. Sie berührt die Saiten nur da, wo das Muster es will.') });
  stops.sort((a, b) => a.t - b.t);
  const words = { past: L('past the strings', 'an den Saiten vorbei') };
  return {
    title: L('The strumming hand', 'Die Schlaghand'),
    alt: L('The strumming hand over the sound hole, holding a pick. It swings down and up in even time, touches the strings on the strokes of the pattern and passes above them on the silent beats. Below, the pattern as arrows.', 'Die Schlaghand mit Plektrum über dem Schallloch. Sie schwingt gleichmäßig ab und auf, berührt die Saiten bei den Anschlägen des Musters und geht auf den stillen Schlägen über sie hinweg. Darunter das Muster als Pfeile.'),
    length: time.length,
    stops,
    sounds: list.filter((p) => p.sounds).map((p) => ({ t: when(hit(p, touched(p)[0])), midis: touched(p).map((s) => EM[s]), kind: 'strum' as const, dur: 1.6 })),
    rest: 0,
    cuts: true,
    fast: { from: LEAD - 0.3, to: time.length - 0.7 },
    draw: awaited((g, t, look) => {
      begin(g, look);
      const x = time.at(t);
      const row = clamp(look.h * 0.17, 58, 92);
      const high = look.h - row;
      const narrow = look.w < 700;
      const k = narrow ? Math.min(look.w / 236, high / 250) : Math.min(look.w / 560, high / 200);
      const now = swing(list, x, n);
      // what still rings
      const swinging = [0, 0, 0, 0, 0, 0];
      for (const p of list) {
        for (const s of touched(p)) {
          const since = (x - hit(p, s)) * SLOT;
          if (since >= 0 && x > time.from) swinging[s] = 2.6 * Math.exp(-since * 1.9);
        }
      }
      const P = moved(STRUMMING, now.v, now.w, 0.66);
      paintSheet(g, look, {
        view: viewOf(narrow ? 46 : 42, 11, -11, k, [narrow ? 128 : 172, 12, 26], [look.w * 0.5, high * 0.5]), strings: { swing: swinging }, hands: [{ hand: P, pick: P.pick }], step: 6,
        fade: { left: narrow ? [30, 6] : [look.w / 2 - 380, look.w / 2 - 480], right: narrow ? [look.w - 30, look.w] : [look.w / 2 + 340, look.w / 2 + 470], bottom: [high - row * 0.4, high + 4] },
      });
      const at = ((now.pass.at % n) + n) % n;
      const { x0, step } = pattern(g, look, list, n, t < LEAD * 0.6 || t > time.length - 0.6 ? null : at, high, row);
      // the meaning of the thin arrow, over the arrow, while the hand is up there
      const past = now.pass.sounds ? 0 : clamp(1.6 - now.near * 5);
      const cx = x0 + (at + 0.5) * step;
      if (past > 0) note(g, look, words.past, [turned(look, cx), high - 6], { align: 'center', color: PAL.now, alpha: past });
    }),
  };
}
/** The bar as arrows, read from left to right for everybody: full where the strings sound, thin where the hand only passes. */
function pattern(g: CanvasRenderingContext2D, look: Look, list: Pass[], n: number, now: number | null, top: number, row: number): { x0: number; step: number } {
  const step = Math.min((look.w - 24) / n, 92);
  const x0 = look.w / 2 - (step * n) / 2;
  const cy = top + row * 0.56;
  for (const p of list) {
    const cx = x0 + (p.at + 0.5) * step;
    const on = p.at === now;
    const half = Math.abs(p.at - Math.round(p.at)) > 0.01 ? 0.62 : 1; // a quick way back between two strokes
    const l = row * 0.27 * half;
    const m = p.dir === 'D' ? 1 : -1;
    g.save();
    g.translate(cx, cy);
    if (on) {
      g.beginPath();
      g.arc(0, 0, Math.min(row * 0.46, step * 0.48) * (half < 1 ? 0.6 : 1), 0, Math.PI * 2);
      g.fillStyle = p.sounds ? PAL.now : 'rgba(30,106,168,.12)';
      g.fill();
    }
    const c = p.sounds ? (on ? '#fbf5ea' : PAL.text) : on ? PAL.now : PAL.faint;
    g.strokeStyle = c;
    g.fillStyle = c;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const a = Math.max(5, row * 0.12) * half;
    if (p.sounds) {
      g.lineWidth = Math.max(3.4, row * 0.055);
      g.beginPath();
      g.moveTo(0, -l * m);
      g.lineTo(0, (l - a) * m);
      g.stroke();
      g.beginPath();
      g.moveTo(0, l * 1.08 * m);
      g.lineTo(-a, (l - a * 1.1) * m);
      g.lineTo(a, (l - a * 1.1) * m);
      g.closePath();
      g.fill();
      g.lineWidth = 1.5;
      g.stroke();
    } else {
      g.lineWidth = 1.7;
      g.setLineDash([1, 4.5]);
      g.beginPath();
      g.moveTo(0, -l * m);
      g.lineTo(0, l * 0.9 * m);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(-a * 0.8, (l - a * 0.8) * m);
      g.lineTo(0, l * m);
      g.lineTo(a * 0.8, (l - a * 0.8) * m);
      g.stroke();
    }
    g.restore();
  }
  return { x0, step };
}

/* ------------------------------------------------------------------ where the thumb goes */
/** How far the hand has gone over to a barre, and the thumb over the edge, at a time. */
export const thumbWay = (t: number): { barre: number; over: number } => ({ barre: over(t, 1.4, 3) - over(t, 4.4, 5.4), over: over(t, 5.2, 6.8) - over(t, 8.2, 9.8) });

export function thumbClip(): Clip {
  const words = { thick: L('The neck cut through, thick strings on top', 'Der Hals im Schnitt, dicke Saiten oben') };
  return {
    title: L('The thumb', 'Der Daumen'),
    alt: L('The neck cut through, seen from its head, with the fretting hand round it. The thumb lies behind the middle of the neck; for a barre it moves lower while the index finger lies down across the strings; then it comes over the upper edge and touches the thick E string.', 'Der Hals im Schnitt, vom Kopf her gesehen, mit der Greifhand darum. Der Daumen liegt hinter der Mitte des Halses; für ein Barré rutscht er tiefer, während sich der Zeigefinger quer über die Saiten legt; dann kommt er über die obere Kante und berührt die dicke E-Saite.'),
    length: 10.4,
    stops: [
      { t: 0.8, say: L('The thumb lies behind the neck, opposite index and middle finger. It rests, it does not clamp.', 'Der Daumen liegt hinter dem Hals, gegenüber von Zeige- und Mittelfinger. Er liegt an, er klemmt nicht.') },
      { t: 3.4, say: L('For a barre it goes lower, so that the index finger can lie flat.', 'Für ein Barré geht er tiefer, damit der Zeigefinger flach liegen kann.') },
      { t: 7.2, say: L('Over the edge is right as well, for open chords: its tip can damp the thick E string.', 'Über die Kante ist auch richtig, bei offenen Griffen: Die Spitze kann die dicke E-Saite dämpfen.') },
      { t: 10.2, say: L('There is no one place for everything: the thumb follows the chord.', 'Es gibt nicht den einen Platz: Der Daumen folgt dem Griff.') },
    ],
    sounds: [],
    rest: 10.4,
    cuts: true,
    fast: { from: 1.2, to: 9.9 },
    draw(g, t, look) {
      begin(g, look);
      const way = thumbWay(t);
      const p = grip(way.barre, way.over);
      const k = Math.min(look.w / 222, look.h / 164);
      const e = eye(-90, 0, [600, -28, -14], k, look.w / 2, look.h / 2, 2600, false);
      const pic = layer(g, 'player');
      facing(pic, look, () => paintGrip(pic, e, p.hand, p.elbow, way.over));
      runOut(pic, [0, look.h / 2 + 62 * k], [0, look.h / 2 + 92 * k], look.w, look.h);
      const side = Math.min(look.w, look.w / 2 + 122 * k); // the forearm runs out before the sheet ends
      runOut(pic, [turned(look, side - 48 * k), 0], [turned(look, side), 0], look.w, look.h);
      settle(pic, look.w, look.h, 0.45);
      lay(g, pic);
      const spot = (q: number): P2 => { const b = neckBack(q); return e.at([632, b.v, b.w]); };
      facing(g, look, () => {
        // where the thumb was, and where it touches now
        const q = lerp(lerp(THUMB_AT.behind, THUMB_AT.barre, way.barre), THUMB_AT.over, way.over);
        for (const [x, a] of [[THUMB_AT.behind, Math.max(way.barre, way.over)], [THUMB_AT.barre, t > 3.4 ? 1 - way.barre : 0], [THUMB_AT.over, t > 7.2 ? 1 - way.over : 0]]) {
          if (a < 0.3) continue;
          const [sx, sy] = spot(x);
          g.beginPath();
          g.arc(sx, sy, 5, 0, Math.PI * 2);
          g.globalAlpha = 0.8 * a;
          g.fillStyle = '#f7f1e8';
          g.fill();
          g.lineWidth = 1.8;
          g.strokeStyle = PAL.faint;
          g.stroke();
          g.globalAlpha = 1;
        }
        dotAt(g, spot(q), 6.5);
      });
      const [tx, ty] = e.at([632, NUT_HALF + 25, -4]);
      note(g, look, words.thick, [tx, ty], { align: 'center', color: PAL.muted });
    },
  };
}

/* ------------------------------------------------------------------ the pick */
export function pickClip(): Clip {
  return {
    title: L('Holding the pick', 'Das Plektrum halten'),
    alt: L('The strumming hand as in a mirror. It closes to a loose fist; the pick lies down on the side of the index finger; the thumb comes down on it, and only the tip of the pick looks out.', 'Die Schlaghand wie im Spiegel. Sie schließt sich zu einer lockeren Faust; das Plektrum legt sich seitlich auf den Zeigefinger; der Daumen kommt darauf, und nur die Spitze des Plektrums schaut heraus.'),
    length: 7.2,
    stops: [
      { t: 2.2, say: L('A loose fist.', 'Eine lockere Faust.') },
      { t: 4.2, say: L('The pick lies on the side of the index finger.', 'Das Plektrum liegt seitlich auf dem Zeigefinger.') },
      { t: 6, say: L('The thumb comes down on it. Only the tip looks out.', 'Der Daumen kommt darauf. Nur die Spitze schaut heraus.') },
      { t: 7, say: L('Hold it just firmly enough that it does not slip.', 'Halte es gerade so fest, dass es nicht rutscht.') },
    ],
    sounds: [],
    rest: 7.2,
    cuts: true,
    fast: { from: 0.4, to: 6 },
    draw: awaited((g, t, look) => {
      begin(g, look);
      const lies = over(t, 2.6, 4);
      const P = takingPick(over(t, 0.5, 2), over(t, 4.5, 5.8), lies);
      const k = Math.min(look.w / 200, look.h / 158);
      const view = viewOf(56, 15, -20, k, [84, 4, 40], [look.w / 2, look.h / 2]);
      const pic = layer(g, 'player');
      facing(pic, look, () => paintHands(pic, look, view, [{ hand: P, pick: lies > 0.02 ? P.pick : undefined }], [], 0));
      const side = Math.min(look.w - 6, look.w / 2 + 150 * k);
      runOut(pic, [turned(look, side - 48 * k), 0], [turned(look, side), 0], look.w, look.h);
      settle(pic, look.w, look.h, 0.45);
      lay(g, pic);
      mirrorNote(g, look, false);
    }),
  };
}
