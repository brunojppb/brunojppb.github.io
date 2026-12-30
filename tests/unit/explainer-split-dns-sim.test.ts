import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detailOf, HOUSE_TOP, isUsed, NODES, pointOf, route } from '../../src/lib/explainers/split-dns-scene';
import { answerFor, HOSTNAME, resultText, SERVER_IP, totals, visit, type Setting } from '../../src/lib/explainers/split-dns-sim';

const POST = fs.readFileSync('src/content/posts/https-for-your-homelab.md', 'utf8');
const HOME: Setting = { place: 'home', splitDns: true };
const HOME_OFF: Setting = { place: 'home', splitDns: false };
const AWAY: Setting = { place: 'away', splitDns: true };
const AWAY_OFF: Setting = { place: 'away', splitDns: false };
const ALL = [HOME, HOME_OFF, AWAY, AWAY_OFF];

const script = (setting: Setting) => visit(setting).map((m) => [m.label, m.internet, m.status]);
const BACK = 'The photos go back the same way.';
const THROUGH_CLOUDFLARE = [
  ['DNS QUERY', true, 'The phone asks public DNS for the IP of i.yourdomain.com.'],
  ['CF IP', true, 'Public DNS answers with an IP of Cloudflare.'],
  ['GET', true, 'The phone calls Cloudflare, over HTTPS.'],
  ['GET', true, 'Cloudflare sends the request through the tunnel.'],
  ['GET', false, 'Traefik passes the request to Immich.'],
  ['PHOTOS', false, BACK],
  ['PHOTOS', true, BACK],
  ['PHOTOS', true, BACK],
];

it('uses the name, the address and the ports from the post', () => {
  const port = (id: string) => NODES.find((n) => n.id === id)!.detail;
  expect(POST).toContain(`${SERVER_IP}    ${HOSTNAME}`);
  expect(POST).toContain(`"${SERVER_IP}${port('adguard')}:53/udp"`);
  expect(POST).toMatch(new RegExp(`websecure:\\s+address: "${port('traefik')}"`));
  expect(POST).toContain(`loadbalancer.server.port=${port('immich')!.slice(1)}`);
});

describe('a visit', () => {
  it('stays in the house at home with split DNS', () => {
    expect(script(HOME)).toEqual([
      ['DNS QUERY', false, 'The phone asks AdGuard for the IP of i.yourdomain.com.'],
      ['10.0.0.53', false, 'AdGuard answers with the home server: 10.0.0.53.'],
      ['GET', false, 'The phone calls the home server directly, over HTTPS.'],
      ['GET', false, 'Traefik passes the request to Immich.'],
      ['PHOTOS', false, BACK],
      ['PHOTOS', false, BACK],
    ]);
  });

  it('goes through Cloudflare in every other setting', () => {
    for (const setting of [HOME_OFF, AWAY, AWAY_OFF]) expect(script(setting)).toEqual(THROUGH_CLOUDFLARE);
  });

  it('is one chain that starts and ends at the phone', () => {
    for (const setting of ALL) {
      const messages = visit(setting);
      expect(messages[0].from).toBe('phone');
      expect(messages.at(-1)!.to).toBe('phone');
      messages.slice(1).forEach((m, i) => expect(m.from).toBe(messages[i].to));
    }
  });

  it('counts each message once', () => {
    for (const setting of ALL) {
      const messages = visit(setting);
      for (let shown = 0; shown <= messages.length; shown++) {
        const { home, internet } = totals(messages, shown);
        expect(home + internet).toBe(shown);
      }
    }
  });

  it('has a result that names its setting', () => {
    expect(ALL.map((setting) => resultText(setting, visit(setting)))).toEqual([
      'At home, split DNS on: no message used the internet.',
      'At home, split DNS off: 6 of 8 messages used the internet.',
      'Away, split DNS on: 6 of 8 messages used the internet.',
      'Away, split DNS off: 6 of 8 messages used the internet.',
    ]);
    expect(ALL.map(answerFor)).toEqual([SERVER_IP, 'CLOUDFLARE IP', 'CLOUDFLARE IP', 'CLOUDFLARE IP']);
  });
});

describe('the map', () => {
  it('says NOT USED for each node that no message touches, and for no other', () => {
    for (const setting of ALL) {
      const messages = visit(setting);
      for (const { id } of NODES) expect(detailOf(id, setting, messages) === 'NOT USED').toBe(!isUsed(id, messages));
      expect(detailOf('phone', setting, messages)).toBe(setting.place === 'home' ? 'AT HOME' : 'AWAY');
    }
  });

  it('draws in the house only what is in the house', () => {
    const inside = (setting: Setting) => NODES.filter(({ id }) => pointOf(id, setting).y > HOUSE_TOP).map((n) => n.id);
    expect(inside(HOME)).toEqual(['phone', 'adguard', 'traefik', 'immich']);
    expect(inside(AWAY)).toEqual(['adguard', 'traefik', 'immich']);
  });

  it('sends an answer back along the line of its question', () => {
    for (const setting of ALL) {
      const [question, answer] = visit(setting);
      expect(route(answer, setting)).toEqual(route(question, setting).toReversed());
    }
  });
});
