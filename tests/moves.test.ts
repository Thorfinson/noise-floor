/** How a hand gets from one chord to the next (src/music/moves.ts), and the sentences said about it. */
import { afterEach, describe, expect, it, vi } from 'vitest';

// the screens hang a listener on the window when they are loaded: a stand-in will do here
vi.hoisted(() => {
  const g = globalThis as unknown as { addEventListener?: unknown };
  g.addEventListener ??= () => undefined;
});

import { setLang } from '../src/core/i18n';
import { planChange, sayChange, spotsOf, type Way } from '../src/music/moves';
import { barreStrings, changeTip, CHORDS } from '../src/music/theory';
import { holdLines, stringTip } from '../src/screens/chordcheck';

afterEach(() => setLang('en'));

const COMMON = ['Em', 'E', 'Am', 'A', 'C', 'G', 'D', 'Dm', 'F', 'F#m-easy', 'F#m', 'Bm', 'B7', 'E7'];
const plan = (a: string, b: string): ReturnType<typeof planChange> => planChange(CHORDS[a], CHORDS[b]);
const ways = (a: string, b: string): Record<number, Way> => Object.fromEntries(plan(a, b).moves.map((m) => [m.finger, m.way]));
const tip = (a: string, b: string): string => changeTip(CHORDS[a], CHORDS[b]);
const tipDe = (a: string, b: string): string => {
  setLang('de');
  const t = tip(a, b);
  setLang('en');
  return t;
};

describe('the plan of a change', () => {
  it('Am to F: the index finger stays on its string and lies down, the other two swap sides', () => {
    expect(ways('Am', 'F')).toEqual({ 1: 'lies', 2: 'jumps', 3: 'jumps' });
    expect(plan('Am', 'F').order.at(-1)).toEqual([1]);
    expect(ways('F', 'Am')).toEqual({ 1: 'stands', 2: 'jumps', 3: 'jumps' });
    // it straightens up first, the others can only then find their strings
    expect(plan('F', 'Am').order[0]).toEqual([1]);
  });

  it('C to F: middle and ring finger travel as a pair while the index finger lies down', () => {
    expect(plan('C', 'F').pairs).toEqual([[2, 3]]);
    expect(plan('C', 'F').order).toEqual([[3, 2], [1]]);
    expect(ways('C', 'F')[1]).toBe('lies');
  });

  it('A to E: the pair is seen although the index finger moves differently', () => {
    expect(plan('A', 'E').pairs).toEqual([[2, 3]]);
    expect(plan('Am', 'E').pairs).toEqual([[1, 2, 3]]);
  });

  it('knows the fingers that slide on their string', () => {
    expect(ways('D', 'A')).toEqual({ 1: 'jumps', 2: 'jumps', 3: 'slides' });
    expect(plan('D', 'A').order[0]).toEqual([3]);
    // index on the G string, ring finger on the D string: both guide, then the index finger lies down
    expect(ways('E', 'F#m-easy')).toEqual({ 1: 'lies', 2: 'leaves', 3: 'slides' });
  });

  it('lands the finger with the long way first in a D, and the index finger last', () => {
    expect(plan('Em', 'D').order).toEqual([[2], [3], [1]]);
    expect(plan('Em', 'D').look).toBe(2);
    expect(plan('G', 'D').look).toBe(2);
    expect(plan('C', 'D').order).toEqual([[3, 2], [1]]);
    // from A the index finger is one string away and need not wait
    expect(plan('A', 'D').order).toEqual([[3], [1], [2]]);
  });

  it('builds a C from the ring finger, the way the strum reaches the strings', () => {
    expect(plan('G', 'C').order).toEqual([[3], [2], [1]]);
    expect(plan('G', 'C').look).toBe(3);
  });

  it('keeps a barre that is there already: F♯m to Bm', () => {
    expect(ways('F#m', 'Bm')).toEqual({ 1: 'stays', 2: 'joins', 3: 'jumps', 4: 'jumps' });
    expect(plan('F#m', 'Bm').pairs).toEqual([[3, 4]]);
    expect(ways('Bm', 'F#m')[1]).toBe('lies'); // it has to reach one string further
  });

  it('accounts for every finger once, over every pair of the library', () => {
    const all = Object.values(CHORDS);
    for (const a of all)
      for (const b of all) {
        const p = planChange(a, b);
        const name = `${a.id} > ${b.id}`;
        const [x, y] = [spotsOf(a), spotsOf(b)];
        expect(p.moves.map((m) => m.finger), name).toEqual([...new Set([...x.keys(), ...y.keys()])].sort());
        for (const m of p.moves) {
          expect(m.from, name).toEqual(x.get(m.finger) ?? null);
          expect(m.to, name).toEqual(y.get(m.finger) ?? null);
          if (m.way === 'stays') {
            // it holds nothing new: every string it sounds was under it already, in the same fret
            expect(m.to!.fret, name).toBe(m.from!.fret);
            expect(m.to!.strings.every((s) => s >= m.from!.strings[0] && s <= m.from!.strings.at(-1)!), name).toBe(true);
          }
          if (m.way === 'slides') expect(m.to!.fret, name).not.toBe(m.from!.fret);
          if (m.way === 'jumps') expect(m.to!.strings[0], name).not.toBe(m.from!.strings[0]);
        }
        // what lands is in the order exactly once, what stays or leaves is not
        const lands = p.moves.filter((m) => m.way !== 'stays' && m.way !== 'leaves').map((m) => m.finger);
        expect(p.order.flat().sort(), name).toEqual([...lands].sort());
        for (const g of p.pairs) expect(p.order.some((o) => g.every((f) => o.includes(f))), name).toBe(true);
        // never a barre, and never a finger that has nothing to find
        if (p.look !== null) expect(y.get(p.look as 1)!.strings.length, name).toBe(1);
        if (a === b) expect(p.order, name).toEqual([]);
      }
  });

  it('has one fret for every finger of every chord', () => {
    for (const c of Object.values(CHORDS)) for (const [f, x] of spotsOf(c)) for (const s of x.strings) expect(c.frets[s], `${c.id} finger ${f}`).toBe(x.fret);
  });
});

