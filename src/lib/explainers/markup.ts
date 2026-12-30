import { BOXES, definitionRows, EDGES, STOP_STUB, type Point } from './chart';
import { LOCK_MACHINE, transition, type Signal, type State } from './lock-machine';
import { DEFAULT_TTL, type Sim } from './lock-sim';
import {
  clockText,
  firstLog,
  poolSim,
  SERVERS,
  serverSim,
  visibleRows,
  workerText,
  type PoolScene,
} from './scenes';

const button = (action: string, label: string, kind: 'main' | 'plain' = 'plain'): string =>
  `<button type="button" class="explain-button" data-kind="${kind}" data-do="${action}">${label}</button>`;

interface Shell {
  title: string;
  clock: string;
  label: string;
  stage: string;
  status: string;
  controls: string;
  caption: string;
}

const shell = (s: Shell): string => `
<div class="explain-bar"><span>${s.title}</span><span data-part="clock">${s.clock}</span></div>
<div class="explain-stage" role="group" aria-label="${s.label}">${s.stage}</div>
<p class="explain-status" role="status" aria-live="polite" data-part="status">${s.status}</p>
<div class="explain-controls">${s.controls}</div>
<figcaption>${s.caption}</figcaption>`;

const TIME_CONTROLS = button('play', 'PLAY') + button('step', '+1S') + button('reset', 'RESET');

const lockKey = (sim: Sim, name: string, value: string): string => `
<div class="explain-redis" data-part="redis" data-held="${sim.key !== null}">
<span class="explain-redis-name">REDIS</span>
<span>${name} = <span data-part="holder">${value}</span></span>
<span class="explain-ttl"><span aria-hidden="true" class="explain-meter" style="--cells:${sim.ttl}"><span data-part="meter" style="transform:scaleX(${sim.key ? 1 : 0})"></span></span><span data-part="ttl">${sim.key ? `TTL ${sim.key.expiresIn}s` : 'NO KEY'}</span></span>
</div>`;

const WORKER_X = [12.5, 37.5, 62.5, 87.5];

const POOL_TEXT: Record<PoolScene, Pick<Shell, 'title' | 'status' | 'caption'> & { action: string }> = {
  acquire: {
    title: 'FOUR WORKERS, ONE KEY',
    status: 'No worker runs yet. The key does not exist.',
    action: 'START ALL 4',
    caption:
      'Start the four workers. They all send the same command, and Redis answers them one at a time. Start them again and another one can win.',
  },
  shutdown: {
    title: 'CLEAN SHUTDOWN',
    status: 'Worker 2 has the lock. The others try again every 5 seconds.',
    action: 'SHUT DOWN HOLDER',
    caption:
      'Shut down the worker that has the lock. It deletes the key on its way out, so the next try from any other worker succeeds.',
  },
  crash: {
    title: 'CRASH',
    status: 'Worker 4 has the lock. The others try again every 5 seconds.',
    action: 'CRASH HOLDER',
    caption:
      'Crash the holder and count the seconds in which nobody works. Then set the expiry to 3 seconds and press play: the key dies before the first renewal, and two workers run at once.',
  },
};

function pool(scene: PoolScene): string {
  const sim = poolSim(scene);
  const text = POOL_TEXT[scene];
  const workers = sim.workers
    .map((w) => {
      const { label, detail } = workerText(w);
      return `<div class="explain-worker" data-worker="${w.id}" data-phase="${w.phase}"><span>worker ${w.id}</span><span data-part="phase">${label}</span><span data-part="detail">${detail}</span></div>`;
    })
    .join('');
  const wires = WORKER_X.map((x) => `<path d="M${x} 84V136H50V188"/>`).join('');
  const slider =
    scene === 'crash'
      ? `<label class="explain-range"><span>EXPIRE AFTER <output data-part="expiry">${DEFAULT_TTL}s</output></span><input type="range" min="3" max="20" value="${DEFAULT_TTL}" data-do="ttl"></label>`
      : '';
  return shell({
    ...text,
    clock: clockText(sim),
    label: 'Four workers above one Redis server',
    stage: `<div class="explain-pool"><svg aria-hidden="true" viewBox="0 0 100 300" preserveAspectRatio="none">${wires}</svg>${workers}${lockKey(sim, 'lock.worker', sim.key ? `"worker ${sim.key.holder}"` : '(nil)')}<div aria-hidden="true" data-part="packets"></div></div>
<div class="explain-stats"><span>JOBS <span data-part="jobs">0</span></span><span>NOBODY WORKED <span data-part="idle">0</span>s</span><span>TWO AT ONCE <span data-part="overlap">0</span>s</span></div>`,
    controls: slider + button('act', text.action, 'main') + TIME_CONTROLS,
  });
}

