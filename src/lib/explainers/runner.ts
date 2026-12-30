import { isCancelled, type Stage } from './stage';

export type RunnerMode = 'idle' | 'running' | 'paused';

/** Repeats one step of a figure until a goal is met or the reader stops it. */
export class Runner {
  readonly #stage: Stage;
  readonly #step: () => Promise<void>;
  readonly #onMode: (mode: RunnerMode) => void;
  #busy = false;
  #paused = false;
  #isDone: () => boolean = () => true;
  #endless = false;
  /** Steps the reader asked for while another one was in flight. */
  #owed = 0;
  /** Changes on reset, so a loop from before the reset ends. */
  #epoch = 0;

  constructor(stage: Stage, step: () => Promise<void>, onMode: (mode: RunnerMode) => void) {
    this.#stage = stage;
    this.#step = step;
    this.#onMode = onMode;
  }

  /** Runs steps until the reader stops it. */
  play(): void {
    this.#endless = true;
    this.#start();
  }

  /** Runs steps until `isDone` is true. At least one step always runs. It does not end `play`. */
  run(isDone: () => boolean): void {
    this.#isDone = isDone;
    this.#start();
  }

  /** Runs one step, then stops. Each press counts, also during a step. */
  step(): void {
    this.#endless = false;
    this.#isDone = () => true;
    if (this.#busy && !this.#paused) {
      this.#owed++;
      this.#stage.finish();
    }
    this.#start();
  }

  #start(): void {
    this.#paused = false;
    this.#stage.resume();
    this.#onMode('running');
    if (!this.#busy) void this.#loop();
  }

  pause(): void {
    this.#paused = true;
    this.#endless = false;
    this.#stage.pause();
    this.#onMode('paused');
  }

  reset(): void {
    this.#stage.cancel();
    this.#epoch++;
    this.#busy = false;
    this.#paused = false;
    this.#endless = false;
    this.#owed = 0;
    this.#onMode('idle');
  }

  #owes(): boolean {
    if (this.#owed === 0) return false;
    this.#owed--;
    return true;
  }

  async #loop(): Promise<void> {
    const epoch = this.#epoch;
    this.#busy = true;
    try {
      do {
        await this.#step();
        if (epoch !== this.#epoch) return;
      } while (this.#owes() || this.#endless || !this.#isDone());
    } catch (error) {
      // A reset already put the runner back to idle, and a new loop may be running.
      if (isCancelled(error)) return;
      throw error;
    }
    this.#busy = false;
    this.#onMode('idle');
  }
}
