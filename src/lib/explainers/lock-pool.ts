import { onAction, part } from './dom';
import {
  activeHolder,
  crashWorker,
  RETRY_SECONDS,
  startWorker,
  stopWorker,
  tick,
} from './lock-sim';
import { LockView, SECOND_MS } from './lock-view';
import { describeSecond, noHolder, wording, type Command } from './pool-text';
import { POOL_Y, poolSim, workerX, type PoolScene } from './scenes';

const TRAVEL_MS = 270;
const STAGGER_MS = 50;
/** How long a command stays when nothing moves. */
const READ_MS = 900;
const EASE = 'cubic-bezier(.4, 0, .2, 1)';

/** How far a packet stays from the box it leaves or reaches. */
const GAP = 11;

/** `cqw` follows the stage width, so nothing is measured. */
const at = (left: number, top: number): string => `translate(calc(${left}cqw - 50%), calc(${top}px - 50%))`;

/** Keyframes along the wire of one worker. */
function wire(worker: number, up: boolean): Keyframe[] {
  const x = workerX(worker);
  const points = [
    { transform: at(x, POOL_Y.workers + GAP), offset: 0 },
    { transform: at(x, POOL_Y.bend), offset: 0.25 },
    { transform: at(50, POOL_Y.bend), offset: 0.75 },
    { transform: at(50, POOL_Y.redis - GAP), offset: 1 },
  ];
  return up ? points.reverse().map((p) => ({ ...p, offset: 1 - p.offset })) : points;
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
    // A press during this second already said something newer.
    if (sim !== result.sim) return;
    const text = describeSecond(result.events, sim);
    if (text) view.say(text);
  });

  async function send(event: Command, order: number): Promise<void> {
    const [request, reply] = wording(event, sim.ttl);
    const packet = document.createElement('span');
    packet.className = 'explain-packet';
    packet.textContent = request;
    packets.append(packet);
    const { stage } = view;
    // Without motion, the command and its reply still show, at rest beside the worker.
    if (stage.reduced) packet.style.transform = at(workerX(event.worker), (POOL_Y.workers + POOL_Y.bend) / 2);
    const travel = { duration: TRAVEL_MS, easing: EASE };
    try {
      if (stage.reduced) await stage.wait(READ_MS);
      else await stage.play(packet, wire(event.worker, false), { ...travel, delay: order * STAGGER_MS });
      view.showKey(event.key, sim.ttl);
      packet.textContent = reply;
      packet.dataset.ok = String(event.ok);
      if (stage.reduced) await stage.wait(READ_MS);
      else await stage.play(packet, wire(event.worker, true), travel);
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
    runUntilWork();
  }

  function removeHolder(): void {
    const holder = activeHolder(sim);
    if (!holder) {
      view.say(noHolder(sim));
      return;
    }
    const gone = sim.workers.filter((w) => w.phase === 'off' || w.phase === 'dead').map((w) => w.id);
    sim = gone.reduce((s, id) => startWorker(s, id, RETRY_SECONDS), sim);
    const restarts = gone.map((id) => ` Worker ${id} starts again.`).join('');
    if (scene === 'crash') {
      sim = crashWorker(sim, holder.id);
      view.say(`Worker ${holder.id} crashed. Its key is still in Redis.${restarts}`);
    } else {
      sim = stopWorker(sim, holder.id);
      view.say(`Worker ${holder.id} stops its work.${restarts}`);
    }
    runUntilWork();
  }

  function runUntilWork(): void {
    view.showWorkers(sim);
    view.runner.run(() => sim.workers.some((w) => w.phase === 'working'));
  }

  onAction(root, {
    act: scene === 'acquire' ? raceForLock : removeHolder,
    play: () => view.togglePlay(),
    step: () => view.runner.step(),
    reset: () => reset(),
  });

  root.querySelector<HTMLInputElement>('[data-do="ttl"]')?.addEventListener('input', (event) => {
    const slider = event.target as HTMLInputElement;
    const ttl = Number(slider.value);
    slider.setAttribute('aria-valuetext', `${ttl} seconds`);
    part(root, 'expiry').textContent = `${ttl}s`;
    root.querySelector<HTMLElement>('.explain-meter')?.style.setProperty('--cells', String(ttl));
    reset(ttl);
  });
}
