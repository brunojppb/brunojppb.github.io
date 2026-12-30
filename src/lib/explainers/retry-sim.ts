/** One column of the timeline is 100ms. A failed call also takes one column. */
export const COLUMN_MS = 100;
export const COLUMNS = 40;
/** Height of one lane of the timeline, in pixels. */
export const LANE_PX = 24;
/** The limit that the test in the post passes to `retry`. */
export const MAX_RETRIES = 4;
export const DEFAULT_QUIET_MS = 300;

export type Strategy = 'immediate' | 'backoff';
export type AppCell = 'fail' | 'ok' | 'wait' | '';
export type ApiCell = 'hit' | 'quiet' | 'up';

export interface AppRun {
  cells: AppCell[];
  /** The column of each call. */
  calls: number[];
  answered: boolean;
}

export interface Outage {
  strategy: Strategy;
  /** How long the API needs without a call before it is up again. */
  quietMs: number;
  apps: AppRun[];
  api: ApiCell[];
}

/** The column in which each app makes its first call. */
const FIRST_CALLS = [0, 1, 0, 1];

/** The wait before a retry, from the `retry` function in the post. */
export const waitMs = (retry: number): number => 2 ** retry * 100;

/** Columns between a failed call and the next one, or null when the app gives up. */
function gap(strategy: Strategy, failures: number): number | null {
  if (strategy === 'immediate') return 0;
  return failures > MAX_RETRIES ? null : waitMs(failures) / COLUMN_MS;
}

/** Plays an outage of the API from its first failed call. */
export function simulate(strategy: Strategy, quietMs = DEFAULT_QUIET_MS): Outage {
  const apps: AppRun[] = FIRST_CALLS.map(() => ({ cells: [], calls: [], answered: false }));
  const next: (number | null)[] = [...FIRST_CALLS];
  const api: ApiCell[] = [];
  let quiet = 0;
  let up = false;

  for (let column = 0; column < COLUMNS; column++) {
    up ||= quiet * COLUMN_MS >= quietMs;
    apps.forEach((app, i) => {
      const at = next[i];
      if (at !== column) {
        app.cells.push(app.calls.length > 0 && at !== null ? 'wait' : '');
        return;
      }
      app.calls.push(column);
      app.answered = up;
      app.cells.push(up ? 'ok' : 'fail');
      const columns = up ? null : gap(strategy, app.calls.length);
      next[i] = columns === null ? null : column + 1 + columns;
    });
    const called = apps.some((app) => app.calls.at(-1) === column);
    quiet = called ? 0 : quiet + 1;
    api.push(up ? 'up' : called ? 'hit' : 'quiet');
  }
  return { strategy, quietMs, apps, api };
}

/** The number of columns after which nothing new happens. */
export function settledAt({ strategy, apps }: Outage): number {
  if (strategy === 'immediate') return COLUMNS;
  return Math.min(COLUMNS, Math.max(...apps.map((app) => app.calls.at(-1)!)) + 3);
}

/** Calls and their results in the first `shown` columns. */
export function totals({ apps }: Outage, shown: number): { calls: number; failed: number; answered: number } {
  const cells = apps.flatMap((app) => app.cells.slice(0, shown));
  const failed = cells.filter((c) => c === 'fail').length;
  const answered = cells.filter((c) => c === 'ok').length;
  return { calls: failed + answered, failed, answered };
}

function summary(outage: Outage): string {
  const { strategy, quietMs, apps } = outage;
  const tries = apps[0].calls.length;
  if (apps.every((app) => app.answered)) {
    const waited = apps[0].cells.filter((c) => c === 'wait').length * COLUMN_MS;
    return `Every app has its answer after ${tries} tries and ${waited}ms of waiting.`;
  }
  if (strategy === 'backoff') return `Every app gave up after ${tries} tries. The API needs ${quietMs}ms without a call.`;
  return `All ${totals(outage, COLUMNS).calls} calls failed. The API never had ${quietMs}ms without a call.`;
}

/** What the reader sees when `shown` columns are on the screen, in one or two sentences. */
export function statusAt(outage: Outage, shown: number): string {
  if (shown >= COLUMNS) return summary(outage);
  const { strategy, quietMs, apps, api } = outage;
  const tries = apps[0].calls.filter((column) => column < shown).length;
  if (tries === 0) return 'The API is down. The first calls are on their way.';
  if (apps[0].cells[apps[0].calls[tries - 1]] === 'ok') {
    return `The API had ${quietMs}ms without a call, so it is up. Try ${tries} works.`;
  }
  if (api[shown - 1] === 'up') return `The API had ${quietMs}ms without a call. It is up again.`;
  if (strategy === 'immediate') return 'Each app calls again at once. The API gets no quiet moment.';
  if (tries > MAX_RETRIES) return `Try ${tries} failed. App 1 gives up.`;
  return `Try ${tries} failed. App 1 waits ${waitMs(tries)}ms before the next one.`;
}
