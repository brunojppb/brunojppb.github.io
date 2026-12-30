import { onAction, part, say } from './dom';
import { createPlayer, replayActions } from './player';
import { EASE, isCancelled } from './stage';
import { at, detailOf, isUsed, linkPaths, pointOf, route, type Point } from './split-dns-scene';
import { answerFor, FIRST_SETTING, resultText, totals, visit, type Message, type NodeId, type Setting } from './split-dns-sim';

const WALK_MS = 500;
/** Time to read each message after it arrives. */
const READ_MS = 450;
/** Width in pixels that stands for the map when a trip gets its duration. */
const NOMINAL_WIDTH = 340;

const distance = (a: Point, b: Point): number => (Math.abs(a.x - b.x) / 100) * NOMINAL_WIDTH + Math.abs(a.y - b.y);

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
    await carry(message);
    shown++;
    render();
    activate(message.to);
    // Before the wait: a press during it can start the next visit.
    if (atEnd()) say(root, resultText(setting, messages));
    await stage.wait(READ_MS);
  });

  /** Moves one message along its line. */
  async function carry(message: Message): Promise<void> {
    const points = route(message, setting);
    const legs = points.slice(1).map((p, i) => distance(points[i], p));
    const length = legs.reduce((sum, leg) => sum + leg, 0);
    const packet = document.createElement('span');
    packet.className = 'explain-packet';
    packet.textContent = message.label;
    // Without motion, the message waits on its line, where no box covers it.
    const [a, b, c] = points;
    packet.style.transform = at(stage.reduced ? (c ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) : points.at(-1)!);
    packets.append(packet);
    try {
      if (stage.reduced) await stage.wait(READ_MS);
      let done = 0;
      const frames = points.map((p, i) => ({ transform: at(p), offset: i ? (done += legs[i - 1]) / length : 0 }));
      await stage.play(packet, frames, { duration: Math.min(900, 400 + length), easing: EASE });
    } finally {
      packet.remove();
    }
  }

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
