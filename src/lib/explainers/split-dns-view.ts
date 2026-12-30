import { onAction, part, say } from './dom';
import { at } from './geometry';
import { carry, READ_MS } from './packet';
import { createPlayer, replayActions } from './player';
import { EASE, isCancelled } from './stage';
import { detailOf, isUsed, linkPaths, pointOf, route } from './split-dns-scene';
import { answerFor, FIRST_SETTING, resultText, totals, visit, type NodeId, type Setting } from './split-dns-sim';

const WALK_MS = 500;

export function mountSplitDns(root: HTMLElement): void {
  let setting: Setting = FIRST_SETTING;
  let messages = visit(setting);
  let shown = messages.length;
  const packets = part(root, 'packets');
  const nodes = [...root.querySelectorAll<HTMLElement>('[data-node]')].map((el) => ({
    el,
    id: el.dataset.node as NodeId,
    detail: part(el, 'detail'),
  }));
  const phone = nodes.find((n) => n.id === 'phone')!.el;

  const atEnd = () => shown >= messages.length;

  const { stage, runner } = createPlayer(root, async () => {
    if (atEnd()) return;
    const message = messages[shown];
    say(root, message.status);
    activate(message.from);
    await carry(stage, packets, message.label, route(message, setting));
    shown++;
    render();
    activate(message.to);
    // Before the wait: a press during it can start the next visit.
    if (atEnd()) say(root, resultText(setting, messages));
    await stage.wait(READ_MS);
  });

  function activate(id: NodeId): void {
    for (const node of nodes) node.el.dataset.active = String(node.id === id);
  }

  function render(): void {
    for (const { el, id, detail } of nodes) {
      el.dataset.used = String(isUsed(id, messages));
      detail.textContent = detailOf(id, setting, messages);
    }
    const { home, internet } = totals(messages, shown);
    part(root, 'home').textContent = String(home);
    part(root, 'internet').textContent = String(internet);
    part(root, 'answer').textContent = shown >= 2 ? answerFor(setting) : '?';
    root.querySelector('[data-part="links"]')!.innerHTML = linkPaths(messages, setting, shown);
  }

  /** Stops the motion and shows the first `count` messages. */
  function show(count: number): void {
    runner.reset();
    shown = count;
    render();
    activate('phone');
  }

  /** A changed setting shows its whole result at once, so two settings are easy to compare. */
  function change(next: Setting): void {
    setting = next;
    messages = visit(setting);
    show(messages.length);
    say(root, resultText(setting, messages));
    part(root, 'clock').textContent = `SPLIT DNS ${setting.splitDns ? 'ON' : 'OFF'}`;
    root.querySelector('[data-do="split"]')!.textContent = `TURN SPLIT DNS ${setting.splitDns ? 'OFF' : 'ON'}`;
    root.querySelector('[data-do="place"]')!.textContent = setting.place === 'home' ? 'GO OUT' : 'GO HOME';
  }

  async function walk(): Promise<void> {
    const from = phone.style.transform;
    phone.style.transform = at(pointOf('phone', setting));
    await stage.play(phone, [{ transform: from }, { transform: phone.style.transform }], { duration: WALK_MS, easing: EASE });
  }

  onAction(root, {
    ...replayActions(root, runner, { atEnd, rewind: () => show(0) }),
    split() {
      change({ ...setting, splitDns: !setting.splitDns });
    },
    place() {
      change({ ...setting, place: setting.place === 'home' ? 'away' : 'home' });
      // The next press cancels the walk. The phone is already at its place.
      walk().catch((error: unknown) => {
        if (!isCancelled(error)) throw error;
      });
    },
  });
}
