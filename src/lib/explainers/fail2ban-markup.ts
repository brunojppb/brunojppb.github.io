import { MAP_HEIGHT, pointOf, type Place } from './fail2ban-scene';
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
} from './fail2ban-sim';
import { at } from './geometry';
import { button, shell, slider } from './shell';
import { lane, legend } from './timeline-markup';

const node = (place: Place, name: string, detail: string): string =>
  `<div class="explain-node" data-node="${place}" style="transform:${at(pointOf(place))}"><span>${name}</span><span data-part="${place}">${detail}</span></div>`;

/** The first frame shows two finished hours without `recidive`. */
export function fail2ban(): string {
  const minutes = attack(SPEED.first, false, MINUTES);
  const last = minutes[MINUTES - 1];
  const week = inOneWeek(SPEED.first, false);
  const rows = Array.from({ length: MINUTES / PER_ROW }, (_, row) =>
    lane({
      name: `${Math.floor((row * PER_ROW) / 60)}:${String((row * PER_ROW) % 60).padStart(2, '0')}`,
      cells: minutes.slice(row * PER_ROW, (row + 1) * PER_ROW).map(cellOf),
    })
  ).join('');
  return shell({
    title: 'FAIL2BAN',
    clock: clockText(MINUTES),
    label: 'An attacker, a firewall and an SSH server, and a grid with one cell for each minute',
    stage: `<div class="explain-map" style="height:${MAP_HEIGHT}px"><svg aria-hidden="true" viewBox="0 0 100 ${MAP_HEIGHT}" preserveAspectRatio="none"><path d="M50 ${pointOf('attacker').y}V${pointOf('ssh').y}"/></svg><div aria-hidden="true" data-part="packets"></div>${node('attacker', 'ONE ATTACKER', `TRIES EVERY ${SPEED.first} MIN`)}${node('firewall', 'FIREWALL', firewallText(last))}${node('ssh', 'SSH SERVER', `COUNTED ${last.failures} OF ${MAX_RETRY}`)}</div>
<div aria-hidden="true" class="explain-minutes" style="--name:5ch;--lane:17px;--columns:${PER_ROW}">${rows}</div>
${legend([
      ['ok', 'REACHES SSH'],
      ['hit', 'BLOCKED'],
      ['quiet', 'NO TRY'],
    ])}
<div class="explain-stats"><span>PASSWORDS <span data-part="passwords">${passwords(minutes)}</span></span><span>BANS <span data-part="bans">${last.bans}</span></span></div>
<div class="explain-stats"><span>PASSWORDS IN 1 WEEK <span data-part="week">${week}</span></span></div>`,
    status: statusAt(minutes, MINUTES, false, week),
    controls:
      slider({
        action: 'every',
        label: 'ONE TRY EVERY',
        part: 'every',
        min: SPEED.min,
        max: SPEED.max,
        value: SPEED.first,
        text: `${SPEED.first} MIN`,
        spoken: `${SPEED.first} minute`,
      }) +
      button('start', 'START THE ATTACK', 'main') +
      button('recidive', 'TURN RECIDIVE ON') +
      button('play', 'PLAY') +
      button('step', '+1 MIN'),
    caption:
      'One cell is one minute, and a ban covers the next 10. Start the attack and watch the bans repeat. Then turn recidive on and compare the passwords in 1 week. Last, make the attacker slower: at one try every 3 minutes, Fail2Ban never counts 5 failures in 10 minutes. The counting follows Fail2Ban 1.0.2 and its default values.',
  });
}
