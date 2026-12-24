/**
 * Browser check: starts the app, opens it in Edge and plays to it.
 *   1. through the microphone path, with a synthesized guitar fed in as the capture device
 *   2. through the practice instrument, by pressing its keys
 * Each section has a browser of its own, and they run side by side (see the end of the file).
 * Run with: npm run e2e (E2E_JOBS=1 one section after the other, E2E_ONLY=2p,3 only those, E2E_PART=1/2 the first half of them, E2E_TIMES=1 the seconds)
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium as edge, type Browser, type LaunchOptions, type Page } from 'playwright-core';
import { createServer } from 'vite';
import { addNoise, mixInto, strum, tone } from '../../src/audio/synth';
import { decodeWav } from '../../src/audio/wav';
import { songLines, SONGS, tabMidi } from '../../src/music/content';
import { EXERCISES } from '../../src/music/exercises';
import { chordNotes, CHORDS, OPEN_STRINGS, pianoChord } from '../../src/music/theory';
import { WINTER_SUNG, WINTER_WORDS } from '../../src/music/winter';
import { guitar, haveGuitar, havePiano, haveSteel, mix, piano } from '../real/clips';
import { guitarCheckSet } from '../real/checkset';

/**
 * Edge, closed with a time limit. On a busy Windows machine a browser that has ended can stay in the process list;
 * playwright then waits for it for ever, and with it the whole run, after every check has been made.
 */
const chromium = {
  async launch(options: LaunchOptions): Promise<Browser> {
    const browser = await edge.launch(options);
    const close = browser.close.bind(browser);
    browser.close = (o) => Promise.race([close(o), new Promise<void>((done) => setTimeout(done, 8000))]);
    return browser;
  },
};

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, 'out');
mkdirSync(out, { recursive: true });
const SR = 48000;

function wav(samples: Float32Array, file: string): string {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  const path = resolve(out, file);
  writeFileSync(path, buf);
  return path;
}

/** The song the lessons are tried with: Scarborough Fair, picked over Am, G, C and D. */
const FIRST = SONGS.find((s) => s.id === 'scarborough-fair')!;
/** The notes of its first line, as they are picked. */
const firstNotes = songLines(FIRST)[0].flatMap((i) => FIRST.bars[i].notes);

/** The first line of the song, every note left ringing, after a few seconds of room noise. */
function firstLine(): Float32Array {
  const notes = firstNotes.map(tabMidi);
  const sig = new Float32Array(SR * (4 + notes.length * 0.6 + 6));
  notes.forEach((midi, i) => mixInto(sig, tone({ sr: SR, midi, dur: 2, seed: i + 1 }), (4 + i * 0.6) * SR));
  addNoise(sig, 0.0015);
  return sig;
}

/** The low E string: twice 30 cents flat, then in tune. */
function lowE(): Float32Array {
  const sig = new Float32Array(SR * 16);
  [-30, -30, 0, 0, 0].forEach((cents, i) => mixInto(sig, tone({ sr: SR, midi: 40, dur: 2.4, cents, seed: i + 1 }), (3 + i * 2.5) * SR));
  addNoise(sig, 0.0015);
  return sig;
}

const results: [string, boolean, string][] = [];
const began = Date.now();
/** the section a check belongs to, carried through its awaits */
const section = new AsyncLocalStorage<{ name: string; repeated: number }>();
const check = (name: string, ok: boolean, detail = ''): void => {
  results.push([name, ok, detail]);
  const tag = section.getStore()?.name;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${tag ? `[${tag}] ` : ''}${process.env.E2E_TIMES ? `[${Math.round((Date.now() - began) / 1000)}s] ` : ''}${name}${detail ? '  (' + detail + ')' : ''}`);
};
/** checks that cannot run here (the recordings are not fetched): said, so that a run without them does not read as one with them */
const skipped: string[] = [];
const skip = (name: string, why: string): void => {
  skipped.push(name);
  const tag = section.getStore()?.name;
  console.log(`SKIP  ${tag ? `[${tag}] ` : ''}${name}  (${why})`);
};
/** The stages beside the path, as the skills of the Learn page show them: every skill opened in turn. */
const skillStages = async (page: Page): Promise<string> => {
  const names: string[] = [];
  for (let i = 0; i < (await page.locator('[data-skill]').count()); i++) {
    await page.locator('[data-skill]').nth(i).click();
    names.push(...(await page.locator('.sklevel b').allTextContents()));
  }
  return names.join(' | ');
};
/** The instrument is chosen in a menu beside the name at the top: open it, then pick. */
const pickInstrument = async (page: Page, inst: string): Promise<void> => {
  await page.click('details.inst > summary');
  await page.click(`.instmenu [data-inst="${inst}"]`);
};
const text = (page: Page, sel: string): Promise<string> =>
  page
    .locator(sel)
    .first()
    .innerText({ timeout: 4000 })
    .catch(() => `(no ${sel})`);
const press = async (page: Page, key: string, times: number, gapMs: number): Promise<void> => {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    await page.waitForTimeout(gapMs);
  }
};

/**
 * Presses a key and waits until the page shows that it was heard: at least n elements match the selector
 * (or the other selector appears). A pluck that goes unnoticed is repeated, as a player would, and counted.
 */
/** how often a pluck had to be played again, in the section that runs */
const repeated = (): number => section.getStore()?.repeated ?? 0;
const again = (): void => {
  const run = section.getStore();
  if (run) run.repeated++;
};
const pressUntil = async (page: Page, key: string, selector: string, n: number, or = ''): Promise<void> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) {
      again();
      console.log(`      [${section.getStore()?.name ?? ''}] (played again: "${key}" for ${selector} × ${n} at ${page.url().split('#')[1] ?? ''})`);
    }
    await page.keyboard.press(key);
    const heard = await page
      .waitForFunction((a) => document.querySelectorAll(a.selector).length >= a.n || (!!a.or && !!document.querySelector(a.or)), { selector, n, or }, { timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (heard) break;
  }
  await page.waitForTimeout(150);
};

/** The same for a text: press the key until the element says it. */
const pressUntilText = async (page: Page, key: string, selector: string, part: string): Promise<void> => {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) {
      again();
      console.log(`      [${section.getStore()?.name ?? ''}] (played again: "${key}" for "${part}" in ${selector} at ${page.url().split('#')[1] ?? ''})`);
    }
    await page.keyboard.press(key);
    const said = await page
      .waitForFunction((a) => (document.querySelector(a.selector)?.textContent ?? '').includes(a.part), { selector, part }, { timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (said) break;
  }
};

/** A song of the week chosen two days ago: what most visits to the guitar's start page find. */
const MID_WEEK = { guitar: { id: 'amazing-grace-chords', start: Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) - 2 } };

/** A run explains itself first and counts in: start it and wait until the noise falls. */
const startRun = async (page: Page): Promise<void> => {
  await page.waitForSelector('#brief', { timeout: 8000 });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => (document.querySelector('#mid') as HTMLElement | null)?.dataset.gate === 'go', null, { timeout: 8000 }).catch(() => undefined);
};

// node_modules may be a link to another folder (a second working copy shares the first one's): its fonts are served too
// another working copy on the same machine may be checking at the same time: E2E_PORT gives this one its own port
const port = Number(process.env.E2E_PORT) || 5199;
const server = await createServer({ root: resolve(here, '../..'), logLevel: 'error', server: { port, strictPort: true, fs: { allow: [resolve(here, '../..'), realpathSync(resolve(here, '../../node_modules'))] } } });
await server.listen();
const base = `http://localhost:${port}/`;

/** The sections of the checks, each with a browser of its own: they run side by side (see below). */
/**
 * A browser for one of the guitar's sections of the practice instrument: each starts from the same saved state,
 * so that the sections run side by side. The groove at its quickest tempo, so that a wave of a run on it is over
 * in half a minute.
 */
const guitarPage = async (extra: Record<string, unknown> = {}): Promise<{ browser: Browser; page: Page; errors: string[] }> => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((more) => {
    if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { a4: 440, buzz: 0.5, mic: false, practiceInstrument: true, strumSelect: true }, current: { guitar: 'scarborough-fair' }, speeds: { groove: 120 }, ...more }));
  }, extra);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { browser, page, errors };
};