describe('a change in words', () => {
  it('says what helps in the changes that used to be wrong or silent', () => {
    expect(tip('Am', 'F')).toBe('The index finger stays and lies down over the high e string too. Middle and ring finger swap strings, the ring finger one fret up.');
    expect(tip('F', 'Am')).toMatch(/^The index finger stays.*stands up again\. Middle and ring finger swap strings/);
    expect(tip('E', 'B7')).toBe('The middle finger stays. Index and ring finger swap strings; the little finger joins on the high e string, fret 2.');
    expect(tip('C', 'F')).toMatch(/^The index finger stays and lies down .* Middle and ring finger move as one to the next thinner string\.$/);
    expect(tip('A', 'E')).toBe('Middle and ring finger keep their shape and move two strings towards the thick ones. The index finger goes to the G string, fret 1.');
    expect(tip('D', 'A')).toMatch(/^The ring finger slides one fret back on its string\./);
    expect(tip('E', 'F#m-easy')).toBe('Index and ring finger stay on their strings and slide up; then the index finger lies down.');
    expect(tip('E', 'Em')).toBe('Only the index finger lifts, the rest stays.');
    // a barre chord as the open shape the hand knows
    expect(tip('Em', 'F#m')).toMatch(/^The Em shape two frets up, held by ring and little finger\./);
    expect(tip('Am', 'Bm')).toMatch(/^The Am shape two frets up, held by middle, ring and little finger\./);
  });

  it('tells of the other fingering of G beside C, both ways, and nowhere else', () => {
    for (const [a, b] of [['C', 'G'], ['G', 'C']]) {
      expect(tip(a, b)).toBe('Next to C many people play G with ring, middle and little finger: then ring and middle finger only move one string.');
      expect(tipDe(a, b)).toMatch(/^Neben C greifen viele G mit Ring-, Mittel- und kleinem Finger/);
    }
    for (const id of COMMON) if (id !== 'G' && id !== 'C') expect(tip('G', id) + tip(id, 'G')).not.toContain('many people');
  });

  it('is natural in German: names of fingers, H for B', () => {
    expect(tipDe('Em', 'Am')).toBe('Mittel- und Ringfinger behalten ihre Form und gehen auf die nächste dünnere Saite. Der Zeigefinger kommt dazu: H-Saite, 1. Bund.');
    expect(tipDe('D', 'Em')).toBe('Kein Finger bleibt liegen. Schau zuerst dorthin, wo der Mittelfinger landet: A-Saite, 2. Bund.');
    expect(tipDe('E', 'B7')).toMatch(/; der kleine Finger kommt dazu: hohe e-Saite, 2\. Bund\.$/);
  });

  it('is short enough to read with both hands on the guitar, over the commonest pairs in both languages', () => {
    for (const a of COMMON)
      for (const b of COMMON) {
        if (a === b) continue;
        for (const t of [tip(a, b), tipDe(a, b)]) {
          expect(t.length, `${a} ${b}: ${t}`).toBeGreaterThan(20);
          expect(t.length, `${a} ${b}: ${t}`).toBeLessThanOrEqual(165);
          // one or two sentences, each two lines of the narrowest box it stands in (38 figures wide) at most, three where a clause was added
          const sentences = t.replace(/(\d)\. Bund/g, '$1_Bund').split(/\. /);
          expect(sentences.length, t).toBeLessThanOrEqual(2);
          for (const s of sentences) expect(s.length, s).toBeLessThanOrEqual(s.includes('; ') || s.startsWith('Ne') ? 125 : 92);
        }
      }
  });

  it('never points to the floor or the ceiling, which the picture of the neck turns round, and never judges', () => {
    for (const a of Object.values(CHORDS))
      for (const b of Object.values(CHORDS)) {
        if (a === b) continue;
        for (const l of ['en', 'de'] as const) {
          setLang(l);
          const t = sayChange(a, b);
          expect(t, `${a.id} ${b.id}`).toMatch(/^[A-ZÄÖÜ].*\.$/);
          expect(t).not.toMatch(/floor|ceiling|Boden|Decke|wrong|falsch|undefined|null|NaN| {2}|\.\./);
        }
        setLang('en');
      }
  });
});

