import {
  ageText,
  callback,
  callText,
  CLOSED_TEXT,
  COVERED_TEXT,
  FIRST_RENDERS,
  heldText,
  LISTENERS_TEXT,
  OPEN_TEXT,
  openText,
  renderText,
  STOPS,
  tapText,
  verdictText,
  VERSIONS,
} from './click-away-scene';
import { bubblePath, inModal, NAMES, openModal, renderParent, tapOutside, type Box, type DomNode, type Renders } from './click-away-sim';
import { onAction, part, say } from './dom';
import { carry, READ_MS } from './packet';
import { isCancelled, Stage } from './stage';

/** Plays one scene at a time. A new scene ends the one before it. */
function createScenes(stage: Stage): (scene: () => Promise<void>) => void {
  return (scene) => {
    stage.cancel();
    scene().catch((error: unknown) => {
      if (!isCancelled(error)) throw error;
    });
  };
}

export function mountClickAwayTarget(root: HTMLElement): void {
  const stage = new Stage(root);
  const play = createScenes(stage);
  const page = part(root, 'page');
  const packets = part(root, 'packets');
  const boxes = [...page.querySelectorAll<HTMLElement>('[data-box]')];
  let open = true;
  let calls = 0;
  /** The target of the last tap that a listener heard. */
  let last: Box | null = null;
  /** The post listens to `pointerdown`, so a drag counts from where it starts. */
  let pressed: DomNode = 'overlay';

  function light(lit: DomNode | null): void {
    for (const box of boxes) box.dataset.active = String(box.dataset.box === lit);
  }

  function check(target = '-', contains = '-', result = '-'): void {
    part(root, 'target').textContent = target;
    part(root, 'contains').textContent = contains;
    part(root, 'result').textContent = result;
  }

  function showResult(target: Box): void {
    const inside = inModal(target);
    check(NAMES[target], String(inside), inside ? 'NOT CALLED' : 'CALLED');
    part(root, 'clock').textContent = `onClose() CALLS ${calls}`;
  }

  function render(): void {
    light(null);
    page.dataset.open = String(open);
    part(root, 'listener').textContent = open ? '1 LISTENER' : '0 LISTENERS';
    if (last) showResult(last);
  }

  async function bubble(target: Box): Promise<void> {
    const path = bubblePath(target);
    light(target);
    check(NAMES[target]);
    for (const [i, node] of path.slice(1).entries()) {
      await carry(stage, packets, 'pointerdown', [STOPS[path[i]], STOPS[node]], path.length === 2);
      light(node);
    }
  }

  async function showTap(target: Box): Promise<void> {
    await bubble(target);
    const inside = inModal(target);
    check(NAMES[target], String(inside));
    await stage.wait(READ_MS);
    showResult(target);
    say(root, verdictText(target));
    if (!inside) await carry(stage, packets, 'onClose()', [STOPS.document, STOPS.modal], true);
    render();
  }

  function tap(target: Box, text = tapText(target)): void {
    play(async () => {
      render();
      if (!open) {
        say(root, CLOSED_TEXT);
        return;
      }
      // The state is final at the press, so a press during the motion starts from it.
      if (!inModal(target)) {
        open = false;
        calls++;
      }
      last = target;
      say(root, text);
      await showTap(target);
    });
  }

  page.addEventListener('pointerdown', (event) => {
    pressed = ((event.target as Element).closest<HTMLElement>('[data-box]')?.dataset.box ?? 'document') as DomNode;
  });
  // A scroll that starts here is not a tap, so the figure waits for the click.
  page.addEventListener('click', () => (pressed === 'document' ? tap('overlay', COVERED_TEXT) : tap(pressed)));

  onAction(root, {
    outside: () => tap('overlay'),
    inside: () => tap('body'),
    open() {
      play(async () => {
        open = true;
        last = null;
        render();
        check();
        say(root, OPEN_TEXT);
      });
    },
  });
}

export function mountClickAwayCallback(root: HTMLElement): void {
  const stage = new Stage(root);
  const play = createScenes(stage);
  const packets = part(root, 'packets');
  const nodes = [...root.querySelectorAll<HTMLElement>('[data-node]')];
  let state = FIRST_RENDERS;
  /** The state at the last tap that the listeners heard. */
  let last: Renders | null = null;

  function light(...lit: string[]): void {
    for (const node of nodes) node.dataset.active = String(lit.includes(node.dataset.node!));
  }

  function showParent(): void {
    for (const node of nodes) if (node.dataset.node === 'parent') part(node, 'detail').textContent = `RENDER ${state.count}`;
    part(root, 'clock').textContent = `RENDER ${state.count}`;
  }

  function render(): void {
    light();
    showParent();
    for (const { id } of VERSIONS) {
      const node = nodes.find((n) => n.dataset.node === id)!;
      node.dataset.used = String(state.open);
      part(node, 'detail').textContent = heldText(state, id);
    }
    showCalls(last);
  }

  function showCalls(called: Renders | null): void {
    for (const { id } of VERSIONS) {
      const cell = root.querySelector<HTMLElement>(`[data-calls="${id}"]`)!;
      part(cell, 'called').textContent = called ? callback(called[id]) : '-';
      cell.dataset.old = String(called !== null && called.count > called[id]);
      part(cell, 'age').textContent = called ? ageText(called.count - called[id]) : '-';
    }
  }

  onAction(root, {
    outside() {
      play(async () => {
        render();
        if (!state.open) {
          say(root, CLOSED_TEXT);
          return;
        }
        const before = state;
        last = before;
        state = tapOutside(state);
        light('first', 'hook');
        showCalls(null);
        say(root, LISTENERS_TEXT);
        await Promise.all(
          VERSIONS.map(({ id, parent, modal }) => carry(stage, packets, callback(before[id]), [modal, parent], true))
        );
        showCalls(before);
        say(root, callText(before));
        light('parent');
        await stage.wait(READ_MS);
        render();
      });
    },
    render() {
      play(async () => {
        render();
        state = renderParent(state);
        showParent();
        light('parent');
        say(root, renderText(state));
        if (state.open) {
          await Promise.all(VERSIONS.map(({ parent, modal }) => carry(stage, packets, callback(state.count), [parent, modal], true)));
          render();
          light('hook');
        }
        await stage.wait(READ_MS);
        render();
      });
    },
    open() {
      play(async () => {
        const wasOpen = state.open;
        state = openModal(state);
        if (!wasOpen) last = null;
        render();
        say(root, wasOpen ? 'The modal is already open.' : openText(state));
      });
    },
  });
}
