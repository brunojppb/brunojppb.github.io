import { clockText, ORDERS, outcomeText, resultText, startText, totalText } from './docker-layers-scene';
import { build, secondsOf, type Edit, type Order, type Step } from './docker-layers-sim';
import { onAction, part, say } from './dom';
import { createScenes, Stage } from './stage';

/** One second of a real build. */
const SECOND_MS = 100;
/** A step that is too fast to see still shows for this long. */
const SHORT_MS = 40;

export function mountDockerLayers(root: HTMLElement): void {
  const stage = new Stage(root);
  const play = createScenes(stage);

  async function runStep(row: HTMLElement, step: Step): Promise<void> {
    if (!step.cached) {
      row.dataset.state = 'running';
      const duration = Math.max(SHORT_MS, secondsOf(step.id) * SECOND_MS);
      const bar = part(row, 'bar');
      await Promise.all([stage.wait(duration), stage.play(bar, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration })]);
    }
    row.dataset.state = step.cached ? 'cached' : 'ran';
    part(row, 'result').textContent = resultText(step);
  }

  async function runBuild(order: Order, edit: Edit): Promise<void> {
    const column = root.querySelector<HTMLElement>(`[data-order="${order}"]`)!;
    const rowOf = ({ id }: Step): HTMLElement => column.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
    const steps = build(order, edit).flat();
    for (const step of steps) {
      rowOf(step).dataset.state = 'waiting';
      part(rowOf(step), 'result').textContent = '';
    }
    part(column, 'total').textContent = 'BUILDING';
    await stage.wait(SHORT_MS);
    for (const step of steps) await runStep(rowOf(step), step);
    part(column, 'total').textContent = totalText(order, edit);
  }

  const edit = (kind: Edit) => (): void =>
    play(async () => {
      part(root, 'clock').textContent = clockText(kind);
      say(root, startText(kind));
      await Promise.all(ORDERS.map(({ id }) => runBuild(id, kind)));
      say(root, outcomeText(kind));
    });

  onAction(root, { code: edit('code'), package: edit('package'), nginx: edit('nginx'), none: edit('none') });
}
