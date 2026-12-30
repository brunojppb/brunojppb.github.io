import type { Message, NodeId, Setting } from './split-dns-sim';

/** `x` in percent of the width, `y` in pixels. */
export interface Point {
  x: number;
  y: number;
}

export const MAP_HEIGHT = 344;
/** The top border of the house. */
export const HOUSE_TOP = 140;

const PHONE: Record<Setting['place'], Point> = { home: { x: 17, y: 246 }, away: { x: 17, y: 88 } };

const FIXED: Record<Exclude<NodeId, 'phone'>, Point> = {
  'public-dns': { x: 50, y: 30 },
  cloudflare: { x: 83, y: 88 },
  adguard: { x: 50, y: 184 },
  traefik: { x: 83, y: 246 },
  immich: { x: 83, y: 314 },
};

export const NODES: { id: NodeId; name: string; detail?: string }[] = [
  { id: 'phone', name: 'PHONE' },
  { id: 'public-dns', name: 'PUBLIC DNS', detail: ':53' },
  { id: 'cloudflare', name: 'CLOUDFLARE', detail: 'TUNNEL' },
  { id: 'adguard', name: 'ADGUARD', detail: ':53' },
  { id: 'traefik', name: 'TRAEFIK', detail: ':443' },
  { id: 'immich', name: 'IMMICH', detail: ':2283' },
];

export const pointOf = (id: NodeId, { place }: Setting): Point => (id === 'phone' ? PHONE[place] : FIXED[id]);

/** The second line of a node. */
export function detailOf(id: NodeId, setting: Setting, messages: Message[]): string {
  if (id === 'phone') return setting.place === 'home' ? 'AT HOME' : 'AWAY';
  return isUsed(id, messages) ? NODES.find((n) => n.id === id)!.detail! : 'NOT USED';
}

export const isUsed = (id: NodeId, messages: Message[]): boolean => messages.some((m) => m.from === id || m.to === id);

/** The corners between two nodes. The phone side is vertical, so lines go around the other boxes. */
export function route({ from, to }: Message, setting: Setting): Point[] {
  const [a, b] = [pointOf(from, setting), pointOf(to, setting)];
  if (a.x === b.x || a.y === b.y) return [a, b];
  return [a, to === 'phone' ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, b];
}

/** `cqw` follows the width of the map, so nothing is measured. */
export const at = ({ x, y }: Point): string => `translate(calc(${x}cqw - 50%), calc(${y}px - 50%))`;

/** One line for each link of a visit. A message and its answer share a line. */
export function linkPaths(messages: Message[], setting: Setting, shown: number): string {
  return messages
    .map((m, i) => ({ m, lit: i < shown }))
    .filter(({ m }, i) => !messages.slice(0, i).some((e) => e.from === m.to && e.to === m.from))
    .map(({ m, lit }) => `<path data-lit="${lit}" d="${route(m, setting).map(({ x, y }, i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')}"/>`)
    .join('');
}
