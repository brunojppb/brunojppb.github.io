import { onAction, part, say } from './dom';
import { columnAt } from './geometry';
import { carry } from './packet';
import { createPlayer, replayActions } from './player';
import { keyList, pointOf } from './redis-cluster-scene';
import { cellAt, COLUMN_MS, COLUMNS, downtime, FIRST_KEYS, keyName, lookOf, MAX_KEYS, rolesAt, type Role, savedText, shardOf, statusAt } from './redis-cluster-sim';
import { isCancelled } from './stage';

/** Real milliseconds for one column. */
const TICK_MS = 330;

const playheadAt = (column: number): string => columnAt(column, COLUMNS);

export function mountRedisCluster(root: HTMLElement): void {
  let replicas = true;
  let shown = COLUMNS;
  let keys = FIRST_KEYS;
  const playhead = part(root, 'playhead');
  const packets = part(root, 'packets');
  const lanes = [...root.querySelectorAll('.explain-cells')].map((el) => [...el.children] as HTMLElement[]);
  const keyLists = [...root.querySelectorAll('[data-part="keys"]')];
  const masters = [...root.querySelectorAll<HTMLElement>('[data-node="master"]')];
  const replicaNodes = [...root.querySelectorAll<HTMLElement>('[data-node="replica"]')];

  const atEnd = () => shown >= COLUMNS;

  const { stage, runner } = createPlayer(root, async () => {
    if (atEnd()) return;
    playhead.style.transform = playheadAt(shown + 1);
    playhead.hidden = stage.reduced;
    await Promise.all([
      stage.wait(TICK_MS),
      stage.play(playhead, [{ transform: playheadAt(shown) }, { transform: playheadAt(shown + 1) }], { duration: TICK_MS }),
    ]);
    // After the wait: each press on the step button then shows a new column.
    shown++;
    render();
  });

  function setRole(node: HTMLElement, role: Role): void {
    const { used, active } = lookOf(role);
    node.dataset.used = String(used);
    node.dataset.active = String(active);
    part(node, 'role').textContent = role;
  }

  function render(): void {
    lanes.forEach((cells, shard) => {
      cells.forEach((cell, c) => {
        cell.dataset.cell = c < shown ? cellAt(replicas, shard, c) : '';
      });
      const roles = rolesAt(replicas, shard, shown);
      setRole(masters[shard], roles.master);
      setRole(replicaNodes[shard], roles.replica);
    });
    playhead.style.transform = playheadAt(shown);
    playhead.hidden = stage.reduced || shown === 0 || atEnd();
    part(root, 'down').textContent = downtime(replicas, 0, shown);
    part(root, 'others').textContent = downtime(replicas, 1, shown);
    part(root, 'clock').textContent = `${((shown * COLUMN_MS) / 1000).toFixed(1)}s`;
    say(root, statusAt(replicas, shown));
  }

  function renderKeys(count: number): void {
    keyLists.forEach((list, shard) => {
      list.innerHTML = keyList(shard, count);
    });
  }

  /** Stops the motion and shows the first `columns` columns. */
  function show(columns: number): void {
    runner.reset();
    shown = columns;
    render();
    renderKeys(keys);
  }

  /** Sends the newest key to its master, which copies it to its replica. */
  async function send(key: string): Promise<void> {
    const shard = shardOf(key);
    renderKeys(keys - 1);
    await carry(stage, packets, `SET ${key}`, [pointOf(shard, 'app'), pointOf(shard, 'master')], true);
    renderKeys(keys);
    if (replicas) await carry(stage, packets, 'COPY', [pointOf(shard, 'master'), pointOf(shard, 'replica')], true);
  }

  /** Ends the trip of a key, so it never runs beside the timeline. */
  function land(): void {
    if (shown === 0 && root.dataset.mode === 'idle') show(0);
  }

  const replay = replayActions(root, runner, { atEnd, rewind: () => show(0) });

  onAction(root, {
    start: replay.start,
    play() {
      land();
      replay.play();
    },
    step() {
      land();
      replay.step();
    },
    save() {
      const restarted = keys === MAX_KEYS;
      keys = restarted ? FIRST_KEYS + 1 : keys + 1;
      show(0);
      const key = keyName(keys);
      say(root, savedText(key, restarted));
      // The next press cancels the trip, and then shows the key at its place.
      send(key).catch((error: unknown) => {
        if (!isCancelled(error)) throw error;
      });
    },
    replicas() {
      replicas = !replicas;
      root.querySelector('[data-do="replicas"]')!.textContent = `TURN REPLICAS ${replicas ? 'OFF' : 'ON'}`;
      // The whole result shows at once, so two settings are easy to compare.
      show(COLUMNS);
    },
  });
}
