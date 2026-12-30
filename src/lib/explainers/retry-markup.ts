import {
  COLUMN_MS,
  COLUMNS,
  DEFAULT_QUIET_MS,
  LANE_PX,
  MAX_RETRIES,
  simulate,
  statusAt,
  totals,
  waitMs,
  type Strategy,
} from './retry-sim';
import { button, shell, slider } from './shell';
import { legend, timeline } from './timeline-markup';

const SECONDS = (COLUMNS * COLUMN_MS) / 1000;

const LEGEND: [string, string][] = [
  ['fail', 'FAILED'],
  ['wait', 'WAITING'],
  ['ok', 'ANSWERED'],
  ['hit', 'API DOWN'],
  ['up', 'API UP'],
];

const WAITS = Array.from({ length: MAX_RETRIES }, (_, i) => waitMs(i + 1));

const TEXT: Record<Strategy, { title: string; caption: string }> = {
  immediate: {
    title: 'RETRY AT ONCE',
    caption: `Four apps call one API, and the API goes down. They retry at once and never stop. In this simulation, the API comes back only after ${DEFAULT_QUIET_MS}ms without a call.`,
  },
  backoff: {
    title: 'RETRIES AND BACKOFF',
    caption: `The same outage, but each app waits ${WAITS.slice(0, -1).join(', ')}, then ${WAITS.at(-1)}ms, and then gives up. Turn backoff off to compare. Then make the API need more quiet time. When are ${MAX_RETRIES} retries not enough?`,
  },
};

/** The first frame shows the whole outage, so the figure explains itself before a press. */
export function retryTimeline(strategy: Strategy): string {
  const outage = simulate(strategy);
  const { calls, failed, answered } = totals(outage, COLUMNS);
  const lanes = [
    ...outage.apps.map((app, i) => ({ name: `app ${i + 1}`, cells: app.cells })),
    { name: 'API', cells: outage.api },
  ];
  const quiet = slider({
    action: 'quiet',
    label: 'QUIET NEEDED',
    part: 'quiet',
    min: 100,
    max: 2000,
    step: 100,
    value: DEFAULT_QUIET_MS,
    text: `${DEFAULT_QUIET_MS}ms`,
    spoken: `${DEFAULT_QUIET_MS} milliseconds`,
  });
  return shell({
    ...TEXT[strategy],
    clock: `${SECONDS}.0s`,
    label: 'Timeline of four apps and one API',
    stage: `${timeline({ lanes, laneHeight: LANE_PX, seconds: SECONDS, every: 1 })}
${legend(LEGEND)}
<div class="explain-stats"><span>CALLS <span data-part="calls">${calls}</span></span><span>FAILED <span data-part="failed">${failed}</span></span><span>ANSWERED <span data-part="answered">${answered}</span></span></div>`,
    status: statusAt(outage, COLUMNS),
    controls:
      (strategy === 'backoff' ? quiet : '') +
      button('start', 'BREAK THE API', 'main') +
      (strategy === 'backoff' ? button('backoff', 'TURN BACKOFF OFF') : '') +
      button('play', 'PLAY') +
      button('step', `+${COLUMN_MS}MS`),
    caption: TEXT[strategy].caption,
  });
}
