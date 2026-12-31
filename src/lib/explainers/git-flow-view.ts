import { onAction, part, say } from './dom';
import {
  actionText,
  blockedText,
  COLUMN_WIDTH,
  FIRST_REPO,
  firstColumn,
  graphMarkup,
  KINDS,
  OVERVIEW,
  RESTART_TEXT,
  route,
  stepText,
} from './git-flow-scene';
import { blocked, NEW_REPO, press, tally, untagged, type Repo, type Step, type Support } from './git-flow-sim';
import { carry, READ_MS } from './packet';
import { createScenes, EASE, Stage } from './stage';

const SLIDE_MS = 300;
/** A tag needs more time than a label, because the version changes with it. */
const TAG_MS = 2 * READ_MS;

export function mountGitFlow(root: HTMLElement): void {
  const stage = new Stage(root);
  const play = createScenes(stage);
  const graph = part(root, 'graph');
  const packets = part(root, 'packets');
  let repo = FIRST_REPO;

  function show(now: Repo): void {
    graph.innerHTML = graphMarkup(now);
    part(root, 'clock').textContent = `PRODUÇÃO ${now.version}`;
    for (const [name, count] of Object.entries(tally(now))) part(root, name).textContent = String(count);
    for (const lane of root.querySelectorAll<HTMLElement>('[data-lane]')) {
      lane.dataset.open = String(now.heads[lane.dataset.lane as keyof Repo['heads']] !== undefined);
    }
  }

  function showActions(): void {
    for (const kind of KINDS) {
      const button = root.querySelector<HTMLElement>(`[data-do="${kind}"]`)!;
      button.textContent = actionText(repo, kind);
      button.dataset.listed = String(blocked(repo, kind) === null);
    }
  }

  function showCommands(commands: string[]): void {
    part(root, 'command').innerHTML = commands.map((command) => `<div>${command}</div>`).join('');
  }

  /** Makes room for the next commit when the screen is full. */
  async function slide(shown: Repo, first: number): Promise<void> {
    const columns = first - firstColumn(shown);
    if (columns === 0) return;
    graph.innerHTML = graphMarkup(shown, first, columns);
    await stage.play(graph, [{ transform: `translateX(${columns * COLUMN_WIDTH}cqw)` }, { transform: 'none' }], {
      duration: SLIDE_MS,
      easing: EASE,
    });
    graph.innerHTML = graphMarkup(shown, first);
  }

  async function showStep(step: Step, shown: Repo, before: Repo): Promise<void> {
    const child = step.repo.commits.length - 1;
    const parent = step.repo.commits[child].parents.at(-1)!;
    say(root, stepText(step, before));
    showCommands(step.commands.slice(0, 2));
    await slide(shown, firstColumn(step.repo));
    await carry(stage, packets, step.repo.commits[child].parents.length > 1 ? 'merge' : 'branch', route(step.repo, parent, child));
    const tagged = step.to === 'master';
    show(tagged ? untagged(step.repo, shown.version) : step.repo);
    await stage.wait(READ_MS);
    if (!tagged) return;
    showCommands(step.commands);
    show(step.repo);
    await stage.wait(TAG_MS);
  }

  function act(kind: Support): void {
    play(async () => {
      show(repo);
      const reason = blockedText(repo, kind);
      if (reason) {
        showCommands(OVERVIEW);
        say(root, reason);
        return;
      }
      const before = repo;
      const steps = press(repo, kind);
      // The state is final at the press, so a press during the motion starts from it.
      repo = steps.at(-1)!.repo;
      showActions();
      let shown = before;
      for (const step of steps) {
        await showStep(step, shown, before);
        shown = step.repo;
      }
    });
  }

  onAction(root, {
    feature: () => act('feature'),
    release: () => act('release'),
    hotfix: () => act('hotfix'),
    restart() {
      play(async () => {
        repo = NEW_REPO;
        show(repo);
        showActions();
        showCommands(OVERVIEW);
        say(root, RESTART_TEXT);
      });
    },
  });
}
