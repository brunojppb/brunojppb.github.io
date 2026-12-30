import {
  DEFAULT_JOBS,
  DEFAULT_SETTING,
  dropChance,
  FETCHES,
  FIRST_ROLLS,
  MAX_JOBS,
  settingText,
  simulate,
  statusAt,
  totals,
  TUNED_SETTING,
  type Setting,
} from './max-startups-sim';
import { button, shell, slider } from './shell';

/** The chart ends where every connection of every job waits. */
const MAX_WAITING = MAX_JOBS * FETCHES;

/** The drop chance over the length of the queue, as a path in a box of 100 by 100. */
function curve(setting: Setting): string {
  const x = (waiting: number) => (waiting / MAX_WAITING) * 100;
  const y = (waiting: number) => 100 - dropChance(setting, waiting);
  return `M0 100H${x(setting.start)}V${y(setting.start)}L100 ${y(MAX_WAITING)}`;
}

/** The first frame shows a finished burst, so the figure explains itself before a press. */
export function maxStartups(): string {
  const burst = simulate(DEFAULT_SETTING, DEFAULT_JOBS, FIRST_ROLLS);
  const { waiting, dropped, failedJobs } = totals(burst, burst.connections.length);
  const chance = dropChance(DEFAULT_SETTING, waiting);
  const curves = [DEFAULT_SETTING, TUNED_SETTING]
    .map((s) => `<path data-setting="${settingText(s)}" data-on="${s === DEFAULT_SETTING}" d="${curve(s)}"/>`)
    .join('');
  const rows = Array.from({ length: MAX_JOBS }, (_, job) => {
    const mine = burst.connections.filter((c) => c.job === job);
    const cells = Array.from({ length: FETCHES }, (_, i) => `<i data-cell="${mine[i] ? (mine[i].dropped ? 'fail' : 'ok') : ''}"></i>`);
    const result = mine.some((c) => c.dropped) ? 'FAILED' : 'OK';
    return `<div class="explain-lane" data-job="${job}" data-on="${mine.length > 0}"><span>job ${job + 1}</span><span class="explain-cells">${cells.join('')}</span><span data-part="result">${result}</span></div>`;
  }).join('');
  return shell({
    title: 'PARALLEL BUILDS',
    clock: settingText(DEFAULT_SETTING),
    label: 'The chance that a connection is dropped, and the connections of each job',
    stage: `<div class="explain-startups"><div><div class="explain-stats"><span>WAITING <span data-part="waiting">${waiting}</span></span><span>DROP CHANCE <span data-part="chance">${chance}</span>%</span></div>
<div aria-hidden="true" class="explain-curve"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${curves}</svg><span class="explain-marker" data-part="marker" style="transform:translate(calc(${(waiting / MAX_WAITING) * 100}cqw - 50%), calc(${100 - chance}cqh - 50%))"></span></div>
<div aria-hidden="true" class="explain-stats"><span>0</span><span>${MAX_WAITING} WAITING</span></div></div>
<div aria-hidden="true" class="explain-jobs" style="--columns:${FETCHES}">${rows}</div></div>
<div aria-hidden="true" class="explain-legend"><span><i data-cell="ok"></i>ACCEPTED</span><span><i data-cell="fail"></i>DROPPED</span></div>
<div class="explain-stats"><span>DROPPED <span data-part="dropped">${dropped}</span></span><span>FAILED JOBS <span data-part="failed">${failedJobs}</span></span></div>`,
    status: statusAt(burst, burst.connections.length),
    controls:
      slider({
        action: 'jobs',
        label: 'PARALLEL JOBS',
        part: 'jobs',
        min: 1,
        max: MAX_JOBS,
        value: DEFAULT_JOBS,
        text: String(DEFAULT_JOBS),
        spoken: `${DEFAULT_JOBS} jobs`,
      }) +
      button('start', 'START THE BUILDS', 'main') +
      button('setting', `TRY ${settingText(TUNED_SETTING)}`) +
      button('play', 'PLAY') +
      button('step', '+1'),
    caption: `Each job opens ${FETCHES} connections, and one lost connection fails the job. Start the builds again: the server drops different ones each time. Then try the values from the fix. How many parallel jobs can they take? In this simulation, all connections arrive before the first login ends.`,
  });
}
