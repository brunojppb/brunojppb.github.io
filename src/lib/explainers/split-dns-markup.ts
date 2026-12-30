import { at } from './geometry';
import { button, shell } from './shell';
import { detailOf, HOUSE_TOP, isUsed, linkPaths, MAP_HEIGHT, NODES, pointOf } from './split-dns-scene';
import { answerFor, FIRST_SETTING, HOSTNAME, resultText, totals, visit } from './split-dns-sim';

/** The first frame shows a finished visit from home. */
export function splitDns(): string {
  const messages = visit(FIRST_SETTING);
  const { home, internet } = totals(messages, messages.length);
  const nodes = NODES.map(
    ({ id, name }) =>
      `<div class="explain-node" data-node="${id}" data-used="${isUsed(id, messages)}" data-active="${id === 'phone'}" style="transform:${at(pointOf(id, FIRST_SETTING))}"><span>${name}</span><span data-part="detail">${detailOf(id, FIRST_SETTING, messages)}</span></div>`
  ).join('');
  return shell({
    title: 'ONE URL',
    clock: 'SPLIT DNS ON',
    label: 'The phone, the DNS servers and the home server',
    stage: `<div class="explain-address"><span>https://${HOSTNAME}</span><span>→ <span data-part="answer">${answerFor(FIRST_SETTING)}</span></span></div>
<div class="explain-map" style="height:${MAP_HEIGHT}px"><span class="explain-zone">INTERNET</span><div class="explain-house" style="top:${HOUSE_TOP}px"><span>HOME NETWORK</span></div><svg aria-hidden="true" viewBox="0 0 100 ${MAP_HEIGHT}" preserveAspectRatio="none" data-part="links">${linkPaths(messages, FIRST_SETTING, messages.length)}</svg><div aria-hidden="true" data-part="packets"></div>${nodes}</div>
<div class="explain-stats"><span>AT HOME <span data-part="home">${home}</span></span><span>OVER THE INTERNET <span data-part="internet">${internet}</span></span></div>`,
    status: resultText(FIRST_SETTING, messages),
    controls:
      button('start', 'OPEN THE PHOTOS', 'main') +
      button('split', 'TURN SPLIT DNS OFF') +
      button('place', 'GO OUT') +
      button('play', 'PLAY') +
      button('step', '+1'),
    caption:
      'Open the photos and count the messages that use the internet. Then turn split DNS off: the phone is still at home, but it goes through Cloudflare. Go out: the same URL works, and split DNS changes nothing. One request stands for all the photos. The figure leaves out cloudflared, DNS caches and the TLS handshake.',
  });
}
