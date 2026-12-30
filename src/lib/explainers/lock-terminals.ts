import { onAction, part } from './dom';
import { RETRY_SECONDS, startWorker, stopWorker, tick, type SimEvent } from './lock-sim';
import { LockView, SECOND_MS } from './lock-view';
import { firstLog, SERVERS, serverSim, startCommand, startLog, visibleRows, WORK_LOG } from './scenes';

/** How long the figure runs after a server starts or stops: one try and one retry. */
const WATCH_SECONDS = 7;

function printed(event: SimEvent): string[] {
  if (event.type === 'acquire') return ['Trying to acquire lock', ...(event.ok ? WORK_LOG : [])];
  if (event.type === 'renew') return ['Renewing lock', ...(event.ok ? WORK_LOG : [])];
  return [];
}

export function mountLockTerminals(root: HTMLElement): void {
  let sim = serverSim();
  let logs: Record<number, string[]> = { 1: firstLog(1), 2: firstLog(2) };
  const firstStatus = part(root, 'status').textContent ?? '';
  const print = (id: number, ...lines: string[]) => {
    logs = { ...logs, [id]: [...logs[id], ...lines] };
  };
  const serverOf = (id: number) => `Server ${SERVERS[id].port}`;
  const phaseOf = (id: number) => sim.workers.find((w) => w.id === id)?.phase;

  const view = new LockView(root, (id) => SERVERS[id].workerId, async () => {
    await view.stage.wait(SECOND_MS);
    const leaving = sim.workers.filter((w) => w.leaving).map((w) => w.id);
    const result = tick(sim);
    sim = result.sim;
    for (const event of result.events) {
      if (event.type === 'expire') continue;
      print(event.worker, ...printed(event));
      if (event.type !== 'acquire') continue;
      view.say(
        event.ok
          ? `${serverOf(event.worker)} acquired the lock and starts to work.`
          : `${serverOf(event.worker)} finds the lock taken. It tries again in ${RETRY_SECONDS} seconds.`
      );
    }
    for (const id of leaving) {
      // The worker prints this line also when it does not hold the lock.
      if (phaseOf(id) === 'off') print(id, 'Releasing lock', `${startCommand(id)} █`);
    }
    render();
  });

  function render(): void {
    view.showWorkers(sim);
    view.showKey(sim.key, sim.ttl);
    for (const { id, phase } of sim.workers) {
      const pane = root.querySelector<HTMLElement>(`[data-worker="${id}"]`)!;
      const rows = part(pane, 'log').children;
      visibleRows(logs[id]).forEach((text, i) => {
        rows[i].textContent = text;
        rows[i].toggleAttribute('data-key', text === WORK_LOG[0]);
      });
      const button = root.querySelector<HTMLElement>(`[data-do="toggle-${id}"]`)!;
      button.textContent = `${phase === 'off' ? 'START' : 'STOP'} :${SERVERS[id].port}`;
    }
  }

  function toggle(id: number): void {
    const phase = phaseOf(id);
    if (phase === 'stopping') return;
    if (phase === 'off') {
      logs = { ...logs, [id]: startLog(id) };
      sim = startWorker(sim, id);
      view.say(`${serverOf(id)} starts.`);
    } else {
      print(id, '^C', 'server shutting down', 'Stop work');
      sim = stopWorker(sim, id);
      view.say(`${serverOf(id)} shuts down.`);
    }
    render();
    const until = sim.seconds + WATCH_SECONDS;
    view.runner.run(() => sim.seconds >= until);
  }

  onAction(root, {
    'toggle-1': () => toggle(1),
    'toggle-2': () => toggle(2),
    play: () => view.togglePlay(),
    step: () => view.runner.step(),
    reset() {
      view.runner.reset();
      sim = serverSim();
      logs = { 1: firstLog(1), 2: firstLog(2) };
      render();
      view.say(firstStatus);
    },
  });
}
