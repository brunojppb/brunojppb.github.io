import { describe, expect, it } from 'vitest';
import {
  RENEW_SECONDS,
  crashWorker,
  createSim,
  startWorker,
  stopWorker,
  tick,
  type Sim,
} from '../../src/lib/explainers/lock-sim';
import { describeSecond, noHolder, wording } from '../../src/lib/explainers/pool-text';

const run = (sim: Sim, seconds: number): Sim =>
  Array.from({ length: seconds }).reduce<Sim>((s) => tick(s).sim, sim);

const pool = (ttl: number, dues: [number, number, number], renewIn = RENEW_SECONDS): Sim =>
  createSim(
    [
      { id: 1, phase: 'waiting', due: dues[0] },
      { id: 2, phase: 'waiting', due: dues[1] },
      { id: 3, phase: 'waiting', due: dues[2] },
      { id: 4, phase: 'working', due: renewIn },
    ],
    ttl
  );

const PHASES = [1, 2, 3, 4, 5];
const everyPool = function* (ttl: number) {
  for (const a of PHASES) for (const b of PHASES) for (const c of PHASES) yield pool(ttl, [a, b, c]);
};

describe('acquire', () => {
  it('gives the lock to one worker when all of them try in the same second', () => {
    const idle = createSim([1, 2, 3, 4].map((id) => ({ id, phase: 'off' as const, due: 0 })));
    const { sim, events } = tick([3, 1, 2, 4].reduce((s, id) => startWorker(s, id), idle));
    expect(events.filter((e) => e.type === 'acquire' && e.ok)).toHaveLength(1);
    expect(events).toHaveLength(4);
    expect(sim.workers.filter((w) => w.phase === 'working')).toHaveLength(1);
  });
});

describe('expiry', () => {
  it('never lets two workers run when the key lasts until the renewal', () => {
    for (let ttl = RENEW_SECONDS; ttl <= 20; ttl++) {
      for (const sim of everyPool(ttl)) expect(run(sim, 60).overlap).toBe(0);
    }
  });

  it('lets two workers run when the key expires before the renewal', () => {
    for (let ttl = 3; ttl < RENEW_SECONDS; ttl++) {
      expect([...everyPool(ttl)].some((sim) => run(sim, 20).overlap > 0)).toBe(true);
    }
  });

  it('acquires the lock again when a renewal finds no key', () => {
    const { sim, events } = tick(run(pool(RENEW_SECONDS, [4, 3, 2]), RENEW_SECONDS - 1));
    expect(events.map((e) => e.type)).toEqual(['expire', 'acquire']);
    expect(sim.key).toEqual({ holder: 4, expiresIn: RENEW_SECONDS });
    expect(describeSecond(events, sim)).toBe('Worker 4 set the key and has the lock.');
  });

  it('stops the first worker when its renewal finds another holder', () => {
    const { events } = tick(run(pool(3, [5, 3, 4]), 4));
    expect(events).toContainEqual(expect.objectContaining({ type: 'renew', worker: 4, ok: false }));
  });
});

describe('messages', () => {
  it('shows a successful EXPIRE only for a key that exists', () => {
    for (let ttl = 3; ttl <= 20; ttl++) {
      let sim = pool(ttl, [2, 3, 4]);
      for (let second = 0; second < 60; second++) {
        const { sim: next, events } = tick(sim);
        const expired = events.some((e) => e.type === 'expire');
        for (const event of events) {
          if (event.type === 'expire') continue;
          const [request, reply] = wording(event, ttl);
          if (request.startsWith('EXPIRE')) expect([expired, reply]).toEqual([false, '1']);
        }
        sim = next;
      }
    }
  });

  it('names the real reason when there is no holder to remove', () => {
    const start = pool(10, [2, 3, 4]);
    expect(noHolder(crashWorker(start, 4))).toContain('already crashed');
    expect(noHolder(stopWorker(start, 4))).toContain('already stops');
    expect(noHolder({ ...start, key: null })).toContain('No worker holds the key');
  });
});

describe('handover', () => {
  it('always reaches a new holder after a crash, within the expiry plus one retry', () => {
    for (let ttl = 3; ttl <= 20; ttl++) {
      for (const sim of everyPool(ttl)) {
        const after = run(crashWorker(sim, 4), ttl + 5);
        expect(after.workers.some((w) => w.phase === 'working')).toBe(true);
        expect(after.workers.find((w) => w.id === 4)?.phase).toBe('dead');
      }
    }
  });

  it('is faster after a clean stop than after a crash', () => {
    for (const sim of everyPool(10)) {
      expect(run(stopWorker(sim, 4), 20).idle).toBeLessThan(run(crashWorker(sim, 4), 20).idle);
    }
  });
});
