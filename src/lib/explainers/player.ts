import { Runner } from './runner';
import { Stage } from './stage';

/** Connects a figure to its motion, and keeps the label of its PLAY button true. */
export function createPlayer(root: HTMLElement, step: () => Promise<void>): { stage: Stage; runner: Runner } {
  const stage = new Stage(root);
  const play = root.querySelector<HTMLElement>('[data-do="play"]')!;
  const runner = new Runner(stage, step, (mode) => {
    play.textContent = mode === 'running' ? 'PAUSE' : 'PLAY';
    root.dataset.mode = mode;
  });
  return { stage, runner };
}
