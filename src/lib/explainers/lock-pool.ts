import { onAction, part } from './dom';
import {
  activeHolder,
  crashWorker,
  RETRY_SECONDS,
  startWorker,
  stopWorker,
  tick,
  type Sim,
  type SimEvent,
} from './lock-sim';
import { LockView, SECOND_MS } from './lock-view';
import { poolSim, type PoolScene } from './scenes';

const TRAVEL_MS = 270;
const STAGGER_MS = 50;
const EASE = 'cubic-bezier(.4, 0, .2, 1)';

type Command = Exclude<SimEvent, { type: 'expire' }>;

/** Keyframes along the wire of one worker. `cqw` follows the stage width, so nothing is measured. */
function wire(worker: number, up: boolean): Keyframe[] {
  const x = 12.5 + 25 * (worker - 1);
  const at = (left: number, top: number) => `translate(calc(${left}cqw - 50%), calc(${top}px - 50%))`;
  const points = [
    { transform: at(x, 96), offset: 0 },
    { transform: at(x, 136), offset: 0.25 },
    { transform: at(50, 136), offset: 0.75 },
    { transform: at(50, 178), offset: 1 },
  ];
  return up ? points.reverse().map((p) => ({ ...p, offset: 1 - p.offset })) : points;
}

function wording(event: Command, ttl: number): [request: string, reply: string] {
  if (event.type === 'release') return ['DEL', '1'];
  if (event.type === 'acquire') return ['SET NX', event.ok ? 'OK' : '(nil)'];
  return event.ok ? [`EXPIRE ${ttl}`, '1'] : ['GET', `"worker ${event.key?.holder}"`];
}

function describe(events: SimEvent[], sim: Sim): string | null {
  const working = sim.workers.filter((w) => w.phase === 'working').map((w) => w.id);
  if (working.length > 1) return `Workers ${working.join(' and ')} both process jobs. The order is no longer safe.`;
  for (const event of [...events].reverse()) {
    if (event.type === 'release') return `Worker ${event.worker} deleted the key. The lock is free.`;
    if (event.type === 'acquire' && event.ok) return `Worker ${event.worker} set the key and has the lock.`;
    if (event.type === 'renew' && !event.ok) return `Worker ${event.worker} could not renew. It stops its work.`;
  }
  return null;
}

export function mountLockPool(root: HTMLElement, scene: PoolScene): void {
  let sim = poolSim(scene);
  const packets = part(root, 'packets');
  const firstStatus = part(root, 'status').textContent ?? '';

  const view = new LockView(root, (id) => `"worker ${id}"`, async () => {
    const result = tick(sim);
    sim = result.sim;
    const commands = result.events.filter((e): e is Command => e.type !== 'expire');
    if (commands.length < result.events.length) {
      view.showKey(null, sim.ttl);
      view.say('The key expired. The lock is free.');
    }
    await Promise.all([view.stage.wait(SECOND_MS), ...commands.map((e, i) => send(e, i))]);
    render();
    const text = describe(result.events, sim);
    if (text) view.say(text);
  });

  async function send(event: Command, order: number): Promise<void> {
    const [request, reply] = wording(event, sim.ttl);
    const packet = document.createElement('span');
    packet.className = 'explain-packet';
    packet.textContent = request;
    packets.append(packet);
    const travel = { duration: TRAVEL_MS, easing: EASE };
    try {
      await view.stage.play(packet, wire(event.worker, false), { ...travel, delay: order * STAGGER_MS });
      view.showKey(event.key, sim.ttl);
      packet.textContent = reply;
      packet.dataset.ok = String(event.ok);
      await view.stage.play(packet, wire(event.worker, true), travel);
      view.showWorker(sim.workers.find((w) => w.id === event.worker)!);
    } finally {
      packet.remove();
    }
  }

  function render(): void {
    view.showWorkers(sim);
    view.showKey(sim.key, sim.ttl);
    part(root, 'jobs').textContent = String(sim.jobs);
    part(root, 'idle').textContent = String(sim.idle);
    part(root, 'overlap').textContent = String(sim.overlap);
  }

  function reset(ttl = sim.ttl): void {
    view.runner.reset();
    sim = poolSim(scene, ttl);
    render();
    view.say(firstStatus);
  }

  function raceForLock(): void {
    reset();
    const order = sim.workers
      .map((worker) => ({ worker, at: Math.random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ worker }) => worker);
    sim = order.reduce((s, w) => startWorker(s, w.id), { ...sim, workers: order });
    view.say('All 4 workers send the same command in the same second.');
  }

  function removeHolder(): void {
    const holder = activeHolder(sim);
    if (!holder) return;
    for (const w of sim.workers) {
      if (w.phase === 'off' || w.phase === 'dead') sim = startWorker(sim, w.id, RETRY_SECONDS);
    }
    if (scene === 'crash') {
      sim = crashWorker(sim, holder.id);
      view.say(`Worker ${holder.id} crashed. Its key is still in Redis.`);
    } else {
      sim = stopWorker(sim, holder.id);
      view.say(`Worker ${holder.id} stops its work.`);
    }
  }

  onAction(root, {
    act() {
      if (scene === 'acquire') raceForLock();
      else removeHolder();
      view.showWorkers(sim);
      view.runner.run(() => sim.workers.some((w) => w.phase === 'working'));
    },
    play: () => view.togglePlay(),
    step: () => view.runner.run(() => true),
    reset: () => reset(),
  });

  root.querySelector<HTMLInputElement>('[data-do="ttl"]')?.addEventListener('input', (event) => {
    const ttl = Number((event.target as HTMLInputElement).value);
    part(root, 'expiry').textContent = `${ttl}s`;
    root.querySelector<HTMLElement>('.explain-meter')?.style.setProperty('--cells', String(ttl));
    reset(ttl);
  });
}
