import type { Point } from './geometry';
import { keyName, MAX_KEYS, SHARDS, shardOf } from './redis-cluster-sim';

export const MAP_HEIGHT = 230;
export const APP_HEIGHT = 28;

export const Y = { app: APP_HEIGHT / 2, master: 106, replica: 206 };

/** The place of a node, or the place under the app from which a shard gets its commands. */
export const pointOf = (shard: number, what: keyof typeof Y): Point => ({
  x: ((shard + 0.5) / SHARDS.length) * 100,
  y: Y[what],
});

/** The most keys that one shard gets, so the list keeps its height. */
export const KEY_ROWS = Math.max(
  ...SHARDS.map((_, shard) => Array.from({ length: MAX_KEYS }, (_, i) => shardOf(keyName(i + 1))).filter((s) => s === shard).length)
);

/** The keys of one shard, when the app saved `count` keys. */
export const keyList = (shard: number, count: number): string =>
  Array.from({ length: count }, (_, i) => keyName(i + 1))
    .filter((key) => shardOf(key) === shard)
    .map((key) => `<span>${key}</span>`)
    .join('');
