/**
 * The partner's part as it stands beside the player's: over a line of tab or notes, note above note, or in a column
 * of its own beside the falling notes, coming down to the same line. And what a run looked like afterwards: two
 * threads, the partner's straight, the player's winding round it.
 *
 * The partner is always plum, the player keeps the colours of the screen they are on.
 */
import { L } from '../core/i18n';
import type { PartnerEvent } from '../audio/partner';
import { CLOSE, TIGHT, type Met } from '../core/together';
import { esc, type Palette } from './draw';

export const PLUM = '#7d4a78';
const WASH = '#c9a5c3';

/** What the partner plays, as it is drawn: dabs of a melody, or strokes with the chord's name where it changes. */
export interface LaneItem {
  u: number;
  len: number;
  /** a melody note: how high, 0 the lowest of the tune to 1 the highest */
  high?: number;
  /** a chord: its name where it is new, and how strong the stroke is */
  name?: string;
  force: number;
}

export function laneItems(events: PartnerEvent[], melody: boolean, names: { u: number; name: string }[]): LaneItem[] {
  if (!melody) {
    let was = '';
    return events.map((e) => {
      const name = names.filter((n) => n.u <= e.u + 0.02).pop()?.name ?? '';
      const fresh = name !== was;
      was = name;
      return { u: e.u, len: e.len, force: e.force, ...(fresh ? { name } : {}) };
    });
  }
  const midis = events.map((e) => e.midis[0]);
  const lo = Math.min(...midis);
  const span = Math.max(5, Math.max(...midis) - lo);
  return events.map((e) => ({ u: e.u, len: e.len, high: (e.midis[0] - lo) / span, force: e.force }));
}

/** The height of the partner's lane over a line, in units of a 1180-wide drawing. */
export const LANE = 66;

/** The partner's part over one line of the player's: `x` says where a moment of the line lies, u0 is where the line begins. */
export function laneSvg(items: LaneItem[], o: { u0: number; u1: number; x: (u: number) => number; label: string; rests: [number, number][]; p: Palette }): string {
  const { u0, u1, x } = o;
  const top = 12;
  const bottom = LANE - 12;
  let h = `<text x="20" y="${LANE / 2 + 5}" class="duo-lbl" fill="${PLUM}">${esc(o.label)}</text>`;
  for (const [a, b] of o.rests) {
    if (b <= u0 || a >= u1) continue;
    const xa = x(Math.max(a, u0) - u0) - 14;
    const xb = b >= u1 ? 1160 : x(b - u0) - 18;
    h += `<path d="M${xa} ${LANE / 2}H${xb}" stroke="${o.p.faint}" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round"/><text x="${(xa + xb) / 2}" y="${LANE / 2 - 12}" class="duo-lbl" text-anchor="middle" fill="${o.p.muted}">${L('you alone', 'du allein')}</text>`;
  }
  for (const [i, it] of items.entries()) {
    if (it.u < u0 - 1e-6 || it.u >= u1 - 1e-6) continue;
    const a = x(it.u - u0);
    if (it.high !== undefined) {
      const y = bottom - it.high * (bottom - top);
      // to the next note, with a breath between them
      const b = Math.max(a + 2, x(Math.min(it.u + it.len, u1) - u0) - 16);
      h += `<g class="dab" data-i="${i}"><path d="M${a} ${y}H${b}" stroke="${WASH}" stroke-width="17" stroke-linecap="round" opacity=".55"/><path d="M${a} ${y}H${b}" stroke="${PLUM}" stroke-width="7" stroke-linecap="round"/></g>`;
    } else {
      const tall = 13 + 15 * it.force;
      const mid = LANE - 26;
      h += `<g class="dab" data-i="${i}"><path d="M${a - 4} ${mid + tall / 2}L${a + 4} ${mid - tall / 2}" stroke="${WASH}" stroke-width="15" stroke-linecap="round" opacity=".55"/><path d="M${a - 4} ${mid + tall / 2}L${a + 4} ${mid - tall / 2}" stroke="${PLUM}" stroke-width="6" stroke-linecap="round"/></g>`;
      if (it.name) h += `<text x="${a - 10}" y="19" class="duo-ch" fill="${PLUM}">${esc(it.name)}</text>`;
    }
  }
  return `${h}<line class="ph2" x1="0" x2="0" y1="6" y2="${LANE}" stroke="${o.p.now}" stroke-width="3" stroke-linecap="round" opacity="0"/>`;
}

