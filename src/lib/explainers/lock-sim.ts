/** Seconds between two tries to acquire the lock, and between two renewals. */
export const RETRY_SECONDS = 5;
export const RENEW_SECONDS = 5;
export const DEFAULT_TTL = 10;

export type Phase = 'off' | 'dead' | 'waiting' | 'working' | 'stopping';

export interface Worker {
  id: number;
  phase: Phase;
  /** Seconds until this worker acts again. */
  due: number;
  /** True when the process exits after it stops its work. */
  leaving: boolean;
}

export interface LockKey {
  holder: number;
  expiresIn: number;
}

export interface Sim {
  seconds: number;
  ttl: number;
  key: LockKey | null;
  /** Redis runs commands one by one. Workers that act in the same second go in this order. */
  workers: Worker[];
  jobs: number;
  /** Seconds in which no worker processed jobs. */
  idle: number;
  /** Seconds in which two or more workers processed jobs. */
  overlap: number;
}

export type SimEvent =
  | { type: 'expire'; holder: number; key: LockKey | null }
  | { type: 'acquire' | 'renew' | 'release'; worker: number; ok: boolean; key: LockKey | null };

export interface Tick {
  sim: Sim;
  events: SimEvent[];
}

export function createSim(workers: Omit<Worker, 'leaving'>[], ttl = DEFAULT_TTL): Sim {
  const holder = workers.find((w) => w.phase === 'working');
  return {
    seconds: 0,
    ttl,
    key: holder ? { holder: holder.id, expiresIn: ttl } : null,
    workers: workers.map((w) => ({ ...w, leaving: false })),
    jobs: 0,
    idle: 0,
    overlap: 0,
  };
}

/** The worker that owns the lock and still runs, if there is one. */
export function activeHolder(sim: Sim): Worker | undefined {
  return sim.workers.find((w) => w.id === sim.key?.holder && w.phase === 'working');
}

function setWorker(sim: Sim, id: number, change: Partial<Worker>): Sim {
  return { ...sim, workers: sim.workers.map((w) => (w.id === id ? { ...w, ...change } : w)) };
}

/** Starts a process. It tries to acquire the lock after `due` seconds. */
export function startWorker(sim: Sim, id: number, due = 1): Sim {
  return setWorker(sim, id, { phase: 'waiting', due, leaving: false });
}

/** Asks a process to exit. It stops its work, then releases the lock if it holds it. */
export function stopWorker(sim: Sim, id: number): Sim {
  return setWorker(sim, id, { phase: 'stopping', due: 1, leaving: true });
}

/** Ends a process at once. It releases nothing. */
export function crashWorker(sim: Sim, id: number): Sim {
  return setWorker(sim, id, { phase: 'dead', due: 0, leaving: false });
}

function act(sim: Sim, worker: Worker): Tick {
  const { id } = worker;
  const mine: LockKey = { holder: id, expiresIn: sim.ttl };

  if (worker.phase === 'stopping') {
    if (!worker.leaving) {
      return { sim: setWorker(sim, id, { phase: 'waiting', due: RETRY_SECONDS }), events: [] };
    }
    const held = sim.key?.holder === id;
    const key = held ? null : sim.key;
    return {
      sim: { ...setWorker(sim, id, { phase: 'off', leaving: false }), key },
      events: held ? [{ type: 'release', worker: id, ok: true, key }] : [],
    };
  }

  // A renewal that finds no key acquires the lock again, as `renewLock` in the post does.
  const type = worker.phase === 'working' && sim.key ? 'renew' : 'acquire';
  const ok = sim.key === null || (type === 'renew' && sim.key.holder === id);
  const key = ok ? mine : sim.key;
  const change: Partial<Worker> = ok
    ? { phase: 'working', due: RENEW_SECONDS }
    : type === 'renew'
      ? { phase: 'stopping', due: 1 }
      : { due: RETRY_SECONDS };
  return { sim: { ...setWorker(sim, id, change), key }, events: [{ type, worker: id, ok, key }] };
}

/** Moves the simulation forward by one second. */
export function tick(before: Sim): Tick {
  const events: SimEvent[] = [];
  let sim: Sim = {
    ...before,
    seconds: before.seconds + 1,
    key: before.key && { ...before.key, expiresIn: before.key.expiresIn - 1 },
    workers: before.workers.map((w) => ({ ...w, due: Math.max(0, w.due - 1) })),
  };

  if (sim.key && sim.key.expiresIn <= 0) {
    events.push({ type: 'expire', holder: sim.key.holder, key: null });
    sim = { ...sim, key: null };
  }

  for (const { id } of sim.workers) {
    const worker = sim.workers.find((w) => w.id === id)!;
    if (worker.phase === 'off' || worker.phase === 'dead' || worker.due > 0) continue;
    const result = act(sim, worker);
    sim = result.sim;
    events.push(...result.events);
  }

  const working = sim.workers.filter((w) => w.phase === 'working').length;
  return {
    sim: {
      ...sim,
      jobs: sim.jobs + working,
      idle: sim.idle + (working === 0 ? 1 : 0),
      overlap: sim.overlap + (working > 1 ? 1 : 0),
    },
    events,
  };
}
