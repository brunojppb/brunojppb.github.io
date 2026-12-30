import { at } from './geometry';
import { APP_HEIGHT, KEY_ROWS, keyList, MAP_HEIGHT, pointOf, Y } from './redis-cluster-scene';
import {
  cellAt,
  COLUMN_MS,
  COLUMNS,
  downtime,
  FIRST_KEYS,
  lookOf,
  MEASURED_TAKEOVER,
  rolesAt,
  SHARDS,
  statusAt,
} from './redis-cluster-sim';
import { button, shell } from './shell';
import { legend, timeline } from './timeline-markup';

const SECONDS = (COLUMNS * COLUMN_MS) / 1000;

/** The first frame shows a finished failover. */
export function redisCluster(): string {
  const node = (shard: number, kind: 'master' | 'replica') => {
    const role = rolesAt(true, shard, COLUMNS)[kind];
    const { used, active } = lookOf(role);
    return `<div class="explain-node" data-node="${kind}" data-used="${used}" data-active="${active}" style="transform:${at(pointOf(shard, kind))}"><span>${SHARDS[shard][kind]}</span><span data-part="role">${role}</span></div>`;
  };
  const wires = SHARDS.map((_, i) => `<path d="M${pointOf(i, 'app').x} ${Y.app}V${Y.replica}"/>`).join('');
  const nodes = SHARDS.map((_, i) => node(i, 'master') + node(i, 'replica')).join('');
  const shards = SHARDS.map(
    ({ first, last }, i) =>
      `<div><span>SHARD ${i + 1}</span><span>${first}-${last}</span><div class="explain-keys" style="height:${KEY_ROWS}lh" data-part="keys">${keyList(i, FIRST_KEYS)}</div></div>`
  ).join('');
  const lanes = SHARDS.map((_, i) => ({
    name: `shard ${i + 1}`,
    cells: Array.from({ length: COLUMNS }, (_, c) => cellAt(true, i, c)),
  }));
  return shell({
    title: 'REDIS CLUSTER',
    clock: `${SECONDS}.0s`,
    label: 'Three shards with a master and a replica each, and a timeline of their answers',
    stage: `<div class="explain-map" style="height:${MAP_HEIGHT}px"><svg aria-hidden="true" viewBox="0 0 100 ${MAP_HEIGHT}" preserveAspectRatio="none">${wires}</svg><div aria-hidden="true" data-part="packets"></div><div class="explain-app" style="height:${APP_HEIGHT}px">YOUR APP</div>${nodes}</div>
<div class="explain-shards">${shards}</div>
${timeline({ lanes, laneHeight: 24, seconds: SECONDS, every: 4 })}
${legend([
      ['ok', 'ANSWER'],
      ['fail', 'NO ANSWER'],
      ['hit', 'CLUSTERDOWN'],
    ])}
<div class="explain-stats"><span>SHARD 1 DOWN <span data-part="down">${downtime(true, 0, COLUMNS)}</span>s</span><span>OTHERS <span data-part="others">${downtime(true, 1, COLUMNS)}</span>s</span></div>`,
    status: statusAt(true, COLUMNS),
    controls:
      button('start', `STOP ${SHARDS[0].master}`, 'main') +
      button('save', 'SAVE A KEY') +
      button('replicas', 'TURN REPLICAS OFF') +
      button('play', 'PLAY') +
      button('step', `+${COLUMN_MS}MS`),
    caption:
      `Save some keys: the hash slot of a key decides which master gets it. Then stop redis_1 and count the seconds without an answer. Turn the replicas off and compare. The times are typical for the setup in this post: in five real failovers, the replica took over after ${MEASURED_TAKEOVER.min} to ${MEASURED_TAKEOVER.max} seconds.`,
  });
}