/** The partner's part as a column beside the falling notes; it is moved as a whole, the moment 0 at y = 0. */
export function sideSvg(items: LaneItem[], o: { w: number; perUnit: number; rests: [number, number][]; to: number }): string {
  const { w, perUnit } = o;
  let h = '';
  for (const [a, b] of o.rests) h += `<path d="M${w / 2} ${-a * perUnit - 6}V${-b * perUnit + 10}" stroke="#8d8791" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round"/><text x="${w / 2}" y="${-((a + b) / 2) * perUnit}" class="duo-lbl" text-anchor="middle" style="paint-order:stroke;stroke:#f4eee6;stroke-width:8px" fill="#5f5a66">${L('you alone', 'du allein')}</text>`;
  for (const [i, it] of items.entries()) {
    const y = -it.u * perUnit;
    if (it.high !== undefined) {
      const x = 18 + it.high * (w - 36);
      const y1 = Math.min(y - 2, -(it.u + it.len) * perUnit + 14);
      h += `<g class="dab" data-i="${i}"><path d="M${x} ${y}V${y1}" stroke="${WASH}" stroke-width="17" stroke-linecap="round" opacity=".55"/><path d="M${x} ${y}V${y1}" stroke="${PLUM}" stroke-width="7" stroke-linecap="round"/></g>`;
    } else {
      const wide = (w - 30) * (0.35 + 0.4 * it.force);
      h += `<g class="dab" data-i="${i}"><path d="M${(w - wide) / 2} ${y + 2}L${(w + wide) / 2} ${y - 2}" stroke="${WASH}" stroke-width="13" stroke-linecap="round" opacity=".55"/><path d="M${(w - wide) / 2} ${y + 2}L${(w + wide) / 2} ${y - 2}" stroke="${PLUM}" stroke-width="5" stroke-linecap="round"/></g>`;
      if (it.name) h += `<text x="${w / 2}" y="${y - 13}" class="duo-ch" text-anchor="middle" style="paint-order:stroke;stroke:#f4eee6;stroke-width:6px" fill="${PLUM}">${esc(it.name)}</text>`;
    }
  }
  return h;
}

const W = 1180;
const H = 268;
const X0 = 116;
const X1 = 1150;
const MID = 128;

/** A soft line through points, left to right. */
function through(pts: [number, number][]): string {
  if (!pts.length) return '';
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const mx = (a[0] + b[0]) / 2;
    d += `C${mx.toFixed(1)} ${a[1].toFixed(1)} ${mx.toFixed(1)} ${b[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }
  return d;
}

/** A run as two threads: every note of the player's before (above) or behind (below) the partner's straight one. */
export function threadsSvg(notes: Met[], o: { from: number; to: number; bars: number[]; rests: [number, number][]; lean: number; p: Palette }): string {
  const { p } = o;
  const x = (u: number): number => X0 + ((u - o.from) / Math.max(1e-6, o.to - o.from)) * (X1 - X0);
  const most = 0.13;
  const y = (off: number): number => MID + (Math.max(-most, Math.min(most, off)) / most) * 96;
  let h = `<rect x="${X0 - 14}" y="${y(-CLOSE)}" width="${X1 - X0 + 28}" height="${y(CLOSE) - y(-CLOSE)}" rx="14" fill="${WASH}" opacity=".2"/><rect x="${X0 - 14}" y="${y(-TIGHT)}" width="${X1 - X0 + 28}" height="${y(TIGHT) - y(-TIGHT)}" rx="12" fill="${WASH}" opacity=".26"/>`;
  // the number of a bar where there is room for it
  const each = [1, 2, 4, 8, 16].find((n) => ((X1 - X0) / Math.max(1, o.bars.length)) * n > 46) ?? 32;
  o.bars.forEach((b, k) => {
    if (b < o.from - 1e-6 || b > o.to - 1e-6) return;
    h += `<line x1="${x(b)}" x2="${x(b)}" y1="24" y2="${H - 34}" stroke="${p.line}" stroke-width="1" opacity="${k % each ? 0.45 : 1}"/>`;
    if (k % each === 0) h += `<text x="${x(b)}" y="${H - 12}" class="duo-lbl" text-anchor="middle" fill="${p.muted}">${k + 1}</text>`;
  });
  h += `<text x="${X0 - 26}" y="${y(-0.085)}" class="duo-lbl" text-anchor="end" fill="${p.muted}">${L('ahead', 'voraus')}</text><text x="${X0 - 26}" y="${MID + 5}" class="duo-lbl" text-anchor="end" fill="${PLUM}">${L('partner', 'Partner')}</text><text x="${X0 - 26}" y="${y(0.085) + 10}" class="duo-lbl" text-anchor="end" fill="${p.muted}">${L('behind', 'dahinter')}</text>`;
  // the partner's thread, broken where it fell silent
  let at = o.from;
  for (const [a, b] of [...o.rests, [o.to, o.to] as [number, number]]) {
    if (a > at) h += `<path d="M${x(at)} ${MID}H${x(a)}" stroke="${WASH}" stroke-width="13" stroke-linecap="round" opacity=".7"/><path d="M${x(at)} ${MID}H${x(a)}" stroke="${PLUM}" stroke-width="4" stroke-linecap="round"/>`;
    if (b > a) h += `<text x="${(x(a) + x(b)) / 2}" y="40" class="duo-lbl" text-anchor="middle" fill="${p.muted}">${L('alone', 'allein')}</text>`;
    at = b;
  }
  const met = notes.filter((n) => n.off !== null).map((n): [number, number] => [x(n.u), y(n.off! - o.lean)]);
  h += `<path d="${through(met)}" fill="none" stroke="${p.now}" stroke-width="3" stroke-linejoin="round" opacity=".8"/>`;
  const r = Math.max(2.6, Math.min(6, (X1 - X0) / Math.max(1, notes.length) / 3));
  for (const [px, py] of met) h += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${p.now}"/>`;
  for (const n of notes) if (n.off === null) h += `<path d="M${x(n.u) - 4} ${H - 44}l8 8m0 -8l-8 8" stroke="${p.faint}" stroke-width="2" stroke-linecap="round"/>`;
  return `<svg class="fit" id="threads" viewBox="0 0 ${W} ${H}" role="img" aria-label="${L('Two threads: your partner’s is straight, yours shows how far ahead or behind each of your notes was', 'Zwei Fäden: Der deines Partners ist gerade, deiner zeigt, wie weit jeder deiner Töne voraus oder dahinter war')}">${h}</svg>`;
}

