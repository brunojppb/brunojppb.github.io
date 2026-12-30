import { onAction, part } from './dom';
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
import { createPlayer, replayActions } from './player';

/** Real milliseconds for one connection. */
const TICK_MS = 110;

const roll = (): number[] => FIRST_ROLLS.map(() => Math.floor(Math.random() * 100));

/** Where the queue is on the curve. `cqw` and `cqh` follow the chart, so nothing is measured. */
const onCurve = (setting: Setting, waiting: number): string =>
  `translate(calc(${(waiting / (MAX_JOBS * FETCHES)) * 100}cqw - 50%), calc(${100 - dropChance(setting, waiting)}cqh - 50%))`;

export function mountMaxStartups(root: HTMLElement): void {
  let rolls = FIRST_ROLLS;
  let burst = simulate(DEFAULT_SETTING, DEFAULT_JOBS, rolls);
  let shown = burst.connections.length;
  const marker = part(root, 'marker');
  const rows = [...root.querySelectorAll<HTMLElement>('[data-job]')].map((row) => ({
    row,
    cells: [...row.querySelectorAll<HTMLElement>('[data-cell]')],
    result: part(row, 'result'),
  }));

  const atEnd = () => shown >= burst.connections.length;

  const { stage, runner } = createPlayer(root, async () => {
    if (atEnd()) return;
    const from = marker.style.transform;
    shown++;
    render();
    await Promise.all([
      stage.wait(TICK_MS),
      stage.play(marker, [{ transform: from }, { transform: marker.style.transform }], { duration: TICK_MS }),
    ]);
  });

  function render(): void {
    const seen = burst.connections.slice(0, shown);
    rows.forEach(({ row, cells, result }, job) => {
      const mine = seen.filter((c) => c.job === job);
      row.dataset.on = String(job < burst.jobs);
      cells.forEach((cell, i) => {
        cell.dataset.cell = mine[i] ? (mine[i].dropped ? 'fail' : 'ok') : '';
      });
      const failed = mine.some((c) => c.dropped);
      result.textContent = failed ? 'FAILED' : mine.length === FETCHES ? 'OK' : '';
    });
    const { waiting, dropped, failedJobs } = totals(burst, shown);
    marker.style.transform = onCurve(burst.setting, waiting);
    part(root, 'waiting').textContent = String(waiting);
    part(root, 'chance').textContent = String(dropChance(burst.setting, waiting));
    part(root, 'dropped').textContent = String(dropped);
    part(root, 'failed').textContent = String(failedJobs);
    const status = part(root, 'status');
    const text = statusAt(burst, shown);
    // The same sentence again would make a screen reader repeat it.
    if (status.textContent !== text) status.textContent = text;
  }

  /** A changed setting shows its whole result at once, with the same luck, so two settings compare. */
  function change(setting: Setting, jobs: number): void {
    runner.reset();
    burst = simulate(setting, jobs, rolls);
    shown = burst.connections.length;
    part(root, 'clock').textContent = settingText(setting);
    for (const path of root.querySelectorAll<SVGElement>('path[data-setting]')) {
      path.dataset.on = String(path.dataset.setting === settingText(setting));
    }
    render();
  }

  function rewind(): void {
    runner.reset();
    rolls = roll();
    burst = simulate(burst.setting, burst.jobs, rolls);
    shown = 0;
    render();
  }

  onAction(root, {
    ...replayActions(root, runner, { atEnd, rewind }),
    setting() {
      const previous = burst.setting;
      change(previous === DEFAULT_SETTING ? TUNED_SETTING : DEFAULT_SETTING, burst.jobs);
      root.querySelector('[data-do="setting"]')!.textContent = `TRY ${settingText(previous)}`;
    },
  });

  root.querySelector<HTMLInputElement>('[data-do="jobs"]')!.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    part(root, 'jobs').textContent = input.value;
    input.setAttribute('aria-valuetext', `${input.value} jobs`);
    change(burst.setting, Number(input.value));
  });
}
