import fs from 'node:fs';
import { expect, it } from 'vitest';
import { LOCK_MACHINE, transition, type State } from '../../src/lib/explainers/lock-machine';
import { RENEW_SECONDS, RETRY_SECONDS } from '../../src/lib/explainers/lock-sim';

interface SourceState {
  on?: Record<string, string>;
  after?: Record<string, { target: string }>;
  invoke?: { src: string; onDone?: { target: string }; onError?: { target: string } };
}

const POST = fs.readFileSync('src/content/posts/distributed-lock-in-node-js.md', 'utf8');
/** `app/worker/machine.ts` of the demo repository, at the commit that the post links to. */
const SOURCE = fs.readFileSync('tests/unit/fixtures/node-distributed-lock-machine.ts.txt', 'utf8');

/** Reads the object literal that follows `key` in `text`. */
function objectAfter<T>(text: string, key: string): T {
  const start = text.indexOf('{', text.indexOf(key));
  let depth = 0;
  let end = start;
  do {
    if (text[end] === '{') depth++;
    if (text[end] === '}') depth--;
    end++;
  } while (depth > 0);
  return new Function(`return ${text.slice(start, end)}`)();
}

const states = objectAfter<Record<string, SourceState>>(SOURCE, 'states: {');

it('matches the machine of the demo repository', () => {
  const fromSource = Object.fromEntries(
    Object.entries(states).map(([name, s]) => [
      name,
      {
        ...(s.invoke && { invoke: s.invoke.src }),
        to: {
          ...s.on,
          ...(s.after && { after: s.after['5000'].target }),
          ...(s.invoke?.onDone && { onDone: s.invoke.onDone.target }),
          ...(s.invoke?.onError && { onError: s.invoke.onError.target }),
        },
      },
    ])
  );
  expect(LOCK_MACHINE).toEqual(fromSource);
});

it('answers STOP in every state, as the root of the machine does', () => {
  const root = objectAfter<{ STOP: State }>(SOURCE, 'on: {');
  for (const state of Object.keys(LOCK_MACHINE) as State[]) {
    expect(transition(state, 'STOP')).toBe(root.STOP);
  }
});

it('uses the timers of the machine', () => {
  expect(Object.keys(states.working.after!)).toEqual([String(RENEW_SECONDS * 1000)]);
  expect(Object.keys(states.waiting_to_acquire_lock.after!)).toEqual([String(RETRY_SECONDS * 1000)]);
});

it('explains states in the post as the machine defines them', () => {
  for (const name of ['acquiring_lock', 'working', 'renew_lock']) {
    expect(objectAfter(POST, `\n${name}: {`)).toEqual(states[name]);
  }
});

it('ignores a signal the state does not handle', () => {
  expect(transition('working', 'onDone')).toBeNull();
});
