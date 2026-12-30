import { definitionRows, route, type Point } from './chart';
import { part } from './dom';
import { RETRY_SECONDS } from './lock-sim';
import { LOCK_MACHINE, transition, type Signal, type State } from './lock-machine';
import { Stage } from './stage';

/** Milliseconds the token needs to cross the full width of the chart. */
const CROSSING_MS = 900;
const MIN_TRAVEL_MS = 260;
const READ_MS = 600;

const at = ([x, y]: Point): string => `translate(calc(${x}cqw - 50%), calc(${y}cqh - 50%))`;

function travel(points: Point[]): { keyframes: Keyframe[]; duration: number } {
  const lengths = points.map(([x, y], i) => (i ? Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0));
  const total = lengths.reduce((a, b) => a + b, 0);
  let covered = 0;
  const keyframes = points.map((point, i) => {
    covered += lengths[i];
    return { transform: at(point), offset: Math.min(1, covered / total), opacity: 1 };
  });
  return { keyframes, duration: Math.max(MIN_TRAVEL_MS, (total / 100) * CROSSING_MS) };
}

function describe(state: State): string {
  const { invoke, to } = LOCK_MACHINE[state];
  if (invoke && to.onDone) return `Now in ${state}. ${invoke}() runs. Does it resolve or reject?`;
  if (to.after) return `Now in ${state}. A ${RETRY_SECONDS} second timer runs.`;
  return `Now in ${state}. It waits for TRY_ACQUIRE_LOCK.`;
}

export function mountLockMachine(root: HTMLElement): void {
  const stage = new Stage(root);
  const token = part(root, 'token');
  const rows = [...part(root, 'definition').children] as HTMLElement[];
  const buttons = [...root.querySelectorAll<HTMLElement>('button[data-signal]')];
  let state: State = 'idle';
  let queue: Promise<void> = Promise.resolve();

  const say = (text: string) => {
    part(root, 'status').textContent = text;
  };

  function render(taken?: Signal): void {
    for (const box of root.querySelectorAll<HTMLElement>('[data-state]')) {
      const active = box.dataset.state === state;
      box.dataset.active = String(active);
      if (active) box.setAttribute('aria-current', 'true');
      else box.removeAttribute('aria-current');
    }
    for (const button of buttons) {
      button.dataset.listed = String(transition(state, button.dataset.signal as Signal) !== null);
    }
    definitionRows(state).forEach(({ text, signal }, i) => {
      rows[i].textContent = text;
      rows[i].toggleAttribute('data-lit', taken !== undefined && signal === taken);
    });
  }

  function light(edge: string): void {
    for (const path of root.querySelectorAll<SVGElement>('[data-edge]')) {
      path.toggleAttribute('data-lit', path.dataset.edge!.split(' ').includes(edge));
    }
  }

  async function go(signal: Signal): Promise<void> {
    const next = transition(state, signal);
    if (!next) {
      say(`${state} does not list ${signal}. Nothing happens.`);
      return;
    }
    light(signal === 'STOP' ? 'STOP' : `${state}:${signal}`);
    render(signal);
    const { keyframes, duration } = travel(route(state, signal));
    // Without motion, the lit arrow and the lit row stay long enough to read.
    if (stage.reduced) await stage.wait(READ_MS);
    else await stage.play(token, keyframes, { duration, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    state = next;
    render();
    say(describe(state));
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      // A second press must not wait: end the move in flight, then answer it.
      stage.finish();
      queue = queue.then(() => go(button.dataset.signal as Signal));
    });
  }
}
