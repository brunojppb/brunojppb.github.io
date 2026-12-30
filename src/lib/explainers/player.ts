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

interface Replay {
  atEnd: () => boolean;
  /** Stops the motion and shows the figure before its first step. */
  rewind: () => void;
}

/** Actions for a figure that plays from a start to an end. At the end, each one starts again. */
export function replayActions(
  root: HTMLElement,
  runner: Runner,
  { atEnd, rewind }: Replay
): Record<'start' | 'play' | 'step', () => void> {
  return {
    start() {
      rewind();
      runner.run(atEnd);
    },
    play() {
      if (root.dataset.mode === 'running') {
        runner.pause();
        return;
      }
      // A pause can come after the last step. PLAY then ends that run.
      if (atEnd() && root.dataset.mode !== 'paused') rewind();
      runner.run(atEnd);
    },
    step() {
      if (atEnd()) rewind();
      runner.step();
    },
  };
}
