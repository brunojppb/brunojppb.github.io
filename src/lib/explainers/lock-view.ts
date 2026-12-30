import { part } from './dom';
import type { LockKey, Sim, Worker } from './lock-sim';
import { Runner } from './runner';
import { clockText, workerText } from './scenes';
import { isCancelled, Stage } from './stage';

/** Real milliseconds for one simulated second. */
export const SECOND_MS = 700;

const FLASH: Keyframe[] = [{ opacity: 0.25 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }];

/** The nodes that every figure about the lock shares. */
export class LockView {
  readonly root: HTMLElement;
  readonly stage: Stage;
  readonly runner: Runner;
  readonly #name: (holder: number) => string;
  #shownHolder: string;

  constructor(root: HTMLElement, name: (holder: number) => string, step: () => Promise<void>) {
    this.root = root;
    this.#name = name;
    this.#shownHolder = part(root, 'holder').textContent ?? '';
    this.stage = new Stage(root);
    const play = root.querySelector<HTMLElement>('[data-do="play"]')!;
    this.runner = new Runner(this.stage, step, (mode) => {
      play.textContent = mode === 'running' ? 'PAUSE' : 'PLAY';
      root.dataset.mode = mode;
    });
  }

  togglePlay(): void {
    if (this.root.dataset.mode === 'running') this.runner.pause();
    else this.runner.run(() => false);
  }

  say(text: string): void {
    part(this.root, 'status').textContent = text;
  }

  showKey(key: LockKey | null, ttl: number): void {
    const holder = key ? this.#name(key.holder) : '(nil)';
    part(this.root, 'holder').textContent = holder;
    part(this.root, 'redis').dataset.held = String(key !== null);
    part(this.root, 'ttl').textContent = key ? `TTL ${key.expiresIn}s` : 'NO KEY';
    part(this.root, 'meter').style.transform = `scaleX(${key ? key.expiresIn / ttl : 0})`;
    if (holder !== this.#shownHolder) void this.#flash();
    this.#shownHolder = holder;
  }

  showWorker(worker: Worker): void {
    const el = this.root.querySelector<HTMLElement>(`[data-worker="${worker.id}"]`)!;
    const { label, detail } = workerText(worker);
    el.dataset.phase = worker.phase;
    part(el, 'phase').textContent = label;
    const detailEl = el.querySelector('[data-part="detail"]');
    if (detailEl) detailEl.textContent = detail;
  }

  showWorkers(sim: Sim): void {
    for (const worker of sim.workers) this.showWorker(worker);
    part(this.root, 'clock').textContent = clockText(sim);
  }

  async #flash(): Promise<void> {
    try {
      await this.stage.play(part(this.root, 'holder'), FLASH, { duration: 320 });
    } catch (error) {
      if (!isCancelled(error)) throw error;
    }
  }
}
