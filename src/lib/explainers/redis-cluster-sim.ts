const SLOTS = 16384;
export const COLUMN_MS = 500;
export const COLUMNS = 24;
/** Columns before redis_1 stops. */
const STOP_AT = 2;
/** `cluster-node-timeout` is 5000ms. Until the masters agree on the failure, measured runs took 5.4 to 7.1s. */
const FAIL_AT = STOP_AT + 13;
/** The replica is the new master about one second later. */
const PROMOTED_AT = FAIL_AT + 2;
/** The fastest and the slowest of the measured takeovers, in seconds. */
export const MEASURED_TAKEOVER = { min: 6.4, max: 8.3 };

/** The nodes in the order that `redis-cli --cluster create` gives them in the setup of the post. */
export const SHARDS = [
  { master: 'redis_1', replica: 'redis_5', first: 0, last: 5460 },
  { master: 'redis_2', replica: 'redis_6', first: 5461, last: 10922 },
  { master: 'redis_3', replica: 'redis_4', first: 10923, last: SLOTS - 1 },
];

export const FIRST_KEYS = 3;
export const MAX_KEYS = 9;
export const keyName = (n: number): string => `user:${n}`;

/** The hash slot of a key: CRC16 (XMODEM) modulo 16384. Hash tags are not supported. */
export function slotOf(key: string): number {
  let crc = 0;
  for (const char of key) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc % SLOTS;
}

/** The index of the shard that owns a key. */
export const shardOf = (key: string): number => SHARDS.findIndex(({ last }) => slotOf(key) <= last);

type Phase = 'up' | 'stopped' | 'down' | 'recovered';
type Cell = 'ok' | 'fail' | 'hit';
export type Role = 'MASTER' | 'REPLICA' | 'STOPPED' | 'REFUSES' | 'NO REPLICA';

/** The state of the cluster in one column. */
function phaseAt(replicas: boolean, column: number): Phase {
  if (column < STOP_AT) return 'up';
  if (column < FAIL_AT) return 'stopped';
  return replicas && column >= PROMOTED_AT ? 'recovered' : 'down';
}

/** What a read of the keys of one shard gets: an answer, nothing, or CLUSTERDOWN. */
export function cellAt(replicas: boolean, shard: number, column: number): Cell {
  const phase = phaseAt(replicas, column);
  if (phase === 'down') return 'hit';
  return phase === 'stopped' && shard === 0 ? 'fail' : 'ok';
}

/** The two nodes of a shard after `shown` columns. */
export function rolesAt(replicas: boolean, shard: number, shown: number): { master: Role; replica: Role } {
  const phase = phaseAt(replicas, Math.max(0, shown - 1));
  const serving = phase === 'down' ? 'REFUSES' : 'MASTER';
  const waiting = replicas ? 'REPLICA' : 'NO REPLICA';
  if (shard > 0 || phase === 'up') return { master: serving, replica: waiting };
  return { master: 'STOPPED', replica: phase === 'recovered' ? 'MASTER' : waiting };
}

/** Seconds without an answer in the first `shown` columns. */
export function downtime(replicas: boolean, shard: number, shown: number): string {
  const columns = Array.from({ length: shown }, (_, c) => cellAt(replicas, shard, c)).filter((c) => c !== 'ok').length;
  return ((columns * COLUMN_MS) / 1000).toFixed(1);
}

/** How a node looks. A node that serves keys is active. */
export const lookOf = (role: Role): { used: boolean; active: boolean } => ({
  used: role !== 'STOPPED' && role !== 'NO REPLICA',
  active: role === 'MASTER',
});

/** What the reader sees after `shown` columns. */
export function statusAt(replicas: boolean, shown: number): string {
  const [{ master, replica }] = SHARDS;
  switch (phaseAt(replicas, Math.max(0, shown - 1))) {
    case 'up':
      return 'Every master answers for its own slots.';
    case 'stopped':
      return `${master} stopped. Only the keys of shard 1 get no answer.`;
    case 'down':
      return shown === COLUMNS
        ? `No replica takes over. Every key is refused until ${master} is back.`
        : `The others agree that ${master} failed. Now they refuse every key.`;
    case 'recovered':
      return `${replica} took over after ${downtime(replicas, 0, COLUMNS)}s. Shards 2 and 3 refused keys for ${downtime(replicas, 1, COLUMNS)}s.`;
  }
}

/** `restarted` is true when the full list of keys started again. */
export function savedText(key: string, restarted: boolean): string {
  const shard = shardOf(key);
  return restarted
    ? `The list starts again. ${key} has hash slot ${slotOf(key)} and goes to shard ${shard + 1}.`
    : `${key} has hash slot ${slotOf(key)}. It belongs to ${SHARDS[shard].master}, in shard ${shard + 1}.`;
}
