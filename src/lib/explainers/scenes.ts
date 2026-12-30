import { createSim, DEFAULT_TTL, RENEW_SECONDS, type Sim, type Worker } from './lock-sim';

export type PoolScene = 'acquire' | 'shutdown' | 'crash';

type Start = Pick<Worker, 'id' | 'phase' | 'due'>;

/** Keeps the height of a line that has no text. */
export const BLANK = String.fromCharCode(160);

/** The name of the key in the demo repository. */
export const LOCK_KEY = 'lock.resource-worker';

/** Centre of a worker box, in percent of the pool width. */
export const workerX = (id: number): number => 12.5 + 25 * (id - 1);

/** Heights in the pool, in pixels: the bottom of the workers, the shared wire, the top of Redis. */
export const POOL_Y = { workers: 84, bend: 136, redis: 188 };

const POOLS: Record<PoolScene, Start[]> = {
  acquire: [1, 2, 3, 4].map((id) => ({ id, phase: 'off', due: 0 })),
  shutdown: [
    { id: 1, phase: 'waiting', due: 4 },
    { id: 2, phase: 'working', due: RENEW_SECONDS },
    { id: 3, phase: 'waiting', due: 3 },
    { id: 4, phase: 'waiting', due: 2 },
  ],
  crash: [
    { id: 1, phase: 'waiting', due: 2 },
    { id: 2, phase: 'waiting', due: 3 },
    { id: 3, phase: 'waiting', due: 4 },
    { id: 4, phase: 'working', due: RENEW_SECONDS },
  ],
};

export function poolSim(scene: PoolScene, ttl = DEFAULT_TTL): Sim {
  return createSim(POOLS[scene], ttl);
}

export function serverSim(): Sim {
  return createSim([
    { id: 1, phase: 'working', due: RENEW_SECONDS },
    { id: 2, phase: 'off', due: 0 },
  ]);
}

const PHASE_LABEL: Record<Worker['phase'], string> = {
  off: 'OFF',
  dead: 'CRASHED',
  waiting: 'WAITING',
  working: 'WORKING',
  stopping: 'STOPPING',
};

export function workerText({ phase, due }: Worker): { label: string; detail: string } {
  const verb = phase === 'working' ? 'renew' : phase === 'waiting' ? 'retry' : null;
  return { label: PHASE_LABEL[phase], detail: verb ? `${verb} ${due}s` : BLANK };
}

export const clockText = (sim: Sim): string => `T+${String(sim.seconds).padStart(2, '0')}s`;

export const SERVERS: Record<number, { port: number; workerId: string }> = {
  1: { port: 3000, workerId: '...QA6B' },
  2: { port: 3001, workerId: '...P8GW' },
};

const TERMINAL_ROWS = 8;

/** What a server prints once it holds the lock. */
export const WORK_LOG = ['Lock acquired. Starting work', 'Doing some heavy work...'];

export const startCommand = (id: number): string => `$ PORT=${SERVERS[id].port} npm run dev`;

export const startLog = (id: number): string[] => [
  startCommand(id),
  `Express server started on port ${SERVERS[id].port}`,
];

export function firstLog(id: number): string[] {
  if (id === 2) return [`${startCommand(id)} █`];
  return [...startLog(id), 'Trying to acquire lock', ...WORK_LOG];
}

/** The last lines that fit, padded so the terminal keeps its height. */
export function visibleRows(log: string[]): string[] {
  const rows = log.slice(-TERMINAL_ROWS);
  return [...rows, ...Array<string>(TERMINAL_ROWS - rows.length).fill(BLANK)];
}
