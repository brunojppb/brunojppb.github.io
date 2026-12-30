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
import { button, shell } from './shell';

const SECONDS = (COLUMNS * COLUMN_MS) / 1000;

const LEGEND = [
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

const lane = (name: string, cells: string[]): string =>
  `<div class="explain-lane"><span>${name}</span><span class="explain-cells">${cells.map((c) => `<i data-cell="${c}"></i>`).join('')}</span></div>`;

/** The first frame shows the whole outage, so the figure explains itself before a press. */
export function retryTimeline(strategy: Strategy): string {
  const outage = simulate(strategy);
  const { calls, failed, answered } = totals(outage, COLUMNS);
  const lanes = [
    ...outage.apps.map((app, i) => lane(`app ${i + 1}`, app.cells)),
    lane('API', outage.api),
  ].join('');
  const axis = Array.from({ length: SECONDS + 1 }, (_, s) => `<span style="left:${(s / SECONDS) * 100}%">${s}s</span>`).join('');
  const legend = LEGEND.map(([cell, text]) => `<span><i data-cell="${cell}"></i>${text}</span>`).join('');
  const slider = `<label class="explain-range"><span>QUIET NEEDED <span aria-hidden="true" data-part="quiet">${DEFAULT_QUIET_MS}ms</span></span><input type="range" min="100" max="2000" step="100" value="${DEFAULT_QUIET_MS}" aria-valuetext="${DEFAULT_QUIET_MS} milliseconds" autocomplete="off" data-do="quiet"></label>`;
  return shell({
    ...TEXT[strategy],
    clock: `${SECONDS}.0s`,
    label: 'Timeline of four apps and one API',
    stage: `<div aria-hidden="true" class="explain-timeline" style="--lane:${LANE_PX}px;--columns:${COLUMNS}">${lanes}<div class="explain-track" data-part="track"><span class="explain-playhead" data-part="playhead"></span></div><div class="explain-axis">${axis}</div></div>
<div aria-hidden="true" class="explain-legend">${legend}</div>
<div class="explain-stats"><span>CALLS <span data-part="calls">${calls}</span></span><span>FAILED <span data-part="failed">${failed}</span></span><span>ANSWERED <span data-part="answered">${answered}</span></span></div>`,
    status: statusAt(outage, COLUMNS),
    controls:
      (strategy === 'backoff' ? slider : '') +
      button('break', 'BREAK THE API', 'main') +
      (strategy === 'backoff' ? button('backoff', 'TURN BACKOFF OFF') : '') +
      button('play', 'PLAY') +
      button('step', `+${COLUMN_MS}MS`),
    caption: TEXT[strategy].caption,
  });
}
