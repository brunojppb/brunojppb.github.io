import { onAction, part } from './dom';
import { createPlayer } from './player';
import { COLUMN_MS, COLUMNS, LANE_PX, settledAt, simulate, statusAt, totals, type Strategy } from './retry-sim';

/** Real milliseconds for one column. */
const TICK_MS = 190;
const DROP_MS = 170;

/** `cqw` follows the width of the track, so nothing is measured. */
const at = (column: number, y: number): string =>
  `translate(calc(${(column / COLUMNS) * 100}cqw), ${y}px)`;

export function mountRetryTimeline(root: HTMLElement, first: Strategy): void {
  let outage = simulate(first);
  let shown = COLUMNS;
  const track = part(root, 'track');
  const playhead = part(root, 'playhead');
  const lanes = [...root.querySelectorAll('.explain-cells')].map((el) => [...el.children] as HTMLElement[]);
  const appLanes = lanes.slice(0, -1);
  const apiLane = lanes.at(-1)!;

  const { stage, runner } = createPlayer(root, async () => {
    if (shown >= COLUMNS) return;
    const column = shown++;
    appLanes.forEach((cells, i) => {
      cells[column].dataset.cell = outage.apps[i].cells[column];
    });
    playhead.style.transform = at(shown, 0);
    playhead.hidden = stage.reduced || shown === COLUMNS;
    await Promise.all([
      stage.wait(TICK_MS),
      stage.play(playhead, [{ transform: at(column, 0) }, { transform: at(shown, 0) }], { duration: TICK_MS }),
      callApi(column),
    ]);
    if (shown >= settledAt(outage)) fill(COLUMNS);
  });

  /** Drops one mark per call onto the API, then shows how the API is. */
  async function callApi(column: number): Promise<void> {
    const callers = outage.apps.flatMap((app, i) => (app.calls.includes(column) ? [i] : []));
    await Promise.all(callers.map((lane) => drop(lane, column)));
    apiLane[column].dataset.cell = outage.api[column];
    report();
  }

  async function drop(lane: number, column: number): Promise<void> {
    const mark = document.createElement('span');
    mark.className = 'explain-drop';
    track.append(mark);
    try {
      await stage.play(
        mark,
        [{ transform: at(column, lane * LANE_PX) }, { transform: at(column, appLanes.length * LANE_PX) }],
        { duration: DROP_MS, easing: 'cubic-bezier(.4, 0, .2, 1)' }
      );
    } finally {
      mark.remove();
    }
  }

  function report(): void {
    const { calls, failed, answered } = totals(outage, shown);
    part(root, 'calls').textContent = String(calls);
    part(root, 'failed').textContent = String(failed);
    part(root, 'answered').textContent = String(answered);
    part(root, 'clock').textContent = `${((shown * COLUMN_MS) / 1000).toFixed(1)}s`;
    const status = part(root, 'status');
    const text = statusAt(outage, shown);
    // The same sentence again would make a screen reader repeat it.
    if (status.textContent !== text) status.textContent = text;
  }

  /** Stops the motion and shows the first `columns` columns. */
  function show(columns: number): void {
    runner.reset();
    fill(columns);
  }

  function fill(columns: number): void {
    shown = columns;
    playhead.hidden = true;
    appLanes.forEach((cells, i) =>
      cells.forEach((cell, c) => {
        cell.dataset.cell = c < columns ? outage.apps[i].cells[c] : '';
      })
    );
    apiLane.forEach((cell, c) => {
      cell.dataset.cell = c < columns ? outage.api[c] : '';
    });
    report();
  }

  /** A changed setting shows its whole result at once, so two settings are easy to compare. */
  function change(strategy: Strategy, quietMs: number): void {
    outage = simulate(strategy, quietMs);
    show(COLUMNS);
  }

  const toEnd = () => runner.run(() => shown >= COLUMNS);
  const rewind = () => {
    if (shown >= COLUMNS) show(0);
  };

  onAction(root, {
    break() {
      show(0);
      toEnd();
    },
    backoff() {
      const strategy = outage.strategy === 'backoff' ? 'immediate' : 'backoff';
      root.querySelector('[data-do="backoff"]')!.textContent = `TURN BACKOFF ${strategy === 'backoff' ? 'OFF' : 'ON'}`;
      change(strategy, outage.quietMs);
    },
    play() {
      if (root.dataset.mode === 'running') {
        runner.pause();
        return;
      }
      rewind();
      toEnd();
    },
    step() {
      rewind();
      runner.step();
    },
  });

  root.querySelector<HTMLInputElement>('[data-do="quiet"]')?.addEventListener('input', (event) => {
    const slider = event.target as HTMLInputElement;
    part(root, 'quiet').textContent = `${slider.value}ms`;
    slider.setAttribute('aria-valuetext', `${slider.value} milliseconds`);
    change(outage.strategy, Number(slider.value));
  });
}