describe('what to do about a string that does not ring', () => {
  it('an open string: a finger is brushing it, and nothing is said of a fret', () => {
    for (const l of ['en', 'de'] as const) {
      setLang(l);
      for (const r of ['buzz', 'muted'] as const) expect(stringTip('Em', 0, r, null)).not.toMatch(/fret|press|Bund|drück|Stäbchen/i);
    }
    setLang('en');
    expect(stringTip('Em', 0, 'buzz', null)).toMatch(/^Usually a finger is brushing this open string/);
  });

  it('a fretted string that buzzes: closer to the wire first, pressure second', () => {
    const t = stringTip('Em', 1, 'buzz', null);
    expect(t.indexOf('closer')).toBeGreaterThanOrEqual(0);
    expect(t.indexOf('closer')).toBeLessThan(t.indexOf('press'));
    const barre = stringTip('F#m', 5, 'buzz', null);
    expect(barre.indexOf('closer')).toBeLessThan(barre.indexOf('pressure'));
  });

  it('has one or two sentences for every string of every chord', () => {
    for (const c of Object.values(CHORDS))
      for (let s = 0; s < 6; s++) {
        if (c.frets[s] < 0) continue;
        for (const r of ['buzz', 'muted'] as const)
          for (const l of ['en', 'de'] as const) {
            setLang(l);
            const t = stringTip(c.id, s, r, null);
            expect(t.length, t).toBeGreaterThan(30);
            expect(t.length, t).toBeLessThan(150);
          }
      }
  });

  it('a barre is said with the thumb lower, opposite the index finger', () => {
    for (const c of Object.values(CHORDS)) expect(holdLines(c).some((x) => /^Thumb low behind the neck, opposite the index finger/.test(x)), c.id).toBe(barreStrings(c).length > 0);
  });
});
