import { isCancelled, type Stage } from './stage';

export type RunnerMode = 'idle' | 'running' | 'paused';

/** Repeats one step of a figure until a goal is met or the reader stops it. */
export class Runner {
  readonly #stage: Stage;
  readonly #step: () => Promise<void>;
  readonly #onMode: (mode: RunnerMode) => void;
  #busy = false;
  #isDone: () => boolean = () => true;

  constructor(stage: Stage, step: () => Promise<void>, onMode: (mode: RunnerMode) => void) {
    this.#stage = stage;
    this.#step = step;
    this.#onMode = onMode;
  }

  /** Runs steps until `isDone` is true. At least one step always runs. */
  run(isDone: () => boolean): void {
    this.#isDone = isDone;
    this.#stage.resume();
    this.#onMode('running');
    if (!this.#busy) void this.#loop();
  }

  pause(): void {
    this.#stage.pause();
    this.#onMode('paused');
  }

  reset(): void {
    this.#stage.cancel();
    this.#busy = false;
    this.#onMode('idle');
  }

  async #loop(): Promise<void> {
    this.#busy = true;
    try {
      do await this.#step();
      while (!this.#isDone());
    } catch (error) {
      // A reset already put the runner back to idle, and a new loop may be running.
      if (isCancelled(error)) return;
      throw error;
    }
    this.#busy = false;
    this.#onMode('idle');
  }
}
