export type Signal = 'TRY_ACQUIRE_LOCK' | 'onDone' | 'onError' | 'after' | 'STOP';

interface StateDefinition {
  invoke?: string;
  to: Partial<Record<Exclude<Signal, 'STOP'>, State>>;
}

export type State =
  | 'idle'
  | 'acquiring_lock'
  | 'working'
  | 'renew_lock'
  | 'waiting_to_acquire_lock'
  | 'pause_work'
  | 'cleanup'
  | 'releasing_lock';

/** The machine from the post. A unit test compares it with the code block printed there. */
export const LOCK_MACHINE: Record<State, StateDefinition> = {
  idle: { to: { TRY_ACQUIRE_LOCK: 'acquiring_lock' } },
  acquiring_lock: { invoke: 'acquireLock', to: { onDone: 'working', onError: 'waiting_to_acquire_lock' } },
  working: { invoke: 'startWork', to: { after: 'renew_lock' } },
  renew_lock: { invoke: 'renewLock', to: { onDone: 'working', onError: 'pause_work' } },
  waiting_to_acquire_lock: { to: { after: 'acquiring_lock' } },
  pause_work: {
    invoke: 'stopWork',
    to: { onDone: 'waiting_to_acquire_lock', onError: 'waiting_to_acquire_lock' },
  },
  cleanup: { invoke: 'stopWork', to: { onDone: 'releasing_lock', onError: 'releasing_lock' } },
  releasing_lock: { invoke: 'releaseLock', to: { onDone: 'idle', onError: 'idle' } },
};

/** The state a signal leads to, or null when the current state ignores the signal. */
export function transition(state: State, signal: Signal): State | null {
  if (signal === 'STOP') return 'cleanup';
  return LOCK_MACHINE[state].to[signal] ?? null;
}
