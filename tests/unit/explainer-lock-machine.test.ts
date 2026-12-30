import fs from 'node:fs';
import { expect, it } from 'vitest';
import { LOCK_MACHINE, transition, type State } from '../../src/lib/explainers/lock-machine';

interface PostState {
  on?: Record<string, string>;
  after?: Record<string, { target: string }>;
  invoke?: { src: string; onDone?: { target: string }; onError?: { target: string } };
}

function statesInPost(): Record<string, PostState> {
  const post = fs.readFileSync('src/content/posts/distributed-lock-in-node-js.md', 'utf8');
  const start = post.indexOf('{', post.indexOf('states: {'));
  let depth = 0;
  let end = start;
  do {
    if (post[end] === '{') depth++;
    if (post[end] === '}') depth--;
    end++;
  } while (depth > 0);
  return new Function(`return ${post.slice(start, end)}`)();
}

it('matches the machine printed in the post', () => {
  const fromPost = Object.fromEntries(
    Object.entries(statesInPost()).map(([name, s]) => [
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
  expect(LOCK_MACHINE).toEqual(fromPost);
});

it('goes to cleanup on STOP from every state', () => {
  for (const state of Object.keys(LOCK_MACHINE) as State[]) {
    expect(transition(state, 'STOP')).toBe('cleanup');
  }
});

it('ignores a signal the state does not handle', () => {
  expect(transition('working', 'onDone')).toBeNull();
});
