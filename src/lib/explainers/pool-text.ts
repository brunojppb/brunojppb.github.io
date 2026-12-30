import type { Sim, SimEvent } from './lock-sim';

export type Command = Exclude<SimEvent, { type: 'expire' }>;

/** The Redis command of an event, and the reply to it. */
export function wording(event: Command, ttl: number): [request: string, reply: string] {
  if (event.type === 'release') return ['DEL', '1'];
  if (event.type === 'acquire') return ['SET NX', event.ok ? 'OK' : '(nil)'];
  return event.ok ? [`EXPIRE ${ttl}`, '1'] : ['GET', `"worker ${event.key?.holder}"`];
}

/** A sentence for the most important event of a second, or null when nothing changed hands. */
export function describeSecond(events: SimEvent[], sim: Sim): string | null {
  const working = sim.workers.filter((w) => w.phase === 'working').map((w) => w.id);
  if (working.length > 1) return `Workers ${working.join(' and ')} both process jobs. The order is no longer safe.`;
  for (const event of [...events].reverse()) {
    if (event.type === 'release') return `Worker ${event.worker} deleted the key. The lock is free.`;
    if (event.type === 'acquire' && event.ok) return `Worker ${event.worker} set the key and has the lock.`;
    if (event.type === 'renew' && !event.ok) return `Worker ${event.worker} could not renew. It stops its work.`;
  }
  return null;
}

/** Why the main button cannot remove a holder now. */
export function noHolder({ key, workers }: Sim): string {
  if (!key) return 'No worker holds the key now, so there is no holder to remove.';
  const dead = workers.some((w) => w.id === key.holder && w.phase === 'dead');
  return dead
    ? `Worker ${key.holder} already crashed. Its key is still in Redis.`
    : `Worker ${key.holder} already stops its work.`;
}
