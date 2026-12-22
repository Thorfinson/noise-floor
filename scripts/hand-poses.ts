/**
 * Works out the hand for every chord of the app and writes src/hand/poses.ts. Needed again when a shape in CHORDS or the
 * search in src/hand/model.ts changes: npx vite-node scripts/hand-poses.ts
 */
import { writeFileSync } from 'node:fs';
import { CHORDS } from '../src/music/theory';
import { BAKED } from '../src/hand/poses';
import { bake } from '../src/hand/model';

for (const k of Object.keys(BAKED)) delete BAKED[k];
const rows = new Map(Object.values(CHORDS).map((c) => [`${c.frets.join()}|${c.fingers.join()}`, bake(c)]));
writeFileSync('src/hand/poses.ts', `/**
 * The hands of the chords of the app, found by the search in model.ts and written by scripts/hand-poses.ts: how good the
 * hand is, then place and turn of the knuckles, then how far each finger stands behind its wire. A chord that is not
 * listed is searched for when it is first shown.
 */
export const BAKED: Record<string, number[]> = {
${[...rows].map(([k, v]) => `  '${k}': [${v.join(', ')}],`).join('\n')}
};
`);
