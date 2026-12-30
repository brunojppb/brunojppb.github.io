export type NodeId = 'phone' | 'public-dns' | 'adguard' | 'cloudflare' | 'traefik' | 'immich';

export interface Setting {
  place: 'home' | 'away';
  /** True when the router gives AdGuard to the devices as their DNS server. */
  splitDns: boolean;
}

export interface Message {
  from: NodeId;
  to: NodeId;
  label: string;
  /** True when the message uses the internet. */
  internet: boolean;
  status: string;
}

export const HOSTNAME = 'i.yourdomain.com';
export const SERVER_IP = '10.0.0.53';
/** Nodes outside the house. A phone that is away talks only to these. */
const OUTSIDE = new Set<NodeId>(['public-dns', 'cloudflare']);

export const FIRST_SETTING: Setting = { place: 'home', splitDns: true };

const usesAdGuard = ({ place, splitDns }: Setting): boolean => place === 'home' && splitDns;

/** The address that the DNS server of the phone gives for `HOSTNAME`. */
export const answerFor = (setting: Setting): string => (usesAdGuard(setting) ? SERVER_IP : 'CLOUDFLARE IP');

/** Every message of one visit to the photos, in order. */
export function visit(setting: Setting): Message[] {
  const local = usesAdGuard(setting);
  const dns: NodeId = local ? 'adguard' : 'public-dns';
  const dnsName = local ? 'AdGuard' : 'Public DNS';
  const send = (from: NodeId, to: NodeId, label: string, status: string): Message => ({
    from,
    to,
    label,
    internet: OUTSIDE.has(from) || OUTSIDE.has(to),
    status,
  });

  const request = [
    ...(local
      ? [send('phone', 'traefik', 'GET', 'The phone calls the home server directly, over HTTPS.')]
      : [
          send('phone', 'cloudflare', 'GET', 'The phone calls Cloudflare, over HTTPS.'),
          send('cloudflare', 'traefik', 'GET', 'Cloudflare sends the request through the tunnel.'),
        ]),
    send('traefik', 'immich', 'GET', 'Traefik passes the request to Immich.'),
  ];
  const response = request
    .toReversed()
    .map(({ from, to }) => send(to, from, 'PHOTOS', 'The photos go back the same way.'));

  return [
    send('phone', dns, 'DNS QUERY', `The phone asks ${local ? dnsName : 'public DNS'} for the IP of ${HOSTNAME}.`),
    send(dns, 'phone', local ? SERVER_IP : 'CF IP', `${dnsName} answers with ${local ? `the home server: ${SERVER_IP}` : 'an IP of Cloudflare'}.`),
    ...request,
    ...response,
  ];
}

/** Counts for the first `shown` messages. */
export function totals(messages: Message[], shown: number): { home: number; internet: number } {
  const internet = messages.slice(0, shown).filter((m) => m.internet).length;
  return { home: shown - internet, internet };
}

/** The result of a complete visit. It names the setting, so two results never read the same. */
export function resultText({ place, splitDns }: Setting, messages: Message[]): string {
  const { internet } = totals(messages, messages.length);
  const result = internet === 0 ? 'no message' : `${internet} of ${messages.length} messages`;
  return `${place === 'home' ? 'At home' : 'Away'}, split DNS ${splitDns ? 'on' : 'off'}: ${result} used the internet.`;
}
