import { part } from './dom';
import { at, type Point } from './geometry';
import { createScenes, EASE, Stage } from './stage';

/** How long a reader needs for a short label. */
export const READ_MS = 450;
/** Width in pixels that stands for the map when a trip gets its duration. */
const NOMINAL_WIDTH = 340;

/** What a figure with nodes and messages needs to run. */
export function openMap(root: HTMLElement) {
  const stage = new Stage(root);
  return {
    stage,
    play: createScenes(stage),
    packets: part(root, 'packets'),
    nodes: [...root.querySelectorAll<HTMLElement>('[data-node]')],
  };
}

const distance = (a: Point, b: Point): number => (Math.abs(a.x - b.x) / 100) * NOMINAL_WIDTH + Math.abs(a.y - b.y);

/** The keyframes of a trip that stops half way, so a short line still shows its label. */
function withStop([a, b]: Point[], middle: Point, travel: number): Keyframe[] {
  const half = travel / 2 / (travel + READ_MS);
  return [
    { transform: at(a), easing: EASE },
    { transform: at(middle), offset: half },
    { transform: at(middle), offset: 1 - half, easing: EASE },
    { transform: at(b) },
  ];
}

/**
 * Moves a message along its line. Without motion, it waits on the line, where no box covers it.
 * `stop` is for a straight line that is short.
 */
export async function carry(stage: Stage, packets: HTMLElement, label: string, points: Point[], stop = false): Promise<void> {
  const legs = points.slice(1).map((p, i) => distance(points[i], p));
  const length = legs.reduce((sum, leg) => sum + leg, 0);
  const packet = document.createElement('span');
  packet.className = 'explain-packet';
  packet.textContent = label;
  // The corner in the middle, or the center of the part in the middle.
  const [a, b] = [points[Math.ceil(points.length / 2) - 1], points[Math.floor(points.length / 2)]];
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  packet.style.transform = at(stage.reduced ? middle : points.at(-1)!);
  packets.append(packet);
  try {
    if (stage.reduced) await stage.wait(READ_MS);
    const travel = Math.min(900, 400 + length);
    if (stop) {
      await stage.play(packet, withStop(points, middle, travel), { duration: travel + READ_MS });
      return;
    }
    let done = 0;
    const frames = points.map((p, i) => ({ transform: at(p), offset: i ? (done += legs[i - 1]) / length : 0 }));
    await stage.play(packet, frames, { duration: travel, easing: EASE });
  } finally {
    packet.remove();
  }
}