/** A run the player led: the tempo they took, against the one they began with. */
export function paceSvg(pace: { u: number; speed: number }[], o: { from: number; to: number; bars: number[]; p: Palette }): string {
  const { p } = o;
  const x = (u: number): number => X0 + ((u - o.from) / Math.max(1e-6, o.to - o.from)) * (X1 - X0);
  const most = Math.max(0.12, ...pace.map((q) => Math.abs(q.speed - 1))) * 1.1;
  const y = (s: number): number => MID - ((s - 1) / most) * 96;
  let h = '';
  const each = [1, 2, 4, 8, 16].find((n) => ((X1 - X0) / Math.max(1, o.bars.length)) * n > 46) ?? 32;
  o.bars.forEach((b, k) => {
    if (b < o.from - 1e-6 || b > o.to - 1e-6) return;
    h += `<line x1="${x(b)}" x2="${x(b)}" y1="24" y2="${H - 34}" stroke="${p.line}" stroke-width="1" opacity="${k % each ? 0.45 : 1}"/>`;
    if (k % each === 0) h += `<text x="${x(b)}" y="${H - 12}" class="duo-lbl" text-anchor="middle" fill="${p.muted}">${k + 1}</text>`;
  });
  h += `<path d="M${X0} ${MID}H${X1}" stroke="${p.faint}" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round"/><text x="${X0 - 26}" y="${y(1 + most * 0.72)}" class="duo-lbl" text-anchor="end" fill="${p.muted}">${L('faster', 'schneller')}</text><text x="${X0 - 26}" y="${MID + 5}" class="duo-lbl" text-anchor="end" fill="${p.muted}">${L('as begun', 'Anfang')}</text><text x="${X0 - 26}" y="${y(1 - most * 0.72) + 10}" class="duo-lbl" text-anchor="end" fill="${p.muted}">${L('slower', 'langsamer')}</text>`;
  const line = through(pace.map((q): [number, number] => [x(q.u), y(q.speed)]));
  // the partner goes where the player goes: two threads side by side
  h += `<path d="${line}" fill="none" stroke="${WASH}" stroke-width="15" stroke-linejoin="round" stroke-linecap="round" opacity=".7"/><path d="${line}" fill="none" stroke="${PLUM}" stroke-width="4" transform="translate(0 5)" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="${p.now}" stroke-width="4" stroke-linejoin="round" transform="translate(0 -2)"/>`;
  return `<svg class="fit" id="threads" viewBox="0 0 ${W} ${H}" role="img" aria-label="${L('The tempo you took through the song, with your partner beside you', 'Das Tempo, das du durch den Song genommen hast, mit deinem Partner neben dir')}">${h}</svg>`;
}