const sections: [string, () => Promise<void>][] = [
  ['1', async () => {
    // 1. microphone path
    {
      const browser = await chromium.launch({
        channel: 'msedge',
        headless: true,
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav(firstLine(), 'first-line.wav')}`, '--autoplay-policy=no-user-gesture-required', '--lang=en-US'],
      });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(base + '?autostart#/song/scarborough-fair');
      await page.waitForSelector('#h1');
      check('mic: lesson shows the first instruction', (await text(page, '#h1')).includes('Hold Am'), await text(page, '#h1'));
      const done = await page
        .waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('of full speed'), null, { timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      check('mic: a synthesized guitar played into the microphone gets through the whole first line', done, await text(page, '#fbk'));
      check('mic: the microphone was opened, and the last note it heard is shown beside the meter', /^(Hearing you|Heard: [A-G])/.test(await text(page, '.mic-l')), await text(page, '.mic-l'));
      await page.screenshot({ path: resolve(out, 'mic-song.png') });
      check('mic: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['1b', async () => {
    // 1b. microphone path: the guitar tuner
    {
      const browser = await chromium.launch({
        channel: 'msedge',
        headless: true,
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav(lowE(), 'low-e.wav')}`, '--autoplay-policy=no-user-gesture-required', '--lang=en-US'],
      });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(base + '?autostart#/tuner');
      await page.waitForSelector('#strings');
      // "Pluck the low E string", or on a slow machine already "Low E string: tighten it." once the
      // microphone's flat E has been heard: either way the tuner is on the low E string
      check('tuner: asks for the low E string first', /low E string/i.test(await text(page, '#h1')), await text(page, '#h1'));
      const flat = await page
        .waitForFunction(() => /cents too low/.test(document.querySelector('#msg')?.textContent ?? ''), null, { timeout: 12000 })
        .then(() => true)
        .catch(() => false);
      check('tuner: a flat string played into the microphone is called too low', flat, await text(page, '#msg'));
      await page.screenshot({ path: resolve(out, 'tuner-flat.png') });
      const tuned = await page
        .waitForFunction(() => document.querySelector('#strings button')?.classList.contains('ok') && document.querySelector('#h1')?.textContent?.includes('A string'), null, { timeout: 15000 })
        .then(() => true)
        .catch(() => false);
      check('tuner: once in tune the string is ticked and it moves on to the A string', tuned, await text(page, '#h1'));
      // the played-in file starts again with the flat string: the tuner follows the string it hears, and a
      // string that was ticked off loses its tick when it has gone flat
      const again = await page
        .waitForFunction(() => !document.querySelector('#strings button')?.classList.contains('ok') && /Low E string.*tighten/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 22000 })
        .then(() => true)
        .catch(() => false);
      check('tuner: a ticked string that has gone flat is noticed when it is plucked, and tuned again', again, `${await text(page, '#h1')} | ${await text(page, '#msg')}`);

      // what the app heard can be saved to a file, for finding out why something was not heard right
      await page.goto(base + '?autostart#/settings');
      await page.waitForSelector('#rec');
      await page.click('#rec');
      await page.waitForFunction(() => document.querySelector('#rec')?.textContent?.includes('Stop and save'), null, { timeout: 6000 }).catch(() => undefined);
      await page.waitForTimeout(2600);
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 6000 }).catch(() => null), page.click('#rec')]);
      let saved = false;
      let about = '';
      if (download) {
        const path = resolve(out, 'heard.wav');
        await download.saveAs(path);
        const w = decodeWav(readFileSync(path));
        let peak = 0;
        for (const x of w.samples) peak = Math.max(peak, Math.abs(x));
        about = `${(w.samples.length / w.sampleRate).toFixed(1)} s at ${w.sampleRate} Hz, loudest ${peak.toFixed(3)}, ${download.suggestedFilename()}`;
        // not silence: the room noise of the played-in file is in it at least
        saved = w.sampleRate === 48000 && w.samples.length > 2 * w.sampleRate && peak > 0.0005 && /^noise-floor-heard-.*\.wav$/.test(download.suggestedFilename());
      }
      check('settings: what the app heard through the microphone is saved as a sound file', saved, about || (await text(page, '#recmsg')));
      await browser.close();
    }
  }],
  ['1c', async () => {
    // 1c. microphone path with recordings of a real guitar, when they have been fetched (npm run samples)
    if (!haveGuitar) skip('real guitar: a line of a song and the tuner, played into the microphone from recordings', 'no recordings of a guitar here: npm run samples');
    if (haveGuitar) {
      // the first line of the song: every string left ringing, a new note on a string ending the old one
      const line = firstNotes;
      const played = line.map((n, i) => {
        const next = line.findIndex((m, j) => j > i && m.s === n.s);
        return { clip: guitar(tabMidi(n), n.s), at: 4 + i * 0.6, dur: next < 0 ? undefined : (next - i) * 0.6, gain: 3 };
      });
      const launch = (file: string) =>
        chromium.launch({ channel: 'msedge', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      {
        const browser = await launch(wav(mix(played, 4 + line.length * 0.6 + 6), 'real-first-line.wav'));
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        // the recorded guitar is tuned about 20 cents low: the reference is set to match, as after tuning to it
        await ctx.addInitScript(() => localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { a4: 435 } })));
        const page = await ctx.newPage();
        await page.goto(base + '?autostart#/song/scarborough-fair');
        await page.waitForSelector('#h1');
        const done = await page
          .waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('of full speed'), null, { timeout: 30000 })
          .then(() => true)
          .catch(() => false);
        check('real guitar: recorded notes played into the microphone get through the whole first line', done && (await text(page, '#fbk')).includes('no slips'), await text(page, '#fbk'));
        await page.screenshot({ path: resolve(out, 'real-song.png') });
        await browser.close();
      }
      {
        // the open low E string, plucked every three seconds; in the recording it is some 38 cents flat
        const plucks = Array.from({ length: 4 }, (_, i) => ({ clip: guitar(40, 0), at: 3 + i * 3, gain: 3 }));
        const browser = await launch(wav(mix(plucks, 16), 'real-low-e.wav'));
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await page.goto(base + '?autostart#/tuner');
        await page.waitForSelector('#strings');
        const flat = await page
          .waitForFunction(() => /(3\d|4[0-4]) cents too low/.test(document.querySelector('#msg')?.textContent ?? ''), null, { timeout: 15000 })
          .then(() => true)
          .catch(() => false);
        check('real guitar: the tuner reads the recorded low E string as a good third of a semitone flat', flat, await text(page, '#msg'));
        await page.screenshot({ path: resolve(out, 'real-tuner.png') });
        await browser.close();
      }
    }
  }],
  ['1d', async () => {
    // 1d. microphone path with recordings of a real piano, when they have been fetched: chords are its single
    // keys mixed together, a few milliseconds apart as a hand strikes them, each let go before the next
    if (!havePiano) skip('real piano: chords, keys and a change, played into the microphone from recordings', 'no recordings of a piano here: npm run samples');
    if (havePiano) {
      const launch = (file: string) =>
        chromium.launch({ channel: 'msedge', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      /** the recorded grand is tuned to 441: the app has been told, as it is at the start of a piano session */
      const atPiano = async (browser: Awaited<ReturnType<typeof launch>>): Promise<Page> => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        await ctx.addInitScript(() => localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { pianoA4: 441, instrument: 'piano' } })));
        return ctx.newPage();
      };
      const struck = (id: string, at: number, held: number) => pianoChord(id).midis.map((m, i) => ({ clip: piano(m), at: at + i * 0.006, dur: held, gain: 2 }));
      const key = (m: number, at: number, held: number) => ({ clip: piano(m), at, dur: held, gain: 4 });
      {
        // the first phrase of a song of whole chords: C four times, F twice, C twice
        const chords = ['C', 'C', 'C', 'C', 'F', 'F', 'C', 'C'];
        const browser = await launch(wav(mix(chords.flatMap((c, i) => struck(c, 4 + i * 1.2, 1.0)), 4 + chords.length * 1.2 + 6), 'real-piano-chords.wav'));
        const page = await atPiano(browser);
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/piano/swing-low~keys/1');
        await page.waitForSelector('#h1');
        check('real piano: a piece of chords asks for its first chord, in the key that lies under the hand', (await text(page, '#h1')) === 'Play C: all its keys at once.', await text(page, '#h1'));
        const done = await page
          .waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('of full speed'), null, { timeout: 30000 })
          .then(() => true)
          .catch(() => false);
        check('real piano: recorded chords played into the microphone get through the whole first phrase', done && (await text(page, '#fbk')).includes('no slips') && errors.length === 0, `${await text(page, '#fbk')} ${errors.join(' | ')}`);
        await page.screenshot({ path: resolve(out, 'real-piano-chords.png') });
        await browser.close();
      }
      {
        // the first phrase of a song of broken chords: C, then G, four keys each
        const keys = [60, 64, 67, 64, 67, 71, 74, 71];
        const browser = await launch(wav(mix(keys.map((m, i) => key(m, 4 + i * 0.6, 0.56)), 4 + keys.length * 0.6 + 6), 'real-piano-broken.wav'));
        const page = await atPiano(browser);
        await page.goto(base + '?autostart#/piano/auld-lang-syne-chords~keys/1');
        await page.waitForSelector('#h1');
        const done = await page
          .waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('of full speed'), null, { timeout: 30000 })
          .then(() => true)
          .catch(() => false);
        check('real piano: recorded keys played into the microphone get through a phrase of broken chords', done && (await text(page, '#fbk')).includes('no slips'), await text(page, '#fbk'));
        await page.screenshot({ path: resolve(out, 'real-piano-broken.png') });
        await browser.close();
      }
      {
        // the chord check: C, E and G one at a time, each held, and then all three at once
        const browser = await launch(wav(mix([key(60, 4, 1.6), key(64, 6.2, 1.6), key(67, 8.4, 1.6), ...struck('C', 10.6, 1.6)], 18), 'real-piano-check.wav'));
        const page = await atPiano(browser);
        await page.goto(base + '?autostart#/keys/C');
        await page.waitForSelector('#tiles .tile');
        const done = await page
          .waitForFunction(() => document.querySelectorAll('#tiles .tile.clean').length === 4, null, { timeout: 30000 })
          .then(() => true)
          .catch(() => false);
        check('real piano: the chord check hears the recorded keys ring one by one, and then the chord as a whole', done && (await text(page, '#h1')).includes('Every key rings'), `${await text(page, '#h1')} | ${(await text(page, '#tiles')).replace(/\s+/g, ' ')}`);
        await page.screenshot({ path: resolve(out, 'real-piano-check.png') });
        await browser.close();
      }
      {
        // a change: C and G in turn, a second and a half apart
        const turns = ['C', 'G', 'C', 'G', 'C', 'G', 'C', 'G'];
        const browser = await launch(wav(mix(turns.flatMap((c, i) => struck(c, 4 + i * 1.5, 1.2)), 4 + turns.length * 1.5 + 8), 'real-piano-change.wav'));
        const page = await atPiano(browser);
        await page.goto(base + '?autostart#/change/C/G');
        await page.waitForSelector('#boxa rect');
        const counted = await page
          .waitForFunction(() => /1 changes/.test(document.querySelector('#big')?.textContent ?? ''), null, { timeout: 30000 })
          .then(() => true)
          .catch(() => false);
        check('real piano: the change between two recorded chords is followed through the part without a clock and counted in the minute', counted, `${await text(page, '#h1')} | ${await text(page, '#big')}`);
        await browser.close();
      }
    }
  }],
  ['1e', async () => {
    // 1e. the band: chosen in the settings, and the speaker test of the hearing check. The test needs a microphone
    // that hears the speakers; the fake one of the browser hears only a quiet room, as under headphones, and the
    // test must say so. With the practice instrument alone it says that it needs the microphone.
    const quiet = new Float32Array(SR * 6);
    addNoise(quiet, 0.0015);
    const browser = await chromium.launch({
      channel: 'msedge',
      headless: true,
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav(quiet, 'quiet-room.wav')}`, '--autoplay-policy=no-user-gesture-required', '--lang=en-US'],
    });
    const errors: string[] = [];
    const open = async (route: string, settings: Record<string, unknown>) => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((st) => {
        // only on the first load: a reload must find what the page saved
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { lang: 'en', ...st } }));
          sessionStorage.setItem('seeded', '1');
        }
      }, settings);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(base + '?autostart#/' + route);
      return { page, ctx };
    };
    const saved = (page: Page): Promise<{ band?: string; bandVolume?: number }> => page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').settings ?? {});

    // the settings: the three bands, the loudness, and the way to the speaker test
    {
      const { page, ctx } = await open('settings', {});
      await page.waitForSelector('#band');
      const options = await page.locator('#band option').allTextContents();
      const chosen = await page.locator('#band').inputValue();
      await page.selectOption('#band', 'phones');
      await page.locator('#bandvol').evaluate((el: HTMLInputElement) => {
        el.value = '0.35';
        el.dispatchEvent(new Event('change'));
      });
      await page.reload();
      await page.waitForSelector('#band');
      const after = { band: await page.locator('#band').inputValue(), vol: await page.locator('#bandvol').inputValue(), stored: await saved(page) };
      const link = await page.locator('#bandtest').getAttribute('href');
      check('band: the settings offer the full band, the band for speakers and the click alone, its loudness, and the speaker test', options.join(' | ') === 'Full band (headphones) | Band for speakers | Click only' && chosen === 'speakers' && after.band === 'phones' && after.vol === '0.35' && after.stored.band === 'phones' && link === '#/check/band', `${options.join(' | ')} · ${chosen} → ${after.band}, ${after.vol}, stored ${after.stored.band} ${after.stored.bandVolume} · ${link}`);
      await page.click('#bandtest');
      await page.waitForSelector('#go', { timeout: 6000 }).catch(() => undefined);
      check('band: the speaker test opens from the settings', (await text(page, '#h1')) === 'Can the band play through your speakers?' && (await text(page, '#where')).includes('Speaker test'), `${await text(page, '#h1')} | ${await text(page, '#where')}`);
      await ctx.close();
    }

    // the hearing check leads to it
    {
      const { page, ctx } = await open('check', { instrument: 'guitar' });
      await page.waitForSelector('#bandtest');
      await page.click('#bandtest');
      await page.waitForFunction(() => location.hash === '#/check/band', null, { timeout: 4000 }).catch(() => undefined);
      check('band: the hearing check has the step "Band through speakers"', page.url().endsWith('#/check/band'), page.url());
      await ctx.close();
    }

    // a microphone that hears only the room: the band was not heard, the full band for headphones is offered
    {
      const { page, ctx } = await open('check/band', { instrument: 'guitar', practiceInstrument: true });
      await page.waitForSelector('#go');
      await page.waitForTimeout(800);
      await page.keyboard.press(' ');
      await page.waitForFunction(() => /Keep still/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
      const during = { h1: await text(page, '#h1'), eb: await text(page, '#eb'), now: await page.locator('.checklist li.now').count() };
      const ended = await page
        .waitForFunction(() => /did not hear the band/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 32000 })
        .then(() => true)
        .catch(() => false);
      const shown = { h1: await text(page, '#h1'), phones: await page.locator('#tophones').isVisible(), click: await page.locator('#toclick').isVisible(), steps: await page.locator('.checklist li').allTextContents() };
      await page.screenshot({ path: resolve(out, 'band-test.png') });
      await page.click('#tophones');
      const stored = await saved(page);
      check('band: the speaker test plays the band while the player keeps still, counting down', /^Keep still/.test(during.h1) && /Speaker test · \d+ s/.test(during.eb) && during.now === 1, JSON.stringify(during));
      check('band: with a microphone that hears only the room it says in one sentence that the band was not heard, and offers the full band for headphones', ended && shown.h1 === 'The microphone did not hear the band: with headphones on, the full band is for you.' && shown.phones && !shown.click && stored.band === 'phones', `${JSON.stringify(shown)} · stored ${stored.band}`);
      await ctx.close();
    }

    // the practice instrument alone: the test needs the microphone
    {
      const { page, ctx } = await open('check/band', { instrument: 'guitar', mic: false, practiceInstrument: true });
      await page.waitForSelector('#go');
      await page.waitForTimeout(500);
      await page.keyboard.press(' ');
      await page.waitForFunction(() => /needs the microphone/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      check('band: with the practice instrument alone the speaker test says it needs the microphone', (await text(page, '#h1')) === 'The speaker test needs the microphone: switch it on in the settings.', await text(page, '#h1'));
      // in German
      await ctx.close();
    }
    {
      const { page, ctx } = await open('check/band', { instrument: 'guitar', lang: 'de' });
      await page.waitForSelector('#go');
      check('band: the speaker test speaks German', (await text(page, '#h1')) === 'Kann die Band über deine Lautsprecher spielen?' && (await text(page, '#go')).includes('Test starten'), await text(page, '#h1'));
      await ctx.close();
    }
    check('band: no script errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }],
  ['2', async () => {
    // 2. practice instrument path: the start page, the session around the song of the week, the change drill and the chord check
    {
      const { browser, page, errors } = await guitarPage();

      await page.goto(base + '?autostart#/');
      // without a song of the week the start page asks for one: three that suit, and one's own
      await page.waitForSelector('[data-week]');
      check('home: without a song of the week it asks for one, three that suit and a way to bring your own', (await page.locator('[data-week]').count()) === 3 && (await page.locator('a[href="#/import/sheet/next"]').count()) === 1 && (await text(page, 'h1')) === 'Which song next?', await text(page, 'h1'));
      const roles = await page.locator('.wsong-pick .kick').allInnerTexts();
      check('home: each of the three says what it is for, and how a star gets a song there', /easiest from here/i.test(roles[0]) && /something else/i.test(roles[2]) && (await page.locator('.wsong-pick .note a[href="#/songs"]').count()) === 1, roles.join(' | '));
      await page.screenshot({ path: resolve(out, 'home-choose.png') });
      // the first of the three is the app's proposal: take it
      const weekTitle = await text(page, '.wsong-pick.first h3');
      const weekId = (await page.getAttribute('.wsong-pick.first [data-week]', 'data-week')) ?? '';
      await page.locator('.wsong-pick.first [data-week]').click();
      await page.waitForSelector('.plan');
      check('home: the song of the week is the title, with its parts, one button to play and the band as a switch', (await text(page, 'h1')).includes(weekTitle) && (await page.locator('.wsong-form li').count()) >= 2 && (await text(page, '#go')).includes('Play') && (await page.locator('[data-band]').count()) === 3, `${await text(page, 'h1')} · ${await page.locator('.wsong-form li').count()} parts`);
      check('home: today is four steps around the song: warm up, focus, new, encore', (await page.locator('.plan li').count()) === 4 && (await text(page, '.plan')).includes('Warm up') && /New chords?: [A-G]/.test(await text(page, '.plan')) && (await text(page, '.plan')).includes(weekTitle) && (await text(page, '.plan')).includes('Encore'), (await text(page, '.plan')).replace(/\s+/g, ' '));
      await page.screenshot({ path: resolve(out, 'home.png') });

      // the guided session from start to finish
      await page.keyboard.press('Space');
      await page.waitForSelector('#strings');
      check('session: warms up by tuning first', (await text(page, '#eb')).includes('Step 1 of 4'), await text(page, '#eb'));
      await pressUntilText(page, 'w', '#msg', 'too low');
      check('session: an out-of-tune string is called too low', (await text(page, '#msg')).includes('too low'), await text(page, '#msg'));
      await page.screenshot({ path: resolve(out, 'session-tune.png') });
      // two strings tuned, then back one: it loses its tick and is tuned again
      for (let i = 1; i <= 2; i++) {
        await pressUntil(page, 'n', '#strings button.ok', i, '#gplay');
        await page.waitForFunction((k) => document.querySelectorAll('#strings button')[k]?.classList.contains('hit'), i, { timeout: 4000 }).catch(() => undefined);
      }
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(200);
      check('session: the left arrow goes back a string, which is then tuned again', (await page.locator('#strings button.ok').count()) === 1 && (await text(page, '#h1')).includes('A string'), `${await page.locator('#strings button.ok').count()} ticked, ${await text(page, '#h1')}`);
      for (let i = 2; i <= 6; i++) {
        await pressUntil(page, 'n', '#strings button.ok', i, '#gplay');
        if (i < 6) await page.waitForFunction((k) => document.querySelectorAll('#strings button')[k]?.classList.contains('hit'), i, { timeout: 4000 }).catch(() => undefined);
      }
      // then music: the groove of the song of the week with the band, nothing measured, started by a strum
      await page.waitForSelector('#gplay', { timeout: 8000 });
      check('session: six tuned strings lead into the groove, with nothing measured', (await text(page, '#gkick')).includes('Warm-up') && (await text(page, '#gsub')).includes('nothing is measured') && (await page.locator('#gl0 line, #gl0 path').count()) > 4, `${await text(page, '#gkick')} | ${await text(page, '#gsub')}`);
      await page.keyboard.press('n');
      const grooving = await page.waitForFunction(() => /Round|Count in/.test(document.querySelector('#gsub')?.textContent ?? ''), null, { timeout: 5000 }).then(() => true).catch(() => false);
      check('session: a strum starts the groove, counted in', grooving, await text(page, '#gsub'));
      await page.screenshot({ path: resolve(out, 'session-groove.png') });
      await page.click('#nextstep');
      // the focus: a chord of the coming part that does not ring yet, string by string, with where the fingers go
      await page.waitForSelector('#tiles', { timeout: 8000 });
      check('session: the focus takes a chord the song needs that does not ring yet, and says where the fingers go', (await text(page, '#eb')).includes('Step 2 of 4') && /How to hold [A-G]/.test(await text(page, '#tip')) && /finger: [A-Za-z ]+ string, fret \d/.test(await text(page, '#tip')), `${await text(page, '#eb')} | ${(await text(page, '#tip')).replace(/\s+/g, ' ')}`);
      await page.screenshot({ path: resolve(out, 'session-chord.png') });
      await page.waitForTimeout(600);
      /** Plays every string of the chord on show that is still to come. */
      const playChord = async (): Promise<void> => {
        const strings = await page.locator('#tiles .tile:not(.skip)').count();
        const have = await page.locator('#tiles .tile.clean').count();
        const gone = await page.locator('#tiles .tile').filter({ hasText: 'left out' }).count();
        for (let i = have + 1; i <= strings - gone; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i, '#brief');
        await page.waitForFunction(() => /ring(s)? clean/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      };
      // a string that will not ring: after three tries it is left out of this round, and the check goes on
      for (let i = 0; i < 5 && !(await text(page, '#tiles')).includes('left out'); i++) {
        await page.keyboard.press('m');
        await page.waitForTimeout(1300);
      }
      check('session: a string that will not ring is left out after three tries', (await text(page, '#tiles')).includes('left out'), (await text(page, '#tiles')).replace(/\s+/g, ' '));
      await playChord();
      check('session: the chord ends with what rang, without getting stuck', /\d of \d strings ring clean/.test(await text(page, '#h1')), await text(page, '#h1'));
      // not all of it rang: the step is there to make it ring, so the chord comes again, from the first string
      check('session: a chord that did not ring clean comes again, round 2 of 3, not the next step', /round 2 of 3/.test(await text(page, '#tip')) && /once more/.test(await text(page, '#fwdl')), `${await text(page, '#tip')} | ${await text(page, '#fwdl')}`);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelectorAll('#tiles .tile.clean').length === 0, null, { timeout: 4000 }).catch(() => undefined);
      await playChord();
      const onward = await text(page, '#fwdl');
      check('session: rung clean in the second round, the chord is done and the session goes on', /All \d strings clean/.test(await text(page, '#tip')) && /^(Next step|Next chord: [A-G]\S*)$/.test(onward), `${await text(page, '#tip')} | ${onward}`);
      await page.keyboard.press('ArrowRight');
      // a part with two chords the hand has never tried shows both in the same step
      if (onward.startsWith('Next chord')) {
        const second = onward.replace('Next chord: ', '');
        await page.waitForFunction((c) => document.querySelector('#tip')?.textContent?.includes('How to hold ' + c), second, { timeout: 4000 }).catch(() => undefined);
        check('session: the second new chord of tonight is shown in the same step, and can be left for another day', (await text(page, '#tip')).includes('How to hold ' + second) && (await text(page, '#eb')).includes('Step 2 of 4'), `${await text(page, '#eb')} | ${(await text(page, '#tip')).slice(0, 60)}`);
        await page.click('#nextstep');
      }
      // a song not begun yet is heard first: its words and chords on show, the lesson one press away
      const heardFirst = await page.waitForSelector('.sp-pre', { timeout: 6000 }).then(() => true).catch(() => false);
      check('session: a song not begun yet is heard first, then started on the player\'s word', heardFirst && (await page.locator('#sp-play').count()) === 1 && (await page.locator('.sp-sheet .sp-line').count()) >= 2 && (await page.locator('#sp-go').count()) === 1, await text(page, '.sp-pre h1'));
      if (heardFirst) await page.click('#sp-go');
      await page.waitForSelector('#cbox');
      check('session: the new part of the song is step 3, with a chord diagram for the fingers', (await text(page, '#eb')).includes('Step 3 of 4') && (await page.locator('#cbox circle').count()) >= 3, `${await page.locator('#cbox circle').count()} dots, ${await text(page, '#eb')}`);
      await page.waitForTimeout(600);
      await press(page, 'n', 12, 700);
      await page.screenshot({ path: resolve(out, 'session-song.png') });
      await page.click('#nextstep');
      // the encore: tonight's night, with this week's chords, said in one line, played on the groove
      await page.waitForSelector('#brief', { timeout: 8000 });
      check('session: the encore is tonight\'s game: one line on what to do, its chords, and nothing moves yet', (await text(page, '#brief h1')) === 'Play the chord on a piece to strike it.' && (await page.locator('#brief .night-chords figure').count()) >= 2 && (await page.locator('.night-strip').count()) === 1 && (await page.locator('#con').count()) === 0, `${await text(page, '#brief h1')} · ${await page.locator('#brief .night-chords figure').count()} shapes`);
      await page.screenshot({ path: resolve(out, 'session-brief.png') });
      await page.keyboard.press('Space');
      const counted = await page
        .waitForFunction(() => document.querySelector('#banner')?.classList.contains('count') && /^[1-4]$/.test(document.querySelector('#banner')?.textContent ?? '') && Number((document.querySelector('#scene') as HTMLElement | null)?.dataset.pieces ?? 0) >= 1, null, { timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      // how far the first piece of noise has come toward the lamp: it must not move while the count goes on
      const near = (): Promise<string> => page.evaluate(() => (document.querySelector('#scene') as HTMLElement | null)?.dataset.near ?? '');
      const y0 = await near();
      await page.waitForTimeout(300);
      const y1 = await near();
      await page.screenshot({ path: resolve(out, 'session-count.png') });
      const wears = await page.evaluate(() => (document.querySelector('#scene') as HTMLElement | null)?.dataset.next ?? '');
      check('session: the run counts in, with the first piece already on show, wearing its chord, and nothing coming nearer yet', counted && wears !== '' && y0 !== '' && y0 === y1, `${await text(page, '#banner')} | ${wears} | ${y0} then ${y1}`);
      // the picture of the run: a canvas over the whole window, painted, with the lighthouse scene in it
      const painted = await page.evaluate(() => {
        const c = document.querySelector('#scene') as HTMLCanvasElement | null;
        if (!c) return 'no canvas';
        const box = c.getBoundingClientRect();
        const ctx = c.getContext('2d')!;
        const tones = new Set<string>();
        for (let i = 1; i < 12; i++) {
          for (let j = 1; j < 6; j++) {
            const d = ctx.getImageData(Math.floor((c.width * i) / 12), Math.floor((c.height * j) / 12), 1, 1).data;
            tones.add(`${d[0] >> 4},${d[1] >> 4},${d[2] >> 4}`);
          }
        }
        return `${Math.round(box.width)}x${Math.round(box.height)} of ${innerWidth}x${innerHeight}, ${tones.size} tones`;
      });
      const [, pw, ph, ww, wh, tones] = /^(\d+)x(\d+) of (\d+)x(\d+), (\d+) tones$/.exec(painted) ?? [];
      check('games: the run is played in a painted picture that fills the window', pw === ww && ph === wh && Number(tones) >= 12, painted);
      await page.waitForFunction(() => (document.querySelector('#mid') as HTMLElement | null)?.dataset.gate === 'go', null, { timeout: 8000 }).catch(() => undefined);
      check('session: the encore is the last step', (await text(page, '.hud .k, .night-hud')).toUpperCase().includes('STEP 4 OF 4'), await text(page, '.hud .k, .night-hud'));
      await press(page, 'n', 6, 1100);
      await page.screenshot({ path: resolve(out, 'session-run.png') });
      await page.click('#skipstep, #nextstep').catch(() => page.keyboard.press('ArrowRight'));
      const ended = await page
        .waitForSelector('#endh1', { timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      check('session: it ends with a sentence on the song, what is next tomorrow, and playing on with the band', ended && (await text(page, '.wsong-tomorrow')).includes('Tomorrow') && ((await page.locator('#free').getAttribute('href')) ?? '').startsWith(`#/groove/${weekId}`), `${await text(page, 'h1')} · ${(await text(page, '.wsong-tomorrow')).replace(/\s+/g, ' ')}`);
      await page.screenshot({ path: resolve(out, 'session-done.png') });

      // once today's session is through, the start page says so and offers to play on with the band
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.plan', { timeout: 8000 }).catch(() => undefined);
      check("home: once today's session is done, the start page says so, and offers to play on and another round", /done for today/i.test(await text(page, '.wsong-hero .kick')) && (await text(page, '#go')).includes('Keep playing') && (await text(page, '.heroacts')).includes('Another round'), `${await text(page, '.wsong-hero .kick')} · ${await text(page, '#go')}`);
      await page.screenshot({ path: resolve(out, 'home-done.png') });
      // another round starts from step 1; a session left half-way goes on where it stopped, and can be begun again
      await page.click('a[href="#/session/new"]');
      await page.waitForSelector('#skip');
      await page.click('#skip');
      await page.waitForSelector('#gplay', { timeout: 6000 }).catch(() => undefined);
      await page.click('#nextstep');
      await page.waitForSelector('#tiles', { timeout: 6000 }).catch(() => undefined);
      await page.click('header.top a[href="#/"]');
      await page.waitForSelector('.plan');
      check(
        'home: a session left at step 2 is offered to go on there, with what is done ticked',
        (await text(page, '#go')).includes('Go on at step 2') && (await page.locator('.plan li.done').count()) === 1 && (await page.locator('.plan li.cur').count()) === 1 && (await page.locator('#anew').count()) === 1,
        `${(await text(page, '#go')).replace(/\s+/g, ' ')} · ${await page.locator('.plan li.done').count()} done · ${await text(page, 'h1')}`,
      );
      check('pages: each has its own title', (await page.title()) === 'Today · Noise Floor', await page.title());
      await page.keyboard.press('Space');
      await page.waitForSelector('#tiles', { timeout: 6000 }).catch(() => undefined);
      check('session: going on starts at the step it was left at', (await text(page, '#eb')).includes('Step 2 of 4'), await text(page, '#eb'));
      await page.click('header.top a[href="#/"]');
      await page.waitForSelector('#anew');
      await page.click('#anew');
      await page.waitForSelector('#strings', { timeout: 6000 }).catch(() => undefined);
      check('session: it can also be begun again from step 1', (await text(page, '#eb')).includes('Step 1 of 4'), await text(page, '#eb'));
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('#go');
      // today's session was taken to its end before: begun again and left at step 1, the day still counts as done
      check('home: begun again and left at step 1, the day still counts as done, with playing on offered', (await text(page, '#go')).includes('Keep playing') && (await page.locator('.plan li.done').count()) >= 1, (await text(page, '#go')).replace(/\s+/g, ' '));

      // the change, taught before it is drilled: first without a clock, then one calm minute (the focus of a day, or on its own)
      await page.goto(base + '?autostart#/change/Em/Am');
      await page.waitForSelector('#boxa', { timeout: 8000 });
      check('change: first made without a clock, with both shapes on show', (await text(page, '#eb')).includes('first without a clock') && (await text(page, '#h1')).startsWith('Strum ') && (await page.locator('#boxa circle').count()) >= 2 && (await page.locator('#boxb circle').count()) >= 2, `${await text(page, '#eb')} | ${await text(page, '#h1')}`);
      await page.keyboard.press('n');
      await page.waitForFunction(() => document.querySelector('#h1')?.textContent?.startsWith('Change to'), null, { timeout: 4000 }).catch(() => undefined);
      check('change: at the change it says how it is made', /(stay|keep their shape|move as one|No finger stays)/.test(await text(page, '#tip')), (await text(page, '#tip')).replace(/\s+/g, ' '));
      await page.screenshot({ path: resolve(out, 'session-change.png') });
      for (let i = 0; i < 8 && !(await text(page, '#eb')).includes('one calm minute'); i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(900);
      }
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(900);
      }
      check('change: then one calm minute counts the clean changes', (await text(page, '#eb')).includes('one calm minute') && /^[2-9] changes/.test(await text(page, '#big')), `${await text(page, '#eb')} | ${await text(page, '#big')}`);
      await page.keyboard.press('Space');
      await page.waitForTimeout(200);
      check('change: a minute cut short is not taken for a measurement', (await text(page, '#tip')).includes('Too short to measure'), (await text(page, '#tip')).replace(/\s+/g, ' '));

      await page.goto(base + '?autostart#/chord/F%23m');
      await page.waitForSelector('#tiles');
      await page.waitForTimeout(600);
      for (let i = 1; i <= 3; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i);
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(200);
      check('chord check: the left arrow goes back a string', (await page.locator('#tiles .tile.clean').count()) === 2 && (await text(page, '#eb')).includes('string 3 of 6'), await text(page, '#eb'));
      await pressUntil(page, 'n', '#tiles .tile.clean', 3);
      await pressUntil(page, 'm', '#tiles .tile.muted', 1);
      check('chord check: a muted G string is called muted', (await text(page, '#h1')).includes('G is muted'), await text(page, '#h1'));
      await page.screenshot({ path: resolve(out, 'chord-muted.png') });
      await pressUntil(page, 'b', '#tiles .tile.buzz', 1);
      check('chord check: a buzzing G string is called buzzing', (await text(page, '#h1')).includes('G buzzes'), await text(page, '#h1'));
      for (let i = 4; i <= 6; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i);
      // the result of the last string may still be on its way: wait for it instead of guessing a delay
      await page.waitForFunction(() => document.querySelector('#h1')?.textContent?.includes('Every string rings clean'), null, { timeout: 4000 }).catch(() => undefined);
      check('chord check: six clean strings finish the chord', (await text(page, '#h1')).includes('Every string rings clean'), `${await text(page, '#h1')} | ${(await text(page, '#tiles')).replace(/\s+/g, ' ')}`);
      await page.screenshot({ path: resolve(out, 'chord-done.png') });

      // a chord that already rings is asked for from memory: no picture until it is asked for
      // Am played clean and quickly once (a level of two or more) ...
      await page.goto(base + '?autostart#/chord/Am');
      await page.waitForSelector('#tiles');
      await page.waitForTimeout(400);
      for (let i = 1; i <= 5; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i);
      await page.waitForFunction(() => /rings clean/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      // ... is asked for from memory the next time (the same address again would not open the page anew)
      await page.goto(base + '?autostart#/songs');
      await page.waitForTimeout(300);
      await page.goto(base + '?autostart#/chord/Am');
      await page.waitForSelector('#tiles');
      const hidden = (await text(page, '#tip')).startsWith('From memory') && (await page.locator('#box circle[fill]:not([fill="none"])').count()) === 0;
      await page.keyboard.press('s');
      await page.waitForTimeout(200);
      check('chord check: a chord that already rings is asked for from memory, and S shows its shape', hidden && (await text(page, '#tip')).startsWith('How to hold Am') && (await page.locator('#box circle[fill]:not([fill="none"])').count()) >= 3, (await text(page, '#tip')).slice(0, 60));
      check('practice instrument: hardly any string had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2s', async () => {
    // 2s. practice instrument path: in a session the song's line is practised until it is all green
    {
      const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
      const ringing = (c: string): [string, unknown] => ['chord:' + c, { level: 2, best: 10, last: Date.now(), tops: 0, strings: 6 }];
      const { browser, page, errors } = await guitarPage({ weeks: { guitar: { id: 'amazing-grace-chords', start: today } }, skills: Object.fromEntries(['G', 'C', 'D', 'Em'].map(ringing)) });
      await page.goto(base + '?autostart#/session/new');
      // through the warm-up and the focus to the song (heard first, then its first line)
      for (let k = 0; k < 10 && !((await page.locator('#cbox').count()) && /Line \d+ of/.test(await text(page, '#eb'))); k++) {
        const on = page.locator('#sp-go, #nextstep, #skip').first();
        // the change drill of the focus goes on with Space once its minute is stopped
        if (await on.count()) await on.click();
        else await page.keyboard.press('Space');
        await page.waitForTimeout(1500);
      }
      const lineOf = async (): Promise<string> => /Line (\d+) of/.exec(await text(page, '#eb'))?.[1] ?? '';
      const first = await lineOf();
      // two right strums, one wrong, then right ones to the end of the line
      await press(page, 'n', 2, 800);
      await page.keyboard.press('w');
      await page.waitForTimeout(800);
      const slipSaid = await text(page, '#fbk');
      let again = false;
      for (let i = 0; i < 30 && !again; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(800);
        again = /same line again/.test(await text(page, '#fbk'));
      }
      await page.screenshot({ path: resolve(out, 'session-same-line.png') });
      // the countdown runs out: the same line opens again
      await page.waitForFunction(() => /strum 1 of/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('session: a line played with a wrong chord is played again until it is all green, not left for the next', first !== '' && again && (await lineOf()) === first, `line ${first}: ${slipSaid} … → line ${await lineOf()} | ${await text(page, '#eb')}`);
      // played clean this time: it sits, and the next line of the part follows
      let sits = false;
      for (let i = 0; i < 30 && !sits; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(800);
        sits = /sits\. Now line|Every line of this part sits/.test(await text(page, '#fbk'));
      }
      check('session: played clean, the line sits and the next line of the part follows', sits, await text(page, '#fbk'));
      check('practice instrument: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2t', async () => {
    // 2t. the moving hand in the practice screens: asked for, shown in the place of the screen, closed, played on
    {
      const settings = { a4: 440, buzz: 0.5, mic: false, practiceInstrument: true };
      const small = async (more: Record<string, unknown> = {}): ReturnType<typeof guitarPage> => {
        const x = await guitarPage({ settings: { ...settings, ...more } });
        await x.page.setViewportSize({ width: 1280, height: 600 });
        return x;
      };
      const state = (page: Page): Promise<string> => page.evaluate(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state ?? 'none');
      const until = (page: Page, s: string, ms: number): Promise<boolean> => page.waitForFunction((want) => (document.querySelector<HTMLElement>('.hstage')?.dataset.state ?? 'none') === want, s, { timeout: ms }).then(() => true, () => false);
      /** what the picture shows, as a number: another one when anything in it has moved. 0 for an empty sheet */
      const looks = (page: Page): Promise<number> =>
        page.evaluate(() => {
          const c = document.querySelector<HTMLCanvasElement>('.hs-pic canvas');
          if (!c?.width || !c.height) return 0;
          const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
          let h = 0;
          for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) % 1000000007;
          return h;
        });
      /** a picture that stands is painted once more a moment after it opened; from then on it is the same */
      const settled = async (page: Page): Promise<number> => {
        let last = -1;
        for (let i = 0; i < 20; i++) {
          const h = await looks(page);
          if (h !== 0 && h === last) break;
          last = h;
          await page.waitForTimeout(250);
        }
        return last;
      };
      /** everything on the stage lies inside it, the picture is large, and what it took the place of is out of sight */
      const placed = (page: Page): Promise<string> =>
        page.evaluate(() => {
          const s = document.querySelector('.stage')!.getBoundingClientRect();
          const out = [...document.querySelectorAll<HTMLElement>('.stage button, .stage p, .stage canvas')].filter((e) => e.offsetParent && (e.getBoundingClientRect().bottom > s.bottom + 1 || e.getBoundingClientRect().top < s.top - 1 || e.getBoundingClientRect().right > innerWidth + 1)).map((e) => e.id || e.className || e.tagName);
          const pic = document.querySelector('.hs-pic')?.getBoundingClientRect();
          const still = [...document.querySelectorAll<HTMLElement>('.stage .two, .stage .pairbox, .stage #tab, .stage #pat')].some((e) => e.getClientRects().length);
          return [...out, !pic || pic.height < 240 || pic.width < 1000 ? `picture ${pic?.width} x ${pic?.height}` : '', still ? 'the still picture shows too' : ''].filter(Boolean).join(', ');
        });
      const loaded = (page: Page): Promise<number> => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/hand\/(clips|body|pianoclips)/.test(e.name)).length);

      // the chord check: the chord being built, its clock standing meanwhile, and why a string stays silent
      const chords = async (): Promise<void> => {
        const { browser, page, errors } = await small();
        await page.goto(base + '?autostart#/chord/C');
        await page.waitForSelector('#showhand');
        await page.waitForTimeout(400);
        const began = Date.now();
        check('hand, chord check: a chord that does not ring yet offers its picture, and nothing of it is loaded before', (await text(page, '#showhand')).startsWith('Show me C') && (await loaded(page)) === 0 && (await page.locator('#why').isHidden()), `${await text(page, '#showhand')} · ${await loaded(page)} files`);
        await page.click('#showhand');
        const runs = await until(page, 'play', 8000);
        const first = await looks(page);
        await page.waitForTimeout(4500);
        const second = await looks(page);
        const where = await placed(page);
        await page.screenshot({ path: resolve(out, 'hand-chord.png') });
        check('hand, chord check: the picture moves in the place of the diagram and the lines, and all of it fits a small window', runs && first !== 0 && second !== 0 && first !== second && where === '', `${await state(page)} · ${where}`);
        // what is played while the picture sounds is not judged, and does not close it
        await page.keyboard.press('n');
        // until that string has died away: still ringing when the listening begins again it would be a new sound
        await page.waitForTimeout(2600);
        const kept = (await state(page)) === 'play';
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        check('hand, chord check: nothing is judged while it runs, and Esc gives the screen back as it was', kept && (await state(page)) === 'none' && (await page.locator('#tiles .tile.clean').count()) === 0 && (await page.locator('#box').isVisible()) && (await text(page, '#eb')).includes('string 1 of 5'), await text(page, '#eb'));
        await pressUntil(page, 'n', '#tiles .tile.clean', 1);
        await pressUntil(page, 'm', '#tiles .tile.muted', 1);
        check('hand, chord check: a string that stays silent offers why', (await text(page, '#why')) === 'Why does that happen?', await text(page, '#tip'));
        // a string struck twice on a busy machine still sounds: heard after the click it would close the picture
        await page.waitForTimeout(1200);
        await page.click('#why');
        await until(page, 'play', 6000);
        const cause = (await page.locator('.hs-pic canvas').getAttribute('aria-label')) ?? '';
        const over = await until(page, 'done', 25000);
        const asks = await text(page, '.hp-ask');
        await page.waitForTimeout(700);
        await page.keyboard.press('n');
        const counted = await page.waitForFunction(() => document.querySelectorAll('#tiles .tile.clean').length === 2, null, { timeout: 2500 }).then(() => true, () => false);
        check('hand, chord check: after "Now you" the first pluck counts and takes the picture away', over && /Pluck the D string/.test(asks) && counted && (await state(page)) === 'none', `${cause} · ${asks} · ${await text(page, '#eb')}`);
        for (let i = 3; i <= 5; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i);
        await page.waitForFunction(() => /rings clean/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
        const said = await text(page, '#tip');
        const took = Number(/(\d+) seconds after/.exec(said)?.[1] ?? 999);
        const wall = (Date.now() - began) / 1000;
        // two pictures ran, more than twelve seconds of them: the time to find the chord does not contain them
        check('hand, chord check: the time the pictures ran is not counted as time to find the chord', took < wall - 10, `${took} s of ${wall.toFixed(0)}`);
        check('hand, chord check: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      };

      // chord changes: in the direction asked for, only without a clock; and slurs, where the picture waits beside the tab
      const changes = async (): Promise<void> => {
        const { browser, page, errors } = await small();
        await page.goto(base + '?autostart#/change/C/G');
        await page.waitForSelector('#boxa');
        await page.waitForTimeout(500);
        const early = await page.locator('#showhand').isVisible();
        await pressUntilText(page, 'n', '#h1', 'Change to G');
        const offered = (await text(page, '#showhand')).startsWith('Show me the change');
        await page.keyboard.press('d');
        await until(page, 'play', 8000);
        const there = (await page.locator('.hs-pic canvas').getAttribute('aria-label')) ?? '';
        await page.waitForTimeout(2500);
        const where = await placed(page);
        await page.screenshot({ path: resolve(out, 'hand-change.png') });
        await page.keyboard.press('d');
        await page.waitForTimeout(200);
        check('hand, changes: offered after the first strum, and in the place of the diagrams while it runs', !early && offered && where === '' && (await page.locator('#boxa').isVisible()), `${there} · ${where}`);
        await pressUntilText(page, 'n', '#h1', 'Change to C');
        await page.keyboard.press('d');
        await until(page, 'play', 8000);
        const back = (await page.locator('.hs-pic canvas').getAttribute('aria-label')) ?? '';
        check('hand, changes: the picture is of the change asked for now, there and back', there !== '' && back !== '' && there !== back, `${there} | ${back}`);
        // Space is the picture's while it runs, and the screen's once it is closed
        await page.keyboard.press('Space');
        const paused = await until(page, 'pause', 2000);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        await page.keyboard.press('Space');
        await page.waitForTimeout(200);
        await pressUntilText(page, 'n', '#big', '0 changes');
        await page.keyboard.press('d');
        await page.waitForTimeout(600);
        check('hand, changes: in the minute there is no picture', paused && (await page.locator('#showhand').isHidden()) && (await state(page)) === 'none' && (await text(page, '#eb')).includes('one calm minute'), `${await text(page, '#eb')} · ${await state(page)}`);

        await page.goto(base + '?autostart#/slur/1');
        await until(page, 'wait', 8000);
        const before = await settled(page);
        await page.waitForTimeout(700);
        const still = before !== 0 && before === (await looks(page));
        check('hand, slurs: the picture of the pattern waits beside the tab and does not move', still && (await page.locator('#tab').isVisible()) && (await text(page, '.slurhead .btn')).startsWith('Show me the hammer-on'), `${before}`);
        await page.keyboard.press('d');
        await until(page, 'play', 3000);
        await page.waitForTimeout(600);
        const big = await placed(page);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        await pressUntilText(page, 'n', '#h1', 'Hammer on');
        const gone = await state(page);
        // the second note does not come: the usual fault can be looked at, and the round goes on afterwards
        await page.waitForTimeout(1500);
        await page.keyboard.press('w');
        await page.waitForFunction(() => /did not sound/.test(document.querySelector('#fbk')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
        const why = await text(page, '#why');
        await page.click('#why');
        const shows = await until(page, 'play', 6000);
        await page.screenshot({ path: resolve(out, 'hand-slur.png') });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        check('hand, slurs: large while it runs, gone with the first note, and after a miss there is what usually goes wrong', big === '' && gone === 'none' && why === 'What usually goes wrong' && shows && (await page.locator('#tab').isVisible()), `${big} · ${gone} · ${why} · ${await text(page, '#fbk')}`);
        check('hand, changes and slurs: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      };

      // strumming, a phone, and the ways it can go differently: no network, reduced motion
      const others = async (): Promise<void> => {
        const { browser, page, errors } = await small();
        await page.goto(base + '?autostart#/strum/folk');
        await page.waitForSelector('#showhand');
        const about = await text(page, '#rungnote');
        await page.click('#showhand');
        await until(page, 'play', 8000);
        await page.waitForTimeout(1500);
        const where = await placed(page);
        await page.screenshot({ path: resolve(out, 'hand-strum.png') });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        await page.keyboard.press('Space');
        await page.waitForTimeout(400);
        await page.keyboard.press('d');
        await page.waitForTimeout(500);
        check('hand, strumming: the hand on this pattern, and never while the click runs', where === '' && about.startsWith('The fretting hand') && (await state(page)) === 'none' && (await page.locator('#showhand').isHidden()) && (await text(page, '#go')).startsWith('Stop'), `${where} · ${about}`);

        await page.route('**/hand/clips*', (r) => r.abort());
        await page.goto(base + '?autostart#/chord/G');
        await page.waitForSelector('#showhand');
        await page.click('#showhand');
        await page.waitForFunction(() => /did not load/.test(document.querySelector('#showhand')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => undefined);
        await page.waitForTimeout(300);
        const said = await text(page, '#showhand');
        await pressUntil(page, 'n', '#tiles .tile.clean', 1);
        check('hand: if it cannot be loaded, the still picture stays and the check goes on', /did not load/.test(said) && (await page.locator('#box').isVisible()) && (await page.locator('#tiles .tile.clean').count()) === 1, said);
        await page.unroute('**/hand/clips*');

        await page.emulateMedia({ reducedMotion: 'reduce' });
        // another address, so that the page is really loaded anew: a browser may keep in mind that an import failed
        await page.goto(base + '?autostart&anew#/change/Em/Am');
        await page.waitForSelector('#boxa');
        await page.waitForTimeout(700);
        await pressUntilText(page, 'n', '#h1', 'Change to Am');
        await page.click('#showhand');
        await until(page, 'pause', 8000);
        const stands = await settled(page);
        await page.waitForTimeout(500);
        const same = stands !== 0 && stands === (await looks(page));
        const steps = await text(page, '.hs-do .btn');
        for (let i = 0; i < 12 && (await state(page)) === 'pause'; i++) await page.keyboard.press('ArrowRight');
        check('hand, reduced motion: still pictures to step through, then "Now you"', same && /^Next \(1 of \d\)/.test(steps) && (await state(page)) === 'done' && (await text(page, '.hs-say')) === 'Now you.', `${steps} · ${await state(page)}`);
        await page.emulateMedia({ reducedMotion: 'no-preference' });

        // a phone: the picture and its buttons fit, and the result stands above the advice
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(base + '?autostart&anew#/chord/D');
        await page.waitForSelector('#tiles');
        await page.click('#showhand');
        await until(page, 'play', 8000);
        await page.waitForTimeout(800);
        const phone = await page.evaluate(() => {
          const s = document.querySelector('.stage')!.getBoundingClientRect();
          const pic = document.querySelector('.hs-pic')!.getBoundingClientRect();
          return [...document.querySelectorAll<HTMLElement>('.handplace button, .hs-say, .hs-pic')].every((e) => e.getBoundingClientRect().bottom <= s.bottom + 1 && e.getBoundingClientRect().right <= innerWidth + 1) && pic.height > 300 && document.documentElement.scrollWidth <= innerWidth;
        });
        await page.screenshot({ path: resolve(out, 'hand-phone.png') });
        await page.click('.hp-close');
        await page.waitForTimeout(200);
        const tiles = await page.evaluate(() => document.querySelector('#tiles')!.getBoundingClientRect().bottom <= document.querySelector('.stage')!.getBoundingClientRect().bottom + 1);
        check('hand, on a phone: the picture and its buttons fit, and closed the result of every string is in sight', phone && tiles, `${phone} ${tiles}`);
        check('hand, strumming and the rest: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      };

      // the piano, in German: the hand on the keys that are marked, never on others
      const keysHand = async (): Promise<void> => {
        const { browser, page, errors } = await small({ instrument: 'piano', lang: 'de' });
        await page.goto(base + '?autostart#/keys/C');
        await page.waitForSelector('#showhand');
        await page.waitForTimeout(500);
        const offer = await text(page, '#showhand');
        await page.click('#showhand');
        await until(page, 'play', 10000);
        await page.waitForTimeout(2500);
        const where = await placed(page);
        const keysSaid = (await page.locator('.hs-pic canvas').getAttribute('aria-label')) ?? '';
        await page.screenshot({ path: resolve(out, 'hand-keys.png') });
        const over = await until(page, 'done', 25000);
        await page.waitForTimeout(700);
        await page.keyboard.press('n');
        const counted = await page.waitForFunction(() => document.querySelectorAll('#tiles .tile.clean').length === 1, null, { timeout: 2500 }).then(() => true, () => false);
        check('hand, piano chord check: the hand on its keys, and after "Jetzt du" the first key counts', offer.startsWith('Zeig mir C') && where === '' && /Daumen auf C/.test(keysSaid) && over && counted && (await state(page)) === 'none', `${offer} · ${where} · ${keysSaid} · ${counted}`);
        await page.goto(base + '?autostart#/change/C/Dm');
        await page.waitForSelector('#boxa rect');
        await page.waitForTimeout(300);
        await pressUntilText(page, 'n', '#h1', 'Dm');
        const near = await text(page, '#showhand');
        await page.goto(base + '?autostart#/change/C/G');
        await page.waitForFunction(() => /Spiel C/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => undefined);
        await pressUntilText(page, 'n', '#h1', 'G');
        const far = await text(page, '#showhand');
        await page.keyboard.press('d');
        await until(page, 'play', 10000);
        const alt = (await page.locator('.hs-pic canvas').getAttribute('aria-label')) ?? '';
        check('hand, piano changes: the change where its keys are the marked ones, elsewhere the next chord on the marked keys', near.startsWith('Zeig mir den Wechsel') && far.startsWith('Zeig mir G') && /Daumen auf G, 3 auf H und 5 auf D/.test(alt), `${near} | ${far} | ${alt}`);
        check('hand, piano: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      };
      // two browsers at a time: the pictures cost more than a page that only waits for sound
      await Promise.all([chords().then(others), changes().then(keysHand)]);
    }
  }],
  ['2a', async () => {
    // 2a. practice instrument path: playing along, songs and their pages, your own song, the handbook
    {
      // a player who brings a few chords along: the song list then says which of a song's it knows
      const ringing = (c: string): [string, unknown] => ['chord:' + c, { level: 2, best: 12, last: Date.now() - 86400000, tops: 0, strings: 6 }];
      const { browser, page, errors } = await guitarPage({ skills: Object.fromEntries(['Em', 'Am', 'C', 'G', 'D'].map(ringing)) });

      // playing along with the click: one line, then two lines in a row at full speed
      const playAlong = async (count: number, sign = true): Promise<void> => {
        // a lesson with the click starts nothing before the sign: Space gives it, once the lesson opened waits for it
        if (sign && (await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).then(() => true).catch(() => false))) await page.keyboard.press('Space');
        for (let i = 0; i < count; i++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await page.keyboard.press('n');
        }
      };
      const hits = async (): Promise<number> => Number(/(\d+) of \d+ on the click/.exec(await text(page, '#fbk'))?.[1] ?? -1);
      await page.goto(base + '?autostart#/song/scarborough-fair/2');
      await page.waitForSelector('#rowA');
      await page.waitForTimeout(1500);
      const waiting = { h1: await text(page, '#h1'), armed: await page.locator('#app[data-armed]').count(), step: await page.evaluate(() => (document.querySelector('#app') as HTMLElement).dataset.step ?? 'none') };
      check('play along: the second rung starts nothing by itself: it waits for the first note of the line', /^Play \S+ to start\.$/.test(waiting.h1) && waiting.armed === 1 && waiting.step === 'none' && (await page.getAttribute('#st1', 'aria-pressed')) === 'true', JSON.stringify(waiting));
      // the first note, played, is the sign: the click counts in
      await pressUntilText(page, 'n', '#h1', 'Get ready');
      check('play along: the first note played starts the count-in', (await text(page, '#h1')).includes('Get ready') && !(await page.locator('#app[data-armed]').count()), `${await text(page, '#h1')} | ${await text(page, '#eb')}`);
      await playAlong(12, false);
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('on the click'), null, { timeout: 8000 }).catch(() => undefined);
      check('play along: twelve notes played with the marker are on the click', (await hits()) >= 11, await text(page, '#fbk'));
      await page.screenshot({ path: resolve(out, 'click-line.png') });

      // with the click, a take that fell apart is followed by the bar where it did, alone
      // (opened anew: the line before may sit and wait, and the same address again would leave it so)
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('#list li');
      await page.goto(base + '?autostart#/song/scarborough-fair/2');
      await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).catch(() => undefined);
      await page.keyboard.press('Space');
      const oneBar = await page
        .waitForFunction(() => /^Only bar \d+ this time/.test(document.querySelector('#fbk')?.textContent ?? ''), null, { timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      check('play along: after a take that fell apart, the bar where it did is played alone', oneBar, await text(page, '#fbk'));

      // the check at the end of a stage takes its chords in a row, from memory
      await page.goto(base + '?autostart#/chord/check/Em/Am');
      await page.waitForSelector('#tiles');
      check('stage check: several chords in a row, without their pictures', (await text(page, '#eb')).includes('Chord 1 of 2') && (await text(page, '#tip')).startsWith('From memory'), `${await text(page, '#eb')} | ${(await text(page, '#tip')).slice(0, 40)}`);

      await page.goto(base + '?autostart#/song/scarborough-fair/3');
      await page.waitForSelector('#rowA');
      // from the last line but one, so that the take is two lines long
      for (let i = 0; i < 8 && !(await text(page, '#where')).includes('Line 3 of 4'); i++) {
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(150);
      }
      await page.waitForFunction(() => (document.querySelector('#app') as HTMLElement).dataset.step === '-1', null, { timeout: 5000 }).catch(() => undefined);
      check('full speed: shows the line being played and the next one, without the fretboard', (await page.locator('#rowB text').count()) > 6 && (await page.locator('#hands').isHidden()), `${await page.locator('#rowB text').count()} marks in the second row`);
      await playAlong(6);
      await page.screenshot({ path: resolve(out, 'click-full.png') });
      for (let i = 6; i < 24; i++) {
        await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
        await page.keyboard.press('n');
      }
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('on the click'), null, { timeout: 8000 }).catch(() => undefined);
      check('full speed: two lines in a row at 100%', (await hits()) >= 21 && (await text(page, '#fbk')).includes('at 100%'), await text(page, '#fbk'));

      // a strummed song, in wait mode
      await page.goto(base + '?autostart#/song/four-chords/1');
      await page.waitForSelector('#rowA');
      // hearing the line first: the app plays it, and does not take its own playing for the player's
      await page.keyboard.press('h');
      await page.waitForTimeout(700);
      check('lesson: the line can be heard before it is played, and the model does not count as playing', (await text(page, '#fbk')).startsWith('Listen') && (await text(page, '#h1')).includes('Strum A'), `${await text(page, '#fbk')} | ${await text(page, '#h1')}`);
      await page.keyboard.press('r');
      check('strummed song: asks for a strum and shows the chord', (await text(page, '#h1')).includes('Strum A') && (await page.locator('#cbox circle').count()) >= 3, await text(page, '#h1'));
      await page.waitForTimeout(600);
      // a hit on dead strings is not a strum, and the lesson says what it was
      // (once the notes of the check before have died away: a hit that only stops them is not a dead strum)
      await page.waitForTimeout(2400);
      await page.keyboard.press('x');
      const dead = await page
        .waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('dead'), null, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      check('strummed song: a hit on dead strings is called dead, not taken for the chord', dead && (await text(page, '#h1')).includes('Strum A'), await text(page, '#fbk'));
      await press(page, 'n', 4, 900);
      check('strummed song: after four strums of A it asks for the change to F♯m', /Change to F♯m/.test(await text(page, '#h1')), await text(page, '#h1'));
      await page.screenshot({ path: resolve(out, 'strum-song.png') });
      await press(page, 'n', 4, 900);
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('of full speed'), null, { timeout: 5000 }).catch(() => undefined);
      check('strummed song: the line is finished and measured', (await text(page, '#fbk')).includes('of full speed'), await text(page, '#fbk'));

      // your own song from a tab
      await page.goto(base + '?autostart#/import');
      await page.waitForSelector('#src');
      await page.click('#example');
      check('import: the example tab is read', /Found 14 notes in 2 bars/.test(await text(page, '#found')) && (await page.locator('#preview text').count()) > 6, await text(page, '#found'));
      await page.fill('#title', 'Check song');
      await page.screenshot({ path: resolve(out, 'import.png') });
      await page.click('#save');
      await page.waitForSelector('#rowA');
      check('import: the new song opens as a lesson, its title the way out to its page', (await text(page, 'header.top a')).includes('Check song') && /^#\/songs\/.+/.test((await page.getAttribute('header.top a', 'href')) ?? '') && (await text(page, '#h1')).includes('together'), `${await text(page, 'header.top a')} | ${await text(page, '#h1')}`);
      await page.keyboard.press('n');
      await page.waitForTimeout(500);
      check('import: its first step is heard', (await text(page, '#fbk')).includes('right'), await text(page, '#fbk'));
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('.lib');
      const rows = (): Promise<number> => page.locator('.lib li:not(.sep)').count();
      // the list opens on the level of the song that is being learned; "All" shows every song
      const levels = (await page.locator('[data-level] small').allInnerTexts()).map(Number);
      // the riffs, power chords and picking patterns are in the list too, none of them hard: the share is the book's
      const book = SONGS.length - EXERCISES().length;
      check('songs: the songbook has some seventy songs free of copyright, every level with a fair share of them', levels[0] === SONGS.length + 1 && book >= 65 && Math.min(...levels.slice(1)) >= (book + 1) / 7 && (await rows()) < levels[0], `all ${levels[0]} (${book} of the book), levels ${levels.slice(1).join(' / ')}, ${await rows()} shown at first`);
      await page.click('[data-level="0"]');
      check('songs: the list has the built-in songs and the new one', (await rows()) === SONGS.length + 1 && (await text(page, '.lib')).includes('Check song'), `${await rows()} songs`);
      check('songs: every song says how hard it is and why, and which of its chords already ring', (await page.locator('.lib .grade').count()) === SONGS.length + 1 && (await text(page, '.lib')).includes('Basic version') && (await text(page, '.lib')).includes('Open chords only') && /You know (all )?\d of its/.test(await text(page, '.lib')) && /hard/i.test(await text(page, '.lib li:last-child .grade')), (await text(page, '.lib li:last-child')).replace(/\s+/g, ' ').slice(0, 160));
      await page.screenshot({ path: resolve(out, 'songs.png') });
      await page.fill('#q', 'scarborough');
      check('songs: a search finds a song by its name, whatever its level', (await rows()) >= 1 && (await text(page, '.lib')).includes('Scarborough Fair'), (await page.locator('.lib li:not(.sep) b:first-child').allInnerTexts()).join(' | '));
      // a song in the list opens its page first: hear it, what it asks, the way through it
      await page.fill('#q', 'amazing grace');
      await page.locator('.lib li:not(.sep)', { hasText: 'Amazing Grace (chords)' }).first().click();
      await page.waitForSelector('.songp', { timeout: 5000 }).catch(() => undefined);
      const songPageAt = await page.evaluate(() => location.hash);
      check('song page: a song in the list opens its page, with hearing it, what it asks and the way through it', songPageAt === '#/songs/amazing-grace-chords' && (await page.locator('.songp .paper').count()) === 4 && (await page.locator('.sp-chord').count()) === 4 && (await page.locator('.sp-l').count()) === 4, `${songPageAt}, ${await page.locator('.songp .paper').count()} sheets`);
      // hearing it: the tune over the chords, the words of each bar lighting up as it is played (the second bar after
      // the upbeat and the first bar, some 3.2 to 5.4 s in), and the first verse of the five lit in the form
      await page.click('#sp-play');
      await page.waitForTimeout(4300);
      const lit = await page.evaluate(() => ({ now: document.querySelectorAll('.sp-w s.now').length, sung: document.querySelectorAll('.sp-w s.sung').length, bar: (document.querySelector('.sp-c.on') as HTMLElement | null)?.dataset.bar ?? '', part: document.querySelector('.sp-fp.on')?.textContent ?? '', parts: document.querySelectorAll('.sp-fp').length }));
      check('song page: playing the song lights up its words and chords as they come, and the verse in the whole form', lit.now === 1 && lit.sung >= 1 && lit.bar === '1' && lit.part === 'Verse 1' && lit.parts === 5, JSON.stringify(lit));
      await page.click('#sp-play');
      await page.screenshot({ path: resolve(out, 'song-page.png'), fullPage: true });
      // a song without words has its tune written for it (Tom Dooley); one with no tune at all (the four-chord
      // exercise) says so, and offers a recording to search for
      await page.goto(base + '?autostart#/songs/tom-dooley');
      await page.waitForSelector('.songp');
      check('song page: a song without words is heard with its tune too', (await page.locator('#sp-tune').count()) === 1 && (await text(page, '.sp-listen .note')).includes('tune and the chords'), await text(page, '.sp-listen .note'));
      await page.goto(base + '?autostart#/songs/four-chords');
      await page.waitForSelector('.songp');
      check('song page: without a tune it says so, plays the chords, and offers a recording to search for', (await text(page, '.sp-note')).includes('no tune for this song yet') && (await page.locator('.sp-note a[target="_blank"][rel~="noopener"]').count()) === 1 && (await page.locator('#sp-tune').count()) === 0, await text(page, '.sp-note'));
      await page.click('#sp-start');
      await page.waitForFunction(() => location.hash.startsWith('#/song/four-chords'), null, { timeout: 4000 }).catch(() => undefined);
      check('song page: its button opens the lesson', (await page.evaluate(() => location.hash)).startsWith('#/song/four-chords'), await page.evaluate(() => location.hash));
      // a whole song: its form as chips, the parts named over their lines, its real length, and the words of any time round
      await page.goto(base + '?autostart#/songs/whiskey-in-the-jar');
      await page.waitForSelector('.sp-fp');
      const form = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.sp-fp')].map((b) => b.textContent), heads: [...document.querySelectorAll('.sp-pt')].map((h) => h.textContent), time: document.querySelector('#sp-time')?.textContent ?? '', first: document.querySelector('.sp-w[data-b="0"]')?.textContent ?? '' }));
      check('song page: a whole song shows its form, its parts and its length with every verse', form.chips.join() === 'Verse 1,Chorus,Verse 2,Chorus,Verse 3,Chorus,Verse 4,Chorus' && form.heads.join() === 'Verse,Chorus' && /\/ 3:\d\d$/.test(form.time) && form.first === 'As I was a walking', JSON.stringify(form));
      await page.click('.sp-fp[data-k="2"]');
      check('song page: a chip of the form shows that verse\'s words under the chords', (await text(page, '.sp-w[data-b="0"]')) === "It's when I got the" && (await page.getAttribute('.sp-fp[data-k="2"]', 'aria-pressed')) === 'true', await text(page, '.sp-w[data-b="0"]'));
      // any song from its chord sheet: pasted, read as parts and the whole song, saved, its page opened
      await page.goto(base + '?autostart#/import/sheet');
      await page.waitForSelector('#sheet');
      await page.click('#example');
      const sheet = await page.evaluate(() => ({ found: document.querySelector('#found')?.textContent ?? '', parts: [...document.querySelectorAll('.cs-part h3')].map((h) => h.textContent), chords: document.querySelector('.cs-line .cs-bar b')?.textContent ?? '', local: document.querySelector('.cs-head')?.textContent?.includes('stays on this computer') }));
      check('chord sheet: the example is read as verses and choruses, chords over words, and it says it stays here', sheet.found.includes('2 parts, sung 4 times round') && sheet.parts.join() === 'Verse 1,Chorus,Verse 2,Chorus' && sheet.chords === 'G' && !!sheet.local, JSON.stringify(sheet));
      await page.fill('#sheet', '[Verse]\nEb        Bb\nOh blow ye winds\n[Chorus]\nCmaj9 G/B\nBring back');
      check('chord sheet: chords the app has no shape for are named, with a transposition that plays them all; others are simplified', /no shape for Eb/.test(await text(page, '#found')) && (await page.locator('#moveit').count()) === 1 && /Cmaj9 → Cmaj7/.test(await text(page, '#found')), await text(page, '#found'));
      await page.click('#example');
      await page.fill('#title', 'Sheet check');
      await page.click('#save');
      await page.waitForSelector('.songp', { timeout: 5000 }).catch(() => undefined);
      check('chord sheet: saved, it is one of your own songs and its page opens with its form', /^#\/songs\/my-/.test(await page.evaluate(() => location.hash)) && (await text(page, '.sp-head h1')) === 'Sheet check' && (await page.locator('.sp-fp').count()) === 4, `${await page.evaluate(() => location.hash)} ${await text(page, '.sp-head h1')}`);
      // taken out again, so that the list below counts the book and the song from the tab
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('.lib');
      await page.fill('#q', 'sheet check');
      check('chord sheet: a pasted song has a star, so it is offered when the next song is chosen', (await page.locator('.lib li', { hasText: 'Sheet check' }).locator('[data-fav]').getAttribute('aria-pressed')) === 'true', 'star');
      await page.click('[data-del]');
      await page.click('[data-del]');
      await page.waitForFunction(() => !document.querySelector('[data-del]'), null, { timeout: 4000 }).catch(() => undefined);
      await page.fill('#q', '');
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('.lib');
      await page.fill('#q', 'scarborough');
      await page.fill('#q', 'spiritual');
      const spirituals = await rows();
      await page.fill('#q', 'd7');
      const withChord = await rows();
      check('songs: a search also finds songs by who made them and by a chord', spirituals >= 8 && withChord >= 8 && withChord < 60, `${spirituals} spirituals, ${withChord} with D7`);
      await page.fill('#q', '');
      await page.selectOption('#kindsel', 'melody');
      check('songs: the list can be narrowed to tunes on single strings, the riffs and the pentatonic among them', (await rows()) >= 28 && (await rows()) <= 60 && (await text(page, '.lib')).includes('Greensleeves') && (await text(page, '.lib')).includes('Riff 1') && !(await text(page, '.lib')).includes('Skip to My Lou'), `${await rows()} tunes`);
      await page.selectOption('#kindsel', '');
      await page.fill('#q', 'check song');
      await page.click('[data-del]');
      await page.click('[data-del]');
      await page.waitForFunction(() => !document.querySelector('[data-del]'), null, { timeout: 4000 }).catch(() => undefined);
      await page.fill('#q', '');
      await page.click('[data-level="0"]');
      check('songs: a song of your own can be removed again', (await rows()) === SONGS.length, `${await rows()} songs`);

      // a song from the songbook: two chords to the bar, then a strumming pattern with upstrokes
      await page.goto(base + '?autostart#/song/swing-low/1');
      await page.waitForSelector('#rowA');
      const names = await page.locator('#rowA .chn').allTextContents();
      check('songbook: a strummed song names every chord where it begins, and who the song is by', names.join(' ').startsWith('D G D') && (await text(page, '#where')).includes('Spiritual') && /chorus/i.test(await text(page, '#where')) && (await text(page, '#h1')).includes('Strum D'), `${names.join(' ')} | ${await text(page, '#where')} | ${await text(page, '#h1')}`);
      // the first bar is D four times; the second is G twice, then D twice
      await press(page, 'n', 3, 500);
      await pressUntilText(page, 'n', '#h1', 'Change to G');
      await pressUntilText(page, 'n', '#h1', 'Strum G');
      await pressUntilText(page, 'n', '#h1', 'Change to D');
      check('songbook: the second chord of a bar is asked for when its turn comes', (await text(page, '#h1')).includes('Change to D'), await text(page, '#h1'));
      await page.goto(base + '?autostart#/song/loch-lomond/1');
      await page.waitForSelector('#rowA');
      await page.waitForTimeout(400);
      // down, down, then the first upstroke
      await press(page, 'n', 1, 500);
      await pressUntilText(page, 'n', '#h1', 'on the way back up');
      check('songbook: an upstroke is said to be one', (await text(page, '#h1')).includes('on the way back up') && (await text(page, '#sub')).includes('upstroke'), `${await text(page, '#h1')} | ${await text(page, '#sub')}`);
      await page.screenshot({ path: resolve(out, 'song-pattern.png') });
      // a barre chord up the neck is drawn from its own fret, with the fret named
      await page.goto(base + '?autostart#/chord/C%23m');
      await page.waitForSelector('#eb');
      await page.waitForTimeout(400);
      check('songbook: a chord shape above the fifth fret is shown from its lowest fret', (await text(page, '#app')).includes('4fr'), (await text(page, 'h1')).slice(0, 80));

      await page.goto(base + '?autostart#/tuner/any');
      await page.waitForSelector('#note');
      await page.screenshot({ path: resolve(out, 'tuner-any.png') });

      // introductions: before a step is asked for the first time, the app says what it is and shows how
      await page.goto(base + '?autostart&intros#/chord/Em');
      await page.waitForSelector('#pts');
      await page.keyboard.press('Space');
      await page.waitForFunction(() => document.querySelector('#h1')?.textContent === 'How to read a chord picture', null, { timeout: 3000 }).catch(() => undefined);
      check('basics: before the first chord check come what a chord is and how to read a chord picture', (await text(page, '#h1')) === 'How to read a chord picture' && (await page.locator('#pts li').count()) === 4 && (await page.locator('#art circle').count()) >= 3, await text(page, '#h1'));
      await page.keyboard.press('Space');
      await page.waitForFunction(() => document.querySelector('#h1')?.textContent === 'How to press a string', null, { timeout: 3000 }).catch(() => undefined);
      await page.keyboard.press('Space');
      await page.waitForSelector('#tiles', { timeout: 4000 }).catch(() => undefined);
      check('basics: after the introductions the step itself begins, and they are not shown again', (await text(page, '#h1')).includes('Hold Em'), await text(page, '#h1'));
      await page.goto(base + '?autostart&intros#/change/Em/Am');
      await page.waitForSelector('#try');
      await page.waitForTimeout(500);
      await pressUntilText(page, 'n', '#try', 'heard 1 of 4');
      check('basics: how to strum comes with something to try, and the app hears it', (await text(page, '#h1')) === 'How to strum' && (await text(page, '#try')).includes('heard 1 of 4'), (await text(page, '#try')).replace(/\s+/g, ' '));
      await page.goto(base + '?autostart#/basics');
      await page.waitForSelector('#leaf h2');
      const toc = (): Promise<string[]> => page.locator('#toc [data-page] b').allInnerTexts();
      check(
        'basics: the handbook has every introduction of the guitar, in chapters and in the order to read them',
        (await toc()).length === 19 && (await toc())[0] === 'The guitar, and how to hold it' && (await toc()).includes('Hammer-on and pull-off') && (await toc()).includes('Slides, bends and vibrato') && (await toc()).includes('Sore fingertips, and practice in the head') && (await toc()).includes('Strumming patterns') && (await toc()).includes('Power chords') && (await toc()).includes('Playing by ear') && !(await toc()).includes('Finding the keys') && (await page.locator('#toc .chap').count()) === 8 && (await text(page, '#toc .chap >> nth=1')).includes('Chords'),
        `${(await toc()).length} pages in ${await page.locator('#toc .chap').count()} chapters`,
      );
      // it opens on a page, not on a list: the first one that has not been read, with its picture
      const opened = await text(page, '#ttl');
      const readBefore = await page.locator('#toc a.read').count();
      check('basics: the handbook opens on the first page that has not been read, with its picture and the way on', (await toc()).includes(opened) && (await page.locator('#leaf .pic svg *').count()) > 5 && (await page.locator('#leaf .points li').count()) >= 3 && /^next/i.test(await text(page, '#next')) && /\d+ of 19 read/.test(await text(page, '#meter')) && /comes up/i.test(await text(page, '#leaf .used')), `${opened} | ${await text(page, '#meter')} | ${await text(page, '#next')}`);
      const nextBox = await page.locator('#next').boundingBox();
      check('basics: the way on to the next page is in view without scrolling', !!nextBox && nextBox.y + nextBox.height <= 900, `Next ends at ${Math.round((nextBox?.y ?? 0) + (nextBox?.height ?? 0))} of 900`);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction((was) => document.querySelector('#ttl')?.textContent !== was, opened, { timeout: 3000 }).catch(() => undefined);
      check('basics: turning the page marks the one before as read and opens the next, in the same place', (await text(page, '#ttl')) === (await toc())[(await toc()).indexOf(opened) + 1] && (await page.locator('#toc a.read').count()) === readBefore + 1 && page.url().includes('#/basics/') && (await page.locator('#toc a[aria-current]').count()) === 1, `${opened} → ${await text(page, '#ttl')}, ${await page.locator('#toc a.read').count()} read`);
      await page.click('#toc [data-page="chord"]');
      await page.waitForFunction(() => document.querySelector('#ttl')?.textContent === 'What a chord is', null, { timeout: 3000 }).catch(() => undefined);
      await page.click('#leaf .tryit a');
      await page.waitForSelector('#try');
      check('basics: a page with something to try leads to it, and from there back to the same page', (await text(page, '#h1')) === 'What a chord is' && (await page.locator('header.top a[href="#/basics/chord"]').count()) === 1, `${await text(page, '#eb')} | ${await text(page, '#h1')}`);
      await page.goto(base + '?autostart#/basics');
      await page.waitForSelector('#leaf h2');
      await pickInstrument(page, 'piano');
      await page.waitForFunction(() => document.querySelectorAll('#toc [data-page]').length === 18, null, { timeout: 3000 }).catch(() => undefined);
      check('basics: the piano has a handbook of its own, with chapters on chords and on what lies beyond five fingers', (await toc()).length === 18 && (await toc()).includes('Falling notes') && (await toc()).includes('Finding the keys') && (await toc()).includes('Joined notes') && (await toc()).includes('Both hands together: a bass under the melody') && (await toc()).includes('What a chord is, on the piano') && (await toc()).includes('Passing the thumb under') && (await toc()).includes('Broken chords') && !(await toc()).includes('How to strum') && (await page.locator('#toc .chap').count()) === 7 && (await page.locator('#toc .thumb').count()) === 18, `${(await toc()).length} pages in ${await page.locator('#toc .chap').count()} chapters`);
      await page.click('#toc [data-page="p-move"]');
      await page.waitForFunction(() => document.querySelector('#ttl')?.textContent === 'From chord to chord', null, { timeout: 3000 }).catch(() => undefined);
      check('basics: a page of the piano has its picture and says where it comes up', (await page.locator('#leaf .pic svg rect').count()) >= 15 && /chord changes on the piano/.test(await text(page, '#leaf .used')), await text(page, '#leaf .used'));
      await page.screenshot({ path: resolve(out, 'basics-piano.png') });
      await pickInstrument(page, 'guitar');
      await page.waitForFunction(() => document.querySelectorAll('#toc [data-page]').length === 13, null, { timeout: 3000 }).catch(() => undefined);
      check('practice instrument: hardly any string had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2g', async () => {
    // 2g. practice instrument path: the rhythm game and the runs
    {
      const { browser, page, errors } = await guitarPage();

      // the rhythm game: stones in time with the click, the chord changing at every bar line
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.cards');
      const cardTops = await page.locator('.cards .card:not(.night-card):not(.free-card):not(.extra)').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      const bannerTops = await page.locator('.cards .night-card, .cards .free-card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      // Dares and Five notes lie under the four games, side by side
      const extraTops = await page.locator('.cards .card.extra').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      const cardBottom = await page.locator('.cards .card:not(.extra)').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().bottom)));
      const firstCard = (await page.locator('.cards .card').first().getAttribute('class')) ?? '';
      check(
        "games: tonight's night comes first, Freestyle beside it; the four games side by side below them, none of them below the fold; Dares and Five notes under the games",
        firstCard.includes('night-card') && /^The night of [A-Z][a-z]+ \d+$/.test(await text(page, '.night-card h2')) && bannerTops.length === 2 && new Set(bannerTops).size === 1 && cardTops.length === 4 && new Set(cardTops).size === 1 && cardTops[0] > bannerTops[0] && cardBottom <= 900 && extraTops.length === 2 && new Set(extraTops).size === 1 && extraTops[0] > cardTops[0],
        `${firstCard} · ${await text(page, '.night-card h2')} · ${cardTops.length} cards at y ${[...new Set(cardTops)].join(', ')}, ${extraTops.length} extras at y ${[...new Set(extraTops)].join(', ')}, bottom ${Math.round(cardBottom)} · ${await page.title()}`,
      );
      // Five notes: the day's tune is played; five right notes find it at once, and the song is named
      await page.goto(base + '?autostart#/five');
      await page.waitForSelector('#fngrid');
      await page.keyboard.press('Space');
      await page.waitForFunction(() => (document.querySelector('#app') as HTMLElement).dataset.listening !== '1', null, { timeout: 15000 }).catch(() => undefined);
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(700);
      }
      await page.waitForFunction(() => /^Found in/.test(document.querySelector('#fnh1')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => undefined);
      check('five notes: the tune of the day is played, five right notes find it at once, and the song is named', (await text(page, '#fnh1')) === 'Found in 1.' && (await page.locator('.fn-cell.gold').count()) === 5 && /opening of/.test(await text(page, '#fnsub')), `${await text(page, '#fnh1')} · ${await text(page, '#fnsub')}`);
      // Dares: the five dares to choose for the song of the week, toggled by their number
      await page.goto(base + '?autostart#/dares');
      await page.waitForSelector('#drpick .dares-dare');
      await page.keyboard.press('2');
      check('dares: five dares to choose, toggled by their number', (await page.locator('.dares-dare').count()) === 5 && (await page.locator('.dares-dare[data-dare="climb"]').getAttribute('aria-pressed')) === 'true' && /what do you dare/.test(await text(page, '#drh1')), await text(page, '#drh1'));

      await page.goto(base + '?autostart#/stride/four');
      await page.waitForSelector('#brief');
      check('stepping stones: introduced with its two chords and how the bar is counted', (await text(page, '#brief h1')).startsWith('Keep the pulse') && (await page.locator('#brief .count b').count()) === 4 && (await page.locator('#brief .shapes figure').count()) === 2, await text(page, '#brief h1'));
      await page.keyboard.press('Space');
      await page.waitForSelector('#play');
      for (let i = 0; i < 10; i++) {
        await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 }).catch(() => undefined);
        await page.keyboard.press('n');
      }
      await page.waitForTimeout(500);
      const inTime = Number(await text(page, '#hits'));
      check('stepping stones: strums that land with the wanderer count as in time, across a change of chord', inTime >= 8, `${inTime} of 10`);
      const land = await page.evaluate(() => {
        const c = document.querySelector('#play') as HTMLCanvasElement | null;
        if (!c) return 'no canvas';
        const ctx = c.getContext('2d')!;
        const tones = new Set<string>();
        for (let i = 1; i < 12; i++) {
          for (let j = 1; j < 6; j++) {
            const d = ctx.getImageData(Math.floor((c.width * i) / 12), Math.floor((c.height * j) / 12), 1, 1).data;
            tones.add(`${d[0] >> 4},${d[1] >> 4},${d[2] >> 4}`);
          }
        }
        return `${Math.round(c.getBoundingClientRect().width)} of ${innerWidth} wide, ${tones.size} tones`;
      });
      check('stepping stones: is walked through a painted land that fills the window', /^(\d+) of \1 wide, (\d+) tones$/.test(land) && Number(land.split(', ')[1].split(' ')[0]) >= 12 && (await text(page, '#run')).includes('in a row'), `${land} | ${await text(page, '#run')}`);
      await page.screenshot({ path: resolve(out, 'stride.png') });
      await page.keyboard.press('Space');
      const walked = await page
        .waitForFunction(() => /stones in time/.test(document.querySelector('#mid h1')?.textContent ?? ''), null, { timeout: 4000 })
        .then(() => true)
        .catch(() => false);
      check('stepping stones: ends with how many were in time and how early or late', walked && /(early|late|on the beat)/.test(await text(page, '#mid .lede')), `${await text(page, '#mid h1')} | ${await text(page, '#mid .lede')}`);

      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.cards');
      await page.screenshot({ path: resolve(out, 'nf-start.png') });

      for (const [type, gap, n] of [
        ['song', 1100, 14],
        ['fingers', 380, 22],
      ] as const) {
        await page.goto(base + `?autostart#/run/${type}`);
        await startRun(page);
        if (type === 'fingers') await page.screenshot({ path: resolve(out, 'run-fingers-start.png') });
        await press(page, 'n', n, gap);
        const score = Number((await text(page, '#score')).replace(/,/g, ''));
        check(`run ${type}: playing the locked phrase scores and clears noise`, score >= 300, `score ${score}, mult ${await text(page, '#mult')}`);
        await page.screenshot({ path: resolve(out, `run-${type}.png`) });
      }
      // the changes run is the groove run tonight's night plays and scores (section 2n): here it is opened for the pause
      await page.goto(base + '?autostart#/run/changes');
      await startRun(page);
      // played a while first, as before the pause was tried in a run that had been scored
      await press(page, 'n', 14, 1100);
      // and the last chord has died away (it sounds for 1.6 s): while a loud one rings, the first hit counts as a hand
      // that stops the strings, not as half of the gesture, and it takes a third. After a G that was so every time,
      // after an A minor never, and which of them came last is chance
      await page.waitForTimeout(900);

      // pausing by hitting the muted strings twice (still in the changes run)
      await page.keyboard.press('x');
      await page.waitForTimeout(350);
      await page.keyboard.press('x');
      const paused = await page
        .waitForFunction(() => document.querySelector('#pause')?.getAttribute('aria-pressed') === 'true', null, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      check('run: two hits on muted strings pause it', paused, await text(page, '#pause'));
      await page.screenshot({ path: resolve(out, 'run-paused.png') });
      await page.keyboard.press('x');
      await page.waitForTimeout(350);
      await page.keyboard.press('x');
      const resumed = await page
        .waitForFunction(() => document.querySelector('#pause')?.getAttribute('aria-pressed') === 'false', null, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      check('run: two more start it again', resumed, await text(page, '#pause'));

      check('practice instrument: hardly any string had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2k', async () => {
    // 2k. the band follows the player: tonight's night with the chords of the week's song
    const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
    const ringing = (c: string): [string, unknown] => ['chord:' + c, { level: 2, best: 10, last: Date.now(), tops: 0, strings: 6 }];
    const { browser, page, errors } = await guitarPage({ weeks: { guitar: { id: 'amazing-grace-chords', start: today } }, skills: Object.fromEntries(['G', 'C', 'D', 'Em'].map(ringing)) });
    const scene = (key: string): Promise<string> => page.evaluate((k) => (document.querySelector('#scene') as HTMLElement | null)?.dataset[k] ?? '', key);
    const way = async (): Promise<string[]> => (await scene('way')).split(' ').filter(Boolean);

    await page.goto(base + '?autostart#/night');
    await page.waitForSelector('#brief', { timeout: 8000 });
    const lead = await text(page, '.night-lead');
    check('night: the start page says that the band follows, and what the ring means', lead.startsWith('The band plays the chord you strike.') && lead.includes('Amazing Grace') && (await page.locator('.night-chords small').count()) === 0, lead);
    await startRun(page);
    check('night: before the first strike the band has no chord', (await scene('band')) === '' && (await way()).length === 0, await scene('band'));
    const seen: string[] = [];
    let struck = 0;
    let ringed = 0;
    let followed = 0;
    for (let i = 0; i < 8; i++) {
      const before = await way();
      const want = await scene('next');
      if (!want) break;
      await page.keyboard.press('n');
      await page.waitForFunction((n) => ((document.querySelector('#scene') as HTMLElement).dataset.way ?? '').split(' ').filter(Boolean).length > n, before.length, { timeout: 2500 }).catch(() => undefined);
      const after = await way();
      if (after.length <= before.length) continue;
      struck++;
      if (after[before.length] === want) ringed++;
      // at 120 beats a minute the strike beat is at most 0.62 s after the report
      await page.waitForTimeout(900);
      const on = await scene('band');
      if (on === after[after.length - 1]) followed++;
      seen.push(`${want}>${after[before.length]}>${on}`);
    }
    check('night: the ringed piece is struck, and from its beat on the band is on that chord', struck >= 5 && ringed === struck && followed === struck, seen.join(' '));
    await page.screenshot({ path: resolve(out, 'night-led.png') });

    // a run in which nothing is played: no praise, no try, no tempo
    await page.goto(base + '?autostart#/run/changes/1');
    await startRun(page);
    await page.waitForSelector('#rerun', { timeout: 60000 }).catch(() => undefined);
    const idle = await text(page, '.night-gains');
    check('changes run: with nothing played it praises nothing and says what to look at', idle.includes('No strum was heard.') && !/whole band|Next time/.test(idle), idle.replace(/\s+/g, ' '));

    // small windows: the start page and the strip fit
    const cut: string[] = [];
    for (const [width, height] of [[1280, 600], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.night-card');
      await page.goto(base + '?autostart#/night');
      await page.waitForSelector('#begin', { timeout: 8000 });
      const fits = (sel: string): Promise<boolean> => page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }, sel);
      if (!(await fits('#begin'))) cut.push(`start at ${width}x${height}`);
      await startRun(page);
      if (!(await fits('#tab'))) cut.push(`strip at ${width}x${height}`);
      await page.screenshot({ path: resolve(out, `night-${width}.png`) });
    }
    check('night: the start page and the strip fit a small window and a phone', cut.length === 0, cut.join('; '));
    check('night, led: no script errors', errors.length === 0, errors.join(' | '));
    await browser.close();

    // paused between a strum and the beat it strikes on: the strike is still heard when the band comes back, though the
    // chain has brought in nothing but the drums yet
    {
      const { browser, page, errors } = await guitarPage({ weeks: { guitar: { id: 'amazing-grace-chords', start: today } }, skills: Object.fromEntries(['G', 'C', 'D', 'Em'].map(ringing)), speeds: { groove: 56 } });
      await page.goto(base + '?autostart#/night');
      await page.waitForSelector('#brief', { timeout: 8000 });
      // every turn of the band is written down: as text, or the import would be the runner's and not the page's
      await page.evaluate(`import('/src/audio/engine.ts').then(({ engine }) => {
        const play = engine.playBand.bind(engine);
        window.turns = [];
        engine.playBand = (...a) => {
          const h = play(...a);
          return { ...h, turn: (at, bar, o) => { window.turns.push({ ahead: at - engine.now(), bass: o?.stab?.bass ?? 0 }); h.turn(at, bar, o); } };
        };
      })`);
      await startRun(page);
      await page.keyboard.press('n');
      await page.waitForFunction(() => !!(document.querySelector('#scene') as HTMLElement).dataset.way, null, { timeout: 4000 }).catch(() => undefined);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => document.querySelector('#pause')?.getAttribute('aria-pressed') === 'true', null, { timeout: 2000 }).catch(() => undefined);
      await page.keyboard.press('Space');
      const turned = await page.waitForFunction(() => { const t = (window as unknown as { turns: { ahead: number; bass: number }[] }).turns; return t.length >= 2 ? t : null; }, null, { timeout: 3000 }).then((h) => h.jsonValue()).catch(() => null);
      check('night: a strike a pause fell on is heard when the band comes back', !!turned && turned[1]!.ahead > 0 && turned[1]!.bass > 0 && turned[1]!.bass === turned[0]!.bass, JSON.stringify(turned));
      check('night, paused on a strike: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }

    // one chord of the song known: its next one is there, named as new with its shape before anything moves
    {
      const { browser, page, errors } = await guitarPage({ weeks: { guitar: { id: 'clementine', start: today } }, skills: Object.fromEntries([ringing('G')]) });
      await page.goto(base + '?autostart#/night');
      await page.waitForSelector('#brief', { timeout: 8000 });
      const shapes = (await page.locator('.night-chords figcaption').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
      check('night: with one chord of the song known its next one joins it, shown as new', shapes.length === 2 && shapes.filter((x) => x.endsWith(' new')).length === 1 && (await page.locator('.night-chords svg').count()) === 2 && (await text(page, '.night-lead')).includes('Clementine'), `${shapes.join(', ')} · ${await text(page, '.night-lead')}`);
      check('night, a new chord: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
    // none of them known: two chords, and the page does not call them the song's
    {
      const { browser, page, errors } = await guitarPage({ weeks: { guitar: { id: 'clementine', start: today } }, skills: Object.fromEntries(['Em', 'Am'].map(ringing)) });
      await page.goto(base + '?autostart#/night');
      await page.waitForSelector('#brief', { timeout: 8000 });
      const lead = await text(page, '.night-lead');
      check('night: two chords that are not the song\'s are called that', lead === 'The band plays the chord you strike. Two chords, back and forth.' && (await page.locator('.night-chords figure').count()) === 2, lead);
      check('night, two chords: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2n', async () => {
    // 2n. practice instrument path: tonight's night, the boss and the upgrades, placement, the path and progress
    {
      const { browser, page, errors } = await guitarPage();

      /** Plays until the run shows something else than the arena, e.g. the upgrade cards or the boss. */
      const playUntil = async (selector: string, gap: number, limit = 70): Promise<boolean> => {
        for (let i = 0; i < limit; i++) {
          if (await page.locator(selector).count()) return true;
          await page.keyboard.press('n');
          await page.waitForTimeout(gap);
        }
        return (await page.locator(selector).count()) > 0;
      };
      const points = async (): Promise<number> => Number((await text(page, '#score')).replace(/,/g, ''));
      const scene = async (key: string): Promise<string> => page.evaluate((k) => (document.querySelector('#scene') as HTMLElement | null)?.dataset[k] ?? '', key);

      // tonight's night: opened with Space from the Games page, explained in one line, played on the groove
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.night-card');
      await page.keyboard.press('Space');
      await page.waitForSelector('#brief', { timeout: 8000 });
      const nightKick = await text(page, '#brief .kick');
      check("night: Space on the Games page opens tonight's night, which says in one line what to do and names its rule", page.url().endsWith('#/night') && (await text(page, '#brief h1')) === 'Play the chord on a piece to strike it.' && /^THE NIGHT OF [A-Z]+ \d+ · \S/.test(nightKick) && (await page.locator('#brief .lede').count()) === 1, `${page.url().split('#')[1]} · ${nightKick} · ${await text(page, '#brief .lede')}`);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => Number((document.querySelector('#scene') as HTMLElement | null)?.dataset.pieces ?? 0) >= 1, null, { timeout: 4000 }).catch(() => undefined);
      const firstPiece = await scene('next');
      await page.waitForFunction(() => (document.querySelector('#mid') as HTMLElement | null)?.dataset.gate === 'go', null, { timeout: 8000 }).catch(() => undefined);
      await press(page, 'n', 12, 800);
      // what is read while playing: the words outside the picture, the drawings and the practice keys left out
      const words = await page.evaluate(() => {
        const copy = document.querySelector('#app')!.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('canvas, svg, .practice, [hidden]').forEach((e) => e.remove());
        document.body.append(copy);
        const said = copy.innerText;
        copy.remove();
        return said.split(/\s+/).filter((w) => /[A-Za-zÄÖÜäöü]/.test(w));
      });
      await page.screenshot({ path: resolve(out, 'night.png') });
      check('night: struck pieces score, and a chain of clean hits brings in the band layer by layer', (await points()) >= 300 && Number(await scene('level')) >= 1 && (await page.locator('.night-row.on').count()) >= 2, `score ${await points()}, band level ${await scene('level')}, ${await page.locator('.night-row.on').count()} layers on`);
      check('night: while it is played, the screen has only a few words on it', words.length <= 20, `${words.length}: ${words.join(' ')}`);
      // the same night again, later the same day: its rule and its first piece (from another page, or the
      // address would not change and nothing would open again)
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.night-card');
      await page.goto(base + '?autostart#/night');
      await page.waitForSelector('#brief', { timeout: 8000 });
      const kickAgain = await text(page, '#brief .kick');
      await page.keyboard.press('Space');
      await page.waitForFunction(() => Number((document.querySelector('#scene') as HTMLElement | null)?.dataset.pieces ?? 0) >= 1, null, { timeout: 4000 }).catch(() => undefined);
      const firstAgain = await scene('next');
      check('night: the same all day: a second visit has the same rule and the same first piece', kickAgain === nightKick && firstPiece !== '' && firstAgain === firstPiece, `${nightKick} / ${kickAgain} · ${firstPiece} / ${firstAgain}`);

      // a changes run of one wave on the groove, played to its end: the Mute, then one sentence and three gains
      await page.goto(base + '?autostart#/run/changes/1');
      await startRun(page);
      check('changes run: the Mute comes after its one wave on the groove', await playUntil('#btiles', 700, 80), `${await text(page, '#ttl')}`);
      await page.waitForTimeout(700);
      const seals = await page.locator('#btiles .tile').count();
      for (let i = 1; i <= seals; i++) await pressUntil(page, 'n', '#btiles .tile.clean', i, '#rerun');
      await page.waitForSelector('#rerun', { timeout: 8000 }).catch(() => undefined);
      await page.screenshot({ path: resolve(out, 'changes-end.png') });
      check('changes run: ends in one sentence, three gains as sentences, Again and Go on, and the table behind Details', /^The light held: [\d,]+ points\.$/.test(await text(page, '.night-end h1')) && (await page.locator('.night-gains li').count()) === 3 && (await page.locator('#rerun').count()) === 1 && (await page.locator('#onward').count()) === 1 && (await page.locator('.night-more[open]').count()) === 0 && ((await page.locator('.night-more tbody').textContent()) ?? '').includes(`${seals} of ${seals} strings`), `${await text(page, '.night-end h1')} | ${(await page.locator('.night-gains').innerText().catch(() => '')).replace(/\s+/g, ' ')}`);

      // a one-wave run, so that the boss is reached: the small F♯m, four strings
      await page.goto(base + '?autostart#/run/fingers/1');
      await page.waitForSelector('#brief');
      await page.screenshot({ path: resolve(out, 'brief-fingers.png') });
      await startRun(page);
      check('guitar boss: appears after the last wave', await playUntil('#boss', 330), await text(page, '.hud .k'));
      await page.waitForTimeout(700);
      const segments = await page.locator('#btiles .tile').count();
      check('guitar boss: is a barre chord, string by string', /^Hold (F♯m|Bm)( \(small\))?\. Pluck the/.test(await text(page, '#bh1')) && (segments === 4 || segments === 5 || segments === 6), `${await text(page, '#bh1')} · ${segments} segments`);
      await page.screenshot({ path: resolve(out, 'boss-guitar.png') });
      for (let i = 1; i <= segments; i++) await pressUntil(page, 'n', '#btiles .tile.clean', i, '#rerun');
      await page.waitForSelector('#rerun', { timeout: 6000 }).catch(() => undefined);
      check('guitar boss: every string clean wins the run', ((await page.locator('tbody').first().textContent()) ?? '').includes(`${segments} of ${segments} strings`) && /^The light held/.test(await text(page, '#mid h1')), (await text(page, '#mid h1')).slice(0, 60));
      await page.screenshot({ path: resolve(out, 'debrief.png') });

      // upgrades: the run must still hear you after one was chosen
      await page.goto(base + '?autostart#/run/fingers');
      await startRun(page);
      // two dead notes and then playing on: that is not the pause gesture
      await page.keyboard.press('m');
      await page.waitForTimeout(300);
      await page.keyboard.press('m');
      await page.waitForTimeout(250);
      await page.keyboard.press('n');
      await page.waitForTimeout(900);
      check('run: two muffed notes in the middle of playing do not pause it', (await page.getAttribute('#pause', 'aria-pressed')) === 'false', await text(page, '#pause'));
      check('upgrades: three are offered after the first wave', (await playUntil('[data-perk]', 330)) && (await page.locator('[data-perk]').count()) === 3, `${await page.locator('[data-perk]').count()} cards`);
      await page.screenshot({ path: resolve(out, 'upgrades.png') });
      const before = await points();
      await page.keyboard.press('1');
      await page.waitForSelector('#con');
      await page.waitForTimeout(600);
      await press(page, 'n', 10, 380);
      check('upgrades: wave 2 goes on and still scores', (await points()) > before && (await text(page, '#wave')) === '2', `score ${before} → ${await points()}, wave ${await text(page, '#wave')}`);

      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.nav details.inst');
      await pickInstrument(page, 'guitar');
      await page.waitForFunction(() => document.querySelector('[data-inst="guitar"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 4000 }).catch(() => undefined);
      // a returning player strums the chords they know: what rings twice is taken as known
      await page.goto(base + '?autostart#/placement');
      await page.waitForSelector('.place-grid');
      for (let i = 0, was = 0, still = 0; i < 24 && (await page.locator('.place-chord.known').count()) < 3; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(900);
        const now = await page.locator('.place-chord.known').count();
        still = now === was ? still + 1 : 0;
        was = now;
        // a chord the practice instrument is not heard as is passed over, as a player passes one they cannot play
        if (still >= 3) {
          await page.keyboard.press('ArrowRight');
          still = 0;
        }
      }
      check('placement: the chords asked for one by one, strummed and heard ringing, are marked as known', (await page.locator('.place-chord.known').count()) >= 3, `${await page.locator('.place-chord.known').count()} known · ${await text(page, '#sub')}`);
      await page.screenshot({ path: resolve(out, 'placement.png') });
      await page.goto(base + '?autostart#/learn');
      await page.waitForSelector('#stage h2');
      const stops = await page.locator('.stop').count();
      check('learning path, guitar: a map with a stone for each stage, the sheet of the stage you are at open under it, the barre ladder beside it', stops === 6 && (await page.locator('.stop[aria-selected="true"]').count()) === 1 && /you are here/i.test(await text(page, '#stage .k')) && /\d+ of \d+/.test(await text(page, '#stage .prog')) && (await text(page, 'h1')) === 'The eight open chords ring clean' && (await skillStages(page)).includes('The barre ladder'), `${stops} stones · ${await text(page, 'h1')} · ${await text(page, '#stage .k')} · ${await text(page, '#stage .prog')}`);
      await page.click('#stop-open');
      await page.waitForFunction(() => document.querySelector('#stage h2')?.textContent?.includes('open chords'), null, { timeout: 3000 }).catch(() => undefined);
      check('learning path, guitar: chords that rang clean are marked done, with the measured value', (await page.locator('#stage .items li.done').count()) >= 2 && /s from cold/.test(await text(page, '#stage .items')), (await text(page, '#stage .items')).replace(/\s+/g, ' ').slice(0, 160));
      const wayPainted = await page.evaluate(() => {
        const c = document.querySelector('#waymap') as HTMLCanvasElement | null;
        if (!c) return 0;
        const ctx = c.getContext('2d')!;
        const tones = new Set<string>();
        for (let i = 1; i < 12; i++) for (let j = 1; j < 6; j++) tones.add(Array.from(ctx.getImageData(Math.floor((c.width * i) / 12), Math.floor((c.height * j) / 6), 1, 1).data.slice(0, 3), (v) => v >> 4).join());
        return tones.size;
      });
      await page.click('#stop-songs2');
      await page.waitForFunction(() => document.querySelector('#stage h2')?.textContent?.includes('Moderate'), null, { timeout: 3000 }).catch(() => undefined);
      check('learning path, guitar: the map is painted, and any stone on it opens its stage', wayPainted >= 12 && (await text(page, '#stage h2')).includes('Moderate songs') && (await page.locator('#stage .items li').count()) === 5 && (await text(page, '#stage .go')).includes('Go on with'), `${wayPainted} tones · ${await text(page, '#stage h2')} · ${await page.locator('#stage .items li').count()} songs`);
      await page.goto(base + '?autostart#/learn/7');
      await page.waitForSelector('.sklevel[data-stage="barre"]');
      await page.click('.sklevel[data-stage="barre"]');
      check('learning path, guitar: what runs beside the path opens the same way, from the skill it belongs to', /beside the path/i.test(await text(page, '#stage .k')) && (await text(page, '#stage h2')).includes('barre ladder'), await text(page, '#stage h2'));
      await page.screenshot({ path: resolve(out, 'learn.png'), fullPage: true });
      await page.goto(base + '?autostart#/progress');
      await page.waitForSelector('.measured');
      await page.screenshot({ path: resolve(out, 'progress.png'), fullPage: true });
      check('progress: the played skills were measured, each kind folded away under its name', (await page.locator('tbody tr').count()) >= 8 && (await page.locator('details.kind').count()) >= 3,`${await page.locator('tbody tr').count()} rows in ${await page.locator('details.kind').count()} kinds`);
      check('practice instrument: hardly any string had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2p', async () => {
    // 2p. practice instrument path, piano: a browser of its own: lessons, the session of a tune, the boss
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => {
        if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { a4: 440, buzz: 0.5, mic: false, practiceInstrument: true, strumSelect: true }, current: { guitar: 'scarborough-fair' } }));
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const playAlong = async (count: number, sign = true): Promise<void> => {
        // a lesson with the click starts nothing before the sign: Space gives it, once the lesson opened waits for it
        if (sign && (await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).then(() => true).catch(() => false))) await page.keyboard.press('Space');
        for (let i = 0; i < count; i++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await page.keyboard.press('n');
        }
      };
      const hits = async (): Promise<number> => Number(/(\d+) of \d+ on the click/.exec(await text(page, '#fbk'))?.[1] ?? -1);
      const playUntil = async (selector: string, gap: number, limit = 70): Promise<boolean> => {
        for (let i = 0; i < limit; i++) {
          if (await page.locator(selector).count()) return true;
          await page.keyboard.press('n');
          await page.waitForTimeout(gap);
        }
        return (await page.locator(selector).count()) > 0;
      };
      const points = async (): Promise<number> => Number((await text(page, '#score')).replace(/,/g, ''));


      // piano
      await page.goto(base + '?autostart#/piano/ode-to-joy');
      await page.waitForSelector('#fall .fb');
      await page.waitForTimeout(600);
      // on a busy machine the listener may not be up yet when the first key is played: played again, as a player would
      await pressUntilText(page, 'n', '#eb', 'key 2 of');
      await page.waitForTimeout(350);
      await pressUntilText(page, 'n', '#eb', 'key 3 of');
      await page.waitForTimeout(350);
      await pressUntilText(page, 'w', '#fbk', 'That was');
      await page.waitForTimeout(350);
      check('piano: a wrong key is named', /^That was [A-G]/.test(await text(page, '#fbk')), await text(page, '#fbk'));
      await page.screenshot({ path: resolve(out, 'piano.png') });
      await press(page, 'n', 6, 500);
      // the last key is reported a moment after it is struck: wait for the verdict rather than for a fixed time
      await page.waitForFunction(() => /of full speed/.test(document.querySelector('#fbk')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      check('piano: the phrase is finished', (await text(page, '#fbk')).includes('of full speed'), await text(page, '#fbk'));

      await page.goto(base + '?autostart#/piano/twinkle/2');
      await page.waitForSelector('#fall .fb');
      await playAlong(7);
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('on the click'), null, { timeout: 8000 }).catch(() => undefined);
      check('piano: a phrase played with the click is on the click', (await hits()) >= 6, await text(page, '#fbk'));
      await page.screenshot({ path: resolve(out, 'piano-click.png') });

      // the piano session from start to finish (the guitar's start page asks for a song of the week first)
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.nav details.inst');
      await pickInstrument(page, 'piano');
      await page.waitForFunction(() => document.querySelectorAll('.plan li').length === 4, null, { timeout: 4000 }).catch(() => undefined);
      check('piano home: its own steps, with playing by ear before the piece', (await page.locator('.plan li').count()) === 4 && (await text(page, '.plan')).includes('Match the app to your piano') && (await text(page, '.plan')).includes('By ear'), (await text(page, '.plan')).replace(/\s+/g, ' '));
      await page.screenshot({ path: resolve(out, 'home-piano.png') });
      await page.keyboard.press('Space');
      await page.waitForSelector('#kb');
      await page.waitForTimeout(500);
      await pressUntilText(page, 'w', '#msg', 'That was A♯4');
      // the practice instrument does not let go of a key: give the wrong one time to fade before the A is played
      await page.waitForTimeout(600);
      check('piano session: another key than the A is pointed out', (await text(page, '#msg')).includes('That was A♯4'), await text(page, '#msg'));
      await page.keyboard.press('n');
      const pitched = await page
        .waitForFunction(() => /Your piano's A is at (439\.[5-9]|440\.[0-5]) Hz/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 2200 })
        .then(() => true)
        .catch(() => false);
      check('piano session: the A is measured and adopted', pitched, await text(page, '#h1'));
      await page.screenshot({ path: resolve(out, 'piano-pitch.png') });
      await page.waitForSelector('#brief', { timeout: 8000 });
      check('piano session: then the finger run, introduced first', (await text(page, '.hud .k')).includes('STEP 2 OF 4') && (await text(page, '#brief h1')).includes('Finger gym'), `${await text(page, '.hud .k')} | ${await text(page, '#brief h1')}`);
      await page.screenshot({ path: resolve(out, 'brief-keys.png') });
      await startRun(page);
      await press(page, 'n', 12, 380);
      check('piano session: keys played in the run score', (await points()) >= 100 && (await page.locator('#confall .fb, #confall .fk').count()) > 10, `score ${await points()}`);
      await page.screenshot({ path: resolve(out, 'run-keys.png') });
      await page.click('#skipstep');
      await page.waitForFunction(() => /Step 3 of 4/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('piano session: by ear before the piece: motifs from it to play back', /Step 3 of 4 · Play it back/.test(await text(page, '#eb')), await text(page, '#eb'));
      await page.click('#nextstep');
      await page.waitForSelector('#fall .fb');
      check('piano session: then the piece', (await text(page, '#eb')).includes('Step 4 of 4'), await text(page, '#eb'));
      await page.waitForTimeout(600);
      await press(page, 'n', 8, 450);
      await page.waitForTimeout(3200);
      await press(page, 'n', 8, 450);
      // the half sat quickly, and there is time left: the same step goes on with the click, and waits for the first key
      await page.waitForFunction(() => /with the click/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('piano session: a half that sat quickly goes on with the click in the same step', /Step 4 of 4 .* Phrase 1 of 6 · with the click at \d+%/.test(await text(page, '#eb')) && (await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).then(() => true).catch(() => false)), await text(page, '#eb'));
      await page.click('#nextstep');
      const pianoDone = await page
        .waitForFunction(() => document.querySelector('h1')?.textContent?.startsWith('Done.'), null, { timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      check('piano session: ends with a summary', pianoDone && (await page.locator('.res li').count()) >= 1, `${await text(page, 'h1')} · ${await page.locator('.res li').count()} results`);

      await page.goto(base + '?autostart#/run/keys/1');
      await startRun(page);
      check('piano boss: appears after the last wave', await playUntil('#boss', 330), await text(page, '.hud .k'));
      await page.waitForTimeout(700);
      check('piano boss: is the C major scale, key by key', (await text(page, '#bh1')).includes('Play C4 with finger 1') && (await page.locator('#btiles .tile').count()) === 8, await text(page, '#bh1'));
      for (let i = 1; i <= 3; i++) await pressUntil(page, 'n', '#btiles .tile.clean', i, '#rerun');
      check('piano boss: tells you to pass the thumb under', (await text(page, '#btip')).includes('thumb under'), await text(page, '#btip'));
      await page.screenshot({ path: resolve(out, 'boss-piano.png') });
      for (let i = 4; i <= 8; i++) await pressUntil(page, 'n', '#btiles .tile.clean', i, '#rerun');
      await page.waitForSelector('#rerun', { timeout: 6000 }).catch(() => undefined);
      check('piano boss: eight ringing keys win the run', /8 of 8 keys/.test((await page.locator('tbody').first().textContent()) ?? ''), (await text(page, 'h1')).slice(0, 60));



      // the scale of the boss is measured, and shows on the piano's progress page
      await page.goto(base + '?autostart#/progress');
      await page.waitForSelector('.measured');
      check('progress, piano: the scale played on the keys was measured', (await page.locator('.measured').innerHTML()).includes('C major scale'), `${await page.locator('tbody tr').count()} rows`);
      check('practice instrument, piano: hardly any key had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument, piano: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2q', async () => {
    // 2q. practice instrument path, piano, with the music shown as blocks (the falling notes have 2k): its chords: the book of pieces, the chord check, changes, pieces of chords, the games, the path
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => {
        if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { a4: 440, buzz: 0.5, mic: false, practiceInstrument: true, strumSelect: true, instrument: 'piano', pianoView: 'strip' }, current: { guitar: 'scarborough-fair' } }));
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const playAlong = async (count: number, sign = true): Promise<void> => {
        // a lesson with the click starts nothing before the sign: Space gives it, once the lesson opened waits for it
        if (sign && (await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).then(() => true).catch(() => false))) await page.keyboard.press('Space');
        for (let i = 0; i < count; i++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await page.keyboard.press('n');
        }
      };
      const hits = async (): Promise<number> => Number(/(\d+) of \d+ on the click/.exec(await text(page, '#fbk'))?.[1] ?? -1);
      /** As on another day: what was done today no longer counts as done (the page is then opened anew to read it). */
      const newDay = (): Promise<void> =>
        page.evaluate(() => {
          const s = JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}');
          for (const k of Object.keys(s.progress ?? {})) if (k.startsWith('session:')) delete s.progress[k];
          localStorage.setItem('noise-floor/v1', JSON.stringify(s));
        });
      const points = async (): Promise<number> => Number((await text(page, '#score')).replace(/,/g, ''));


      // ── the piano's chords: the book of pieces, the chord check, changes, pieces of chords, the games.
      // The instrument is the piano from here to the learning path.
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('#list li');
      const pieceCount = Number(/(\d+) pieces/i.exec(await text(page, '.kick'))?.[1] ?? 0);
      const levelCounts = (await page.locator('[data-level] small').allTextContents()).map(Number);
      const kindNames = (await page.locator('#kindsel option').allTextContents()).map((s) => s.trim().toLowerCase()).join('|');
      check('pieces: the piano has a book of its own, over a hundred pieces over four levels, in three kinds', pieceCount >= 100 && levelCounts.length === 5 && levelCounts.slice(1).every((n) => n >= pieceCount / 7) && levelCounts.slice(1).reduce((a, b) => a + b, 0) === pieceCount && kindNames === 'all kinds|tunes|chords|broken chords', `${pieceCount} pieces · levels ${levelCounts.join('/')} · ${kindNames}`);
      await page.click('[data-level="0"]');
      await page.selectOption('#kindsel', 'chords');
      const chordRows = await page.locator('#list li:not(.sep)').count();
      check('pieces: a kind filters the list, and a piece of chords names its chords and who made the song', chordRows >= 20 && (await page.locator('#list li:not(.sep) .chs2 .chipn').count()) >= chordRows && (await page.locator('#list li:not(.sep) .by').count()) === chordRows, `${chordRows} pieces of chords`);
      await page.selectOption('#kindsel', '');
      await page.fill('#q', 'spiritual');
      await page.waitForTimeout(250);
      const pianoSpirituals = await page.locator('#list li:not(.sep)').count();
      check('pieces: the search finds songs by who made them, with a basic version where the chords are broken', pianoSpirituals >= 5 && /found for/.test(await text(page, '#shown')) && (await page.locator('#list a[href*="keys-basic"]').count()) >= 1, `${pianoSpirituals} · ${await text(page, '#shown')}`);
      await page.screenshot({ path: resolve(out, 'pieces.png') });
      await page.fill('#q', '');

      await page.goto(base + '?autostart#/keys/C');
      await page.waitForSelector('#tiles .tile');
      check('piano chord check: the chord as keys with a finger for each, one key at a time and then all at once', (await text(page, '#h1')).includes('Play C with finger 1') && (await page.locator('#tiles .tile').count()) === 4 && (await text(page, '#tip')).includes('Thumb (1) on C') && (await page.locator('#box rect').count()) >= 15, `${await text(page, '#h1')} · ${await page.locator('#tiles .tile').count()} tiles`);
      await page.screenshot({ path: resolve(out, 'keys-check.png') });
      await page.keyboard.press('w');
      await page.waitForFunction(() => /was not it|cut short/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => undefined);
      check('piano chord check: a wrong key is named, and the right one asked for again', (await text(page, '#h1')).includes('Play C again') && (await text(page, '#tip')).includes('That was C♯4'), `${await text(page, '#h1')} | ${await text(page, '#tip')}`);
      // the practice piano does not let go of a key: give the wrong one time to fade
      await page.waitForTimeout(900);
      for (let i = 1; i <= 3; i++) await pressUntil(page, 'n', '#tiles .tile.clean', i);
      check('piano chord check: after its keys the chord is asked for as a whole', (await text(page, '#h1')).includes('all of C at once'), await text(page, '#h1'));
      await pressUntil(page, 'n', '#tiles .tile.clean', 4);
      const cLevel = await page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').skills?.['chord:p.C']?.level ?? 0);
      check('piano chord check: a chord that rang key by key and as a whole is measured as a skill of the piano', (await text(page, '#h1')).includes('Every key rings') && /seconds after the chord came up/.test(await text(page, '#tip')) && cLevel >= 1, `${await text(page, '#h1')} · level ${cLevel}`);

      await page.goto(base + '?autostart#/change/C/G');
      await page.waitForSelector('#boxa rect');
      check('piano chord change: the two chords as keys, and the first one asked for', (await text(page, '#h1')) === 'Play C.' && (await page.locator('#boxa rect').count()) >= 15 && (await page.locator('#boxb rect').count()) >= 15 && (await text(page, '.auto')).includes('1 thumb'), await text(page, '#h1'));
      await pressUntilText(page, 'n', '#h1', 'Change to G');
      check('piano chord change: it says how the hand gets there', /moves four keys right: the thumb lands on G/.test(await text(page, '#tip')), await text(page, '#tip'));
      await page.screenshot({ path: resolve(out, 'keys-change.png') });
      for (const next of ['Change to C', 'Change to G', 'Change to C', 'Change to G']) await pressUntilText(page, 'n', '#h1', next);
      await pressUntilText(page, 'n', '#h1', 'one minute');
      await pressUntilText(page, 'n', '#big', '0 changes');
      await pressUntilText(page, 'n', '#big', '1 changes');
      check('piano chord change: after three times there and back comes the minute, and every change in it is counted', (await text(page, '#big')).includes('1 changes') && (await text(page, '#h1')).includes('Change to C'), `${await text(page, '#big')} | ${await text(page, '#h1')}`);

      await page.goto(base + '?autostart#/piano/swing-low~keys/1');
      await page.waitForSelector('#rowA rect');
      await page.waitForTimeout(600);
      check('piano, a piece of chords: a block in the strip for each chord, all its keys marked with their fingers, in the key that lies under the hand', (await text(page, '#h1')) === 'Play C: all its keys at once.' && (await page.locator('#rowA rect').count()) >= 8 && (await page.locator('#hands circle').count()) === 3 && (await text(page, '#where')).includes('Spiritual') && (await text(page, '#sub')).includes('C, E and G with fingers 1, 3 and 5'), `${await text(page, '#h1')} · ${await page.locator('#hands circle').count()} fingers · ${await text(page, '#where')}`);
      await pressUntilText(page, 'n', '#fbk', 'C: right');
      check('piano, a piece of chords: the chord is heard as a whole, and asked for again where the song repeats it', (await text(page, '#fbk')).includes('C: right') && (await text(page, '#h1')).includes('once more'), `${await text(page, '#fbk')} | ${await text(page, '#h1')}`);
      await page.screenshot({ path: resolve(out, 'piano-chords.png') });
      await page.waitForTimeout(700);
      await page.keyboard.press('w');
      await page.waitForFunction(() => (document.querySelector('#fbk')?.textContent ?? '').startsWith('Heard'), null, { timeout: 3000 }).catch(() => undefined);
      check('piano, a piece of chords: another chord of the piece is named when it is struck instead', (await text(page, '#fbk')) === 'Heard F. This one is C.', await text(page, '#fbk'));
      await page.waitForTimeout(900);
      for (let i = 0; i < 7; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(750);
      }
      check('piano, a piece of chords: the phrase is finished and measured', (await text(page, '#fbk')).includes('of full speed'), await text(page, '#fbk'));

      await page.goto(base + '?autostart#/piano/swing-low~keys/2');
      await page.waitForSelector('#rowA rect');
      await playAlong(8);
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('on the click'), null, { timeout: 8000 }).catch(() => undefined);
      check('piano, a piece of chords: played with the click, the chords are on the click', (await hits()) >= 7, await text(page, '#fbk'));

      // the session of a piece of chords leads over its chords and their changes
      await newDay();
      await page.goto(base + '?autostart&day=2#/');
      await page.waitForSelector('.plan');
      const chordPlan = (await text(page, '.plan')).replace(/\s+/g, ' ');
      check('piano home: a piece of chords gets its own steps: pitch, its chords key by key, their changes, by ear, the piece', (await page.locator('.plan li').count()) === 5 && /Chord check: F/.test(chordPlan) && chordPlan.includes('Chord changes') && chordPlan.includes('Swing Low'), chordPlan.slice(0, 200));
      await page.goto(base + '?autostart#/session/new');
      await page.waitForSelector('#kb');
      await page.waitForTimeout(500);
      await page.keyboard.press('n');
      await page.waitForSelector('#tiles .tile', { timeout: 9000 }).catch(() => undefined);
      check('piano session of chords: after the pitch comes the chord check, with the chords the piece needs next', (await text(page, '#eb')).includes('Step 2 of 5') && /Chord 1 of 3 · F/.test(await text(page, '#eb')) && (await text(page, '#h1')).includes('Play F with finger 1'), `${await text(page, '#eb')} | ${await text(page, '#h1')}`);
      await page.click('#nextstep');
      await page.waitForSelector('#boxa rect', { timeout: 6000 }).catch(() => undefined);
      check('piano session of chords: then one change without a clock, shown as keys', (await text(page, '#eb')).includes('Step 3 of 5') && (await text(page, '#eb')).includes('The change C → G') && (await page.locator('#boxa rect').count()) >= 15, await text(page, '#eb'));
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
      await page.waitForSelector('#brief', { timeout: 6000 }).catch(() => undefined);
      // on a slow machine the briefing is drawn a moment after its frame
      await page.waitForFunction(() => (document.querySelector('#brief h1')?.textContent ?? '').startsWith('Chord changes'), null, { timeout: 8000 }).catch(() => undefined);
      check('piano session of chords: then the game with those changes', (await text(page, '#brief h1')).startsWith('Chord changes: C and G') && (await text(page, '.hud .k')).includes('STEP 3 OF 5'), `${await text(page, '.hud .k')} | ${await text(page, '#brief h1')}`);
      await page.click('#skipstep');
      await page.waitForFunction(() => /Step 4 of 5/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      await page.click('#nextstep');
      await page.waitForSelector('#rowA rect', { timeout: 6000 }).catch(() => undefined);
      check('piano session of chords: and last the piece', (await text(page, '#eb')).includes('Step 5 of 5') && (await text(page, '#eb')).includes('Swing Low'), await text(page, '#eb'));

      await page.goto(base + '?autostart#/piano/auld-lang-syne-chords~keys/1');
      await page.waitForSelector('#rowA rect');
      await page.waitForTimeout(600);
      const namedChords = (await page.locator('#rowA text.chn').allTextContents()).join(' ');
      check('piano, broken chords: each chord is named above the key it begins with, and the first key asked for with its finger', namedChords.startsWith('C G') && (await text(page, '#h1')) === 'Play C4 with finger 1.' && (await text(page, '#sub')).includes('the keys of C'), `${namedChords} | ${await text(page, '#h1')} | ${await text(page, '#sub')}`);
      await press(page, 'n', 4, 550);
      check('piano, broken chords: its keys are heard one after the other, and the next chord is led up to', (await text(page, '#fbk')).includes('right key') && (await text(page, '#h1')).includes('Play G4') && (await text(page, '#sub')).includes('the keys of G'), `${await text(page, '#fbk')} | ${await text(page, '#h1')} | ${await text(page, '#sub')}`);
      await page.screenshot({ path: resolve(out, 'piano-broken.png') });

      await page.goto(base + '?autostart#/piano/happy-birthday~keys/2');
      await page.waitForSelector('#rowA rect');
      await playAlong(8);
      await page.waitForFunction(() => document.querySelector('#fbk')?.textContent?.includes('on the click'), null, { timeout: 8000 }).catch(() => undefined);
      check('piano, a tune with an upbeat: played with the click it is on the click, and every note has its finger', (await hits()) >= 6 && (await page.locator('#rowA text.fn').count()) === 8, await text(page, '#fbk'));

      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.cards');
      const pianoCards = await text(page, '.cards');
      check('games, piano: the finger gym, chord changes, the run of the piece and Stepping stones, with Five notes across the top', (await page.locator('.cards .card').count()) === 5 && ['Finger gym', 'Chord changes', 'Piece run', 'Stepping stones', 'Five notes'].every((n) => pianoCards.includes(n)) && (await page.locator('.cards .card.extra.band').count()) === 1, pianoCards.replace(/\s+/g, ' ').slice(0, 120));
      await page.goto(base + '?autostart#/run/kchanges');
      await page.waitForSelector('#brief');
      check('changes run, piano: introduced with its chords as keys', (await text(page, '#brief h1')) === 'Chord changes: C and G' && (await page.locator('#brief .shapes figure').count()) === 2 && (await page.locator('#brief .shapes rect').count()) >= 30, await text(page, '#brief h1'));
      await startRun(page);
      await press(page, 'n', 12, 1100);
      check('changes run, piano: clean changes between chords struck on the keys score, and the two chords are shown as keys', (await points()) >= 300 && (await page.locator('#con rect').count()) >= 30, `score ${await points()}`);
      await page.screenshot({ path: resolve(out, 'run-kchanges.png') });

      await page.goto(base + '?autostart#/stride/four');
      await page.waitForSelector('#brief');
      check('stepping stones, piano: introduced with its two chords as keys', (await text(page, '#brief h1')) === 'Keep the pulse: C and G' && (await page.locator('#brief .shapes rect').count()) >= 30 && (await text(page, '#brief .how')).includes('all its keys together'), await text(page, '#brief h1'));
      await page.keyboard.press('Space');
      await page.waitForSelector('#play');
      for (let i = 0; i < 10; i++) {
        await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 }).catch(() => undefined);
        await page.keyboard.press('n');
      }
      await page.waitForTimeout(500);
      const inTimeKeys = Number(await text(page, '#hits'));
      check('stepping stones, piano: chords that land with the wanderer count as in time, across a change of chord', inTimeKeys >= 8, `${inTimeKeys} of 10`);
      await page.screenshot({ path: resolve(out, 'stride-piano.png') });
      await page.keyboard.press('Space');

      await page.goto(base + '?autostart#/basics/p-chord/try');
      await page.waitForSelector('#try');
      await pressUntilText(page, 'n', '#try', 'heard 1 of 1');
      check('basics, piano: what a chord is comes with a chord to try, and the app hears it', (await text(page, '#h1')) === 'What a chord is, on the piano' && (await text(page, '#try')).includes('heard 1 of 1'), (await text(page, '#try')).replace(/\s+/g, ' '));

      await page.goto(base + '?autostart#/settings');
      await page.waitForSelector('#dev');
      await page.click('#test');
      await page.waitForTimeout(400);
      await page.click('#latmeasure');
      await page.waitForTimeout(300);
      await page.click('#rec');
      await page.waitForTimeout(200);
      check('settings: without a microphone there is nothing to record, and it says so', (await text(page, '#recmsg')).includes('nothing to record') && (await text(page, '#rec')) === 'Record', await text(page, '#recmsg'));
      check('settings: click sound, ring length and the timing measurement are there', (await page.locator('#csound option').count()) === 2 && (await page.locator('#ring').count()) === 1 && (await text(page, '#latmsg')).includes('needs the microphone'), await text(page, '#latmsg'));
      check('settings: microphone choice, test and backup are there', (await page.locator('#dev option').count()) >= 1 && (await text(page, '#testmsg')).includes('switched off') && (await page.locator('#export').count()) === 1, await text(page, '#testmsg'));
      await page.screenshot({ path: resolve(out, 'settings.png'), fullPage: true });

      // the learning path: stages with a count, one of them marked as the place the player is at
      await page.goto(base + '?autostart#/learn');
      await page.waitForSelector('#stage h2');
      check('learning path, piano: a map of its own, from five fingers over the first chords and their changes to the pieces of each level', /stage \d of \d/i.test(await text(page, '.kick')) && (await page.locator('.stop').count()) === 7 && (await page.locator('.stops').textContent())!.includes('Five fingers, each hand') && (await page.locator('.stops').textContent())!.includes('The first six chords ring') && (await skillStages(page)).includes('Scales') && (await skillStages(page)).includes('More chords') && /\d+ of \d+/.test(await text(page, '#stage .prog')), `${await page.locator('.stop').count()} stones · ${await text(page, 'h1')} · ${await text(page, '#stage .prog')}`);
      await page.click('#stop-chords');
      await page.waitForFunction(() => document.querySelector('#stage h2')?.textContent?.includes('six chords'), null, { timeout: 3000 }).catch(() => undefined);
      check('learning path, piano: a chord that rang on the keys is marked done, with the measured value', (await page.locator('#stage .items li').count()) === 6 && (await page.locator('#stage .items li.done').count()) >= 1 && /s from cold/.test(await text(page, '#stage .items')), (await text(page, '#stage .items')).replace(/\s+/g, ' ').slice(0, 120));
      await page.click('#stop-pieces2');
      await page.waitForFunction(() => document.querySelector('#stage h2')?.textContent?.includes('Moderate'), null, { timeout: 3000 }).catch(() => undefined);
      check('learning path, piano: a level of the book is a stage of five pieces, each named with its kind', (await page.locator('#stage .items li').count()) === 5 && /(a tune|chords)/.test(await text(page, '#stage .items')) && (await text(page, '#stage .go')).includes('Go on with'), (await text(page, '#stage .items')).replace(/\s+/g, ' ').slice(0, 120));
      await page.screenshot({ path: resolve(out, 'learn-piano.png'), fullPage: true });
      check('practice instrument, piano: hardly any key had to be played twice to be heard', repeated() <= 2, `${repeated()} repeated`);
      check('practice instrument, piano: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2b', async () => {
    // 2b. what came with the research round: the repertoire and its visits, the song player's switches, the
    // strumming trainer, the ear, the tools, your own song, playing freely, the weeks, both hands and the staff,
    // the week and the plan
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => {
        if (localStorage.getItem('noise-floor/v1')) return;
        // a player some weeks in: Tom Dooley played clean all through four days ago, chords that ring, a few days played
        const DAY = 86400000;
        const now = Date.now();
        const day = (t: number): number => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY);
        const ago = now - 4 * DAY;
        const skills: Record<string, unknown> = {};
        for (const k of ['bar:tom-dooley:D', 'bar:tom-dooley:A7']) skills[k] = { level: 5, best: 100, last: ago, tops: 3, days: 3, cold: [day(ago), 100], h: [[day(ago) - 6, 85], [day(ago) - 3, 100], [day(ago), 100]] };
        for (const c of ['Em', 'Am', 'C', 'G', 'D', 'A']) skills['chord:' + c] = { level: 2, best: 10, last: now - DAY, tops: 0, strings: 6, days: 3, cold: [day(now - DAY), 12], h: [[day(now) - 9, 20], [day(now) - 5, 14], [day(now) - 1, 10]] };
        const reviews = { 'guitar:tom-dooley': { since: ago, step: 0, due: ago + 3 * DAY, at: 0 } };
        localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { a4: 440, mic: false, practiceInstrument: true, strumSelect: false }, skills, reviews, lines: { 'guitar:tom-dooley': { n: 8, l: Array.from({ length: 8 }, () => ({ learned: ago, best: 100 })), whole: ago } }, sessions: [now - 2 * DAY, now - 3 * DAY], current: { guitar: 'amazing-grace-chords' }, weeks: { guitar: { id: 'amazing-grace-chords', start: day(now) - 1 } }, practice: { [day(now - 2 * DAY)]: 900 } }));
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const playAlong = async (count: number, sign = true): Promise<void> => {
        // a lesson with the click starts nothing before the sign: Space gives it, once the lesson opened waits for it
        if (sign && (await page.waitForSelector('#app[data-armed]', { timeout: 4000 }).then(() => true).catch(() => false))) await page.keyboard.press('Space');
        for (let i = 0; i < count; i++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await page.keyboard.press('n');
        }
      };

      // the repertoire: what can be played, and a song due to come back
      await page.goto(base + '?autostart#/repertoire');
      await page.waitForSelector('.rep');
      check('repertoire: a song played clean all through is in it, with its best, its last cold try and that it is due', (await text(page, 'h1')) === '1 song you can play whole.' && (await text(page, '.rep')).includes('Tom Dooley') && (await text(page, '.rep .fresh')).includes('DUE') && (await text(page, '.duebox')).includes('Due today: Tom Dooley'), `${await text(page, 'h1')} | ${(await text(page, '.rep')).replace(/\s+/g, ' ').slice(0, 120)}`);
      await page.screenshot({ path: resolve(out, 'repertoire.png') });
      // the session takes it, right after tuning
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.plan');
      check('repertoire: today\'s session warms up on the old song from cold, after tuning', (await text(page, '.plan li >> nth=0')).includes('Tom Dooley, from cold'), (await text(page, '.plan')).replace(/\s+/g, ' ').slice(0, 200));
      check('home: the week counts, with the days played and a goal, and a line on the week', /This week: \d of 4 days/i.test(await text(page, '.week .wk-said')) && (await page.locator('.week i').count()) === 7, `${await text(page, '.week')}`);
      // a visit from cold: two lines at full speed, no run-up
      await page.goto(base + '?autostart#/song/tom-dooley/review');
      await page.waitForSelector('#rowA');
      await page.waitForFunction(() => /Played again from cold/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
      check('visit: an old song is played from cold, two lines at full speed', /Played again from cold · Lines 1 and 2 · 100%/.test(await text(page, '#eb')), await text(page, '#eb'));
      await playAlong(16);
      await page.waitForFunction(() => /Still there, from cold|slipped a little/.test(document.querySelector('#fbk')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => undefined);
      const visited = await page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!).reviews['guitar:tom-dooley']);
      check('visit: a clean visit pushes the next one out to ten days', (await text(page, '#fbk')).includes('Still there, from cold. It comes back in 10 days.') && visited.step === 1, `${await text(page, '#fbk')} | step ${visited.step}`);
      check('visit: one that held opens the next form of the song, and says so', (await text(page, '#fbk')).includes('One of the next evenings it gets upstrokes.') && !!visited.forms?.strum?.opened, JSON.stringify(visited.forms));

      // the loop: the bars on show go round, one bar counted in; [ and ] take in more
      await page.goto(base + '?autostart#/song/amazing-grace-chords/2');
      await page.waitForSelector('#rowA');
      await page.keyboard.press('l');
      await page.keyboard.press(']');
      await page.waitForFunction(() => /Loop · bars 1–5/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      check('loop: L loops the line on show, ] takes in the bar after it, and the rest is drawn faint', /Loop · bars 1–5 · \d+%/.test(await text(page, '#eb')) && (await page.getAttribute('#loopbtn', 'aria-pressed')) === 'true' && (await text(page, '#slsay')).includes('goes round until L ends it'), `${await text(page, '#eb')} | ${await text(page, '#slsay')}`);
      await page.keyboard.press('+');
      await page.waitForTimeout(200);
      check('loop: the tempo moves in steps of five', /Loop · bars 1–5 · (5[05]|6[05]|7[05])%/.test(await text(page, '#eb')) && /^\d+%$/.test(await text(page, '#tempo')), `${await text(page, '#eb')} | ${await text(page, '#tempo')}`);
      await page.keyboard.press('h');
      await page.waitForTimeout(300);
      check('loop: H plays the model between takes, at the tempo practised at', /Listen: bars 1–5 at \d+%/.test(await text(page, '#fbk')), await text(page, '#fbk'));
      await page.screenshot({ path: resolve(out, 'loop.png') });

      // a performance: no marks while playing, the player's own count of slips first, then the bars
      await page.goto(base + '?autostart#/song/ode-guitar/1');
      await page.waitForSelector('#rowA');
      await page.keyboard.press('v');
      await page.waitForFunction(() => /Performance/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      check('performance: V plays the whole song from the top, with no marks while it is played', /Performance · no marks/.test(await text(page, '#eb')) && (await page.getAttribute('#st2', 'aria-pressed')) === 'true', await text(page, '#eb'));
      await playAlong(30);
      await page.waitForFunction(() => /How did it go/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined);
      check('performance: afterwards the player is asked first how many slips they heard', (await text(page, '#h1')) === 'How did it go?' && (await page.locator('#selfrate').isVisible()) && (await page.locator('#barmap .bm.ok, #barmap .bm.bad').count()) === 0, `${await text(page, '#h1')} | ${await text(page, '#fbk')}`);
      await page.keyboard.press('1');
      await page.waitForTimeout(300);
      check('performance: then the app says how it heard it, bar by bar, beside the player\'s count', /of \d+ on the click/.test(await text(page, '#fbk')) && (await page.locator('#barmap .bm.ok, #barmap .bm.bad').count()) >= 4 && /(You counted 1|You heard it as the app did)/.test(await text(page, '#takenote')), `${await text(page, '#takenote')} | ${await page.locator('#barmap .bm').count()} bars`);
      await page.screenshot({ path: resolve(out, 'performance.png') });

      // the strumming trainer: a pattern read left to right with its count, in three steps
      await page.goto(base + '?autostart#/strum/folk');
      await page.waitForSelector('#pat');
      check('strumming: a pattern of strokes down and up, read left to right, counted under, in three steps', (await page.locator('#pat path').count()) >= 10 && (await page.locator('#pat text').count()) >= 16 && (await page.locator('.ladder .rung').count()) === 3 && (await text(page, '#h1')).includes('Down, down-up'), `${await page.locator('#pat path').count()} strokes | ${await text(page, '#h1')}`);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => /Get ready/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => undefined);
      check('strumming: Space counts in a bar', (await text(page, '#h1')).includes('Get ready'), await text(page, '#h1'));
      await page.keyboard.press('Space');

      // by ear: the chords that ring, told apart by their sound
      await page.goto(base + '?autostart#/ear/chords');
      await page.waitForFunction(() => /Which chord was it/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('by ear: a chord is played, and nothing says which it was', (await text(page, '#h1')) === 'Which chord was it? Play it.' && (await text(page, '#tiles .tile >> nth=0')).startsWith('?'), `${await text(page, '#h1')} | ${await text(page, '#tiles')}`);
      await pressUntilText(page, 'n', '#fbk', 'first try');
      check('by ear: the chord played back is found at the first try', (await text(page, '#fbk')).includes('By ear, at the first try.'), await text(page, '#fbk'));

      // the library: favourites, played lately, playable now, one chord short
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('.lib li');
      await page.selectOption('#picksel', 'ready');
      await page.waitForTimeout(200);
      const ready = await page.locator('.lib li:not(.sep)').count();
      check('songs: playable now: songs whose chords all ring already', ready >= 3 && (await text(page, '.lib')).includes('Tom Dooley') === false && /The chord that opens most songs: .+/.test(await text(page, '.keychord')), `${ready} playable | ${await text(page, '.keychord')}`);
      await page.selectOption('#picksel', '');
      await page.locator('[data-fav]').first().click();
      await page.selectOption('#picksel', 'favs');
      await page.waitForTimeout(200);
      check('songs: a star makes a favourite, and favourites can be shown alone', (await page.locator('.lib li:not(.sep)').count()) === 1, `${await page.locator('.lib li:not(.sep)').count()} favourites`);
      await page.selectOption('#picksel', 'recent');
      await page.waitForTimeout(200);
      check('songs: the ones opened lately, the latest first', (await text(page, '.lib li:not(.sep) >> nth=0')).includes('Ode to Joy') || (await text(page, '.lib li:not(.sep) >> nth=0')).includes('Amazing Grace'), (await text(page, '.lib li:not(.sep) >> nth=0')).slice(0, 60));

      // the toolbox: Q over any page opens the tuner in a sheet, the page waiting underneath; Esc goes back to it
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('#list li');
      await page.keyboard.press('q');
      await page.waitForSelector('.toolbox #tbody .top', { timeout: 4000 }).catch(() => undefined);
      const boxOpen = { tabs: await page.locator('.toolbox .tbtabs a').count(), behind: await page.locator('.behind #list li').count(), at: await page.evaluate(() => location.hash) };
      await page.click('.toolbox .tbtabs a[href="#/metronome"]');
      await page.waitForSelector('.toolbox #beats', { timeout: 4000 }).catch(() => undefined);
      const boxTab = await page.locator('.toolbox #beats').count();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => location.hash === '#/songs' && !document.querySelector('.toolbox'), null, { timeout: 4000 }).catch(() => undefined);
      check('toolbox: Q opens the tools over the page, its tabs switch tool, Esc goes back to the page', boxOpen.tabs === 6 && boxOpen.behind >= 1 && boxOpen.at.startsWith('#/tuner') && boxTab === 1 && (await page.evaluate(() => location.hash)) === '#/songs' && (await page.locator('.toolbox').count()) === 0, JSON.stringify({ ...boxOpen, boxTab }));
      await page.goto(base + '?autostart#/metronome');
      await page.waitForSelector('#beats');
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('t');
        await page.waitForTimeout(500);
      }
      check('metronome: tapping four times sets the tempo', /^(11[5-9]|12[0-5]) bpm$/.test(await text(page, '#bpm')), await text(page, '#bpm'));
      await page.keyboard.press('Space');
      const lit = await page
        .waitForFunction(() => !!document.querySelector('#beats i.lit'), null, { timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      check('metronome: it beats, the beat shown', lit, '');
      await page.keyboard.press('Space');
      await page.goto(base + '?autostart#/chords');
      await page.waitForSelector('.chordgrid');
      check('chord library: every shape in groups, power chords among them, each with your level', (await page.locator('.chordgrid').count()) === 6 && (await page.locator('.chordcard').count()) >= 50 && (await text(page, '.page')).includes('E5'), `${await page.locator('.chordcard').count()} shapes`);

      // your own song: chords picked, kept, learned
      await page.goto(base + '?autostart#/compose');
      await page.waitForSelector('.chips');
      for (const c of ['G', 'C', 'D', 'G']) await page.click(`[data-chord="${c}"]`);
      check('your own song: chords picked bar by bar', (await page.inputValue('#src')) === 'G C D G' && (await text(page, '#msg')) === '4 bars.', `${await page.inputValue('#src')} | ${await text(page, '#msg')}`);
      await page.fill('#title', 'My first song');
      await page.click('#save');
      await page.waitForSelector('#rowA');
      check('your own song: kept and opened as a lesson like any song', /My first song/.test(await text(page, 'header.top a')) && /^(Strum|Change to)/.test(await text(page, '#h1')), `${await text(page, 'header.top a')} | ${await text(page, '#h1')}`);

      // playing freely: no score, the app shows what it heard
      await page.goto(base + '?autostart#/jam');
      await page.waitForSelector('#map');
      check('playing freely: five notes on the fretboard, and no score', (await page.locator('#map circle').count()) >= 10 && (await text(page, '#fbk')) === 'Waiting for the first note.', await text(page, '#fbk'));

      // over the weeks
      await page.goto(base + '?autostart#/trends');
      await page.waitForSelector('.tiles4');
      check('weeks: the week in four numbers, the days played as a calendar, a line for each skill measured on three days', (await page.locator('.tiles4 .stat').count()) === 4 && (await page.locator('.cal .cell').count()) >= 70 && (await page.locator('.spark').count()) >= 3, `${await page.locator('.cal .cell').count()} days, ${await page.locator('.spark').count()} lines`);
      await page.screenshot({ path: resolve(out, 'trends.png'), fullPage: true });

      // the piano: both hands, the root then the chord, and the staff
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('noise-floor/v1')!);
        s.settings.instrument = 'piano';
        localStorage.setItem('noise-floor/v1', JSON.stringify(s));
      });
      await page.goto(base + '?autostart#/piano/swing-low~keys~hands/1');
      await page.waitForSelector('#fall .fb');
      check('both hands: the left hand strikes the root first, with the little finger', (await text(page, '#h1')).startsWith('Left hand: ') && (await text(page, '#h1')).includes('little finger'), await text(page, '#h1'));
      await pressUntilText(page, 'n', '#h1', 'right hand');
      check('both hands: then the right hand strikes the chord', (await text(page, '#h1')).startsWith('Now the right hand: '), await text(page, '#h1'));
      // from the falling notes to the blocks, and on to the staff
      await press(page, 's', 2, 300);
      const staffText = await page.evaluate(() => document.querySelector('#rowA')?.textContent ?? '');
      check('the staff: S shows the piece on two staffs, the names under the notes while it is learned', staffText.includes('𝄞') && staffText.includes('𝄢') && /C3/.test(staffText), staffText.slice(0, 40));
      await page.screenshot({ path: resolve(out, 'both-hands.png') });
      await page.keyboard.press('s');

      // the plan of when to play, made once, and five minutes that count
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('noise-floor/v1')!);
        s.settings.instrument = 'guitar';
        localStorage.setItem('noise-floor/v1', JSON.stringify(s));
      });
      await page.goto(base + '?autostart#/progress');
      await page.waitForSelector('#plancard');
      await page.selectOption('#plancue', 'dinner');
      await page.click('#plansave');
      await page.waitForSelector('#plancard .said');
      check('plan: made once, said as a plan, with a way into the calendar', (await text(page, '#plancard .said')) === 'After dinner, I play for 10 minutes, at about 19:30.' && (await page.locator('#planics').count()) === 1, await text(page, '#plancard .said'));
      await page.goto(base + '?autostart#/session/short');
      await page.waitForFunction(() => /Step 1 of 2/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('short session: five minutes are the first step and the song', /Step 1 of 2/.test(await text(page, '#eb')), await text(page, '#eb'));

      check('new pages: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2w', async () => {
    // 2w. the whole song: what puts it on the shelf, the way up to full speed, and what an older save gets
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      /** a page of its own on a save of its own; `lines` are the best tempos of the lines of a song, by its id */
      const visit = async <T>(route: string, wait: string, save: (now: number, day: (t: number) => number) => Record<string, unknown>, fn: (p: Page) => Promise<T>): Promise<T> => {
        const now = Date.now();
        const day = (t: number): number => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
        const state = { settings: { mic: false, practiceInstrument: true, instrument: 'guitar', lang: 'en', band: 'click', strumSelect: false, lessonHowOff: { guitar: true } }, ...save(now, day) };
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        await ctx.addInitScript((s) => {
          if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', s);
        }, JSON.stringify(state));
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      const raw = async (p: Page, sel: string): Promise<string> => ((await p.locator(sel).first().textContent({ timeout: 4000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ');
      const saved = (p: Page): Promise<{ reviews: Record<string, { due: number }>; lines: Record<string, { n: number; whole?: number; go?: number; l: { best?: number }[] }>; progress: Record<string, number> }> => p.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!));
      /** the song played from the count to the last step, every step when the marker is on it */
      const run = async (p: Page, steps: number): Promise<void> => {
        if (await p.waitForSelector('#app[data-armed]', { timeout: 6000 }).then(() => true).catch(() => false)) await p.keyboard.press('Space');
        await along(p, steps);
      };
      const along = async (p: Page, steps: number): Promise<void> => {
        for (let i = 0; i < steps; i++) {
          await p.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await p.keyboard.press('n');
        }
      };
      const says = (p: Page, re: string): Promise<unknown> => p.waitForFunction((r) => new RegExp(r).test(document.querySelector('#fbk')?.textContent ?? ''), re, { timeout: 10000 }).catch(() => undefined);
      const lined = (now: number, id: string, n: number, best: number): Record<string, unknown> => ({ ['guitar:' + id]: { n, l: Array.from({ length: n }, () => ({ learned: now - 2 * 86400000, best })) } });

      // the finale: every line was in time before, the shelf waits for the whole run
      const finale = await visit('song/skip-to-my-lou/3', '#rowA', (now) => ({ lines: lined(now, 'skip-to-my-lou', 4, 100) }), async (p) => {
        const before = Object.keys((await saved(p)).reviews ?? {});
        await run(p, 32);
        await says(p, 'start to end\\. New in your repertoire|not yet|broke|slip');
        const s = await saved(p);
        return { before, fbk: await raw(p, '#fbk'), shelf: Object.keys(s.reviews ?? {}), whole: !!s.lines['guitar:skip-to-my-lou'].whole };
      });
      check('whole song: every line in time is not the song yet; one run from start to end at full speed that holds puts it on the shelf', finale.before.length === 0 && finale.fbk.includes('That was the whole song, start to end. New in your repertoire') && finale.shelf.join() === 'guitar:skip-to-my-lou' && finale.whole, JSON.stringify(finale));

      // a run that breaks: nothing goes on the shelf, and the bars that broke are named
      const broken = await visit('song/skip-to-my-lou/3', '#rowA', (now) => ({ lines: lined(now, 'skip-to-my-lou', 4, 100) }), async (p) => {
        await run(p, 16);
        await says(p, '\\d+ of 32');
        const s = await saved(p);
        return { fbk: await raw(p, '#fbk'), shelf: Object.keys(s.reviews ?? {}).length, whole: !!s.lines['guitar:skip-to-my-lou'].whole };
      });
      check('whole song: half of it played does not count as the song', /16 of 32|1[5-7] of 32/.test(broken.fbk) && broken.shelf === 0 && !broken.whole, JSON.stringify(broken));

      // a song on the shelf from before, never played whole: its page says so, its next visit is all of it, first a little slower
      const old = (lang: string) => (now: number): Record<string, unknown> => ({ settings: { mic: false, practiceInstrument: true, instrument: 'guitar', lang, band: 'click', strumSelect: false, lessonHowOff: { guitar: true } }, lines: null, reviews: { 'guitar:tom-dooley': { since: now - 20 * 86400000, step: 1, due: now - 86400000, at: 0 } } });
      const page1 = await visit('songs/tom-dooley', '#app h1', old('en'), (p) => raw(p, '#app'));
      check('whole song: an older song of the shelf that was never played through says so on its page', page1.includes('never played from start to end here'), page1.slice(0, 200));
      const page2 = await visit('songs/tom-dooley', '#app h1', old('de'), (p) => raw(p, '#app'));
      check('whole song, German: the same on its page', page2.includes('noch nie von Anfang bis Ende gespielt'), page2.slice(0, 200));
      const cold = await visit('song/tom-dooley/review', '#rowA', old('en'), async (p) => {
        await p.waitForFunction(() => /Played again from cold/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
        return { eb: await raw(p, '#eb'), kept: Object.keys((await saved(p)).reviews ?? {}).join() };
      });
      check('whole song: its next visit is all of it, first at 85%, and it stays on the shelf meanwhile', /Played again from cold · all of it · 85%/i.test(cold.eb) && cold.kept === 'guitar:tom-dooley', JSON.stringify(cold));

      // the way up in a session: the whole song at the tempo every line goes at, a step faster once it holds
      const week = (best: number) => (now: number, day: (t: number) => number): Record<string, unknown> => ({ lines: { 'guitar:skip-to-my-lou': { ...(lined(now, 'skip-to-my-lou', 4, best)['guitar:skip-to-my-lou'] as object), days: 2, day: day(now) - 1 } }, sessions: [now - 86400000], weeks: { guitar: { id: 'skip-to-my-lou', start: day(now) - 2 } }, current: { guitar: 'skip-to-my-lou' }, plan: { when: 'dinner', minutes: 10 }, progress: { 'session:guitar:day': day(now), 'session:guitar:step': 2 } });
      const slow = await visit('session', '#sp-go, #rowA', week(70), async (p) => {
        if (await p.locator('#sp-go').count()) await p.click('#sp-go');
        await p.waitForSelector('#app[data-armed]', { timeout: 6000 }).catch(() => undefined);
        const cue = await raw(p, '#eb');
        await p.keyboard.press('+');
        await p.waitForTimeout(400);
        return { cue, tempo: await raw(p, '#tempo') };
      });
      check('whole song: a session takes it at the tempo every line of it goes at, and + makes it faster', slow.cue.includes('Start to end at 70%') && slow.tempo === '75%', JSON.stringify(slow));

      // R between the two goes of such a visit: the second go is still the visit, and counts as one
      const visitR = await visit('song/skip-to-my-lou/review', '#rowA', (now) => ({ lines: null, reviews: { 'guitar:skip-to-my-lou': { since: now - 20 * 86400000, step: 1, due: now - 86400000, at: 0 } } }), async (p) => {
        await run(p, 32);
        await says(p, '\\d+ of 32');
        const first = await raw(p, '#fbk');
        await p.keyboard.press('r');
        await along(p, 32);
        await says(p, 'comes back in');
        const s = await saved(p);
        return { first, fbk: await raw(p, '#fbk'), days: Math.round((s.reviews['guitar:skip-to-my-lou'].due - Date.now()) / 86400000), whole: !!s.lines['guitar:skip-to-my-lou'].whole };
      });
      check('whole song: R between the two goes of a visit stays in the visit, and the song is counted as visited', visitR.fbk.includes('It comes back in 30 days') && visitR.days >= 29 && visitR.whole, JSON.stringify(visitR));

      // the next line is announced and the player takes this one once more instead: it counts for this line alone
      for (const key of ['Space', 'r']) {
        const twice = await visit('session', '#sp-go, #rowA', (now, day) => ({ ...week(85)(now, day), lines: { 'guitar:skip-to-my-lou': { n: 4, l: [{ learned: now - 86400000, best: 85 }, { learned: now - 86400000 }, {}, {}], days: 1, day: day(now) } } }), async (p) => {
          if (await p.locator('#sp-go').count()) await p.click('#sp-go');
          await p.waitForSelector('#app[data-armed]', { timeout: 6000 }).catch(() => undefined);
          for (let i = 0; i < 12 && (await raw(p, '#tempo')) !== '100%'; i++) await p.keyboard.press('+');
          await run(p, 8);
          await p.waitForSelector('.later', { timeout: 6000 }).catch(() => undefined);
          const next = await raw(p, '#fbk');
          await p.keyboard.press(key);
          await along(p, 8);
          await p.waitForSelector('.later', { timeout: 6000 }).catch(() => undefined);
          const l = (await saved(p)).lines['guitar:skip-to-my-lou'].l;
          return { next, eb: await raw(p, '#eb'), first: l[0].best, second: l[1].best };
        });
        check(`whole song: a line played once more with ${key} after the next one was announced counts for itself, not for the next`, twice.first === 100 && twice.second === undefined && twice.next.includes('line 2'), JSON.stringify(twice));
      }

      // the evening it lands on the shelf: nothing moves on by itself, and Space is the way to the next step
      const rest = await visit('session', '#sp-go, #rowA', week(100), async (p) => {
        if (await p.locator('#sp-go').count()) await p.click('#sp-go');
        await run(p, 32);
        await says(p, 'New in your repertoire');
        const fbk = await raw(p, '#fbk');
        await p.waitForTimeout(6500);
        const still = (await raw(p, '#fbk')) === fbk;
        const later = await p.locator('.later').count();
        await p.keyboard.press('Space');
        await p.waitForTimeout(1200);
        return { fbk, still, later, step: (await saved(p)).progress['session:guitar:step'] };
      });
      check('whole song: after the run that puts it on the shelf a session waits, and Space goes to the next step', rest.fbk.includes('New in your repertoire') && rest.still && rest.later === 0 && rest.step === 3, JSON.stringify(rest));
      check('whole song: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2y', async () => {
    // 2y. winter: the shelf over the songs in its season and only then, a winter song among those to choose from, and
    // the switch between the German and the English words of a song. The clock is set, so the day of the run does not matter.
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      const DECEMBER = new Date(2026, 11, 10, 18);
      const JUNE = new Date(2027, 5, 10, 18);
      const visit = async <T>(route: string, wait: string, settings: Record<string, unknown>, day: Date, fn: (p: Page) => Promise<T>, size: [number, number] = [1280, 600]): Promise<T> => {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
        await ctx.clock.setFixedTime(day);
        await ctx.addInitScript((s) => {
          if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { mic: false, practiceInstrument: true, instrument: 'guitar', lang: 'en', band: 'click', ...s } }));
        }, settings);
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      /** what the shelf shows: its songs, where it stands, and how many colours its picture has (a blank one has one) */
      const shelf = async (p: Page): Promise<{ links: string[]; over: boolean; inSight: boolean; colours: number; wide: number }> => {
        await p.waitForTimeout(500);
        return p.evaluate(() => {
          const el = document.querySelector('.wintershelf');
          const canvas = el?.querySelector('canvas');
          const seen = new Set<string>();
          if (canvas) {
            const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
            for (let i = 0; i < d.length; i += 4 * 997) seen.add([d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4].join());
          }
          const list = document.querySelector('#list')!.getBoundingClientRect();
          const box = el?.getBoundingClientRect();
          return { links: [...(el?.querySelectorAll('li a') ?? [])].map((a) => a.getAttribute('href')!), over: !!box && box.bottom <= list.top, inSight: !!box && box.top >= 0 && box.bottom <= innerHeight, colours: seen.size, wide: document.documentElement.scrollWidth - innerWidth };
        });
      };
      for (const [inst, to] of [['guitar', '#/songs/'], ['piano', '#/songs/'], ['voice', '#/sing/']]) {
        const w = await visit('songs', '#list li', { instrument: inst }, DECEMBER, async (p) => {
          const s = await shelf(p);
          await p.click('#allwinter');
          await p.waitForTimeout(200);
          const said = await p.evaluate(() => {
            const pick = document.querySelector<HTMLSelectElement>('#picksel');
            return pick ? (pick.value === 'winter' ? pick.selectedOptions[0].textContent! : '') : (document.querySelector('[data-pick="winter"][aria-pressed="true"]')?.textContent ?? '');
          });
          const rows = await p.locator('#list li:not(.sep)').count();
          await p.locator('.wintershelf li a').first().click();
          return { ...s, rows, said, at: await p.evaluate(() => location.hash) };
        });
        check(`winter: in December a shelf with a painted picture stands over the ${inst} songs, with three songs and the way to all of them`, w.links.length === 3 && w.links.every((h) => h.startsWith(to)) && w.over && w.inSight && w.colours > 20 && w.wide <= 0 && w.rows >= 4 && w.said.includes(String(w.rows)) && w.at === w.links[0], JSON.stringify(w));
        const s = await visit('songs', '#list li', { instrument: inst }, JUNE, async (p) => ({ ...(await shelf(p)), pick: await p.locator('#picksel option[value="winter"], [data-pick="winter"]').count() }));
        check(`winter: in June there is no shelf over the ${inst} songs, and the list can still show them`, s.links.length === 0 && s.colours === 0 && s.pick === 1, JSON.stringify(s));
      }
      const phone = await visit('songs', '#list li', { lang: 'de' }, DECEMBER, shelf, [390, 844]);
      check('winter: on a phone, in German, the shelf fits the window', phone.links.length === 3 && phone.inSight && phone.wide <= 0 && phone.colours > 15, JSON.stringify(phone));

      const kicks = (p: Page): Promise<string[]> => p.locator('.wsong-pick .kick').allInnerTexts();
      const offered = await visit('week', '[data-week]', {}, DECEMBER, kicks);
      const summer = await visit('week', '[data-week]', {}, JUNE, kicks);
      check('winter: in December one of the songs to choose from is a winter song and says so, in June none is', offered.some((k) => /winter song/i.test(k)) && summer.length === 3 && !summer.some((k) => /winter song/i.test(k)), `${offered.join(' | ')} / ${summer.join(' | ')}`);

      // the words of a song in both languages: the app's own first, the others at the switch, kept for that song
      const words = async (p: Page, sel: string): Promise<string> => (await p.locator(sel).allInnerTexts()).join(' ').replace(/\s+/g, ' ');
      const chords = Object.entries(WINTER_WORDS).find(([, by]) => by.en && by.de)?.[0];
      check('winter: there is a song with its words in German and in English', !!chords, chords ?? 'none');
      if (chords) {
        const line = '.sp-line';
        const two = await visit('songs/' + chords, '.wordsw', {}, DECEMBER, async (p) => {
          const en = await words(p, line);
          await p.click('[data-words="de"]');
          await p.waitForTimeout(400);
          const de = await words(p, line);
          await p.reload();
          await p.waitForSelector('.wordsw');
          return { en, de, kept: await words(p, line), on: await p.locator('.wordsw [aria-pressed="true"]').innerText(), more: await p.locator('.wordsw').count() };
        });
        check('winter: the song page shows the words in the language of the app, the others at the switch, and remembers that', two.en !== two.de && two.kept === two.de && two.on === 'Deutsch' && two.more === 1, JSON.stringify(two).slice(0, 400));
        const along = await visit('singalong/' + chords, '#sheet', { lang: 'de' }, DECEMBER, async (p) => {
          const de = await words(p, '#sheet');
          await p.click('[data-words="en"]');
          await p.waitForTimeout(200);
          return { de, en: await words(p, '#sheet'), wide: await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) };
        }, [390, 844]);
        check('winter: Sing and play has the switch too, and fits a phone', along.de !== along.en && along.wide <= 0, JSON.stringify(along).slice(0, 400));
      }
      // one whose first syllables differ: "O Tannenbaum" and "O evergreen" begin alike
      const sung = Object.entries(WINTER_SUNG).find(([, by]) => by.en && by.de && by.en[0].split(' ')[0] !== by.de[0].split(' ')[0])?.[0];
      if (sung) {
        const lesson = await visit('sing/' + encodeURIComponent(sung), '.wordsw', { instrument: 'voice' }, DECEMBER, async (p) => {
          const en = await p.locator('h1').innerText();
          await p.click('[data-words="de"]');
          await p.waitForTimeout(200);
          const switchIn = await p.locator('.wordsw').evaluate((el) => el.getBoundingClientRect().bottom <= (document.querySelector('.bar')?.getBoundingClientRect().top ?? innerHeight));
          return { en, de: await p.locator('h1').innerText(), switchIn };
        });
        check('winter: the song to sing changes its words at the switch, which stands over the bar on a low window', lesson.en !== lesson.de && lesson.switchIn, JSON.stringify(lesson));
      }
      const plain = await visit('sing/' + encodeURIComponent('amazing-grace~voice'), '#lane', { instrument: 'voice' }, DECEMBER, (p) => p.locator('.wordsw').count());
      check('winter: a song in one language has no switch', plain === 0, String(plain));
      check('winter: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2c', async () => {
    // 2c. read from the instrument: the size of what is read while playing, the type size setting, a
    // left-handed guitar, tablets, and the built app without a network
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      /** opens a page as someone plays with the microphone (no practice instrument), looks, and closes it again */
      const look = async <T>(route: string, settings: Record<string, unknown>, wait: string, fn: (page: Page) => Promise<T>, size = { width: 1440, height: 900 }): Promise<T> => {
        const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
        // a player in the middle of a week: the start page is the day's, not the choice of a song
        await ctx.addInitScript((s) => localStorage.setItem('noise-floor/v1', JSON.stringify(s)), { settings: { mic: false, practiceInstrument: false, lang: 'en', ...settings }, weeks: MID_WEEK });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        await page.waitForTimeout(400);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      /** the size a text is drawn at, in pixels on the screen (a drawing's text times the drawing's scale): the smallest of them */
      const drawn = (page: Page, sel: string): Promise<number> =>
        page.evaluate((s) => {
          const px = [...document.querySelectorAll(s)].map((el) => parseFloat(getComputedStyle(el).fontSize) * (el instanceof SVGGraphicsElement ? Math.abs(el.getScreenCTM()?.a ?? 1) : 1));
          return px.length ? Math.min(...px) : 0;
        }, sel);
      const open = (page: Page, sel: string): Promise<number[]> => page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => Number(el.getAttribute('cx'))), sel);

      // at 1440 by 900 what changes while playing (fret numbers, chord names) is drawn about 30 pixels high: the
      // 20 minutes of arc of display guidelines at a metre; the names of the keys at 20, read from the bench
      const tune = await look('song/ode-guitar/1', { instrument: 'guitar' }, '#rowA text.tn', async (p) => ({ fret: await drawn(p, '#rowA text.tn'), h1: await drawn(p, 'h1'), btn: await drawn(p, '.bar .btn') }));
      const strummed = await look('song/amazing-grace-chords/2', { instrument: 'guitar' }, '#rowA text.chn', async (p) => ({ chord: await drawn(p, '#rowA text.chn'), open: await open(p, '#cbox circle[fill="none"]') }));
      const keysPx = await look('piano/ode-to-joy/1', { instrument: 'piano' }, '#fall .fb', (p) => p.evaluate(() => Math.min(Number(document.querySelector<HTMLElement>('#fall')!.dataset.name), Number(document.querySelector<HTMLElement>('#fall')!.dataset.number))));
      check('reading from a metre: fret numbers and chord names are drawn 30 pixels high or near it, the instruction over 40, the names of the keys and the finger numbers of the falling notes 19 or more', tune.fret >= 30 && strummed.chord >= 29 && tune.h1 >= 40 && keysPx >= 19, `frets ${tune.fret.toFixed(1)}, chords ${strummed.chord.toFixed(1)}, instruction ${tune.h1.toFixed(1)}, keys ${keysPx.toFixed(1)}`);
      // the largest type: a page to read grows as a whole; on a play screen what is read grows and the buttons stay
      const big = await look('song/ode-guitar/1', { instrument: 'guitar', uiScale: 1.3 }, '#rowA text.tn', async (p) => ({ fret: await drawn(p, '#rowA text.tn'), h1: await drawn(p, 'h1'), btn: await drawn(p, '.bar .btn'), root: await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)) }));
      const readRoot = await look('songs', { instrument: 'guitar', uiScale: 1.3 }, '#list li', (p) => p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)));
      check('reading from a metre: the largest type makes the numbers and the instruction of a play screen larger and leaves its buttons; a page to read grows as a whole', big.fret >= tune.fret * 1.2 && big.h1 >= tune.h1 * 1.2 && Math.abs(big.btn - tune.btn) < 0.5 && Math.abs(big.root - 16) < 0.1 && Math.abs(readRoot - 20.8) < 0.1, `frets ${big.fret.toFixed(1)}, instruction ${big.h1.toFixed(1)}, buttons ${big.btn} (was ${tune.btn}), type of a page to read ${readRoot}px`);
      const rows = await look('song/amazing-grace-chords/2', { instrument: 'guitar', lang: 'de' }, '#rowA', (p) => p.evaluate(() => new Set([...document.querySelectorAll('.bar > *')].filter((el) => el.getBoundingClientRect().width > 0).map((el) => Math.round((el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2) / 12))).size));
      check('reading from a metre: the bar under a lesson stays one row at 1440 wide, in German too, and leaves its room to the music', rows === 1, `${rows} rows`);

      // a left-handed guitar: the fretboard's nut on the right, the chord picture's high e string on the left
      const lefty = await look('song/amazing-grace-chords/2', { instrument: 'guitar', leftHanded: true }, '#hands rect', async (p) => ({ nut: await p.evaluate(() => Number(document.querySelector('#hands rect[width="10"]')?.getAttribute('x') ?? -1)), open: await open(p, '#cbox circle[fill="none"]') }));
      const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
      check('left-handed: the fretboard has its nut on the right and the chord picture is mirrored (the open strings of G on the left)', lefty.nut > 590 && lefty.open.length === 3 && mean(lefty.open) < mean(strummed.open), `nut at ${lefty.nut}, open strings at ${lefty.open.join(', ')} (right-handed: ${strummed.open.join(', ')})`);

      // tablets, lying and standing: every play screen fits, nothing to scroll sideways, the music not squeezed
      const misfits: string[] = [];
      for (const [w, h] of [[1024, 768], [1180, 820], [768, 1024]])
        for (const [route, instrument, wait] of [['', 'guitar', '.plan'], ['song/amazing-grace-chords/2', 'guitar', '#rowA text'], ['piano/ode-to-joy/1', 'piano', '#fall .fb'], ['sing/ode-to-joy~voice', 'voice', '#lane']]) {
          const f = await look(route, { instrument }, wait, (p) =>
            p.evaluate(() => {
              const bar = document.querySelector('.bar');
              const music = Math.max(0, ...[...document.querySelectorAll('.stage svg.fit, .stage canvas')].map((el) => el.getBoundingClientRect().height));
              return { sideways: document.documentElement.scrollWidth > innerWidth + 1, barOut: !!bar && bar.getBoundingClientRect().bottom > innerHeight + 1, music: document.body.hasAttribute('data-fit') ? Math.round(music) : 999 };
            }), { width: w, height: h });
          if (f.sideways || f.barOut || f.music < 80) misfits.push(`${route || 'today'} at ${w}x${h}: ${JSON.stringify(f)}`);
        }
      check('tablets: at 1024 by 768, 1180 by 820 and 768 by 1024 the start page and the lessons fit, nothing scrolls sideways, the bar in the window, the music 80 pixels high or more', misfits.length === 0, misfits.join('; '));

      // the songs to sing have favourites and the ones sung lately, as the songs to play have
      const voiceList = await look('songs', { instrument: 'voice' }, '#list li', async (p) => {
        await p.locator('#list [data-fav]').first().click();
        await p.locator('[data-pick="favs"]').click();
        const favs = await p.locator('#list li:not(.sep)').count();
        await p.locator('[data-pick="recent"]').click();
        return { favs, recent: await p.locator('#shown').innerText() };
      });
      check('voice songs: a star makes a favourite, and favourites and the songs sung lately can be shown alone', voiceList.favs === 1 && voiceList.recent.includes('Nothing sung yet'), JSON.stringify(voiceList));

      // offline: the built app, opened once, opens again and plays a lesson with its server gone
      {
        const { build, preview } = await import('vite');
        const dist = resolve(out, 'dist');
        // the dev server of these checks set NODE_ENV to development: the build must be the one that is published
        const nodeEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        await build({ root: resolve(here, '../..'), logLevel: 'error', build: { outDir: dist, emptyOutDir: true } }).finally(() => (process.env.NODE_ENV = nodeEnv));
        // the built app on a port of its own, next to the dev server's (E2E_PORT moves both)
        const builtPort = port + 1000;
        const srv = await preview({ root: resolve(here, '../..'), logLevel: 'error', build: { outDir: dist }, preview: { port: builtPort, strictPort: true } });
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push('offline: ' + e.message));
        await p.goto(`http://localhost:${builtPort}/`);
        // the worker keeps what the first visit loaded: the page, its script, its styles
        let kept = 0;
        for (let i = 0; i < 30 && !kept; i++) {
          await p.waitForTimeout(500);
          kept = await p.evaluate(async () => {
            const keys = (await (await caches.open('noise-floor-v1')).keys()).map((r) => r.url);
            return keys.some((u) => u.endsWith('.js')) && keys.some((u) => u.endsWith('.css')) && keys.some((u) => u.endsWith('/')) && keys.some((u) => u.endsWith('.woff2')) ? keys.length : 0;
          });
        }
        await srv.close();
        await p.reload().catch(() => undefined);
        const gate = await p.locator('#gmsg, h1').count();
        await p.goto(`http://localhost:${builtPort}/?autostart#/song/amazing-grace-chords/1`).catch(() => undefined);
        const lesson = await p.waitForSelector('#rowA text', { timeout: 8000 }).then(() => true).catch(() => false);
        check('offline: once opened, the built app opens again and a lesson plays with its server gone', kept >= 3 && gate > 0 && lesson, `${kept} files kept, the start ${gate ? 'shown' : 'missing'}, the lesson ${lesson ? 'shown' : 'missing'}`);
        await ctx.close();
      }
      check('reading, tablets and offline: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2d', async () => {
    // 2d. what was still missing after the research round: the tempo from 25 to 125 %, the settings as a gear,
    // resting the hands, the player's own plan and the choice of the next song, words under the notes and over
    // the chords, a capo and other tunings, reading rhythm, hammer-on and pull-off, both hands together, what
    // stays, a progress file, phones
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      /** opens a page with the practice instrument (and these settings), looks, and closes it again */
      const visit = async <T>(route: string, settings: Record<string, unknown>, wait: string, fn: (page: Page) => Promise<T>, size: { width: number; height: number; mobile?: boolean } = { width: 1440, height: 900 }, saved: Record<string, unknown> = { weeks: MID_WEEK }): Promise<T> => {
        const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.mobile ? 2 : 1, isMobile: !!size.mobile, hasTouch: !!size.mobile });
        await ctx.addInitScript((s) => localStorage.setItem('noise-floor/v1', JSON.stringify(s)), { ...saved, settings: { mic: false, practiceInstrument: true, lang: 'en', ...settings } });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        await page.waitForTimeout(300);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      const txt = (p: Page, sel: string): Promise<string> => p.locator(sel).first().innerText({ timeout: 3000 }).catch(() => '');

      // five places in the row; the toolbox and the gear on the right; the instrument a menu beside the name
      const nav = await visit('', {}, '.plan', async (p) => ({ links: await p.locator('.nav .places a').count(), gear: await p.locator('.nav .gear').getAttribute('title'), tools: await p.locator('.nav .tbx').count(), inst: await p.locator('.nav details.inst [data-inst]').count() }));
      check('navigation: five places in the row, the toolbox and the settings on the right, the instrument a menu beside the name', nav.links === 5 && nav.gear === 'Settings' && nav.tools === 1 && nav.inst === 3, JSON.stringify(nav));

      // the tempo by hand, from 25 % to 125 %
      const tempo = await visit('song/amazing-grace-chords/2', { instrument: 'guitar' }, '#tempo', async (p) => {
        for (let i = 0; i < 16; i++) await p.keyboard.press('-');
        const low = await txt(p, '#tempo');
        for (let i = 0; i < 24; i++) await p.keyboard.press('+');
        return { low, high: await txt(p, '#tempo') };
      });
      check('tempo: in steps of five from 25 % up to 125 %', tempo.low === '25%' && tempo.high === '125%', JSON.stringify(tempo));

      // resting the hands: the app plays the line and shows each step, nothing is measured
      const rest = await visit('song/ode-guitar/1', { instrument: 'guitar' }, '#rowA text', async (p) => {
        await p.keyboard.press('i');
        await p.waitForTimeout(500);
        const during = { h1: await txt(p, '#h1'), pressed: await p.locator('#imagbtn').getAttribute('aria-pressed'), cur: await p.locator('#rowA circle').count() };
        await p.keyboard.press('i');
        await p.waitForTimeout(300);
        return { ...during, after: await p.locator('#imagbtn').getAttribute('aria-pressed') };
      });
      check('resting the hands: I plays the line and follows it on the tab, nothing listened to; I again ends it', rest.h1 === 'Listen, and play it in your head.' && rest.pressed === 'true' && rest.cur >= 1 && rest.after === 'false', JSON.stringify(rest));

      // the song lesson: the way through the song in a band over it, the strums with their arrows, counts and
      // words, the rungs named, the click started by the player, a line that sits, how it works the first time
      /** a strum, until the lesson has heard it; then a moment for it to ring, as a strum on the beat would (the same chord at once again is not a new strum) */
      const strumUntil = async (p: Page, said: string): Promise<boolean> => {
        for (let t = 0; t < 3; t++) {
          await p.keyboard.press('n');
          const ok = await p.waitForFunction((x) => (document.querySelector('#eb')?.textContent ?? '').includes(x) || /sits/.test(document.querySelector('#h1')?.textContent ?? ''), said, { timeout: 1500 }).then(() => true).catch(() => false);
          if (ok) {
            await p.waitForTimeout(450);
            return true;
          }
        }
        return false;
      };
      const way = await visit('song/amazing-grace-chords/1', { instrument: 'guitar' }, '#rowA text', async (p) => ({
        lines: await p.locator('#slpath .slln').count(),
        cur: await txt(p, '#slpath .slln.cur'),
        say: await txt(p, '#slsay'),
        rungs: (await p.locator('.slrungs .rung').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()),
        arrows: await p.locator('#rowA path[d*="V"]').count(),
        counts: await p.locator('#rowA .cnt').count(),
        words: await p.locator('#rowA .bw').allTextContents(),
        exit: await p.getAttribute('header.top a', 'href'),
        title: await txt(p, 'header.top a'),
      }));
      check(
        'song lesson: a band over it shows each line and its two steps, and says the step on show; every strum has its arrow and count, the bars their words; the steps are named; the title leads back to the song',
        way.lines === 4 && way.cur.startsWith('Line 1') && way.say.startsWith('Step 1 of 3 · Learn') && /Learn/.test(way.rungs[0]) && /Click/i.test(way.rungs[1]) && /Whole/.test(way.rungs[2]) && way.arrows >= 12 && way.counts === 12 && /^A-?ma-?zing$/.test(way.words[0] ?? '') && way.exit === '#/songs/amazing-grace-chords' && way.title.includes('Amazing Grace'),
        JSON.stringify(way),
      );
      const heardLine = await visit('song/amazing-grace-chords/1', { instrument: 'guitar' }, '#rowA text', async (p) => {
        await p.keyboard.press('h');
        await p.waitForTimeout(400);
        return txt(p, '#fbk');
      });
      check('song lesson: H plays the line with its tune', heardLine.startsWith('Listen: this is how the line with its tune goes'), heardLine);
      const picked = await visit('song/amazing-grace-chords/2', { instrument: 'guitar' }, '#rowA text', async (p) => {
        await p.locator('#slpath .slln').nth(2).click();
        await p.waitForTimeout(1500);
        const before = { where: await txt(p, '#where'), h1: await txt(p, '#h1'), armed: await p.locator('#app[data-armed]').count(), step: await p.evaluate(() => (document.querySelector('#app') as HTMLElement).dataset.step ?? 'none') };
        // the first strum of the line, played, is the sign
        await p.keyboard.press('n');
        await p.waitForFunction(() => /Get ready/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
        return { ...before, after: await txt(p, '#h1') };
      });
      const atLine = await visit('song/amazing-grace-chords/2/3', { instrument: 'guitar' }, '#rowA text', async (p) => ({ where: await txt(p, '#where'), rung: await p.getAttribute('#st1', 'aria-pressed') }));
      check('song lesson: an address can open it at a line (#/song/<id>/<rung>/<line>)', atLine.where.startsWith('Line 3 of 4') && atLine.rung === 'true', JSON.stringify(atLine));
      check('song lesson: a line picked in the band waits for its first strum, which starts the count-in', picked.where.startsWith('Line 3 of 4') && picked.h1 === 'Strum G to start.' && picked.armed === 1 && picked.step === 'none' && picked.after.startsWith('Get ready'), JSON.stringify(picked));
      const sat = await visit('song/amazing-grace-chords/1', { instrument: 'guitar' }, '#rowA text', async (p) => {
        await p.waitForTimeout(400);
        for (let i = 2; i <= 13; i++) await strumUntil(p, i <= 12 ? `strum ${i} of 12` : 'sits');
        await p.waitForFunction(() => /sits/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => undefined);
        const view = { h1: await txt(p, '#h1'), main: await txt(p, '#slacts .btn.primary'), acts: await p.locator('#slacts .btn').count(), say: await txt(p, '#slsay'), mark: await txt(p, '#slpath .slln.cur') };
        // nothing moves on by itself
        await p.waitForTimeout(3500);
        const stays = { h1: await txt(p, '#h1'), where: await txt(p, '#where'), later: await p.locator('.later').count() };
        await p.keyboard.press('2');
        await p.waitForTimeout(400);
        return { ...view, ...stays, up: await txt(p, '#h1'), rung: await p.getAttribute('#st1', 'aria-pressed') };
      });
      check(
        'song lesson: a line gone clean without a clock sits: the app says so, offers the click first, and moves on only when asked',
        sat.h1 === 'Line 1 sits.' && sat.main.startsWith('With the click') && sat.acts === 3 && sat.say.includes('Learn done for line 1') && sat.where.startsWith('Line 1 of 4') && sat.later === 0 && sat.up === 'Strum G to start.' && sat.rung === 'true',
        JSON.stringify(sat),
      );
      const full = await visit('song/amazing-grace-chords/2', { instrument: 'guitar' }, '#rowA text', async (p) => {
        for (let i = 0; i < 10; i++) await p.keyboard.press('+');
        await p.waitForTimeout(200);
        const tempo = await txt(p, '#tempo');
        await p.keyboard.press('Space');
        for (let i = 0; i < 12; i++) {
          await p.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000 });
          await p.keyboard.press('n');
        }
        await p.waitForFunction(() => /sits|of 12/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
        await p.waitForTimeout(3200);
        return { tempo, h1: await txt(p, '#h1'), main: await txt(p, '#slacts .btn.primary'), other: await txt(p, '#sitwhole'), where: await txt(p, '#where'), eb: await txt(p, '#eb'), kept: await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('noise-floor/v1')!); const l = s.lines?.['guitar:amazing-grace-chords']?.l ?? []; return { first: l[0]?.best, second: l[1]?.best, shelf: Object.keys(s.reviews ?? {}).length }; }) };
      });
      check('song lesson: a line clean at full speed counts for that line alone, and puts no song on the shelf', full.kept.first === 100 && full.kept.second === undefined && full.kept.shelf === 0, JSON.stringify(full.kept));
      check('song lesson: a line clean with the click at full speed sits too, and the next line or the whole song is offered', full.tempo === '100%' && full.h1 === 'Line 1 sits at full speed.' && full.main.startsWith('Line 2 with the click') && full.other.startsWith('The whole song') && full.where.startsWith('Line 1 of 4'), JSON.stringify(full));
      const how = await visit('songs', { instrument: 'guitar' }, '#list li', async (p) => {
        await p.goto(base + '?autostart&how#/song/amazing-grace-chords/1');
        await p.waitForSelector('.slhow', { timeout: 6000 }).catch(() => undefined);
        const first = { cards: await p.locator('.slhow .slcards > div').count(), go: await txt(p, '#howgo'), off: await p.locator('#howoff').isChecked().catch(() => false) };
        // nothing listens under the sheet: a strum does not move the marker on
        await p.keyboard.press('n');
        await p.waitForTimeout(800);
        const under = await txt(p, '#eb');
        await p.keyboard.press('Space');
        await p.waitForTimeout(400);
        const open = await p.locator('.slhow').count();
        const h1 = await txt(p, '#h1');
        const eb = await txt(p, '#eb');
        // not again next time (kept in the settings); under More whenever it is asked for
        const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').settings?.lessonHowOff?.guitar === true);
        await p.evaluate(() => (location.hash = '#/songs'));
        await p.waitForSelector('#list li');
        await p.evaluate(() => (location.hash = '#/song/amazing-grace-chords/1'));
        await p.waitForSelector('#rowA text');
        await p.waitForTimeout(500);
        const again = await p.locator('.slhow').count();
        await p.locator('#more summary').click();
        await p.locator('#howbtn').click();
        return { ...first, under, open, h1, eb, kept, again, fromMore: await p.locator('.slhow').count() };
      });
      check('song lesson: the first time, a sheet says how a song is learned here; nothing listens under it, Space starts the line, and it is not shown again but stays under More', how.cards === 3 && how.go.startsWith('Got it: start line 1') && how.off && !how.under.includes('strum 2') && how.eb.includes('strum 1 of 12') && how.open === 0 && how.h1.startsWith('Strum G') && how.kept && how.again === 0 && how.fromMore === 1, JSON.stringify(how));
      const page = await visit('basics/rest', { instrument: 'guitar' }, '.leaf', (p) => txt(p, '.leaf h1, .leaf h2'));
      check('handbook: a page on sore fingertips and practice in the head', /Sore fingertips/.test(page), page);

      // the player's own plan: a step left out stays out; the next song chosen among three
      const weekState = { weeks: { guitar: { id: 'scarborough-fair', start: Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) } } };
      const own = await visit('', { instrument: 'guitar' }, '.plan', async (p) => {
        await p.locator('#editplan').click();
        await p.waitForSelector('.plan.editing');
        const boxes = await p.locator('.plan.editing input[data-kind]').count();
        await p.locator('.plan.editing input[data-kind="encore"]').uncheck();
        await p.waitForTimeout(300);
        await p.locator('#plandone').click();
        await p.waitForSelector('.plan:not(.editing)');
        const left = await txt(p, '.plan');
        return { boxes, out: !left.includes('Encore'), note: await txt(p, '.planrow') };
      }, undefined, weekState);
      check('own plan: a step can be left out, and it stays out', own.boxes >= 4 && own.out && /1 left out by you/.test(own.note), JSON.stringify({ boxes: own.boxes, out: own.out, note: own.note }));
      const chosen = await visit('week', { instrument: 'guitar' }, '[data-week]', async (p) => {
        const picks = await p.locator('[data-week]').count();
        const second = await p.locator('.wsong-pick h3').nth(1).innerText();
        await p.locator('[data-week]').nth(1).click();
        await p.waitForSelector('.wsong-hero h1');
        return { picks, second, title: await txt(p, '.wsong-hero h1') };
      }, undefined, weekState);
      check('song of the week: another is chosen among three, and the start page takes it', chosen.picks === 3 && chosen.title === chosen.second, `${chosen.picks} picks, chose ${chosen.second}, title ${chosen.title}`);
      // three others, a star, a song for tomorrow, one that is under way. The save is written anew on every load: moved by hash
      const three = await visit('week', { instrument: 'guitar' }, '[data-week]', async (p) => {
        const ids = (): Promise<string[]> => p.locator('[data-week]').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.week!));
        const before = await ids();
        await p.click('#others');
        const after = await ids();
        await p.keyboard.press('Space');
        await p.waitForSelector('.wsong-hero h1');
        const took = await p.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!).weeks.guitar.id as string);
        return { before, after, took };
      }, undefined, weekState);
      check('song of the week: three others are three others, and Space takes the first of them', three.after.length === 3 && !three.after.some((x) => three.before.includes(x)) && three.took === three.after[0], JSON.stringify(three));
      // one of the three others is listened to: coming back, the same three stand there, not the first ones
      const heard = await visit('week', { instrument: 'guitar' }, '[data-week]', async (p) => {
        const ids = (): Promise<string[]> => p.locator('[data-week]').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.week!));
        await p.click('#others');
        await p.click('#others');
        const before = await ids();
        await p.locator('[data-hear]').nth(1).click();
        await p.waitForSelector('.songp');
        await p.goBack();
        await p.waitForSelector('[data-week]');
        const back = await ids();
        await p.keyboard.press('Space');
        await p.waitForSelector('.wsong-hero h1');
        await p.evaluate(() => (location.hash = '#/week'));
        await p.waitForSelector('[data-week]');
        return { before, back, next: await ids() };
      }, undefined, weekState);
      check('song of the week: back from listening to one of three others, the same three stand there; once one is taken it begins anew', heard.before.join() === heard.back.join() && heard.next.join() !== heard.before.join(), JSON.stringify(heard));
      const starred = await visit('week', { instrument: 'guitar' }, '[data-week]', async (p) => {
        const star = p.locator('.wsong-pick [data-fav]').nth(2);
        const id = await star.getAttribute('data-fav');
        await star.click();
        const on = await star.getAttribute('aria-pressed');
        await p.evaluate(() => (location.hash = '#/songs'));
        await p.waitForSelector('.lib');
        await p.evaluate(() => (location.hash = '#/week'));
        await p.waitForSelector('[data-week]');
        return { id, on, third: await p.locator('.wsong-pick [data-fav]').nth(2).getAttribute('data-fav'), kick: await p.locator('.wsong-pick .kick').nth(2).innerText(), hints: await p.locator('.wsong-pick .note').count() };
      }, undefined, weekState);
      check('song of the week: a starred song is offered the next time', starred.on === 'true' && starred.third === starred.id && /your star/i.test(starred.kick) && starred.hints === 0, JSON.stringify(starred));
      const today = weekState.weeks.guitar.start;
      // the evening is through, its song on the shelf, another begun long ago: the question comes, and what is chosen is for tomorrow
      const line = (tempo: number): object => ({ learned: Date.now() - 9e8, best: tempo });
      const through = {
        weeks: { guitar: { id: 'tom-dooley', start: today - 4 } },
        reviews: { 'guitar:tom-dooley': { since: Date.now(), step: 0, due: Date.now() + 3 * 86400000, at: 0 } },
        progress: { 'session:guitar:done': today },
        sessions: [Date.now()],
        lines: { 'guitar:amazing-grace-chords': { n: 4, l: [line(100), line(100), line(100), line(100)], days: 3, day: today - 9 } },
      };
      const later = await visit('', { instrument: 'guitar' }, '.wsong-choose h1', async (p) => {
        const way = await txt(p, '.wsong-way');
        const said = await txt(p, '.wsong-choose .kick');
        await p.keyboard.press('Space');
        await p.waitForSelector('.wsong-hero h1');
        const hero = await txt(p, '.wsong-hero');
        const ticks = await p.locator('.plan li.done, .plan li.cur').count();
        const plan = await txt(p, '#seth');
        await p.evaluate(() => (location.hash = '#/songs'));
        await p.waitForSelector('.shelfcard');
        const list = await txt(p, '.shelf');
        await p.evaluate(() => (location.hash = '#/'));
        await p.waitForSelector('#startnow');
        await p.click('#startnow');
        await p.waitForSelector('#strings');
        return { way, said, hero, ticks, plan, list, eb: await txt(p, '#eb'), start: await p.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!).weeks.guitar.start as number) };
      }, undefined, through);
      check('song of the week: the one under way is named with how far it is', /Under way: .*Amazing Grace.*every line in time/i.test(later.way) && /^Tom Dooley is on your shelf$/i.test(later.said), `${later.way} | ${later.said}`);
      check('song of the week: chosen for tomorrow, the song list says tomorrow too', /in tomorrow's session/i.test(later.list) && !/today's session/i.test(later.list), later.list.slice(0, 200));
      check('song of the week: chosen on a day that is done it is tomorrow\'s, without ticks, and can be started now', /It begins tomorrow/.test(later.hero) && later.ticks === 0 && /^Tomorrow/.test(later.plan) && later.eb.includes('Step 1') && later.start === today, JSON.stringify(later));
      // a title of two lines, on a low window: the button Space presses is still in sight
      const rings = Object.fromEntries(['Am', 'G', 'C', 'D'].map((c) => ['chord:' + c, { level: 2, best: 25, last: Date.now(), tops: 0 }]));
      const low = await visit('', { instrument: 'guitar', lang: 'de' }, '[data-week]', async (p) => ({
        title: await txt(p, '.wsong-pick.first h3'),
        below: await p.locator('.wsong-pick.first .btn.primary').evaluate((b) => Math.round(b.getBoundingClientRect().bottom - innerHeight)),
      }), { width: 1280, height: 600 }, { ...through, skills: rings, favs: ['guitar:scarborough-fair'] });
      check('song of the week: on a low window the button of the first song is in sight, under a long title too', /einfache Fassung/.test(low.title) && low.below <= 0, JSON.stringify(low));
      // a song that is on the shelf is not offered as the next one on its page: Today would ask again at once
      const kept = await visit('songs/tom-dooley', { instrument: 'guitar' }, '.songp h1', async (p) => {
        const there = await p.locator('#sp-weekbtn').count();
        await p.evaluate(() => (location.hash = '#/songs/amazing-grace-chords'));
        await p.waitForFunction(() => document.querySelector('.songp h1')?.textContent?.startsWith('Amazing Grace'));
        return { there, other: await p.locator('#sp-weekbtn').count() };
      }, undefined, { ...through, weeks: {} });
      check('song page: only a song that is not on the shelf can be taken as the song of the week', kept.there === 0 && kept.other === 1, JSON.stringify(kept));
      const goon = await visit('', { instrument: 'guitar' }, '.wsong-way', async (p) => {
        await p.click('[data-goon]');
        await p.waitForSelector('.wsong-hero h1');
        return { title: await txt(p, '.wsong-hero h1'), form: await txt(p, '.wsong-form') };
      }, undefined, through);
      check('song of the week: the one under way goes on where it stands, with the whole song', /Amazing Grace/.test(goon.title) && /Whole song\s*tomorrow/i.test(goon.form), JSON.stringify(goon));
      // on the shelf in step 3 of 4: the encore comes first, the question after it
      const open = await visit('', { instrument: 'guitar' }, '.wsong-hero h1', async (p) => ({ go: await txt(p, '#go'), lede: await txt(p, '.wsong-hero .lede'), asks: await p.locator('.wsong-choose').count() }), undefined, { ...through, progress: { 'session:guitar:day': today, 'session:guitar:step': 3 } });
      check('song of the week: while tonight\'s session is open the question waits, and Today goes on with the encore', open.asks === 0 && /Go on: the encore/.test(open.go) && /on your shelf/.test(open.lede), JSON.stringify(open));
      // one's own song, pasted from there: saved and taken in one go
      const pasted = await visit('week', { instrument: 'guitar' }, '[data-week]', async (p) => {
        await p.click('a[href="#/import/sheet/next"]');
        await p.waitForSelector('#sheet');
        const back = await p.locator('a[href="#/week"]').count();
        await p.click('#example');
        await p.fill('#title', 'Mine next');
        const save = await txt(p, '#save');
        await p.click('#save');
        await p.waitForSelector('.wsong-hero h1');
        const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!) as { weeks: { guitar: { id: string } }; favs: string[]; songs: { id: string }[] });
        return { back, save, title: await txt(p, '.wsong-hero h1'), week: kept.weeks.guitar.id === kept.songs[0].id, star: kept.favs.includes(`guitar:${kept.songs[0].id}`) };
      }, undefined, weekState);
      check('song of the week: a chord sheet pasted from the choice is saved and taken next', pasted.back === 1 && pasted.save === 'Save and take it next' && pasted.title === 'Mine next' && pasted.week && pasted.star, JSON.stringify(pasted));
      const upright = await visit('week', { instrument: 'guitar', lang: 'de' }, '[data-week]', (p) => p.evaluate(() => {
        const cards = [...document.querySelectorAll('.wsong-pick')].map((c) => c.getBoundingClientRect());
        return { wide: document.documentElement.scrollWidth - innerWidth, stacked: cards[0].bottom <= cards[1].top && cards[1].bottom <= cards[2].top, kick: document.querySelector('.wsong-pick .kick')?.textContent };
      }), { width: 390, height: 844, mobile: true }, weekState);
      check('song of the week: on a phone upright the three stand under each other, in German', upright.wide <= 0 && upright.stacked && upright.kick === 'Am leichtesten', JSON.stringify(upright));

      // words: under the notes of a tune (K), and over the chords on the sing-along page
      const words = await visit('song/oh-susanna/1', { instrument: 'guitar' }, '#rowA text', async (p) => {
        await p.keyboard.press('k');
        await p.waitForTimeout(400);
        return (await p.locator('#rowA text.wd').allTextContents()).join(' ');
      });
      check('words: K puts the words of a tune under its notes', words.startsWith('I come from A-'), words);
      const sing = await visit('singalong/oh-susanna-chords', { instrument: 'guitar' }, '.sbar', async (p) => {
        const bars = await p.locator('.sbar').count();
        const first = await txt(p, '.sbar');
        await p.keyboard.press(' ');
        // one bar is counted in at 112 a minute; then the first chord, played by the practice instrument
        await p.waitForTimeout(2600);
        await p.keyboard.press('n');
        await p.waitForTimeout(1200);
        return { bars, first, heard: await p.locator('.sbar.heard').count() };
      });
      check('sing and play: the chords over the words, bar by bar; a bar whose chord is heard turns green', sing.bars === 8 && /C\s*I come from A-la-ba-/.test(sing.first) && sing.heard >= 1, JSON.stringify(sing));

      // a capo, and the tunings of the tuner
      const capo = await visit('song/amazing-grace-chords/1', { instrument: 'guitar', capo: 2 }, '#where', (p) => txt(p, '#where'));
      const tunings = await visit('tuner', { instrument: 'guitar' }, '#tuning', async (p) => {
        const n = await p.locator('#tuning option').count();
        await p.locator('#tuning').selectOption('dropd');
        await p.waitForTimeout(300);
        return { n, low: await txt(p, '#strings button'), note: await txt(p, '#tunnote') };
      });
      check('capo and tunings: the lesson says where the capo is; the tuner tunes seven tunings, warning where the lessons expect another', capo.includes('capo 2') && tunings.n === 7 && tunings.low.startsWith('D') && /tune back/.test(tunings.note), `${capo} | ${JSON.stringify(tunings)}`);

      // reading rhythm, and hammer-on and pull-off
      const rhythm = await visit('rhythm/1', { instrument: 'guitar' }, '#rhy ellipse', async (p) => ({ heads: await p.locator('#rhy ellipse').count(), levels: await p.locator('[data-lv]').count() }));
      check('reading rhythm: two bars of note values in six levels', rhythm.heads === 6 && rhythm.levels === 6, JSON.stringify(rhythm));
      const slur = await visit('slur/1', { instrument: 'guitar' }, '#tab path', async (p) => {
        const arc = (await p.locator('#tab text').allTextContents()).includes('h');
        await p.keyboard.press('n');
        await p.waitForTimeout(900);
        const second = await txt(p, '#h1');
        await p.keyboard.press('n');
        await p.waitForTimeout(900);
        return { arc, second, fbk: await txt(p, '#fbk') };
      });
      check('hammer-on and pull-off: an arc with h in the tab; the app waits for each note to sound', slur.arc && /Hammer on: fret 7/.test(slur.second) && /Round 1/.test(slur.fbk), JSON.stringify(slur));

      // both hands together on the piano
      const together = await visit('piano/mary-lamb~together/1', { instrument: 'piano' }, '#fall .fb', async (p) => {
        const h1 = await txt(p, '#h1');
        await p.keyboard.press('n');
        await p.waitForTimeout(1200);
        return { h1, eb: await txt(p, '#eb') };
      });
      check('both hands together: a bass of the left with the melody of the right, struck at once and heard as one', /Both hands: C3 left, E4 right, together/.test(together.h1) && /key 2 of/.test(together.eb), JSON.stringify(together));

      // what stays, the progress file, the path
      const stay = await visit('repertoire', { instrument: 'guitar' }, '.stay', async (p) => (await p.locator('.stay').textContent()) ?? '');
      check('repertoire: whether coming back keeps the songs, or why it is too early to say', /Does coming back keep them\?/.test(stay) && /Too early to say/.test(stay), stay.slice(0, 120));
      const file = await visit('settings', { instrument: 'guitar' }, '#filemsg', async (p) => ({ msg: await txt(p, '#filemsg'), btn: await p.locator('#filenew').count() }));
      check('progress file: offered in the settings, to keep the progress in a file of your own', /in a file you choose/.test(file.msg) && file.btn === 1, file.msg.slice(0, 80));
      // what runs beside the path belongs to a skill on the Learn page: every skill opened in turn, its stages read
      const beside = async (p: Page): Promise<string[]> => {
        const names: string[] = [];
        for (let i = 0; i < (await p.locator('[data-skill]').count()); i++) {
          await p.locator('[data-skill]').nth(i).click();
          names.push(...(await p.locator('.sklevel b').allTextContents()));
        }
        return names;
      };
      const path = await visit('learn', { instrument: 'guitar' }, '[data-skill]', beside);
      const pathPiano = await visit('learn', { instrument: 'piano' }, '[data-skill]', beside);
      check('path: reading rhythm and slurs among the skills of the guitar, both hands together and rhythm among those of the piano', path.includes('Rhythm') && path.includes('Slurs') && pathPiano.includes('Together') && pathPiano.includes('Rhythm'), `${path.join(', ')} | ${pathPiano.join(', ')}`);

      // phones, standing and lying: nothing to scroll sideways, the bar in the window, lying the music with room
      const misfits: string[] = [];
      for (const size of [{ width: 390, height: 844, mobile: true }, { width: 844, height: 390, mobile: true }])
        for (const [route, instrument, wait] of [['', 'guitar', '.plan'], ['songs', 'guitar', '#list li'], ['song/amazing-grace-chords/2', 'guitar', '#rowA text'], ['piano/twinkle/1', 'piano', '#fall .fb'], ['singalong/oh-susanna-chords', 'guitar', '.sbar'], ['tuner', 'guitar', '#strings']]) {
          const f = await visit(route, { instrument }, wait, (p) =>
            p.evaluate(() => {
              const bar = document.querySelector('.bar');
              const music = Math.max(0, ...[...document.querySelectorAll('.stage svg.fit, .stage canvas, .leadsheet')].map((el) => el.getBoundingClientRect().height));
              return { sideways: document.documentElement.scrollWidth > innerWidth + 1, barOut: !!bar && bar.getBoundingClientRect().bottom > innerHeight + 1, music: document.body.hasAttribute('data-fit') && !location.hash.includes('tuner') ? Math.round(music) : 999 };
            }), size);
          if (f.sideways || f.barOut || (size.width > size.height && f.music < 100)) misfits.push(`${route || 'today'} at ${size.width}x${size.height}: ${JSON.stringify(f)}`);
        }
      check('phones: standing and lying, nothing scrolls sideways, the bar stays in the window, lying the music 100 pixels high or more', misfits.length === 0, misfits.join('; '));

      // the hearing check: strings, chords and a muted hit asked for and judged, then what to change, and a file to save
      const hearing = async (instrument: string, n: number): Promise<{ h1: string; right: number; save: boolean }> =>
        visit('check', { instrument }, '#go', async (p) => {
          await p.keyboard.press(' ');
          await p.waitForTimeout(2600);
          for (let i = 0; i < n; i++) {
            await p.keyboard.press('n');
            await p.waitForTimeout(1300);
          }
          await p.waitForTimeout(600);
          return { h1: await txt(p, '#h1'), right: await p.locator('.checklist li.right').count(), save: await p.locator('#save').isVisible() };
        });
      const gCheck = await hearing('guitar', 11);
      const pCheck = await hearing('piano', 8);
      check('hearing check: what is asked for is heard and judged, with the room, the level, what to change, and a file to save', /^11 of 11 heard right\./.test(gCheck.h1) && gCheck.right === 11 && gCheck.save && /^8 of 8 heard right\./.test(pCheck.h1), `${JSON.stringify(gCheck)} | ${JSON.stringify(pCheck)}`);

      // a recording checked instead of playing live: real guitar recordings where they are here, otherwise synthesized
      const realCheck = haveGuitar && haveSteel;
      const checkSig = (() => {
        if (realCheck) return guitarCheckSet();
        const sr = 48000;
        const sig = new Float32Array(34 * sr);
        addNoise(sig, 0.001);
        let t = 2.6;
        for (const m of OPEN_STRINGS) {
          mixInto(sig, tone({ sr, midi: m, dur: 2 }), t * sr);
          t += 2.6;
        }
        for (const c of ['Em', 'Am', 'C', 'G']) {
          mixInto(sig, strum(chordNotes(CHORDS[c]), sr, 2), t * sr);
          t += 2.6;
        }
        mixInto(sig, strum(OPEN_STRINGS, sr, 0.3, { art: 'muted', amp: 0.2 }, 4), t * sr);
        return sig;
      })();
      const checkFile = wav(checkSig, 'check-guitar.wav');
      const fromFile = await visit('check', { instrument: 'guitar', a4: realCheck ? 435 : 440 }, '#fromfile', async (p) => {
        await p.locator('#file').setInputFiles(checkFile);
        await p.waitForFunction(() => /heard right in/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => undefined);
        return { h1: await txt(p, '#h1'), items: await p.locator('.checklist li.right').count(), save: await p.locator('#save').isVisible() };
      });
      check(`hearing check: a recording of ${realCheck ? 'a real guitar (strings, chords strummed from its notes, dead strings)' : 'a synthesized guitar'} loaded from a file is checked in the browser`, (realCheck ? /^11 of 11 heard right in check-guitar\.wav/ : /^1[01] of 11 heard right in check-guitar\.wav/).test(fromFile.h1) && fromFile.save, JSON.stringify(fromFile));

      // a phone lying on its side, with touch only: a lesson played by tapping, and the More panel opened by a tap
      const tapped = await visit('song/ode-guitar/1', { instrument: 'guitar' }, '#rowA text', async (p) => {
        for (let i = 0; i < 3; i++) {
          await p.locator('.practice button').first().tap();
          await p.waitForTimeout(700);
        }
        const eb = await txt(p, '#eb');
        await p.locator('#more summary').tap();
        await p.waitForTimeout(300);
        return { eb, more: await p.locator('.morepanel').isVisible() };
      }, { width: 844, height: 390, mobile: true });
      check('touch: on a phone a lesson is played by tapping, and the panel of More opens with a tap', /note 4 of/.test(tapped.eb) && tapped.more, JSON.stringify(tapped));

      check('what was still missing: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2u', async () => {
    // 2u. the moving pictures of the hand where something is read or learned: the handbook, the introductions, the
    // chord pictures of a song and of the library, and a bar of a lesson, which stands still meanwhile
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      /** the drawing code that was fetched, in the order it came */
      const fetched: string[] = [];
      const visitor = async (settings: Record<string, unknown>, size: [number, number]): Promise<Page> => {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
        await ctx.addInitScript((s) => {
          if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { mic: false, practiceInstrument: true, lang: 'en', lessonHowOff: { guitar: true, piano: true }, ...s } }));
        }, settings);
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        p.on('request', (r) => /\/src\/hand\//.test(r.url()) && fetched.push(new URL(r.url()).pathname));
        return p;
      };
      const page = await visitor({}, [1280, 600]);
      const state = (p = page): Promise<string> => p.evaluate(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state ?? 'none');
      const plays = (p = page): Promise<boolean> => p.waitForFunction(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state === 'play', null, { timeout: 15000 }).then(() => true, () => false);
      const frame = (p = page): Promise<string> => p.evaluate(() => document.querySelector<HTMLCanvasElement>('.hstage canvas')?.toDataURL() ?? '');
      /** the picture and its buttons are in the window, and nothing pushes the page wider */
      const inView = (p = page): Promise<string> =>
        p.evaluate(() => {
          const out = ['.hs-pic', '.hs-do'].filter((s) => {
            const b = document.querySelector('.hstage ' + s)?.getBoundingClientRect();
            return !b || b.width < 100 || b.top < 0 || b.left < 0 || b.bottom > innerHeight + 1 || b.right > innerWidth + 1;
          });
          return [...out, ...(document.documentElement.scrollWidth > innerWidth ? ['too wide'] : [])].join(' ');
        });
      const sheetGone = (p = page): Promise<boolean> => p.waitForFunction(() => !document.querySelector('.handwrap') && !document.querySelector<HTMLElement>('#app')!.inert, null, { timeout: 3000 }).then(() => true, () => false);

      // the handbook: the drawing stands until a movement is asked for, gives it its place and gets it back
      await page.goto(base + '?autostart#/basics/press');
      await page.waitForSelector('.hh-row');
      await page.waitForTimeout(700);
      const offered = await page.locator('.hh-row [data-view]').allInnerTexts();
      check('hand, handbook: the drawing stands, the buttons say what they show, and nothing moves or is fetched before it is asked for', (await page.locator('#leaf .pic > svg').isVisible()) && offered.length === 3 && offered.join(' ').includes('A dead string') && (await state()) === 'none' && fetched.length === 0, `${offered.join(' | ').replace(/\s+/g, ' ')} · fetched: ${fetched.length}`);
      await page.keyboard.press('d');
      const began = await plays();
      const one = await frame();
      await page.waitForTimeout(1500);
      check('hand, handbook: D plays the first movement in the place of the drawing', began && one !== (await frame()) && !(await page.locator('#leaf .pic > svg').isVisible()) && (await text(page, '.hs-say')).length > 10, await text(page, '.hs-say'));
      await page.waitForTimeout(600);
      check('hand, handbook: at 1280 by 600 the picture and its buttons are in view', (await inView()) === '', await inView());
      await page.screenshot({ path: resolve(out, 'hand-handbook.png') });
      await page.click('.hh-row [data-view="1"]');
      await page.waitForFunction(() => /G string|dead|C/.test(document.querySelector('.hs-say')?.textContent ?? '') && document.querySelector<HTMLElement>('.hstage')?.dataset.state === 'play', null, { timeout: 6000 }).catch(() => undefined);
      check('hand, handbook: another movement takes its place on the same stage', (await page.locator('.hstage').count()) === 1 && (await page.locator('.hh-row [data-view="1"]').getAttribute('aria-pressed')) === 'true' && (await page.locator('.hh-row [data-view="0"]').getAttribute('aria-pressed')) === 'false', await text(page, '.hs-say'));
      await page.click('.hh-back');
      check('hand, handbook: "The drawing" gives the drawing back', (await state()) === 'none' && (await page.locator('#leaf .pic > svg').isVisible()) && !(await page.locator('.hh-back').isVisible()));
      await page.keyboard.press('d');
      await plays();
      await page.click('#toc [data-page="barre"]');
      await page.waitForFunction(() => document.querySelector('#leaf .hh-row')?.textContent?.includes('index finger'), null, { timeout: 4000 }).catch(() => undefined);
      check('hand, handbook: turning the page ends the picture, and the next page begins with its drawing', (await state()) === 'none' && (await page.locator('#leaf .pic > svg').isVisible()) && (await text(page, '.hh-row')).includes('The index finger lies down'), (await text(page, '.hh-row')).replace(/\s+/g, ' '));

      // an introduction, before the screen it belongs to
      await page.goto(base + '?autostart&intros#/chord/Em');
      await page.waitForSelector('.intro .hh-row');
      const introSaid = (await text(page, '.intro .hh-row')).replace(/\s+/g, ' ');
      check('hand, introduction: the drawing stands and the movement waits to be asked for', (await page.locator('#art').isVisible()) && introSaid.includes('How Em is built') && (await state()) === 'none', introSaid);
      await page.keyboard.press('d');
      await plays();
      await page.waitForTimeout(500);
      check('hand, introduction: it plays where the drawing stood, in view and in the place of the text, which waits', !(await page.locator('#art').isVisible()) && (await inView()) === '' && !(await page.locator('#h1').isVisible()) && (await page.locator('#ok').isVisible()), await inView());
      await page.click('#ok');
      await page.waitForFunction(() => /2 of/.test(document.querySelector('#eb')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => undefined);
      check('hand, introduction: "Got it" goes on to the next page and leaves no picture behind', (await state()) === 'none' && (await page.locator('#art').isVisible()) && (await page.locator('.hh-host').count()) === 1, await text(page, '#eb'));

      // the page of a song: a tap on a chord picture
      await page.goto(base + '?autostart#/songs/amazing-grace-chords');
      await page.waitForSelector('[data-hand-chord="D"]');
      const songUrl = page.url();
      const chordName = await page.locator('[data-hand-chord="D"]').getAttribute('title');
      await page.locator('[data-hand-chord="D"]').focus();
      await page.keyboard.press('Enter');
      const opened = await plays();
      check('hand, song page: a chord picture opens the sheet with this chord being built, and the page behind waits', opened && chordName === 'Show me D' && (await text(page, '#handh')) === 'D' && (await page.evaluate(() => document.querySelector<HTMLElement>('#app')!.inert)) && (await text(page, '#handclose')).includes('Back to the song'), `${chordName} · ${await text(page, '#handclose')}`);
      check('hand, song page: the sheet fits at 1280 by 600', (await inView()) === '' && (await page.evaluate(() => document.querySelector('.handsheet')!.scrollHeight <= document.querySelector('.handsheet')!.clientHeight + 1)), await inView());
      await page.screenshot({ path: resolve(out, 'hand-sheet.png') });
      await page.keyboard.press('Escape');
      check('hand, song page: Escape closes it, and the focus is back on the chord', (await sheetGone()) && page.url() === songUrl && (await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.handChord)) === 'D');
      await page.waitForTimeout(200);
      await page.keyboard.press('Enter');
      await plays();
      await page.goBack().catch(() => undefined);
      check('hand, song page: Back closes the sheet too and stays on the page', (await sheetGone()) && page.url() === songUrl && (await page.locator('[data-hand-chord="D"]').isVisible()), page.url().split('#')[1]);

      // the chord library: the card leads to the check as before, the button beside it to the hand
      await page.goto(base + '?autostart#/chords');
      await page.waitForSelector('.chordcell');
      check('hand, library: every card still leads to its chord check and has a button of its own for the hand', (await page.locator('.chordcell a.chordcard[href^="#/chord/"]').count()) === (await page.locator('.chordcell').count()) && (await page.locator('.chordcell [data-hand-chord]').count()) === (await page.locator('.chordcell').count()), `${await page.locator('.chordcell').count()} chords`);
      await page.click('[data-hand-chord="F#m"]');
      await plays();
      const tabs = (await page.locator('.handsheet [data-view]').allInnerTexts()).join(' | ');
      await page.click('.handsheet [data-view="1"]');
      await page.waitForFunction(() => /index finger/i.test(document.querySelector('.hs-say')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
      check('hand, library: a barre chord shows its barre as well', tabs === 'How F♯m is built | The barre' && (await page.locator('.handsheet [data-view="1"]').getAttribute('aria-pressed')) === 'true' && /index finger/i.test(await text(page, '.hs-say')), `${tabs} · ${await text(page, '.hs-say')}`);
      await page.click('#handclose');
      check('hand, library: the close button closes it', await sheetGone());

      // a lesson without a clock: at a change, D shows this very change and nothing is counted meanwhile
      await page.goto(base + '?autostart#/song/amazing-grace-chords/1');
      await page.waitForSelector('#handbtn');
      for (let i = 0; i < 12 && !(await page.locator('.handsay').count()); i++) {
        const was = await text(page, '#eb');
        await page.keyboard.press('n');
        await page.waitForFunction((w) => document.querySelector<HTMLElement>('#eb')?.innerText !== w, was, { timeout: 4000 }).catch(() => undefined);
      }
      const at = async (p = page): Promise<string> => `${await text(p, '#eb')} · ${await text(p, '#h1')}`;
      const saved = (p = page): Promise<string> => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('noise-floor/v1')!).skills ?? {}));
      const bar = await at();
      const count = await text(page, '#eb');
      const known = await saved();
      check('hand, lesson: at a change the chord picture and the sentence can be pressed', (await page.locator('.handsay').count()) === 1 && (await page.locator('#handbtn').isEnabled()), await text(page, '#sub'));
      await page.keyboard.press('d');
      await plays();
      const title = await text(page, '#handh');
      await press(page, 'n', 3, 500);
      check('hand, lesson: D shows this very change, and the lesson hears nothing meanwhile', /^From \S+ to \S+$/.test(title) && (await at()) === bar && (await saved()) === known, `${title} · ${await at()}`);
      await page.screenshot({ path: resolve(out, 'hand-lesson.png') });
      await page.keyboard.press('Escape');
      check('hand, lesson: closed, it stands at the same strum', (await sheetGone()) && (await at()) === bar, await at());
      await page.waitForTimeout(600);
      await page.keyboard.press('n');
      await page.waitForFunction((w) => document.querySelector<HTMLElement>('#eb')?.innerText !== w, count, { timeout: 4000 }).catch(() => undefined);
      check('hand, lesson: and the first strum afterwards counts', (await at()) !== bar, await at());

      // the same line with the click: a take that runs is dropped, and the line waits for its first strum again
      await page.goto(base + '?autostart#/song/amazing-grace-chords/2');
      await page.waitForSelector('#app[data-armed]');
      const armed = await text(page, '#h1');
      await page.keyboard.press('n');
      await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('#app')!.dataset.step) >= 1, null, { timeout: 15000 }).catch(() => undefined);
      const before = await saved();
      await page.click('#handbtn');
      await plays();
      const stands = await page.evaluate(() => document.querySelector<HTMLElement>('#app')!.dataset.step ?? 'none');
      check('hand, lesson with the click: a tap on the chord picture stops the take', stands === 'none' && (await text(page, '#handh')).length > 0, `step ${stands}, ${await text(page, '#handh')}`);
      await page.waitForFunction(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state === 'done', null, { timeout: 40000 }).catch(() => undefined);
      const lead = (await text(page, '#handclose')).replace(/\s+/g, ' ');
      await page.keyboard.press('Space');
      check('hand, lesson with the click: shown to its end, Space leads back to the line, which waits again with nothing counted', lead.includes('Space') && (await sheetGone()) && (await page.waitForSelector('#app[data-armed]', { timeout: 3000 }).then(() => true, () => false)) && (await text(page, '#h1')) === armed && (await saved()) === before, `${lead} · ${await text(page, '#h1')}`);
      await page.waitForTimeout(600);
      await page.keyboard.press('n');
      check('hand, lesson with the click: the first strum starts it', await page.waitForFunction(() => document.querySelector<HTMLElement>('#app')!.dataset.step !== undefined, null, { timeout: 4000 }).then(() => true, () => false), await text(page, '#h1'));

      // the piano: the chord of this bar, for a piece with chords only; in German and as narrow as a phone
      const keys = await visitor({ instrument: 'piano', lang: 'de' }, [390, 844]);
      await keys.goto(base + '?autostart#/piano/swing-low~keys/1');
      await keys.waitForSelector('#handbtn:not([hidden])');
      const bar1 = await at(keys);
      const shows = await text(keys, '#handbtn');
      await keys.click('#handbtn');
      await plays(keys);
      await keys.waitForTimeout(400);
      check('hand, piano lesson: a piece with chords offers the chord of the bar, and the sheet fits a phone', shows.startsWith('Zeig mir ') && (await text(keys, '#handh')) === shows.replace('Zeig mir ', '').trim() && (await inView(keys)) === '', `${shows} · ${await inView(keys)}`);
      await keys.screenshot({ path: resolve(out, 'hand-piano-phone.png') });
      await keys.click('#handclose');
      check('hand, piano lesson: closed, it stands at the same chord', (await sheetGone(keys)) && (await at(keys)) === bar1, await at(keys));
      await keys.goto(base + '?autostart#/piano/ode-to-joy/1');
      await keys.waitForSelector('#h1');
      await keys.waitForTimeout(500);
      check('hand, piano lesson: a melody offers no chord', !(await keys.locator('#handbtn').isVisible()));

      // the setting; and a drawing that cannot be fetched
      const other = await visitor({}, [1440, 900]);
      await other.goto(base + '?autostart#/settings');
      await other.waitForSelector('#hands');
      const first = await other.locator('#hands').inputValue();
      await other.selectOption('#hands', 'dots');
      check('hand, settings: with the hand unless the player wants the dots alone, and the choice is kept', first === 'hand' && (await other.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!).settings.hands)) === 'dots', first);
      await other.route(/\/src\/hand\//, (r) => r.abort());
      await other.goto(base + '?autostart#/songs/amazing-grace-chords');
      await other.click('[data-hand-chord="G"]');
      await other.waitForSelector('.handsheet .note:not([hidden])', { timeout: 6000 }).catch(() => undefined);
      check('hand: if the moving picture cannot be loaded, the still one stays and says so', (await other.locator('.handsheet .hh-still svg').isVisible()) && (await text(other, '.handsheet .note')).includes('could not be loaded') && (await other.locator('.hstage').count()) === 0, await text(other, '.handsheet .note'));
      await other.keyboard.press('Escape');
      check('hand: and the sheet closes as ever', await sheetGone(other));
      check('hand: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2x', async () => {
    // 2x. where the moving pictures are found: Technique to watch (from Learn and in the toolbox), the line of a
    // lesson, the page of a song, the handbook's new pages, and the exercises: finger gym, tuner, muted strumming
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      const visitor = async (settings: Record<string, unknown>, size: [number, number]): Promise<Page> => {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
        await ctx.addInitScript((s) => {
          if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { mic: false, practiceInstrument: true, lang: 'en', lessonHowOff: { guitar: true, piano: true }, ...s } }));
        }, settings);
        const p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        return p;
      };
      const page = await visitor({}, [1280, 600]);
      const state = (p = page): Promise<string> => p.evaluate(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state ?? 'none');
      /** a picture was asked for and has begun (a short one may be over by now) */
      const shows = (p = page): Promise<boolean> => p.waitForFunction(() => ['play', 'done'].includes(document.querySelector<HTMLElement>('.hstage')?.dataset.state ?? ''), null, { timeout: 15000 }).then(() => true, () => false);
      const gone = (p = page): Promise<boolean> => p.waitForFunction(() => !document.querySelector('.handwrap'), null, { timeout: 3000 }).then(() => true, () => false);
      const names = async (p = page): Promise<string> => (await p.locator('.handsheet [data-view]').allInnerTexts()).map((t) => t.trim()).join(' | ');
      const pressed = (p = page): Promise<string | null> => p.locator('.handsheet [data-view][aria-pressed="true"]').getAttribute('data-view');
      /** the sheet is whole in the window, with its picture and its buttons, and nothing is wider than the window */
      const fits = (p = page): Promise<string> =>
        p.evaluate(() => {
          const out = ['.handsheet', '.hs-pic', '.hs-do', '#handclose'].filter((q) => {
            const b = document.querySelector(q)?.getBoundingClientRect();
            return !b || b.width < 60 || b.top < -1 || b.left < -1 || b.bottom > innerHeight + 1 || b.right > innerWidth + 1;
          });
          return [...out, ...(document.documentElement.scrollWidth > innerWidth ? ['too wide'] : [])].join(' ');
        });
      const seen = (sel: string, p = page): Promise<boolean> =>
        p.evaluate((q) => {
          const b = document.querySelector<HTMLElement>(q);
          const r = b?.getBoundingClientRect();
          return !!r && b!.offsetParent !== null && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
        }, sel);

      // Learn leads there from its first screen, and shows three of them further down
      await page.goto(base + '?autostart#/learn');
      await page.waitForSelector('.wt-to');
      check('watch, Learn: the way to the technique is on the first screen, and three pictures are on the page', (await seen('.wt-to')) && (await page.locator('.wt-band .wt-tile').count()) === 3 && (await state()) === 'none');
      await page.click('.wt-to');
      await page.waitForSelector('.watchpage .wt-tile');
      const said = await page.evaluate(() => [...document.querySelectorAll('.wt-tile')].map((t) => [t.querySelector('b')?.textContent, t.querySelector('small')?.textContent]));
      check('watch: every picture has a name and a sentence, in groups under headings', said.length > 30 && said.every(([a, b]) => !!a && !!b) && (await page.locator('.wt-group h2').count()) === 5, `${said.length} pictures`);
      const drawn = await page.waitForFunction(() => { const c = document.querySelector<HTMLCanvasElement>('canvas[data-still="lead"]'); return !!c && 'done' in c.dataset; }, null, { timeout: 15000 }).then(() => true, () => false);
      const late = await page.evaluate(() => { const c = [...document.querySelectorAll<HTMLElement>('canvas[data-still]')]; return 'done' in c[c.length - 1].dataset; });
      check('watch: the small pictures are drawn as they come into view, and nothing moves', drawn && !late && (await state()) === 'none');
      await page.screenshot({ path: resolve(out, 'watch.png') });
      await page.keyboard.press('Space');
      check('watch: Space plays the line of the player\'s own song', (await shows()) && (await fits()) === '', await fits());
      await page.keyboard.press('Escape');
      await gone();
      await page.locator('[data-watch="patterns"]').focus();
      await page.keyboard.press('ArrowRight');
      const right = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.watch);
      await page.keyboard.press('ArrowLeft');
      const left = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.watch);
      check('watch: the arrow keys go from picture to picture', right === 'palm' && left === 'patterns', `${right}, ${left}`);
      await page.keyboard.press('Enter');
      const plays = await shows();
      check('watch: one press plays it on the sheet, with a tab for each pattern, whole in the window', plays && (await page.locator('.handsheet [data-view]').count()) === 4 && (await fits()) === '', `${await names()} · ${await fits()}`);
      await page.keyboard.press('Escape');
      check('watch: closed, the focus is back on the picture', (await gone()) && (await page.evaluate(() => (document.activeElement as HTMLElement).dataset.watch)) === 'patterns');
      await page.keyboard.press('Enter');
      await shows();
      await page.click('.hh-go');
      const led = await page.waitForFunction(() => location.hash === '#/strum' && !document.querySelector('.handwrap'), null, { timeout: 4000 }).then(() => true, () => false);
      await page.goBack();
      const again = await page.waitForSelector('.watchpage', { timeout: 4000 }).then(() => true, () => false);
      check('watch: from the sheet to where it is practised, and Back returns to the pictures', led && again && !(await page.locator('.handwrap').count()), page.url().split('#')[1]);

      // in the toolbox, over any page
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('.nav');
      await page.keyboard.press('q');
      await page.click('.tbtabs a[href="#/watch"]');
      await page.waitForSelector('.toolbox .wt-tile');
      await page.locator('.toolbox [data-watch="sit"]').click();
      check('watch, toolbox: the same pictures over any page', (await shows()) && (await text(page, '#handh')) === 'Two ways to sit', await text(page, '#handh'));
      await page.keyboard.press('Escape');
      check('watch, toolbox: Escape closes the picture first, and the tools stay', (await gone()) && (await page.locator('.toolbox').count()) === 1);

      // a lesson: the line, where the player learns which finger takes what
      await page.goto(base + '?autostart#/song/riff-low-e/1');
      await page.waitForSelector('#linebtn:not([hidden])');
      const stands = async (p = page): Promise<string> => `${await text(p, '#eb')} · ${await text(p, '#h1')}`;
      const saved = (p = page): Promise<string> => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('noise-floor/v1')!).skills ?? {}));
      const [was, known] = [await stands(), await saved()];
      check('lesson, riff: "Show me this line" is in sight, and D is its key', (await seen('#linebtn')) && /Show me this line\s*D/.test(await text(page, '#linebtn')), await text(page, '#linebtn'));
      await page.keyboard.press('d');
      const riff = await shows();
      await press(page, 'n', 2, 300);
      check('lesson, riff: D shows the hand playing the line, and nothing is counted meanwhile', riff && (await text(page, '#handh')) === 'Line 1' && (await stands()) === was && (await saved()) === known, `${await text(page, '#handh')} · ${await stands()}`);
      await page.keyboard.press('Escape');
      check('lesson, riff: closed, it stands at the same note', (await gone()) && (await stands()) === was, await stands());
      await page.goto(base + '?autostart#/song/amazing-grace-chords/1');
      await page.waitForSelector('#linebtn:not([hidden])');
      await page.click('#linebtn');
      await shows();
      check('lesson, chords: the line is a tab on the sheet of the chord', (await names()) === 'How G is built | This line' && (await pressed()) === '1' && (await text(page, '#handh')) === 'Line 1', `${await names()} · ${await text(page, '#handh')}`);
      await page.click('.handsheet [data-view="0"]');
      await page.waitForFunction(() => document.querySelector('#handh')?.textContent === 'G', null, { timeout: 4000 }).catch(() => undefined);
      check('lesson, chords: and the chord stays the first one, under its own name', (await text(page, '#handh')) === 'G');
      await page.keyboard.press('Escape');
      await gone();
      await page.goto(base + '?autostart#/song/riff-low-e/2');
      await page.waitForSelector('#app[data-armed]');
      const armed = await page.locator('#linebtn').isVisible();
      await page.keyboard.press('n');
      await page.waitForFunction(() => document.querySelector<HTMLElement>('#app')!.dataset.step !== undefined, null, { timeout: 8000 }).catch(() => undefined);
      check('lesson with the click: offered while it waits, away while the click runs', armed && !(await page.locator('#linebtn').isVisible()));

      // the piano, in German and as narrow as a phone
      const keys = await visitor({ instrument: 'piano', lang: 'de' }, [390, 844]);
      await keys.goto(base + '?autostart#/piano/ode-to-joy/1');
      await keys.waitForSelector('#linebtn:not([hidden])');
      const small = await seen('#linebtn', keys);
      await keys.click('#linebtn');
      check('lesson, piano: a melody has its phrase to show, on a phone too', small && (await shows(keys)) && (await text(keys, '#handh')) === 'Phrase 1' && (await fits(keys)) === '', `${await text(keys, '#handh')} · ${await fits(keys)}`);
      await keys.click('#handclose');
      await gone(keys);
      await keys.goto(base + '?autostart#/watch');
      await keys.waitForSelector('.wt-tile');
      check('watch, piano: groups of its own, in German, no wider than a phone', (await keys.locator('.wt-group h2').allInnerTexts()).includes('Von Taste zu Taste') && (await keys.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && (await text(keys, 'h1')) === 'Technik zum Anschauen');

      // the page of a song
      await page.goto(base + '?autostart#/songs/amazing-grace-chords');
      await page.click('#sp-watch');
      check('song page: "Watch the hand" shows the first line, and the strumming hand beside it', (await shows()) && (await names()) === 'Line 1 | The strumming hand' && (await fits()) === '', `${await names()} · ${await fits()}`);
      await page.keyboard.press('Escape');
      await gone();

      // the handbook
      await page.goto(base + '?autostart#/basics/bend');
      await page.waitForSelector('.hh-row');
      check('handbook: slides, bends and vibrato have a page with a picture for each', (await text(page, '#leaf h2, #leaf h1')).includes('Slides, bends and vibrato') && (await page.locator('.hh-row [data-view]').count()) === 3, await text(page, '.hh-row'));

      // the exercises: before a run, at the tuner, with muted strings
      await page.goto(base + '?autostart#/run/fingers');
      await page.waitForSelector('#nfhand');
      await page.keyboard.press('d');
      const gym = await shows();
      await press(page, 'n', 2, 300);
      check('finger gym: D shows the patterns on the start card, and a note does not start the run behind it', gym && (await page.locator('.handsheet [data-view]').count()) === 3 && (await page.locator('#brief').count()) === 1, await names());
      await page.keyboard.press('Escape');
      await gone();
      await page.waitForTimeout(400);
      await page.keyboard.press('Space');
      check('finger gym: closed, Space starts the run', await page.waitForFunction(() => !document.querySelector('#brief'), null, { timeout: 8000 }).then(() => true, () => false));
      await page.goto(base + '?autostart#/tuner');
      await page.waitForSelector('#peghand');
      await page.keyboard.press('d');
      const peg = await shows();
      // while it plays its own notes the app does not listen; after that the string is the player's
      await page.waitForFunction(() => document.querySelector<HTMLElement>('.hstage')?.dataset.state === 'done', null, { timeout: 40000 }).catch(() => undefined);
      await page.waitForTimeout(400);
      await page.keyboard.press('n');
      check('tuner: D shows the hand at the peg, and a plucked string takes it away', peg && (await page.waitForFunction(() => !document.querySelector('.hstage') && !!document.querySelector<HTMLElement>('#strings')?.offsetParent, null, { timeout: 4000 }).then(() => true, () => false)));
      await page.goto(base + '?autostart#/strum/folk/0');
      await page.waitForSelector('#showhand');
      await page.keyboard.press('d');
      await shows();
      const both = (await page.locator('.hp-tabs button').allInnerTexts()).join(' | ');
      check('strumming, muted stage: the pattern, and how the strings are stopped', both.endsWith('| Muted strings'), both);
      check('watch: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2z', async () => {
    // 2z. playing as a team: the two parts of a song, a run through with the partner, the partner in a lesson
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      const visit = async <T>(route: string, settings: Record<string, unknown>, wait: string, fn: (page: Page) => Promise<T>): Promise<T> => {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 650 } });
        await ctx.addInitScript((s) => localStorage.setItem('noise-floor/v1', JSON.stringify(s)), { settings: { mic: false, practiceInstrument: true, lang: 'en', lessonHowOff: { guitar: true, piano: true }, ...settings } });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        await page.waitForTimeout(300);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      const txt = (p: Page, sel: string): Promise<string> => p.locator(sel).first().innerText({ timeout: 3000 }).catch(() => '');

      const parts = await visit('songs/i-saw-three-ships-chords', { instrument: 'guitar' }, '.sp-part', async (p) => {
        const on = await txt(p, '.sp-part [aria-current]');
        await p.click('.sp-part nav a:not([aria-current])');
        await p.waitForTimeout(500);
        return { on, then: await txt(p, '.sp-part [aria-current]'), lines: await p.locator('.sp-line').count(), duo: await p.locator('.sp-part > a').getAttribute('href') };
      });
      check('two parts: the song page switches between accompaniment and melody, and leads to playing together', parts.on === 'Accompaniment' && parts.then === 'Melody' && parts.lines > 1 && parts.duo === `#/duo/${encodeURIComponent('i-saw-three-ships-chords~tune')}`, JSON.stringify(parts));
      const team = await visit('duo/i-saw-three-ships-chords', { instrument: 'guitar', partnerEars: 'phones' }, '#go', async (p) => {
        await p.keyboard.press(' ');
        // plays each strum on its moment, as the partner reaches it
        const over = await p.evaluate(
          () =>
            new Promise<boolean>((done) => {
              const t0 = performance.now();
              let last = '-1';
              const look = (): void => {
                if (!document.querySelector<HTMLElement>('#end')!.hidden) return done(true);
                if (performance.now() - t0 > 40000) return done(false);
                const s = document.querySelector('[data-step]')?.getAttribute('data-step') ?? '-1';
                if (s !== last && s !== '-1') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
                last = s;
                setTimeout(look, 4);
              };
              look();
            }),
        );
        const best = await p.evaluate(() => (JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').progress ?? {})['duo:guitar:i-saw-three-ships-chords']);
        const said = await txt(p, '#fbk');
        await p.keyboard.press('s');
        await p.waitForTimeout(500);
        return { over, best, said, swapped: await p.evaluate(() => location.hash) };
      });
      check('playing together: a run through to its end, how close it was, and the parts swapped', team.over && team.best > 0 && team.best <= 50 && /of 16 came in time/.test(team.said) && decodeURIComponent(team.swapped).startsWith('#/duo/i-saw-three-ships-chords~tune'), JSON.stringify(team));
      const mate = await visit('song/clementine/2/1', { instrument: 'guitar' }, '#more', async (p) => {
        await p.keyboard.press('o');
        await p.keyboard.press(' ');
        await p.waitForTimeout(1500);
        return { on: await p.locator('#partnerbtn').getAttribute('aria-pressed'), head: await txt(p, '#h1') };
      });
      check('a lesson: O has a partner play the other part from the next take on', mate.on === 'true' && /Get ready/.test(mate.head), JSON.stringify(mate));
      check('playing as a team: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2e', async () => {
    // 2e. the encore takes turns: the swap on Today, then Freestyle and Dares as the last step of the session
    {
      const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
      const id = 'amazing-grace-chords';
      const song = SONGS.find((s) => s.id === id)!;
      const lines = songLines(song).length;
      const at = { 'session:guitar:day': today, 'session:guitar:step': 3 };
      const settings = { a4: 440, mic: false, practiceInstrument: true, lang: 'en', band: 'phones' };
      const weeks = { guitar: { id, start: today - 2 } };
      const rings = Object.fromEntries(['G', 'C', 'D', 'Em', 'Am'].map((c) => [`chord:${c}`, { level: 2, best: 10, last: Date.now() - 86400000, tops: 0, strings: 6 }]));
      /** the first half of the song in time, its second not begun */
      const half = { [`guitar:${id}`]: { n: lines, l: Array.from({ length: lines }, (_, k) => (k < Math.ceil(lines / 2) ? { learned: Date.now() - 86400000, best: 100 } : {})) } };
      /** nothing of the page lies outside a window of 1280 by 600, and nothing scrolls */
      const fits = (page: Page): Promise<string> =>
        page.evaluate(() => {
          const lost = [...document.querySelectorAll<HTMLElement>('#app button, #app a')].filter((e) => e.offsetParent && !e.closest('.night-sheet') && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().bottom > innerHeight + 1)).map((e) => e.id || e.textContent);
          const sheet = document.querySelector('.night-sheet');
          const low = !!sheet && sheet.scrollHeight > sheet.clientHeight + 1;
          return [document.documentElement.scrollHeight > innerHeight + 1 ? 'the page scrolls' : '', low ? `the sheet scrolls, ${sheet.scrollHeight} of ${sheet.clientHeight}` : '', ...lost].filter(Boolean).join(', ');
        });

      // yesterday was the night: today is Freestyle, and one press makes it the night
      {
        const { browser, page, errors } = await guitarPage({ settings, weeks, skills: rings, progress: { ['encore:' + (today - 1)]: 1 } });
        await page.goto(base + '?autostart#/');
        await page.waitForSelector('#encswap');
        check('encore: the day after the night it is Freestyle, over the band, with the other game one press away', /Encore: Freestyle[\s\S]*over the band/.test(await text(page, '.plan')) && (await text(page, '#encswap')) === "Play tonight's game instead", await text(page, '.plan'));
        await page.click('#encswap');
        await page.waitForFunction(() => /tonight's game/.test(document.querySelector('.plan li:last-child b')?.textContent ?? ''), null, { timeout: 4000 }).catch(() => undefined);
        await page.reload();
        await page.waitForSelector('#encswap');
        const swapped = await text(page, '.plan');
        check('encore: swapped, it stays swapped after a reload, and says whose chords the band is led through', swapped.includes("Encore: tonight's game") && /You lead the band through Amazing Grace/.test(swapped) && (await text(page, '#encswap')) === 'Play Freestyle instead', swapped);
        // on a phone the card stays in the window when it is swapped
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#encswap').scrollIntoViewIfNeeded();
        await page.click('#encswap');
        await page.waitForTimeout(300);
        const seen = await page.evaluate(() => {
          const r = document.querySelector('#encswap')!.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), high: innerHeight, wide: document.documentElement.scrollWidth - innerWidth };
        });
        check('encore: swapped on a phone, the card stays where it was, and nothing runs out at the side', seen.top > 0 && seen.bottom < seen.high && seen.wide <= 0, JSON.stringify(seen));
        await page.click('#editplan');
        await page.waitForSelector('.plan.editing');
        const list = await text(page, '.plan.editing');
        check('plan: the list of steps names what takes turns, not the game or the chord of today', /Freestyle or Dares, in turn/.test(list) && /A new chord, the pattern, a song that grows, a change or your ear, in turn/.test(list) && !/Encore:|Focus:/.test(list), list.replace(/\s+/g, ' '));
        check('encore swap: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // the first evening with Freestyle: it is introduced, inside the session
      {
        const { browser, page, errors } = await guitarPage({ settings, weeks, skills: rings, progress: { ...at, ['encore:' + (today - 1)]: 1 } });
        await page.goto(base + '?autostart&intros&secs=12#/session');
        const shown = await page.waitForSelector('.intro', { timeout: 8000 }).then(() => true).catch(() => false);
        check('encore, Freestyle: the first time it is introduced as a step of the session', shown && (await page.locator('.rail li').count()) === 4 && /Freestyle|Pluck/i.test((await page.locator('body').textContent()) ?? ''), (await text(page, '.intro')).replace(/\s+/g, ' ').slice(0, 120));
        check('encore, introduced: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // Freestyle as step 4: in the session's own address, and Space leads to the end of the day
      for (const lang of ['en', 'de']) {
        const { browser, page, errors } = await guitarPage({ settings: { ...settings, lang }, weeks, skills: rings, progress: { ...at, ['encore:' + (today - 1)]: 1 } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart&secs=12#/session');
        await page.waitForSelector('#brief #begin', { timeout: 8000 });
        await page.keyboard.press('2');
        await page.waitForTimeout(200);
        const said = await text(page, '#ftitle');
        check(`encore, Freestyle (${lang}): it says its step, and choosing a spot does not leave the session`, /^(Step 4 of 4|Schritt 4 von 4)$/i.test(said) && page.url().endsWith('#/session'), `${said} | ${page.url()}`);
        const ready = await fits(page);
        await page.screenshot({ path: resolve(out, `encore-free-ready-${lang}.png`) });
        await page.keyboard.press('Space');
        await page.waitForFunction(() => (document.querySelector('#arena') as HTMLElement).dataset.view === 'play', null, { timeout: 10000 });
        const play = await fits(page);
        await page.waitForSelector('#result', { timeout: 30000 });
        const end = await fits(page);
        check(`encore, Freestyle (${lang}): everything lies inside 1280 by 600`, `${ready}${play}${end}` === '', [ready, play, end].join(' | '));
        check(`encore, Freestyle (${lang}): nothing moves on by itself at its end; the way on is the first button, another go beside it`, (await page.locator('#onward').count()) === 1 && (await page.locator('#again').count()) === 1, await text(page, '#result .row'));
        await page.screenshot({ path: resolve(out, `encore-free-${lang}.png`) });
        await page.keyboard.press('Space');
        const ended = await page.waitForSelector('#endh1', { timeout: 8000 }).then(() => true).catch(() => false);
        check(`encore, Freestyle (${lang}): Space after the run ends the day`, ended && errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // Dares as step 4, on the part that sits in time
      for (const lang of ['en', 'de']) {
        const { browser, page, errors } = await guitarPage({ settings: { ...settings, lang }, weeks, skills: rings, lines: half, progress: { ...at, ['encore:' + today]: 3 } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/session');
        await page.waitForSelector('#drpick .dares-dare', { timeout: 8000 });
        check(`encore, Dares (${lang}): it says its step, and a round is the part in time`, /^(Step 4 of 4|Schritt 4 von 4)/i.test(await text(page, '#drkick')) && (await page.getAttribute('[data-choice="1"]', 'aria-pressed')) === 'true' && (await page.locator('.rail li').count()) === 4, await text(page, '#drkick'));
        const pick = await fits(page);
        await page.screenshot({ path: resolve(out, `encore-dares-pick-${lang}.png`) });
        await page.keyboard.press('Space');
        await page.waitForTimeout(1500);
        const play = await fits(page);
        await page.screenshot({ path: resolve(out, `encore-dares-play-${lang}.png`) });
        await page.keyboard.press('Space');
        await page.waitForSelector('#dragain', { timeout: 5000 });
        const end = await fits(page);
        check(`encore, Dares (${lang}): everything lies inside 1280 by 600`, `${pick}${play}${end}` === '', `${pick} | ${play} | ${end}`);
        await page.screenshot({ path: resolve(out, `encore-dares-${lang}.png`) });
        await page.keyboard.press('Space');
        const ended = await page.waitForSelector('#endh1', { timeout: 8000 }).then(() => true).catch(() => false);
        check(`encore, Dares (${lang}): Space after the run ends the day`, ended && errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // a short shelf: the warm-up borrows four bars from the book, played in the groove
      {
        const { browser, page, errors } = await guitarPage({ settings, weeks, skills: rings, progress: {} });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/session');
        await page.waitForSelector('#skip', { timeout: 8000 });
        await page.click('#skip');
        await page.waitForSelector('#gplay', { timeout: 8000 });
        check('warm-up: a song from the book is named, and nothing is measured', /nothing is measured/.test(await text(page, '#gsub')) && /Warm-up: (?!Amazing Grace)\S+/.test(await text(page, '#gkick')) && (await fits(page)) === '', `${await text(page, '#gkick')} | ${await text(page, '#gsub')} | ${await fits(page)}`);
        await page.screenshot({ path: resolve(out, 'warm-book.png') });
        check('warm-up from the book: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // five minutes on an evening with a new chord: tuned in passing, then that chord, then the song
      {
        const { browser, page, errors } = await guitarPage({ settings, weeks });
        await page.goto(base + '?autostart#/session/short');
        await page.waitForSelector('#skip', { timeout: 8000 });
        const first = await text(page, '#eb');
        await page.click('#skip');
        await page.waitForSelector('#tiles', { timeout: 8000 });
        check('short session: a chord never tried comes first, after tuning, still step 1 of 2', /Step 1 of 2/.test(first) && /Step 1 of 2/.test(await text(page, '#eb')) && /How to hold/.test(await text(page, '#tip')), `${first} | ${await text(page, '#eb')}`);
        check('short session with a chord: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // begun anew after the visit of the warm-up: the visit is made, so the song is a groove and not measured a second time
      {
        const seen = 'guitar:skip-to-my-lou';
        const { browser, page, errors } = await guitarPage({
          settings,
          weeks,
          skills: rings,
          reviews: { [seen]: { since: Date.now() - 9 * 86400000, step: 1, due: Date.now() + 9 * 86400000, at: 2, last: Date.now() - 600000, ok: true } },
          lines: { [seen]: { n: 4, l: [{}, {}, {}, {}], whole: Date.now() - 9 * 86400000 } },
          progress: { ...at, 'session:guitar:step': 1, ['warmed:' + seen]: Date.now() - 700000, ['encore:' + today]: 1 },
        });
        await page.goto(base + '?autostart#/');
        await page.waitForSelector('#anew', { timeout: 8000 });
        await page.click('#anew');
        await page.waitForSelector('#skip', { timeout: 8000 });
        await page.click('#skip');
        const groove = await page.waitForSelector('#gplay', { timeout: 8000 }).then(() => true).catch(() => false);
        check('session begun anew: the visit made this evening is not measured a second time', groove && /Step 1 of 4 · Warm-up: Skip to My Lou/.test(await text(page, '#gkick')), await text(page, '#gkick'));
        check('session begun anew: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }
      // on a phone the chord check and the introductions are read whole: nothing lies over the words or is cut off
      for (const [w, h] of [[390, 844], [844, 390]]) {
        const { browser, page, errors } = await guitarPage({ settings: { ...settings, lang: 'de', practiceInstrument: false }, weeks });
        await page.setViewportSize({ width: w, height: h });
        await page.goto(base + '?autostart&intros#/chord/G');
        await page.waitForSelector('.two.intro', { timeout: 8000 });
        const intro = await page.evaluate(() => {
          const box = document.querySelector('.two.intro')!;
          const words = document.querySelector('#pts')!.getBoundingClientRect();
          const art = document.querySelector('#art')!.getBoundingClientRect();
          box.scrollTop = box.scrollHeight;
          const last = (document.querySelector<HTMLElement>('#try')!.hidden ? document.querySelector('#pts')! : document.querySelector('#try')!).getBoundingClientRect();
          return { wide: Math.round(words.width), over: Math.round(Math.min(art.right - words.left, art.bottom - words.top)), left: Math.round(box.getBoundingClientRect().bottom - last.bottom) };
        });
        check(`introduction on a phone, ${w} by ${h}: the sentences have the width, the picture is not over them, and all of it can be reached`, intro.wide > 300 && intro.over <= 0 && intro.left >= -1, JSON.stringify(intro));
        await page.goto(base + '?autostart#/session/short');
        await page.reload();
        await page.waitForSelector('#skip', { timeout: 8000 });
        await page.click('#skip');
        await page.waitForSelector('#tiles .tile', { timeout: 8000 });
        const held = await page.evaluate(() => {
          const stage = document.querySelector('.stage')!.getBoundingClientRect();
          const tip = document.querySelector('#tip')!.getBoundingClientRect();
          const hint = document.querySelector('.stage > .auto')?.getBoundingClientRect();
          return { tiles: Math.round(stage.bottom - document.querySelector('#tiles')!.getBoundingClientRect().bottom), over: !!hint && hint.height > 0 && hint.top < tip.bottom && hint.bottom > tip.top };
        });
        await page.screenshot({ path: resolve(out, `short-chord-${w}.png`) });
        check(`chord check on a phone, ${w} by ${h}: the hint is not over the words, and the strings are inside the page`, !held.over && held.tiles >= 0, JSON.stringify(held));
        check(`chord check on a phone, ${w} by ${h}: no script errors`, errors.length === 0, errors.join(' | '));
        await browser.close();
      }
    }
  }],
  ['2r', async () => {
    // 2r. The falling notes of the piano. They are painted on a canvas; over it lie the same shapes empty, for these
    // checks: a bar (.fb) with its step, its key and its hand, a gap (.fgap), a key (.fk) and whether it is lit.
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const errors: string[] = [];
      const visit = async <T>(route: string, wait: string, fn: (page: Page) => Promise<T>, settings: Record<string, unknown> = {}, size = { width: 1280, height: 600 }): Promise<T> => {
        const ctx = await browser.newContext({ viewport: size });
        await ctx.addInitScript((s) => {
          if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify(s));
        }, { settings: { mic: false, practiceInstrument: true, instrument: 'piano', lang: 'en', ...settings } });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(base + '?autostart#/' + route);
        await page.waitForSelector(wait, { timeout: 8000 }).catch(() => undefined);
        await page.waitForTimeout(500);
        try {
          return await fn(page);
        } finally {
          await ctx.close();
        }
      };
      /** plays every step of a take the moment the lesson asks for it, up to a step (that one not) */
      const playSteps = (page: Page, until = 999): Promise<void> =>
        page.evaluate((n) => {
          let last = -1;
          const w = window as unknown as { auto?: number };
          clearInterval(w.auto);
          w.auto = window.setInterval(() => {
            const s = Number(document.querySelector<HTMLElement>('#app')!.dataset.step ?? -1);
            if (s === last) return;
            last = s;
            if (s >= 0 && s < n) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
          }, 8);
        }, until);
      const at = async (page: Page): Promise<number> => Number(await page.getAttribute('#fall', 'data-at'));
      /** the picture and the words beside it: where they stand */
      const room = (page: Page): Promise<{ top: number; height: number; line: number; bars: number; over: boolean; sideways: boolean }> =>
        page.evaluate(() => {
          const fall = document.querySelector<HTMLElement>('#fall')!;
          const f = fall.getBoundingClientRect();
          // does anything of the words lie over the picture?
          const over = [...document.querySelectorAll('.stage .eyebrow, .stage h1, .stage .sub, .stage #fbk, .stage .btn, .practice')].some((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.left < f.right - 1 && r.right > f.left + 1 && r.top < f.bottom - 1 && r.bottom > f.top + 1;
          });
          return { top: Math.round(f.top), height: Math.round(f.height), line: Number(fall.dataset.line), bars: Number(fall.dataset.bars), over, sideways: document.documentElement.scrollWidth > innerWidth + 1 };
        });

      // the first mode: the bar stands at the keys and waits; a wrong key gets a sign and an arrow to the right one
      const learn = await visit('piano/ode-to-joy/1', '#fall .fb', async (p) => {
        const start = { lit: await p.locator('#fall .fk[data-hot]').getAttribute('data-midi'), bars: await p.locator('#fall .fb').count(), at: await at(p), room: await room(p) };
        await pressUntil(p, 'w', '#fall .farrow', 1);
        const wrong = { arrow: await p.locator('#fall .farrow').count(), to: await p.locator('#fall .farrow').first().getAttribute('data-to').catch(() => null), says: await text(p, '#fbk'), at: await at(p), room: await room(p) };
        await p.waitForTimeout(700);
        await p.keyboard.press('n');
        await p.waitForFunction((a) => Number(document.querySelector<HTMLElement>('#fall')!.dataset.at) >= a + 0.995, start.at, { timeout: 4000 }).catch(() => undefined);
        const next = { at: await at(p), room: await room(p) };
        // the app plays the phrase: the picture runs along, and then stands where the player was
        await p.keyboard.press('h');
        await p.waitForTimeout(2200);
        const during = await at(p);
        // the phrase to its end, some eleven seconds, and the way back
        await p.waitForFunction((a) => Number(document.querySelector<HTMLElement>('#fall')!.dataset.at) > a + 8, next.at, { timeout: 16000 }).catch(() => undefined);
        await p.waitForFunction((a) => Number(document.querySelector<HTMLElement>('#fall')!.dataset.at) === a, next.at, { timeout: 8000 }).catch(() => undefined);
        await p.waitForTimeout(300);
        return { start, wrong, next, during, back: await at(p) };
      });
      check('falling notes: the bars of the phrase over the keyboard, the key asked for lit', learn.start.lit === '64' && learn.start.bars >= 6 && learn.start.at === 0, JSON.stringify(learn.start));
      check('falling notes: a wrong key gets an arrow to the right one and is named, and the picture stays where it is', learn.wrong.arrow > 0 && learn.wrong.to === '64' && /^That was .+\. E4 is /.test(learn.wrong.says) && learn.wrong.at === learn.start.at, `${learn.wrong.says} | at ${learn.wrong.at}`);
      check('falling notes: the right key brings the next bar down', Math.abs(learn.next.at - 1) < 0.01, `at ${learn.next.at}`);
      check('falling notes: while the app plays they run along, and then stand where the player was', learn.during !== learn.next.at && learn.back === learn.next.at, `${learn.next.at}, during ${learn.during}, after ${learn.back}`);
      const rooms = [learn.start.room, learn.wrong.room, learn.next.room];
      check('falling notes: at 1280 by 600 the keys are 290 pixels or more below the top of the picture, a bar and a half of music or more in view (it has eighths), the words beside it, and no sentence moves it', rooms.every((r) => r.line >= 290 && r.bars >= 1.5 && !r.over && !r.sideways && r.top === rooms[0].top && r.height === rooms[0].height), JSON.stringify(rooms));

      // with the click: each bar reaches the keys at its moment
      const click = await visit('piano/ode-to-joy/2', '#fall .fb', async (p) => {
        const rest = await at(p);
        const lead = await p.locator('#fall .fb[data-step="0"]').count();
        await p.keyboard.press('Space');
        await playSteps(p);
        const off = await p.evaluate(
          () =>
            new Promise<{ offs: number[]; back: number }>((done) => {
              const app = document.querySelector<HTMLElement>('#app')!;
              const fall = document.querySelector<HTMLElement>('#fall')!;
              const offs: number[] = [];
              let back = 0;
              let was = -99;
              const t0 = performance.now();
              const look = (): void => {
                const u = Number(fall.dataset.at);
                if (u < was - 0.02) back++;
                was = u;
                const s = Number(app.dataset.step ?? -1);
                // the picture on the way past the moment of a step: how far its bar is from the line, less what it has moved since
                const bar = fall.querySelector(`.fb[data-step="${s}"]`);
                const line = fall.querySelector('.fline');
                if (s >= 0 && s === Math.floor(u + 1e-6) && u - s < 0.2 && bar && line) {
                  const per = (Number(fall.dataset.line) / Number(fall.dataset.bars)) / 4;
                  offs.push(bar.getBoundingClientRect().bottom - line.getBoundingClientRect().top - (u - s) * per);
                }
                if (s >= 8 || performance.now() - t0 > 14000) done({ offs, back });
                else requestAnimationFrame(look);
              };
              look();
            }),
        );
        return { rest, lead, ...off };
      });
      const worst = Math.max(...click.offs.map(Math.abs));
      check('falling notes, with the click: before the sign the first bar stands in view above the keys', click.rest < -0.5 && click.lead === 1, `at ${click.rest}`);
      check('falling notes, with the click: a bar is at the keys at its moment, within four pixels, and nothing runs backwards', click.offs.length >= 8 && worst <= 4 && click.back === 0, `${click.offs.length} looks, at most ${worst.toFixed(1)} px off, ${click.back} times back`);

      // the whole piece: the bars run on over the end of a phrase
      const whole = await visit('piano/ode-to-joy/3', '#fall .fb', async (p) => {
        await p.keyboard.press('Space');
        await playSteps(p);
        await p.waitForFunction(() => Number(document.querySelector<HTMLElement>('#fall')!.dataset.at) > 12, null, { timeout: 20000 }).catch(() => undefined);
        return p.evaluate(
          () =>
            new Promise<{ from: number; to: number; jump: number }>((done) => {
              const fall = document.querySelector<HTMLElement>('#fall')!;
              const from = Number(fall.dataset.at);
              let was = from;
              let t = performance.now();
              const t0 = t;
              let jump = 0;
              const look = (): void => {
                const u = Number(fall.dataset.at);
                const now = performance.now();
                // more than what falls in this time at the quickest tempo there is, or anything backwards
                jump = Math.max(jump, was - u, u - was - ((now - t) / 1000) * 4 - 0.1);
                was = u;
                t = now;
                if (u > from + 6 || now - t0 > 9000) done({ from, to: u, jump });
                else requestAnimationFrame(look);
              };
              look();
            }),
        );
      });
      check('falling notes, the whole piece: the bars run on over the end of a phrase without a jump', whole.from < 16 && whole.to > 16.5 && whole.jump <= 0.05, JSON.stringify(whole));

      // a loop: the next round stands above the end and comes down as if there were none
      const loop = await visit('piano/ode-to-joy/2', '#fall .fb', async (p) => {
        await p.keyboard.press('l');
        await p.waitForTimeout(400);
        await p.keyboard.press('Space');
        await playSteps(p);
        await p.waitForFunction(() => document.querySelectorAll('#fall .fagain').length > 0, null, { timeout: 20000 }).catch(() => undefined);
        return p.evaluate(
          () =>
            new Promise<{ seen: number; jump: number; again: boolean }>((done) => {
              const fall = document.querySelector<HTMLElement>('#fall')!;
              // where the first bar of the next round is, before and after the round begins
              const y = (): number | null => (fall.querySelector('.fagain[data-step="0"]') ?? (Number(fall.dataset.at) < 0 ? fall.querySelector('.fb[data-step="0"]') : null))?.getBoundingClientRect().bottom ?? null;
              let was: number | null = null;
              let t = performance.now();
              const t0 = t;
              let jump = 0;
              let seen = 0;
              const look = (): void => {
                const now = performance.now();
                const v = y();
                const fell = Number(fall.dataset.at) < -0.5 && seen > 5;
                if (v !== null && was !== null) {
                  seen++;
                  jump = Math.max(jump, was - v, v - was - ((now - t) / 1000) * 160 - 6);
                }
                was = v;
                t = now;
                if ((fell && now - t0 > 1500) || now - t0 > 12000) done({ seen, jump, again: Number(fall.dataset.at) < 1 });
                else requestAnimationFrame(look);
              };
              look();
            }),
        );
      });
      check('falling notes, in a loop: the next round comes down after this one without a jump', loop.seen > 10 && loop.jump <= 4 && loop.again, JSON.stringify(loop));

      // S goes round the three ways the music is shown, and the one chosen is kept
      const round = await visit('piano/ode-to-joy/1', '#fall .fb', async (p) => {
        const seen: string[] = [];
        const which = (): Promise<string> =>
          p.evaluate(() => {
            const shown = (s: string): boolean => (document.querySelector(s)?.getBoundingClientRect().height ?? 0) > 20;
            return shown('#fall') ? 'falling' : (document.querySelector('#rowA')?.textContent ?? '').includes('𝄞') ? 'staff' : shown('#rowA') && shown('#hands') ? 'blocks' : 'none';
          });
        for (let i = 0; i < 4; i++) {
          seen.push(await which());
          await p.keyboard.press('s');
          await p.waitForTimeout(300);
        }
        await p.reload();
        await p.waitForTimeout(1200);
        return { seen: seen.join(' '), kept: await which() };
      });
      check('falling notes: S goes on to the blocks, the staff and round again, and what was chosen is still there after a reload', round.seen === 'falling blocks staff falling' && round.kept === 'blocks', JSON.stringify(round));

      // by ear: nothing on show gives the notes away, until T asks for them
      const ear = await visit('piano/ode-to-joy/1', '#fall .fb', async (p) => {
        await p.keyboard.press('e');
        await p.waitForTimeout(600);
        const hidden = { bars: await p.locator('#fall .fb').count(), lit: await p.locator('#fall [data-hot]').count(), next: await p.locator('#fall [data-next]').count(), hand: await p.getAttribute('#fall', 'data-hand'), h1: await text(p, '#h1') };
        await p.keyboard.press('t');
        await p.waitForTimeout(600);
        return { hidden, shown: await p.locator('#fall .fb').count() };
      });
      check('falling notes, by ear: no bar, no lit key and no name in the words, until T shows them', ear.hidden.bars === 0 && ear.hidden.lit === 0 && ear.hidden.next === 0 && !ear.hidden.hand && !/[A-G]\d/.test(ear.hidden.h1) && ear.shown >= 6, JSON.stringify(ear));

      // the way out of the bars: G leaves some out, T shows one again
      const gaps = await visit('piano/ode-to-joy/1', '#fall .fb', async (p) => {
        const all = await p.locator('#fall .fb').count();
        await p.keyboard.press('g');
        await p.waitForTimeout(400);
        const left = { bars: await p.locator('#fall .fb').count(), gaps: await p.locator('#fall .fgap').count() };
        // up to the first gap
        for (let i = 0; i < 6 && !/Which key/.test(await text(p, '#h1')); i++) {
          await p.keyboard.press('n');
          await p.waitForTimeout(500);
        }
        // the key before it keeps its tick for a moment
        await p.waitForFunction(() => !document.querySelector('#fall [data-hot]'), null, { timeout: 3000 }).catch(() => undefined);
        const asked = { h1: await text(p, '#h1'), lit: await p.locator('#fall [data-hot]').count(), room: await room(p) };
        await p.keyboard.press('t');
        await p.waitForTimeout(400);
        const shown = await p.locator('#fall .fk[data-hot]').count();
        // a second press leaves out more
        await p.keyboard.press('g');
        await p.waitForTimeout(400);
        return { all, left, asked, shown, more: await p.locator('#fall .fgap').count() };
      });
      check('falling notes: G leaves gaps, at a gap the key is asked for without being shown, and T shows it', gaps.left.gaps > 0 && gaps.left.bars + gaps.left.gaps === gaps.all && /Which key comes now/.test(gaps.asked.h1) && gaps.asked.lit === 0 && !gaps.asked.room.over && gaps.shown === 1, JSON.stringify(gaps));
      check('falling notes: G again leaves out more', gaps.more > gaps.left.gaps, `${gaps.left.gaps} gaps, then ${gaps.more}`);

      // dropped out in the middle of the whole piece: F takes it up again where the thread was lost
      const lost = await visit('piano/ode-to-joy/3', '#fall .fb', async (p) => {
        await p.keyboard.press('Space');
        await playSteps(p, 6);
        await p.waitForSelector('#fromhere', { timeout: 20000 }).catch(() => undefined);
        const said = { h1: await text(p, '#h1'), at: await at(p) };
        await p.keyboard.press('f');
        await p.waitForTimeout(700);
        return { said, again: await at(p), h1: await text(p, '#h1') };
      });
      check('falling notes: after a bar without a key the lesson offers to go on from there, and F does, counted in', /Lost the thread/.test(lost.said.h1) && lost.said.at > 8 && lost.again < 0.5, JSON.stringify(lost));

      // the finger gym falls too, in the console of the run
      const gym = await visit('run/keys/1', '#brief', async (p) => {
        await startRun(p);
        const score = async (): Promise<number> => Number((await text(p, '#score')).replace(/,/g, ''));
        const before = { bars: await p.locator('#confall .fb').count(), keys: await p.locator('#confall .fk').count(), strip: await p.locator('#con').isVisible() };
        await press(p, 'n', 6, 420);
        return { ...before, score: await score() };
      });
      check('falling notes: the finger gym shows its keys the same way, and playing them scores', gym.bars >= 2 && gym.keys >= 14 && !gym.strip && gym.score >= 30, JSON.stringify(gym));

      // the page of a piece: while it is heard its notes fall, with bars and keys in the window
      for (const [name, size] of [['a small window', { width: 1280, height: 600 }], ['an upright phone', { width: 390, height: 844 }]] as const) {
        const page = await visit('songs/ode-to-joy', '#sp-fall .fb', async (p) => {
          const u = async (): Promise<number> => Number(await p.getAttribute('#sp-fall', 'data-at'));
          const before = await u();
          await p.keyboard.press('p');
          await p.waitForTimeout(2600);
          const first = await u();
          const lit = await p.locator('#sp-fall [data-hot]').count();
          const box = await p.evaluate(() => {
            const r = document.querySelector('#sp-fall')!.getBoundingClientRect();
            const bar = document.querySelector('.tabbar')?.getBoundingClientRect();
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), floor: bar && bar.height ? Math.round(bar.top) : innerHeight };
          });
          await p.waitForTimeout(700);
          return { before, first, second: await u(), lit, box };
        }, {}, size);
        check(`falling notes: on the page of a piece they fall while it plays, bars and keys in view in ${name}`, page.before < 0 && page.second > page.first && page.first > 0 && page.lit > 0 && page.box.top >= 0 && page.box.bottom <= page.box.floor, JSON.stringify(page));
      }

      // both hands, on a phone lying down and a tablet standing: the picture keeps clear of the words, each hand named
      const rooms2: string[] = [];
      for (const [w, h, lang] of [[844, 390, 'en'], [768, 1024, 'de'], [1440, 900, 'de'], [390, 844, 'de']] as const) {
        const r = await visit('piano/mary-lamb~together/1', '#fall .fb', async (p) => ({ ...(await room(p)), hand: await p.getAttribute('#fall', 'data-hand'), left: await p.locator('#fall .fb[data-hand="left"]').count() }), { lang, practiceInstrument: false }, { width: w, height: h });
        if (r.over || r.sideways || r.line < 140 || r.bars < 1 || r.hand !== 'both' || !r.left) rooms2.push(`${w}x${h} ${lang}: ${JSON.stringify(r)}`);
      }
      check('falling notes: both hands on phones, a tablet and a large window, the words beside or above the picture and never over it', rooms2.length === 0, rooms2.join('; '));

      check('falling notes: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['2h', async () => {
    // 2h. a song grows: a visit that holds opens its next form, the form is the focus of an evening, and what is
    // reached is how the song comes back. A song made for it, two bars long, so slow that the practice instrument
    // is heard striking the same chord again (docs/testing.md).
    {
      const DAY = 86400000;
      const now = Date.now();
      const today = Math.floor((now - new Date().getTimezoneOffset() * 60000) / DAY);
      const verse = (noteDur: number) => ({ id: 'my-verse', title: 'My verse', custom: true, noteDur, beat: 2, bars: ['G', 'Em'].map((c, i) => ({ chord: c, words: ['Slowly now', 'and again'][i], notes: [0, 1, 2, 3].map(() => ({ s: 0, f: 0, strum: c, len: 2 })) })) });
      const rings = { ...Object.fromEntries(['G', 'C', 'D', 'Em', 'Am', 'A7'].map((c) => [`chord:${c}`, { level: 2, best: 10, last: now - DAY, tops: 0, strings: 6 }])), 'beat:strum-folk': { level: 3, best: 90, last: now - DAY, tops: 0 } };
      const settings = { a4: 440, mic: false, practiceInstrument: true, lang: 'en', band: 'click', strumSelect: false };
      const record = { n: 1, l: [{ learned: now - 20 * DAY, best: 100 }], whole: now - 20 * DAY };
      const review = (forms: Record<string, unknown> | undefined, o: Record<string, unknown> = {}) => ({ since: now - 20 * DAY, step: 1, due: now + 9 * DAY, at: 0, ...(forms ? { forms } : {}), ...o });
      const weeks = { guitar: { id: 'amazing-grace-chords', start: today - 2 } };
      const start = (o: { nd?: number; forms?: Record<string, unknown>; review?: Record<string, unknown>; more?: Record<string, unknown>; lang?: string }) =>
        guitarPage({ settings: { ...settings, lang: o.lang ?? 'en' }, skills: rings, songs: [verse(o.nd ?? 0.5)], lines: { 'guitar:my-verse': record }, reviews: { 'guitar:my-verse': review(o.forms, o.review) }, weeks, ...o.more });
      type Saved = { reviews: Record<string, { step: number; forms?: Record<string, { reached?: number; at?: number; skipped?: boolean; days?: number }> }>; lines: Record<string, { n: number; l: unknown[]; whole?: number }>; skills: Record<string, unknown>; progress: Record<string, number> };
      const saved = (page: Page): Promise<Saved> => page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1')!));
      const forms = async (page: Page) => (await saved(page)).reviews['guitar:my-verse'].forms ?? {};
      /** the song's own record of its line, as it was put there */
      const untouched = async (page: Page): Promise<string> => {
        const s = await saved(page);
        const l = s.lines['guitar:my-verse'];
        const keys = [...Object.keys(s.lines), ...Object.keys(s.skills), ...Object.keys(s.reviews), ...Object.keys(s.progress)].filter((k) => k.includes('~'));
        return l.n === record.n && JSON.stringify(l.l) === JSON.stringify(record.l) && !keys.length ? '' : JSON.stringify([l, keys]);
      };
      /** strikes at every step from one to another (the last one not included), as the marker reaches it */
      const strike = async (page: Page, from: number, to: number): Promise<void> => {
        for (let i = from; i < to; i++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.step ?? -1) >= n, i, { timeout: 15000, polling: 15 });
          await page.keyboard.press('n');
        }
      };
      const says = (page: Page, sel: string, re: RegExp, ms = 8000): Promise<boolean> =>
        page.waitForFunction(([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent ?? ''), [sel, re.source], { timeout: ms }).then(() => true).catch(() => false);
      const fits = (page: Page): Promise<string> =>
        page.evaluate(() => {
          const stage = document.querySelector('.stage');
          // each form in its row: a class of its state ("later") must not make something else of it
          const astray = [...document.querySelectorAll('.grow-line li, .grow-form')].some((e) => getComputedStyle(e).position !== 'static');
          return [document.documentElement.scrollWidth > innerWidth ? 'runs out at the side' : '', astray ? 'a form stands outside its row, at the side' : '', stage && stage.scrollHeight > stage.clientHeight + 1 ? `the stage scrolls, ${stage.scrollHeight} of ${stage.clientHeight}` : ''].filter(Boolean).join(', ');
        });
      const shot = (page: Page, name: string) => page.screenshot({ path: resolve(out, `grow-${name}.png`) });

      // a visit from cold that holds opens the first form, and the page of the song shows it
      {
        const { browser, page, errors } = await start({ review: { due: now - DAY } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/song/my-verse/review');
        await page.waitForSelector('#app[data-armed]', { timeout: 6000 }).catch(() => undefined);
        await page.keyboard.press('Space');
        await strike(page, 0, 8);
        await says(page, '#fbk', /Still there, from cold|slipped a little/);
        const said = await text(page, '#fbk');
        check('a song grows: a visit from cold that holds opens the pattern with upstrokes, and says so', said.includes('Still there, from cold.') && said.includes('One of the next evenings it gets upstrokes.') && !!(await forms(page)).strum && !(await forms(page)).memory, `${said} | ${JSON.stringify(await forms(page))}`);
        await shot(page, 'visit');
        await page.goto(base + '?autostart#/songs/my-verse');
        await page.waitForSelector('#sp-grow');
        const rows = await page.locator('#sp-grow .grow-form').allInnerTexts();
        check('a song grows: its page has a row for each form, the open one to practise or to leave out', rows.length === 4 && /As learned/.test(rows[0]) && /With upstrokes[\s\S]*whole song at full speed[\s\S]*Practise[\s\S]*Leave out/.test(rows[1]) && /From memory/.test(rows[2]) && /Sung/.test(rows[3]), rows.join(' | ').replace(/\s+/g, ' '));
        // left out: the next one opens at once, and it can be taken up again
        await page.click('#sp-grow [data-leave="strum"]');
        const left = await forms(page);
        await page.click('#sp-grow [data-take="strum"]');
        const back = await forms(page);
        check('a song grows: a form left out makes room for the next at once, and can be taken up again', left.strum.skipped === true && !!left.memory && !back.strum.skipped, `${JSON.stringify(left)} | ${JSON.stringify(back)}`);
        await page.locator('#sp-grow').scrollIntoViewIfNeeded();
        await shot(page, 'page');
        check('a song grows, the visit and the page: no script errors, nothing runs out', errors.length === 0 && (await fits(page)).indexOf('side') < 0, `${errors.join(' | ')} ${await fits(page)}`);
        await browser.close();
      }

      // the form as the focus of an evening: announced, the whole song in the new pattern until it holds, then onwards
      {
        const { browser, page, errors } = await start({ nd: 0.75, forms: { strum: { opened: now - 2 * DAY, at: 90 } }, more: { progress: { 'session:guitar:day': today, 'session:guitar:step': 1, ['focus:' + (today - 1)]: 1 } } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/');
        await page.waitForSelector('.plan');
        check('a song grows: the plan of the day names it', /My verse grows: with upstrokes/.test(await text(page, '.plan')), (await text(page, '.plan')).replace(/\s+/g, ' '));
        await page.goto(base + '?autostart#/session');
        const there = await page.waitForSelector('#grow', { timeout: 8000 }).then(() => true).catch(() => false);
        const ready = await fits(page);
        await shot(page, 'ready');
        check('a song grows: the focus of the session is the form, and nothing runs before the sign', there && /^Step 2 of 4 · My verse grows$/i.test(await text(page, '#grkick')) && (await text(page, '#grh1')) === 'With upstrokes' && (await text(page, '#grgo')).startsWith('Play') && !(await page.getAttribute('#app', 'data-step')), `${await text(page, '#grkick')} | ${await text(page, '#grh1')} | ${await text(page, '#grgo')}`);
        await page.waitForTimeout(1600);
        await page.keyboard.press('Space');
        await strike(page, 0, 7);
        await shot(page, 'play');
        const play = await fits(page);
        await strike(page, 7, 12);
        await says(page, '#grh1', /holds|of \d+\.|Too many/);
        const over = `${await text(page, '#grh1')} ${await text(page, '#grsub')}`;
        await shot(page, 'holds');
        const s = await forms(page);
        check('a song grows: the whole song with upstrokes held at full speed, and what comes next is said', over.startsWith('It holds.') && /That is how it comes back from now on\. Next: from memory/.test(over) && !!s.strum.reached && s.strum.days === 1, `${over} | ${JSON.stringify(s)}`);
        check('a song grows: the record of the lines it was learned in is not touched, and nothing is kept under the name of the version', (await untouched(page)) === '', await untouched(page));
        check('a song grows: before, while and after it everything lies inside 1280 by 600', `${ready}${play}${await fits(page)}` === '', `${ready} | ${play} | ${await fits(page)}`);
        await page.keyboard.press('Space');
        await page.waitForFunction(() => !document.querySelector('#grow'), null, { timeout: 8000 }).catch(() => undefined);
        check('a song grows: Space leads on to the song of the week', /Step 3 of 4/i.test((await page.locator('body').innerText()) ?? ''), errors.join(' | '));
        check('a song grows, the focus: no script errors', errors.length === 0, errors.join(' | '));
        await browser.close();
      }

      // from then on a visit is in the new pattern, and named so; its lines are not the ones the song was learned in
      {
        const { browser, page, errors } = await start({ nd: 0.75, forms: { strum: { opened: now - 5 * DAY, reached: now - 4 * DAY, at: 100 } }, review: { due: now - DAY } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/');
        await page.waitForSelector('.plan');
        check('a song that has grown: the visit is announced in its pattern', /My verse, with upstrokes, from cold/.test(await text(page, '.plan')), (await text(page, '.plan li >> nth=0')).replace(/\s+/g, ' '));
        await page.goto(base + '?autostart#/song/my-verse/review');
        await page.waitForSelector('#app[data-armed]', { timeout: 6000 }).catch(() => undefined);
        await page.keyboard.press('Space');
        await strike(page, 0, 7);
        await shot(page, 'visit-grown');
        const way = await page.locator('.slband .slpath').isVisible();
        await strike(page, 7, 12);
        await says(page, '#fbk', /Still there, from cold|slipped a little/);
        const said = await text(page, '#fbk');
        check('a song that has grown: the visit is played with upstrokes, holds, and opens the form after it', said.includes('Still there, from cold.') && said.includes('you play it from memory') && !!(await forms(page)).memory && !way, `${said} | ${JSON.stringify(await forms(page))}`);
        check('a song that has grown: its visit leaves the record of the lines alone', (await untouched(page)) === '' && errors.length === 0, `${await untouched(page)} ${errors.join(' | ')}`);
        await browser.close();
      }

      // from memory: the chart is dark while it is played
      {
        const { browser, page, errors } = await start({ forms: { strum: { opened: now - 9 * DAY, skipped: true }, memory: { opened: now - 2 * DAY, at: 2 } } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/grow/my-verse/memory');
        await page.waitForSelector('#grow');
        const asks = await text(page, '#grsub');
        await page.keyboard.press('Space');
        await strike(page, 0, 4);
        const dark = (await page.getAttribute('#grchart', 'class')) ?? '';
        const chords = await page.locator('#grl0 text').allTextContents();
        await shot(page, 'dark');
        await strike(page, 4, 8);
        await says(page, '#grh1', /holds|of \d+\.|Too many/);
        check('from memory: the last round is in the dark, without chords or strokes to read, and holding it is it', /goes dark/.test(asks) && /dark3/.test(dark) && !chords.includes('G') && !chords.includes('Em') && !!(await forms(page)).memory.reached, `${asks} | ${dark} | ${chords.join(' ')} | ${await text(page, '#grh1')}`);
        check('from memory: the lines of the song are left alone, no script errors', (await untouched(page)) === '' && errors.length === 0, `${await untouched(page)} ${errors.join(' | ')}`);
        await browser.close();
      }

      // sung: the words over the chords, and the player says whether it was sung
      {
        const { browser, page, errors } = await start({ forms: { strum: { opened: now - 9 * DAY, skipped: true }, memory: { opened: now - 9 * DAY, reached: now - 5 * DAY, at: 3 }, sung: { opened: now - 2 * DAY } } });
        await page.setViewportSize({ width: 1280, height: 600 });
        await page.goto(base + '?autostart#/grow/my-verse/sung');
        await page.waitForSelector('#go');
        await says(page, '#h1', /Sing it/);
        const ready = `${await text(page, '#sub')} ${await fits(page)}`;
        const line = await text(page, '#grsong, #lines, .sbar');
        await shot(page, 'sing');
        await page.keyboard.press('Space');
        for (let bar = 0; bar < 2; bar++) {
          await page.waitForFunction((n) => Number((document.querySelector('#app') as HTMLElement).dataset.bar ?? -1) >= n, bar, { timeout: 15000, polling: 15 });
          await page.waitForTimeout(150);
          await page.keyboard.press('n');
        }
        await says(page, '#h1', /Did you sing it|of \d+ bars/, 12000);
        const asked = await text(page, '#h1');
        await shot(page, 'sung-asks');
        await page.keyboard.press('Space');
        await says(page, '#h1', /Sung and played/, 3000);
        check('sung: the words stand over the chords, the app asks whether it was sung, and yes is the form', /from 80%/.test(ready) && /Slowly now/.test(line) && asked === 'Did you sing it?' && !!(await forms(page)).sung.reached && /It has all its forms/.test(await text(page, '#sub')), `${ready} | ${line} | ${asked} | ${await text(page, '#h1')} ${await text(page, '#sub')}`);
        check('sung: everything lies inside 1280 by 600, no script errors', (await fits(page)) === '' && !/scrolls|runs out/.test(ready) && errors.length === 0, `${ready} | ${await fits(page)} ${errors.join(' | ')}`);
        await browser.close();
      }

      // what a song can grow into depends on the song; an address that leads nowhere says why
      {
        const kept = { ...review({ memory: { opened: now - DAY } }) };
        const { browser, page, errors } = await start({ more: { reviews: { 'guitar:tom-dooley': kept, 'guitar:home-on-the-range': kept, 'guitar:my-verse': review({ strum: { opened: now - 3 * DAY, reached: now - 2 * DAY, at: 100 }, memory: { opened: now - DAY, at: 1 } }) } } });
        const names = async (id: string): Promise<string> => {
          await page.goto(base + '?autostart#/songs/' + id);
          await page.waitForSelector('#sp-grow');
          return (await page.locator('#sp-grow .grow-form b').allInnerTexts()).join(', ');
        };
        const plain = await names('tom-dooley');
        const up = await names('home-on-the-range');
        check('a song grows: one without words is never sung, one with upstrokes already gets no pattern', plain === 'As learned, With upstrokes, From memory' && up === 'As learned, From memory, Sung', `${plain} | ${up}`);
        await page.goto(base + '?autostart#/songs/skip-to-my-lou');
        await page.waitForSelector('#sp-grow');
        check('a song grows: a song that is not on the shelf says what is ahead of it there', /On your shelf it goes on: with upstrokes, from memory, sung\./.test(await text(page, '#sp-grow')), await text(page, '#sp-grow'));
        await page.goto(base + '?autostart#/grow/skip-to-my-lou/strum');
        await says(page, 'h1', /shelf/);
        check('a song grows: a form of a song that is not on the shelf says when it opens, and leads to the song', /opens once the song is on your shelf/.test(await text(page, 'h1')) && (await page.getAttribute('#go', 'href')) === '#/songs/skip-to-my-lou', await text(page, 'h1'));
        // the shelf on Today and the repertoire show the forms
        await page.goto(base + '?autostart#/');
        await page.waitForSelector('.wsong-spine');
        const spine = page.locator('.wsong-spine[aria-label^="My verse"]');
        check('the shelf on Today: a song shows its forms by marks, and says them', (await spine.getAttribute('aria-label')) === 'My verse: as learned, with upstrokes. Growing: from memory.' && (await spine.locator('.wsong-marks s').count()) === 3 && (await spine.locator('.wsong-marks s.on').count()) === 1, String(await spine.getAttribute('aria-label').catch(() => 'no spine')));
        await spine.scrollIntoViewIfNeeded().catch(() => undefined);
        await shot(page, 'shelf');
        await page.goto(base + '?autostart#/repertoire');
        await page.waitForSelector('h1');
        await shot(page, 'repertoire');
        check('the repertoire: a song says what it has grown into and what comes', /As learned, with upstrokes\. Growing: from memory\./.test(await text(page, '#app')) && errors.length === 0, `${(await text(page, '#app .rep')).replace(/\s+/g, ' ').slice(0, 300)} ${errors.join(' | ')}`);
        await browser.close();
      }

      // five minutes: every second evening the form takes the warm-up's place
      for (const last of [2, 3]) {
        const { browser, page, errors } = await start({ forms: { strum: { opened: now - 3 * DAY } }, more: { sessions: [now - DAY], progress: { ['focus:' + (today - 1)]: last } } });
        await page.goto(base + '?autostart#/session/short');
        await page.waitForSelector('#skip', { timeout: 8000 });
        await page.click('#skip');
        const grows = await page.waitForSelector('#grow', { timeout: 4000 }).then(() => true).catch(() => false);
        check(`five minutes, a form is open and the evening before ${last === 3 ? 'had' : 'did not have'} one: ${last === 3 ? 'the warm-up' : 'the form'} comes first, after tuning`, grows === (last !== 3) && errors.length === 0 && (last === 3 || /^Step 1 of 2/i.test(await text(page, '#grkick'))), `${await text(page, '#grkick')} ${errors.join(' | ')}`);
        await browser.close();
      }

      // German, and a phone held upright: what is said fits
      {
        const { browser, page, errors } = await start({ nd: 0.75, lang: 'de', forms: { strum: { opened: now - DAY }, memory: { opened: now - DAY, at: 1 }, sung: { opened: now - DAY } } });
        const bad: string[] = [];
        for (const [w, h] of [[1280, 600], [390, 844], [844, 390]]) {
          await page.setViewportSize({ width: w, height: h });
          for (const [name, route] of [['strum', 'grow/my-verse/strum'], ['memory', 'grow/my-verse/memory'], ['sung', 'grow/my-verse/sung'], ['page', 'songs/my-verse'], ['today', '']]) {
            await page.goto(base + '?autostart#/' + route);
            await page.waitForTimeout(700);
            if (name === 'page') await page.locator('#sp-grow').scrollIntoViewIfNeeded();
            const f = await fits(page);
            if (name === 'page' || name === 'today' ? f.includes('side') : f) bad.push(`${name} ${w}: ${f}`);
            await shot(page, `de-${name}-${w}`);
          }
        }
        check('a song grows: in German, at 1280 by 600 and on a phone, nothing runs out or scrolls', bad.length === 0 && errors.length === 0, `${bad.join(' | ')} ${errors.join(' | ')}`);
        await browser.close();
      }
    }
  }],
  ['2f', async () => {
    // 2f. Freestyle: a solo over the band, played on the practice instrument's keys, which go into the same
    // listener as a guitar. Three notes are enough for a line: even off the beat they cannot shake it apart.
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(() => {
        if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { mic: false, practiceInstrument: true, lang: 'en', band: 'phones' } }));
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const arena = (): Promise<Record<string, string>> => page.evaluate(() => ({ ...(document.querySelector('#arena') as HTMLElement | null)?.dataset }) as Record<string, string>);

      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('#freecard', { timeout: 8000 }).catch(() => undefined);
      check('freestyle: the Games page of the guitar offers it', (await page.locator('#freecard').count()) === 1);

      await page.goto(base + '?autostart&intros#/free/night/12');
      await page.waitForSelector('.intro, .leaf, #brief', { timeout: 8000 }).catch(() => undefined);
      const introText = (await page.locator('body').textContent()) ?? '';
      check('freestyle: the first time, it is introduced before it is played', /Freestyle: a solo of your own|Plucking/i.test(introText), introText.replace(/\s+/g, ' ').slice(0, 160));

      await page.goto(base + '?autostart#/free/night/12');
      await page.waitForSelector('#brief', { timeout: 8000 });
      check('freestyle: before a run, the rules, the box and the spots', (await text(page, '#brief')).includes('Land it, or lose it') && (await page.locator('#brief [data-spot]').count()) === 2);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => (document.querySelector('#arena') as HTMLElement).dataset.view === 'play', null, { timeout: 10000 });
      // the low E, the open D (a string skipped), the E on the D string (Shift: fretted): a line that ends on E
      const beat = 60000 / 84;
      for (const k of ['a', 'd', 'Shift+D']) {
        await page.keyboard.press(k);
        await page.waitForTimeout(beat);
      }
      await page.waitForFunction(() => Number((document.querySelector('#arena') as HTMLElement).dataset.lines) >= 1, null, { timeout: 6000 }).catch(() => undefined);
      const landed = await arena();
      check('freestyle: three notes ending on E are a line, and two beats of rest land it', Number(landed.lines) >= 1 && Number(landed.score) >= 70, JSON.stringify(landed));
      await page.waitForFunction(() => (document.querySelector('#arena') as HTMLElement).dataset.view === 'end', null, { timeout: 20000 }).catch(() => undefined);
      const end = await arena();
      const best = await page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').best?.['free:night'] ?? 0);
      check('freestyle: the run ends after its time, with the score kept as the best', end.view === 'end' && (await page.locator('#result').count()) === 1 && best === Number(end.score), `${JSON.stringify(end)} best ${best}`);
      await page.keyboard.press('k');
      await page.waitForTimeout(300);
      const licks = await page.evaluate(() => JSON.parse(localStorage.getItem('noise-floor/v1') ?? '{}').licks ?? []);
      check('freestyle: the best line can be kept as a lick, as tab', licks.length === 1 && licks[0].notes.length >= 3 && licks[0].tricks.includes('skip'), JSON.stringify(licks).slice(0, 200));
      await page.keyboard.press('Space');
      await page.waitForFunction(() => ['count', 'play'].includes((document.querySelector('#arena') as HTMLElement).dataset.view ?? ''), null, { timeout: 4000 }).catch(() => undefined);
      check('freestyle: Space after a run starts the next one', ['count', 'play'].includes((await arena()).view));
      check('freestyle: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
  ['3', async () => {
    // 3. the voice, sung by the practice instrument, and the whole app in German
    {
      const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--lang=en-US'] });
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(() => {
        if (!localStorage.getItem('noise-floor/v1')) localStorage.setItem('noise-floor/v1', JSON.stringify({ settings: { mic: false, practiceInstrument: true, instrument: 'voice', lang: 'en' } }));
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const h1 = (): Promise<string> => text(page, '#h1');
      /** the text as written, before the style sets it in capitals (and inside pictures too) */
      const raw = async (sel: string): Promise<string> => ((await page.locator(sel).first().textContent({ timeout: 4000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ');

      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.plan');
      check('voice: the first session finds the range, then tones sung back, a game of sung patterns and a song', (await page.locator('.plan li').count()) === 5 && (await text(page, '.plan')).includes('Find your range') && (await text(page, '.plan')).includes('Match the tone') && (await text(page, '.plan')).includes('Intervals by ear') && (await text(page, '.plan')).includes('Voice gym') && !!(await page.locator('.instmenu [data-inst="voice"]').textContent())?.includes('Voice'), (await text(page, '.plan')).replace(/\s+/g, ' '));
      await page.screenshot({ path: resolve(out, 'voice-home.png') });

      // step 1: the range, a low note held and a high one
      await page.keyboard.press('Space');
      await page.waitForSelector('#lane');
      check('voice: the session starts with the range, asking for a low note', (await text(page, '#eb')).includes('Step 1 of 5') && (await h1()).includes('low'), await h1());
      await pressUntilText(page, 'n', '#h1', 'high');
      await pressUntilText(page, 'n', '#h1', 'From');
      check('voice: a low and a high note sung are kept as the range, and songs follow it', /^From A2 to F♯4\.$/.test(await h1()) && (await text(page, '#fbk')).includes('Saved'), `${await h1()} | ${await text(page, '#fbk')}`);
      check('voice: when the range is measured, the step has one way on', (await page.locator('#fwd').isHidden()) && (await page.locator('#nextstep').count()) === 1, '');
      await page.screenshot({ path: resolve(out, 'voice-range.png') });
      await page.click('#nextstep');

      // step 2: five tones sung back
      await page.waitForSelector('#tiles');
      for (let r = 0; r < 5; r++) {
        await page.waitForFunction(() => /Now you/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
        if (r === 0) await page.screenshot({ path: resolve(out, 'voice-match.png') });
        await pressUntilText(page, 'n', '#fbk', r < 4 ? 'right on it' : 'level');
      }
      await page.waitForFunction(() => /of 5 notes found/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
      check('voice: five tones sung back are measured in cents, and give a level', (await h1()) === '5 of 5 notes found.' && /On average \d+ cents? off/.test(await text(page, '#sub')) && (await text(page, '#fbk')).includes('Tones sung back: level'), `${await h1()} | ${await text(page, '#sub')} | ${await text(page, '#fbk')}`);
      await page.click('#nextstep');

      // step 3: intervals by ear, each named with a song that begins with it
      await page.waitForFunction(() => /Now sing/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('voice: then intervals: a note is sung by the app, the distance named with a song that begins with it', /Now sing (a|an) /.test(await h1()) && /As at the start of /.test(await text(page, '#sub')) && (await page.locator('#tiles .tile').count()) === 4, `${await h1()} | ${await text(page, '#sub')}`);
      await pressUntilText(page, 'n', '#fbk', 'right on it');
      check('voice: an interval sung on pitch is taken, at the first try', (await text(page, '#tiles')).includes('first try'), await text(page, '#tiles'));
      await page.click('#nextstep');

      // step 4: the voice gym, sung patterns at the lighthouse
      await startRun(page);
      await page.waitForSelector('#con');
      check('voice: the voice gym shows the tune to sing, its notes named in the scale', /SING/.test(await raw('#con')) && /(do|re|mi)/.test(await raw('#con')) && /Sing [A-G]/.test(await raw('#con')), (await raw('#con')).slice(0, 120));
      const sungScore = async (): Promise<number> => Number((await text(page, '#score')).replace(/\D/g, '')) || 0;
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(650);
      }
      check('voice: sung notes held on pitch are hits that score', (await sungScore()) > 0, `score ${await text(page, '#score')}`);
      await page.screenshot({ path: resolve(out, 'voice-gym.png') });
      await page.click('#skipstep');

      // step 5: the song, the app waiting for each note, its words under the notes
      await page.waitForSelector('#lane');
      check('voice: the song is moved into the measured range and waits for each note, with its syllable', /Ode to Joy/.test(await text(page, '#eb')) && (await h1()) === 'Sing E3: “Freu-”.', `${await text(page, '#eb')} | ${await h1()}`);
      for (let i = 0; i < 8 && !(await h1()).includes('Phrase done'); i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(1000);
      }
      check('voice: a phrase sung note by note is done, its speed measured, with no slip for staying on a note a moment', (await h1()).includes('Phrase done') && /% of full speed, no slips/.test(await text(page, '#fbk')), `${await h1()} | ${await text(page, '#fbk')}`);
      await page.screenshot({ path: resolve(out, 'voice-song.png') });
      // in a session the song is sung phrase by phrase until each sits: one phrase is not the end of it
      const onward = await text(page, '#fbk');
      await page.waitForFunction(() => /^Sing /.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 6000 }).catch(() => undefined);
      check('voice: in a session a phrase that sits leads to the next one that does not, one not yet flowing comes again; the step goes on', /Phrase 1 sits\. Now phrase 2|a little more flowing/.test(onward) && !/for today/.test(onward) && (await page.locator('#lane').count()) === 1 && /Phrase [12] of/.test(await text(page, '#eb')), `${onward} | ${await text(page, '#eb')}`);

      // the same song with the click: each note judged by where the voice lay in it
      await page.goto(base + '?autostart#/sing/ode-to-joy~voice/2');
      await page.waitForSelector('#lane');
      await page.waitForTimeout(800);
      const until = Date.now() + 16000;
      while (Date.now() < until && !(await text(page, '#fbk')).includes('notes on pitch')) {
        if (/^[A-G]/.test(await h1())) {
          await page.keyboard.press('n');
          await page.waitForTimeout(450);
        } else await page.waitForTimeout(100);
      }
      check('voice: a phrase sung with the click is judged note by note', /\d+ of \d+ notes on pitch at \d+%/.test(await text(page, '#fbk')), await text(page, '#fbk'));

      // a tone held for five seconds
      await page.goto(base + '?autostart#/hold');
      await page.waitForFunction(() => /hold it for 5 seconds/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('n');
        await page.waitForTimeout(1500);
      }
      await page.waitForFunction(() => /Steady within|Too short/.test(document.querySelector('#h1')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
      check('voice: a held tone is measured by how steady it was, in cents', /Steady within \d+ cents\./.test(await h1()), `${await h1()} | ${await text(page, '#sub')}`);

      // the songs, the games, the handbook, the path of the voice
      await page.goto(base + '?autostart#/songs');
      await page.waitForSelector('#list li');
      check('voice: the songs to sing, easiest first, each saying where it lies in this voice', (await raw('.kick')).startsWith('Voice ·') && /In your voice: [A-G]/.test(await raw('#list')) && (await page.locator('#list a[href^="#/sing/"]').count()) >= 5, (await text(page, '.kick')));
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.cards');
      check('voice: the games of the voice: the voice gym, a song run and Stepping stones', (await page.locator('.cards .card').count()) === 3 && (await text(page, '.cards')).includes('Voice gym') && (await text(page, '.cards')).includes('Stepping stones'), (await text(page, '.cards')).replace(/\s+/g, ' ').slice(0, 120));
      await page.goto(base + '?autostart#/basics');
      await page.waitForSelector('#toc');
      check('voice: the voice has a handbook of its own', (await page.locator('#toc .chap').count()) === 5 && (await raw('#toc')).includes('Standing and breathing') && (await raw('#toc')).includes('A second voice') &&(await raw('.bookhead .kick')).includes('voice'), (await raw('#toc')).slice(0, 160));
      await page.goto(base + '?autostart#/learn');
      await page.waitForSelector('#stage h2');
      check('voice: the path of the voice goes from finding it over sung patterns to songs', (await page.locator('.stop').count()) === 6 && (await raw('.stops')).includes('Your voice, found and in tune') && (await raw('.stops')).includes('Steps and leaps, sung') && /scale/i.test(await skillStages(page)), `${await page.locator('.stop').count()} stones · ${await raw('.stops')} · ${await skillStages(page)}`);
      await page.goto(base + '?autostart#/stride');
      await page.waitForSelector('#brief');
      check('voice: Stepping stones with the voice: a sung “ta” on a note that changes every bar', (await text(page, '#brief')).includes('sung “ta”') && (await text(page, '#brief')).includes('The note changes at every bar line'), (await text(page, '#brief .how')).replace(/\s+/g, ' ').slice(0, 140));

      // the whole app in German: the language is chosen in the settings, and kept
      await page.goto(base + '?autostart#/settings');
      await page.waitForSelector('#lang');
      await page.selectOption('#lang', 'de');
      await page.waitForFunction(() => document.documentElement.lang === 'de', null, { timeout: 4000 }).catch(() => undefined);
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('.plan');
      check('german: the language chosen in the settings turns the app German', (await page.locator('.nav .places a').allTextContents()).map((t) => t.replace(/\d/g, '').trim()).join(' ') === 'Heute Lernen Songs Spiele Fortschritt' && (await page.locator('.nav .gear').getAttribute('title')) === 'Einstellungen' && (await raw('[data-inst="voice"]')) === 'Stimme' && (await raw('.herosheet .kick')).startsWith('Heute') && /(Heutige Session|Weiter mit Schritt)/.test(await raw('#go')), `${await raw('.nav nav')} · ${await raw('[data-inst="voice"]')} · ${await raw('#go')}`);
      await page.reload();
      await page.waitForSelector('.plan');
      check('german: the language is kept', /^heute/i.test(await text(page, '.herosheet .kick')), await text(page, '.herosheet .kick'));
      await page.screenshot({ path: resolve(out, 'german-home.png') });
      await pickInstrument(page, 'guitar');
      await page.waitForFunction(() => document.querySelector('[data-inst="guitar"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 4000 }).catch(() => undefined);
      await page.waitForSelector('.wsong-choose h1', { timeout: 6000 }).catch(() => undefined);
      check('german: the guitar asks for the song of the week in German', (await text(page, '.wsong-choose h1')) === 'Welcher Song als Nächstes?' && (await text(page, '[data-week] >> nth=0')).includes('Diesen') && /am leichtesten|liegt dir/i.test(await text(page, '.wsong-pick .kick >> nth=0')), (await text(page, '.wsong-choose h1')).slice(0, 160));
      await page.goto(base + '?autostart#/song/scarborough-fair');
      await page.waitForSelector('#h1');
      check('german: a lesson speaks German', /^(Greif|Halte|Zupf|Schlag)/.test(await h1()) && (await text(page, '.ladder')).includes('Lernen'), await h1());
      await page.goto(base + '?autostart#/nf');
      await page.waitForSelector('.cards');
      check('german: the games speak German', (await text(page, 'h1')) === 'Wähl ein Spiel.' && (await text(page, '.cards')).includes('Trittsteine'), await text(page, 'h1'));
      await page.goto(base + '?autostart#/settings');
      await page.waitForSelector('#lang');
      check('german: the settings speak German, and offer the language', (await text(page, 'h1')).length > 0 && (await page.locator('#lang option').count()) === 2 && (await page.locator('#lang').inputValue()) === 'de' && (await text(page, '.page')).includes('Mikrofon'), await text(page, 'h1'));
      await page.selectOption('#lang', 'en');
      await page.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 4000 }).catch(() => undefined);
      await page.goto(base + '?autostart#/');
      await page.waitForSelector('[data-week]');
      check('german: and back to English', (await text(page, '.wsong-choose h1')).includes('Which song'), await text(page, '.wsong-choose h1'));
      check('voice and german: no script errors', errors.length === 0, errors.join(' | '));
      await browser.close();
    }
  }],
];

// Side by side: three sections at a time for every eight cores of the processor (six on sixteen; E2E_JOBS sets it,
// 1 runs them one after the other). The sections mostly wait for sound played in real time, so six share sixteen
// cores well: measured three times, 176 to 179 s for all of them, against 262 s four at a time. The longest start
// first and the short ones fill in beside them at the end. Each check says which section it belongs to; a section
// that throws counts as failed. E2E_ONLY=2b,2c runs only those sections.
const only = process.env.E2E_ONLY?.split(',').map((x) => x.trim());
const chosen = sections.filter(([name]) => !only || only.includes(name));
// a name in E2E_ONLY that no section has (a typo) is a failure, not a run that quietly checks less
for (const name of only?.filter((n) => !sections.some(([s]) => s === n)) ?? []) check(`E2E_ONLY names a section there is: "${name}"`, false, `the sections are ${sections.map(([s]) => s).join(', ')}`);
// E2E_PART=1/2 and 2/2: the sections shared out over so many runs, each on a machine of its own (ci.yml)
const [part, parts] = (process.env.E2E_PART ?? '1/1').split('/').map(Number);
const shared = Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts;
if (!shared) check(`E2E_PART is a part of a whole, like 1/2: "${process.env.E2E_PART}"`, false);
const width = Math.max(1, Math.min(chosen.length, Number(process.env.E2E_JOBS) || Math.floor((cpus().length * 3) / 8)));
// the longest first, so that the short ones fill in beside them at the end (measured: seconds each, alone)
const LONG = ['2d', '2a', '2q', '2t', '2n', '2k', '2r', '2g', '2p', '3', '2', '2w'];
try {
  const queue = [...LONG.map((n) => chosen.find(([name]) => name === n)).filter((x): x is (typeof chosen)[number] => !!x), ...chosen.filter(([name]) => !LONG.includes(name))].filter((_, i) => shared && i % parts === part - 1);
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const [name, run] = job;
        await section.run({ name, repeated: 0 }, async () => {
          try {
            await run();
          } catch (e) {
            check(`section ${name} ran to its end`, false, String(e).slice(0, 300));
          }
        });
      }
    }),
  );
} finally {
  await server.close();
}

const failed = results.filter((r) => !r[1]).length;
console.log(`\n${results.length - failed} of ${results.length} browser checks passed in ${Math.round((Date.now() - began) / 1000)} s, ${width} sections at a time${skipped.length ? `; ${skipped.length} skipped (SKIP above)` : ''}`);
// a run in which nothing was checked has shown nothing: it fails
if (!results.length) console.log('No browser check ran.');
process.exit(failed || !results.length ? 1 : 0);