function terminals(): string {
  const sim = serverSim();
  const panes = sim.workers
    .map((w) => {
      const { port, workerId } = SERVERS[w.id];
      const rows = visibleRows(firstLog(w.id)).map((row) => `<div>${row}</div>`).join('');
      return `<div class="explain-terminal" data-worker="${w.id}" data-phase="${w.phase}"><div class="explain-terminal-bar"><span>:${port}</span><span>${workerId}</span><span data-part="phase">${workerText(w).label}</span></div><div class="explain-log" data-part="log">${rows}</div></div>`;
    })
    .join('');
  return shell({
    title: 'TWO SERVERS, ONE LOCK',
    clock: clockText(sim),
    label: 'Two terminals above the lock key in Redis',
    stage: `<div class="explain-terminals">${panes}</div>${lockKey(sim, 'lock.worker', SERVERS[1].workerId)}`,
    status: 'Server 3000 has the lock. Server 3001 is not running.',
    controls: button('toggle-1', 'STOP :3000') + button('toggle-2', 'START :3001', 'main') + TIME_CONTROLS,
    caption:
      'Start the second server and watch it wait. Then stop the first one. The second server picks up the lock on its next try.',
  });
}

const SIGNALS: [Signal, string][] = [
  ['TRY_ACQUIRE_LOCK', 'TRY_ACQUIRE_LOCK'],
  ['onDone', 'onDone'],
  ['onError', 'onError'],
  ['after', 'after 5000ms'],
  ['STOP', 'STOP'],
];

const line = (points: Point[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

const place = ([x, y]: Point): string => `style="left:${x}%;top:${y}%"`;

function machine(): string {
  const initial: State = 'idle';
  const paths = EDGES.map(
    (e) => `<path data-edge="${e.signals.map((s) => `${e.from}:${s}`).join(' ')}" d="${line(e.points)}"/>`
  ).join('');
  const heads = [...EDGES.map((e) => e.points), STOP_STUB]
    .map((points) => {
      const [[ax, ay], end] = points.slice(-2);
      const [bx, by] = end;
      const glyph = by > ay ? '▼' : by < ay ? '▲' : bx > ax ? '→' : '←';
      return `<span class="explain-head" data-glyph="${glyph}" ${place(end)}>${glyph}</span>`;
    })
    .join('');
  const labels = [...EDGES.flatMap((e) => e.labels), { text: 'STOP', at: STOP_STUB[0], side: 'above' }]
    .map((l) => `<span class="explain-edge-label" data-side="${l.side}" ${place(l.at)}>${l.text}</span>`)
    .join('');
  const boxes = (Object.keys(BOXES) as State[])
    .map((state) => {
      const { invoke } = LOCK_MACHINE[state];
      return `<div class="explain-state" data-state="${state}" data-active="${state === initial}" ${place(BOXES[state])}><span>${state.replace('to_', 'to_<wbr>')}</span>${invoke ? `<span>${invoke}()</span>` : ''}</div>`;
    })
    .join('');
  return shell({
    title: 'LOCK-WORKER',
    clock: '8 STATES',
    label: 'State chart of the lock worker',
    stage: `<div class="explain-chart"><div aria-hidden="true" class="explain-edges"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${paths}<path data-edge="STOP" d="${line(STOP_STUB)}"/></svg>${heads}${labels}</div>${boxes}<span aria-hidden="true" class="explain-token" data-part="token"></span></div>
<div class="explain-definition" data-part="definition">${definitionRows(initial).map((r) => `<div>${r.text}</div>`).join('')}</div>`,
    status: 'Now in idle. It waits for TRY_ACQUIRE_LOCK.',
    controls: SIGNALS.map(
      ([signal, text]) =>
        `<button type="button" class="explain-button" data-kind="signal" data-signal="${signal}" data-listed="${transition(initial, signal) !== null}">${text}</button>`
    ).join(''),
    caption:
      'You play Redis and the clock. Send TRY_ACQUIRE_LOCK, then decide whether each promise resolves (onDone) or rejects (onError). A state ignores every signal it does not list.',
  });
}

const EXPLAINERS: Record<string, () => string> = {
  'lock-terminals': terminals,
  'lock-pool:acquire': () => pool('acquire'),
  'lock-pool:shutdown': () => pool('shutdown'),
  'lock-pool:crash': () => pool('crash'),
  'lock-machine': machine,
};

/** The first frame of an explainer, as HTML. Throws on a name nobody registered. */
export function explainerMarkup(name: string): string {
  const render = EXPLAINERS[name];
  if (!render) throw new Error(`Unknown explainer "${name}". Known: ${Object.keys(EXPLAINERS).join(', ')}`);
  return render().replaceAll('\n', '');
}
