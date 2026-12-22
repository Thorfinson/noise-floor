/** What every lesson-like screen shares: the page around it, the session's step button, news of levels. */
import { L } from '../core/i18n';
import { store } from '../core/store';
import { skillLabel } from '../music/labels';
import { guitarSetup } from '../music/tuning';
import { $, icon, micMeter, toolsButton, type SessionCtx } from '../ui/dom';
import { practiceBar } from '../ui/practice';

/**
 * Every screen that is played at, in the same four bands: the top bar (the way out, where you are, what the
 * app hears), the cue and the music on the stage, and the dock of buttons (do, move, how; the switch of mode
 * or level always at its right end). What the app does by itself is said under the music, not in a corner of
 * the dock where the eyes never go while playing. A band (the way through a song) may lie between the top bar
 * and the stage, outside what the stage centres.
 */
export const frame = (where: string, stage: string, bar: string, ctx?: SessionCtx, up: [string, string] = ['#/', L('Home', 'Start')], band = ''): string => {
  const hint = bar.match(/<p class="auto"[^>]*>[\s\S]*?<\/p>/)?.[0] ?? '';
  const dock = hint ? bar.replace(hint, '') : bar;
  return `<header class="top"><div><a class="btn quiet" href="${ctx ? '#/' : up[0]}">${icon(ctx ? 'x' : 'left')}${ctx ? L('End session', 'Session beenden') : up[1]}</a></div>${ctx ? `<div class="c">${ctx.rail}</div><span id="where" hidden></span>` : `<div class="c" id="where">${where}${store.settings.instrument === 'guitar' && guitarSetup() ? ` · ${guitarSetup()}` : ''}</div>`}<div class="r">${micMeter()}${toolsButton()}</div></header><p class="sideways">${L('Turn the phone on its side: a line of music needs the width.', 'Dreh das Telefon quer: Eine Zeile Musik braucht die Breite.')}</p>
  ${band}<div class="stage">${stage}${hint}</div>${practiceBar()}<footer class="bar">${dock}</footer>`;
};

/**
 * The button that plays and pauses a lesson: a take runs, it is over, or the next one waits for the player. Then
 * the button stands out, and on a phone it comes into the row's view: there is no Space there. `de`: its German name,
 * a song is played on the instruments and only started for the voice.
 */
export function playButton(root: HTMLElement, is: 'runs' | 'idle' | 'waits', de = 'Spielen'): void {
  const b = $('#pause', root);
  b.classList.toggle('primary', is === 'waits');
  $('span', b).textContent = is === 'runs' ? L('Pause', 'Pause') : L('Play', de);
  if (is === 'waits') b.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/** What the way on is called in a session: "Finish" when the end of the day comes next, otherwise "Next step". */
export const onLabel = (ctx: SessionCtx): string => (ctx.after === L('the summary', 'die Zusammenfassung') ? L('Finish', 'Abschließen') : L('Next step', 'Nächster Schritt'));

export const nextStep = (ctx?: SessionCtx): string => (ctx ? `<button class="btn" id="nextstep">${onLabel(ctx)}${icon('right')}</button>` : '');

/** " Am bar and C bar: level 2." for the levels that went up. */
export function levelNews(changes: { key: string; before: number; after: number }[]): string {
  const levels = new Map<number, Set<string>>();
  for (const c of changes) {
    if (c.after <= c.before) continue;
    // inside a lesson the name of the song goes without saying
    const name = skillLabel(c.key).split(', ').pop()!;
    levels.set(c.after, (levels.get(c.after) ?? new Set()).add(name));
  }
  return [...levels].map(([level, names]) => L(` ${[...names].join(' and ')}: level ${level}.`, ` ${[...names].join(' und ')}: Stufe ${level}.`)).join('');
}
