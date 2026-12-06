/**
 * Recordings of real accordions, for tests/real/accordionbench.ts. Which they are, where each was published, its
 * licence, its author and what is played in it: tests/real/accordionclips.json. They are fetched by
 * `npm run samples -- accordion` into tests/real/accordion and never committed.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, 'accordion');

export const SR = 48000;

export interface Part {
  from: number;
  to: number;
  notes: number[];
  register?: string;
  what?: string;
}
export interface AccordionClip {
  name: string;
  case: 'bass' | 'button' | 'note' | 'rhchord' | 'melody' | 'register' | 'bellows';
  page: string;
  url: string;
  licence: string;
  credit: string;
  title: string;
  truth: {
    root?: string;
    chord?: string;
    row?: string;
    midi?: number;
    also?: number;
    named?: number;
    notes?: number[];
    register?: string;
    parts?: Part[];
    what?: string;
  };
}

export const accordionClips: AccordionClip[] = (JSON.parse(readFileSync(resolve(here, 'accordionclips.json'), 'utf8')) as { clips: AccordionClip[] }).clips.filter((c) => existsSync(resolve(dir, c.name + '.wav')));
export const haveAccordion = accordionClips.length > 0;
export const clipsOf = (kind: AccordionClip['case']): AccordionClip[] => accordionClips.filter((c) => c.case === kind);
export const clipNamed = (name: string): AccordionClip | undefined => accordionClips.find((c) => c.name === name);

const loaded = new Map<string, Float32Array>();
/** A clip as recorded (48 kHz, one channel), the whole of it. */
export function accordion(name: string): Float32Array {
  let s = loaded.get(name);
  if (!s) {
    const b = readFileSync(resolve(dir, name + '.wav'));
    const n = (b.length - 44) / 2;
    s = new Float32Array(n);
    for (let i = 0; i < n; i++) s[i] = b.readInt16LE(44 + i * 2) / 32768;
    loaded.set(name, s);
  }
  return s;
}

/** A stretch of a clip, seconds, faded in and out over 10 ms. */
export function stretch(s: Float32Array, from: number, to: number): Float32Array {
  const out = s.slice(Math.max(0, Math.floor(from * SR)), Math.min(s.length, Math.floor(to * SR)));
  const fade = Math.min(Math.floor(0.01 * SR), out.length >> 1);
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

/** Where the sound of a clip begins, seconds: the first moment it is a quarter as loud as it gets (5 ms steps). */
export function onsetOf(s: Float32Array): number {
  const hop = Math.round(0.005 * SR);
  const env: number[] = [];
  for (let i = 0; i + hop <= s.length; i += hop) {
    let sq = 0;
    for (let j = 0; j < hop; j++) sq += s[i + j] * s[i + j];
    env.push(Math.sqrt(sq / hop));
  }
  const max = env.reduce((a, b) => Math.max(a, b), 0);
  const first = env.findIndex((v) => v > 0.25 * max);
  return Math.max(0, first - 2) * (hop / SR);
}

/** The loudest sample of a clip. */
export const peakOf = (s: Float32Array): number => s.reduce((a, v) => Math.max(a, Math.abs(v)), 0);

/** Deterministic hiss of a quiet room. */
function hiss(buf: Float32Array, level: number, seed = 7): void {
  let a = seed >>> 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a * 1664525 + 1013904223) >>> 0;
    buf[i] += level * (a / 2147483648 - 1);
  }
}

export interface Placed {
  clip: Float32Array;
  /** when its sound begins, seconds */
  at: number;
  /** how long it sounds before the key or button is let go (a fade of 15 ms); all of it when left out */
  dur?: number;
  /** its loudest sample is brought to this; as recorded when left out */
  peak?: number;
}

/**
 * Clips put together into one signal, each starting where its own sound begins, over the hiss of a quiet room
 * and with a quiet moment before the first (the listener needs to know what quiet is).
 */
export function together(list: Placed[], seconds: number, noise = 0.001): Float32Array {
  const out = new Float32Array(Math.floor(seconds * SR));
  for (const p of list) {
    const start = onsetOf(p.clip);
    const gain = p.peak ? p.peak / (peakOf(p.clip) || 1) : 1;
    const from = Math.floor(start * SR);
    const len = Math.min(p.clip.length - from, p.dur === undefined ? Infinity : Math.floor(p.dur * SR));
    const fade = Math.floor((p.dur === undefined ? 0.02 : 0.015) * SR);
    const at = Math.floor(p.at * SR);
    for (let i = 0; i < len; i++) {
      const k = at + i;
      if (k < 0 || k >= out.length) continue;
      const tail = len - 1 - i;
      out[k] += p.clip[from + i] * gain * (tail < fade ? tail / fade : 1);
    }
  }
  hiss(out, noise);
  return out;
}

/** A whole recording as the app would get it: after a moment of a quiet room, and with a moment after it. */
export function heard(s: Float32Array, lead = 0.6, noise = 0.001): Float32Array {
  const out = new Float32Array(Math.floor(lead * SR) + s.length + Math.floor(0.8 * SR));
  out.set(s, Math.floor(lead * SR));
  hiss(out, noise);
  return out;
}
