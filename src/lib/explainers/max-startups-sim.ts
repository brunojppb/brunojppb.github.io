/** The three numbers of `MaxStartups`. */
export interface Setting {
  start: number;
  rate: number;
  full: number;
}

export const DEFAULT_SETTING: Setting = { start: 10, rate: 30, full: 100 };
export const TUNED_SETTING: Setting = { start: 60, rate: 60, full: 300 };

/** Repositories that one job fetches in parallel. Each one is a connection. */
export const FETCHES = 10;
export const MAX_JOBS = 10;
export const DEFAULT_JOBS = 4;

export const settingText = ({ start, rate, full }: Setting): string => `${start}:${rate}:${full}`;

/** The chance in percent that sshd drops a new connection while `waiting` others log in. */
export function dropChance({ start, rate, full }: Setting, waiting: number): number {
  if (waiting < start) return 0;
  if (waiting >= full) return 100;
  return rate + Math.floor(((100 - rate) * (waiting - start)) / (full - start));
}

interface Connection {
  /** Index of the job that opens it. */
  job: number;
  dropped: boolean;
  /** Connections that wait to log in after this one arrived. */
  waiting: number;
}

interface Burst {
  setting: Setting;
  jobs: number;
  connections: Connection[];
}

/** Rolls for the first frame. The same page shows the same picture after every build. */
export const FIRST_ROLLS = Array.from({ length: MAX_JOBS * FETCHES }, (_, i) => (i * 37 + 11) % 100);

/**
 * All jobs open their connections before the first login ends. The jobs take turns.
 * `rolls` holds one number from 0 to 99 for each connection.
 */
export function simulate(setting: Setting, jobs: number, rolls: number[]): Burst {
  let waiting = 0;
  const connections = Array.from({ length: jobs * FETCHES }, (_, i) => {
    const dropped = rolls[i] < dropChance(setting, waiting);
    if (!dropped) waiting++;
    return { job: i % jobs, dropped, waiting };
  });
  return { setting, jobs, connections };
}

/** Counts for the first `shown` connections. */
export function totals({ connections }: Burst, shown: number): { waiting: number; dropped: number; failedJobs: number } {
  const seen = connections.slice(0, shown);
  const lost = seen.filter((c) => c.dropped);
  return {
    waiting: seen.at(-1)?.waiting ?? 0,
    dropped: lost.length,
    failedJobs: new Set(lost.map((c) => c.job)).size,
  };
}

/** What the reader sees when `shown` connections have arrived. */
export function statusAt(burst: Burst, shown: number): string {
  const { setting, jobs, connections } = burst;
  const { waiting, dropped, failedJobs } = totals(burst, shown);
  if (shown < connections.length) {
    return waiting < setting.start
      ? `Under ${setting.start} connections wait. The server accepts every new one.`
      : `${setting.start} or more connections wait. The server drops some at random.`;
  }
  if (dropped === 0) return `${jobs === 1 ? 'The job' : `All ${jobs} jobs`} got every repository. The server dropped nothing.`;
  return `${failedJobs} of ${jobs} jobs failed. The server dropped ${dropped} connection${dropped === 1 ? '' : 's'}.`;
}
