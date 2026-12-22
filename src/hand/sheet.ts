/**
 * The sheet a moving picture of the player or the strumming hand is painted on: the breath of colour behind it, what is
 * written into it, blue lines and dots that point, and the turning round for left-handed players (letters stay readable).
 */
import { L } from '../core/i18n';
import type { Look } from '../ui/handstage';
import { clamp, ease, lerp, roundRect } from '../ui/scene';
import { PAL, rgba, type P2 } from './wash';

const FONT = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

/** Between two moments from 0 to 1, slow at both ends. */
export const over = (t: number, a: number, b: number): number => ease((t - a) / (b - a));

/** Makes the canvas ready: its own units (one per CSS pixel), clean, and a breath of colour behind what comes. */
export function begin(g: CanvasRenderingContext2D, look: Look): void {
  const { w, h, dpr } = look;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const [x, y, r, c, a] of [[0.36, 0.4, 0.62, '#b9c6c4', 0.34], [0.72, 0.62, 0.55, '#e6cdb0', 0.36], [0.5, 0.2, 0.5, '#cfc6d3', 0.22]] as [number, number, number, string, number][]) {
    const R = r * Math.min(w * 0.75, h * 1.25);
    const cx = lerp(w * 0.5, w * x, Math.min(1, (h * 1.4) / w));
    const gr = g.createRadialGradient(cx, h * y, 0, cx, h * y, R);
    gr.addColorStop(0, rgba(c, a));
    gr.addColorStop(0.55, rgba(c, a * 0.5));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
}
/** Something written into the picture: ink with a halo of paper, never mirrored. */
export function note(g: CanvasRenderingContext2D, look: Look, text: string, [x, y]: P2, { align = 'left' as CanvasTextAlign, color = PAL.text, alpha = 1, size = 1 } = {}): void {
  const px = clamp(look.h * 0.036, 15, 21) * size;
  g.save();
  g.globalAlpha = alpha;
  g.font = `600 ${px}px ${FONT}`;
  g.textAlign = look.lefty ? (align === 'left' ? 'right' : align === 'right' ? 'left' : align) : align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.34;
  g.strokeStyle = 'rgba(247,241,232,.94)';
  // nothing that is written may run out of the picture
  const wide = g.measureText(text).width || 0;
  const left = g.textAlign === 'left' ? 0 : g.textAlign === 'right' ? wide : wide / 2;
  const at = clamp(turned(look, x), left + 6, Math.max(left + 6, look.w - (wide - left) - 6));
  g.strokeText(text, at, y);
  g.fillStyle = color;
  g.fillText(text, at, y);
  g.restore();
}
/** Which way one looks, in a corner: the seated player and the strumming hand are seen as in a mirror. */
export function mirrorNote(g: CanvasRenderingContext2D, look: Look, low: boolean, text = L('As in a mirror', 'Wie im Spiegel')): void {
  const px = clamp(look.h * 0.031, 13, 17);
  const y = low ? look.h - 22 : 22;
  g.save();
  g.font = `600 ${px}px ${FONT}`;
  const wide = (g.measureText(text).width || 0) + 18;
  const x = look.lefty ? look.w - 10 - wide : 10;
  // on a slip of paper: on a phone the wood of the guitar lies behind it
  g.fillStyle = 'rgba(250,246,239,.88)';
  g.beginPath();
  roundRect(g, x, y - px * 0.9, wide, px * 1.8, 6);
  g.fill();
  g.fillStyle = PAL.muted;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, x + 9, y + 0.5);
  g.restore();
}
/** Where a place across the sheet is when the picture is turned round. */
export const turned = (look: Look, x: number): number => (look.lefty ? look.w - x : x);
/** What is drawn between these two is turned round for a left-handed player. */
export function facing(g: CanvasRenderingContext2D, look: Look, draw: () => void): void {
  g.save();
  if (look.lefty) {
    g.translate(look.w, 0);
    g.scale(-1, 1);
  }
  draw();
  g.restore();
}
export const blue = (g: CanvasRenderingContext2D, pts: P2[], w: number, alpha = 1, dash?: number[]): void => {
  for (const [q, c, a] of [[w + 4, '#f7f1e8', 0.85], [w, PAL.now, 1]] as [number, string, number][]) {
    if (dash && q > w) continue;
    g.save();
    g.globalAlpha = alpha * a;
    g.strokeStyle = c;
    g.lineWidth = q;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (dash) g.setLineDash(dash);
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
    g.restore();
  }
};
export function arrow(g: CanvasRenderingContext2D, a: P2, b: P2, r: number): void {
  const n = Math.atan2(b[1] - a[1], b[0] - a[0]);
  g.save();
  g.translate(...b);
  g.rotate(n);
  g.beginPath();
  g.moveTo(r, 0);
  g.lineTo(-r * 0.6, r * 0.75);
  g.lineTo(-r * 0.6, -r * 0.75);
  g.closePath();
  g.fillStyle = PAL.now;
  g.strokeStyle = 'rgba(247,241,232,.9)';
  g.lineWidth = 3;
  g.stroke();
  g.fill();
  g.restore();
}
export function dotAt(g: CanvasRenderingContext2D, [x, y]: P2, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = '#f7f1e8';
  g.fill();
  g.lineWidth = 2.4;
  g.strokeStyle = PAL.now;
  g.stroke();
}
