import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { explainerMarkup } from '../../src/lib/explainers/markup';
import { cellAt, COLUMNS, keyName, MAX_KEYS, MEASURED_TAKEOVER, rolesAt, savedText, SHARDS, shardOf, downtime, slotOf, statusAt } from '../../src/lib/explainers/redis-cluster-sim';

const POST = fs.readFileSync('src/content/posts/how-to-use-redis-cluster-for-caching.md', 'utf8');
const ALL = Array.from({ length: COLUMNS }, (_, c) => c);
const cells = (replicas: boolean, shard: number) => ALL.map((c) => cellAt(replicas, shard, c)).join(' ');
const repeat = (cell: string, times: number) => Array(times).fill(cell);

it('matches the setup in the post', () => {
  expect(POST).toContain('cluster-node-timeout 5000');
  expect(POST).toContain('--cluster-replicas 1');
  // The pairs that redis-cli printed for this setup.
  expect(SHARDS.map((s) => [s.master, s.replica])).toEqual([['redis_1', 'redis_5'], ['redis_2', 'redis_6'], ['redis_3', 'redis_4']]);
  for (const { master, replica } of SHARDS) {
    expect(POST).toContain(`container_name: ${master}\n`);
    expect(POST).toContain(`container_name: ${replica}\n`);
  }
});

describe('hash slots', () => {
  it('match CLUSTER KEYSLOT of a real server', () => {
    const real = [10778, 6777, 2648, 15039, 10910, 6909, 2780, 15155, 11026];
    expect(real.map((_, i) => slotOf(keyName(i + 1)))).toEqual(real);
  });

  it('match the reference value in the Redis specification', () => {
    expect(slotOf('123456789')).toBe(0x31c3 % 16384);
  });

  it('belong to exactly one shard, with no gap', () => {
    expect(SHARDS[0].first).toBe(0);
    expect(SHARDS.at(-1)!.last).toBe(16383);
    SHARDS.slice(1).forEach(({ first }, i) => expect(first).toBe(SHARDS[i].last + 1));
    for (let n = 1; n <= MAX_KEYS; n++) {
      const { first, last } = SHARDS[shardOf(keyName(n))];
      expect(slotOf(keyName(n))).toBeGreaterThanOrEqual(first);
      expect(slotOf(keyName(n))).toBeLessThanOrEqual(last);
    }
  });

  it('are named in the message after a save', () => {
    expect(savedText('user:3', false)).toBe('user:3 has hash slot 2648. It belongs to redis_1, in shard 1.');
    expect(savedText('user:4', true)).toBe('The list starts again. user:4 has hash slot 15039 and goes to shard 3.');
  });
});

describe('a stopped master', () => {
  it('silences its own shard first, then every shard, until the replica takes over', () => {
    expect(cells(true, 0)).toBe([...repeat('ok', 2), ...repeat('fail', 13), ...repeat('hit', 2), ...repeat('ok', 7)].join(' '));
    for (const shard of [1, 2]) {
      expect(cells(true, shard)).toBe([...repeat('ok', 15), ...repeat('hit', 2), ...repeat('ok', 7)].join(' '));
    }
  });

  it('silences every shard for good without a replica', () => {
    expect(cells(false, 0)).toBe([...repeat('ok', 2), ...repeat('fail', 13), ...repeat('hit', 9)].join(' '));
    expect(cells(false, 1)).toBe([...repeat('ok', 15), ...repeat('hit', 9)].join(' '));
  });

  it('takes as long as the measured failovers', () => {
    // Redis 8.12.2 with the setup of the post, seconds from the stop to the new master.
    const measured = [7.47, 6.69, 8.29, 8.11, 6.37].map((s) => Number(s.toFixed(1)));
    const { min, max } = MEASURED_TAKEOVER;
    expect([Math.min(...measured), Math.max(...measured)]).toEqual([min, max]);
    expect(Number(downtime(true, 0, COLUMNS))).toBe(measured.sort()[2]);
    expect(explainerMarkup('redis-cluster')).toContain(`after ${min} to ${max} seconds`);
  });

  it('has the exact roles while the cluster is down', () => {
    expect([0, 1, 2].map((shard) => rolesAt(true, shard, 16))).toEqual([
      { master: 'STOPPED', replica: 'REPLICA' },
      { master: 'REFUSES', replica: 'REPLICA' },
      { master: 'REFUSES', replica: 'REPLICA' },
    ]);
  });

  it('has roles that agree with the answers in every column', () => {
    for (const replicas of [true, false]) {
      for (const shard of [0, 1, 2]) {
        for (let shown = 1; shown <= COLUMNS; shown++) {
          const { master, replica } = rolesAt(replicas, shard, shown);
          expect(master === 'MASTER' || replica === 'MASTER').toBe(cellAt(replicas, shard, shown - 1) === 'ok');
          expect(replica === 'NO REPLICA').toBe(!replicas);
        }
      }
    }
  });

  it('has a true status in every phase', () => {
    expect([0, 2, 3, 15, 16, 17, 18, COLUMNS].map((shown) => statusAt(true, shown))).toEqual([
      ...repeat('Every master answers for its own slots.', 2),
      ...repeat('redis_1 stopped. Only the keys of shard 1 get no answer.', 2),
      ...repeat('The others agree that redis_1 failed. Now they refuse every key.', 2),
      ...repeat('redis_5 took over after 7.5s. Shards 2 and 3 refused keys for 1.0s.', 2),
    ]);
    expect(statusAt(false, COLUMNS)).toBe('No replica takes over. Every key is refused until redis_1 is back.');
  });
});
