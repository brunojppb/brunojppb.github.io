interface Lane {
  name: string;
  /** The result of each column. */
  cells: string[];
}

interface Timeline {
  lanes: Lane[];
  laneHeight: number;
  seconds: number;
  /** Seconds between two labels on the axis. */
  every: number;
}

/** One named row of cells. */
export const lane = ({ name, cells }: Lane): string =>
  `<div class="explain-lane"><span>${name}</span><span class="explain-cells">${cells.map((c) => `<i data-cell="${c}"></i>`).join('')}</span></div>`;

/** Lanes of cells above an axis in seconds, with a playhead. */
export function timeline({ lanes, laneHeight, seconds, every }: Timeline): string {
  const axis = Array.from({ length: seconds / every + 1 }, (_, i) => i * every)
    .map((s) => `<span style="left:${(s / seconds) * 100}%">${s}s</span>`)
    .join('');
  const nameWidth = Math.max(...lanes.map(({ name }) => name.length)) + 1;
  return `<div aria-hidden="true" class="explain-timeline" style="--name:${nameWidth}ch;--lane:${laneHeight}px;--columns:${lanes[0].cells.length}">${lanes.map(lane).join('')}<div class="explain-track" data-part="track"><span class="explain-playhead" data-part="playhead"></span></div><div class="explain-axis">${axis}</div></div>`;
}

/** Names the shape of each result. */
export const legend = (entries: [cell: string, text: string][]): string =>
  `<div aria-hidden="true" class="explain-legend">${entries.map(([cell, text]) => `<span><i data-cell="${cell}"></i>${text}</span>`).join('')}</div>`;
