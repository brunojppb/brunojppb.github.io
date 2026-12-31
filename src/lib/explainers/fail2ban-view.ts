import { onAction, part, say } from './dom';
import { pointOf } from './fail2ban-scene';
import {
  attack,
  cellOf,
  clockText,
  firewallText,
  inOneWeek,
  MAX_RETRY,
  MINUTES,
  passwords,
  PER_ROW,
  SPEED,
  statusAt,
  summaryAt,
  type Minute,
} from './fail2ban-sim';
import { carry } from './packet';
import { createPlayer, replayActions } from './player';
import type { Stage } from './stage';

/** Real milliseconds for one minute. The first row is slow, so the reader can follow each try. */
const SLOW_MS = 300;
const FAST_MS = 70;

/** Sends one password as far as the firewall lets it. */
function send(stage: Stage, packets: HTMLElement, blocked: boolean): Promise<void> {
  // A still message waits half way. From the attacker to SSH, that is behind the firewall.
  const from = stage.reduced && !blocked ? 'firewall' : 'attacker';
  return carry(stage, packets, 'LOGIN', [pointOf(from), pointOf(blocked ? 'firewall' : 'ssh')]);
}

export function mountFail2ban(root: HTMLElement): void {
  let every = SPEED.first;
  let recidive = false;
  let minutes = attack(every, recidive, MINUTES);
  let week = inOneWeek(every, recidive);
  let shown = MINUTES;
  let single = false;
  const packets = part(root, 'packets');
  const cells = [...root.querySelectorAll<HTMLElement>('.explain-minutes [data-cell]')];

  const atEnd = () => shown >= MINUTES;

  const { stage, runner } = createPlayer(root, async () => {
    if (atEnd()) return;
    const { tries, blockedBy }: Minute = minutes[shown];
    const slow = single || shown < PER_ROW;
    await Promise.all([
      stage.wait(slow ? SLOW_MS : FAST_MS),
      slow && tries ? send(stage, packets, blockedBy !== null) : undefined,
    ]);
    shown++;
    render(slow ? statusAt : summaryAt);
  });

  function render(text = statusAt): void {
    const seen = minutes.slice(0, shown);
    const last = seen.at(-1);
    cells.forEach((cell, minute) => {
      cell.dataset.cell = minute < shown ? cellOf(minutes[minute]) : '';
    });
    const firewall = firewallText(last);
    part(root, 'firewall').textContent = firewall;
    root.querySelector<HTMLElement>('[data-node="firewall"]')!.dataset.active = String(firewall !== 'OPEN');
    part(root, 'attacker').textContent = `TRIES EVERY ${every} MIN`;
    part(root, 'ssh').textContent = `COUNTED ${last?.failures ?? 0} OF ${MAX_RETRY}`;
    part(root, 'passwords').textContent = String(passwords(seen));
    part(root, 'bans').textContent = String(last?.bans ?? 0);
    part(root, 'week').textContent = week;
    part(root, 'clock').textContent = clockText(shown);
    say(root, text(minutes, shown, recidive, week));
  }

  /** A changed setting shows its whole result at once, so two settings are easy to compare. */
  function change(): void {
    runner.reset();
    minutes = attack(every, recidive, MINUTES);
    week = inOneWeek(every, recidive);
    shown = MINUTES;
    render();
  }

  function rewind(): void {
    runner.reset();
    shown = 0;
    render();
  }

  const replay = replayActions(root, runner, { atEnd, rewind });

  onAction(root, {
    start() {
      single = false;
      replay.start();
    },
    play() {
      single = false;
      replay.play();
    },
    step() {
      single = true;
      replay.step();
    },
    recidive() {
      recidive = !recidive;
      root.querySelector('[data-do="recidive"]')!.textContent = `TURN RECIDIVE ${recidive ? 'OFF' : 'ON'}`;
      change();
    },
  });

  root.querySelector<HTMLInputElement>('[data-do="every"]')!.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    every = Number(input.value);
    part(root, 'every').textContent = `${every} MIN`;
    input.setAttribute('aria-valuetext', `${every} ${every === 1 ? 'minute' : 'minutes'}`);
    change();
  });
}
