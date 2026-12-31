/** The easing of every move. */
export const EASE = 'cubic-bezier(.4, 0, .2, 1)';

const REDUCED = '(prefers-reduced-motion: reduce)';

/** True for the rejection that a cancelled animation produces. */
export function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** False for a wait, which has no keyframes. */
const isMove = (animation: Animation): boolean => (animation.effect as KeyframeEffect).getKeyframes().length > 0;

/**
 * Owns every animation of one figure. Motion and waiting stop together when the
 * reader pauses, when the figure leaves the screen, and when the figure resets.
 */
export class Stage {
  readonly #root: HTMLElement;
  readonly #live = new Set<Animation>();
  readonly #reduced = window.matchMedia(REDUCED);
  #paused = false;
  #visible = true;

  constructor(root: HTMLElement) {
    this.#root = root;
    new IntersectionObserver(([entry]) => {
      this.#visible = entry.isIntersecting;
      this.#sync();
    }).observe(root);
    this.#reduced.addEventListener('change', () => this.#sync());
  }

  /** True when the reader asked for less motion. */
  get reduced(): boolean {
    return this.#reduced.matches;
  }

  /** Moves an element. Under reduced motion it resolves at once and nothing moves. */
  async play(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
    if (this.#reduced.matches) return;
    await this.#track(el.animate(keyframes, { fill: 'backwards', ...options }));
  }

  /** Waits like a timer, but obeys pause, reset and the viewport. */
  async wait(duration: number): Promise<void> {
    await this.#track(this.#root.animate([], { duration }));
  }

  pause(): void {
    this.#paused = true;
    this.#sync();
  }

  resume(): void {
    this.#paused = false;
    this.#sync();
  }

  /** Jumps everything in flight to its end state. */
  finish(): void {
    for (const animation of [...this.#live]) animation.finish();
  }

  /** Drops everything in flight. Pending `play` and `wait` calls reject. */
  cancel(): void {
    for (const animation of this.#live) animation.cancel();
    this.#live.clear();
    this.#paused = false;
  }

  async #track(animation: Animation): Promise<void> {
    this.#live.add(animation);
    if (this.#paused || !this.#visible) animation.pause();
    try {
      await animation.finished;
    } finally {
      this.#live.delete(animation);
    }
  }

  #sync(): void {
    const run = this.#visible && !this.#paused;
    for (const animation of [...this.#live]) {
      if (!run) animation.pause();
      else if (this.#reduced.matches && isMove(animation)) animation.finish();
      else animation.play();
    }
  }
}

/** Plays one scene at a time. A new scene ends the one before it. */
export function createScenes(stage: Stage): (scene: () => Promise<void>) => void {
  return (scene) => {
    stage.cancel();
    scene().catch((error: unknown) => {
      if (!isCancelled(error)) throw error;
    });
  };
}
