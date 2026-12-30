import { LOCK_MACHINE, type Signal, type State } from './lock-machine';
import { RENEW_SECONDS, RETRY_SECONDS } from './lock-sim';
import { BLANK } from './scenes';

export type Point = readonly [x: number, y: number];

interface EdgeLabel {
  text: string;
  at: Point;
  side: 'left' | 'right' | 'above' | 'below';
}

interface Edge {
  from: State;
  signals: Signal[];
  points: Point[];
  labels: EdgeLabel[];
}

/** Box centres, in percent of the chart. */
export const BOXES: Record<State, Point> = {
  idle: [20, 8],
  releasing_lock: [80, 8],
  acquiring_lock: [20, 36],
  cleanup: [80, 36],
  waiting_to_acquire_lock: [20, 64],
  working: [80, 64],
  pause_work: [20, 92],
  renew_lock: [80, 92],
};

export const EDGES: Edge[] = [
  {
    from: 'idle',
    signals: ['TRY_ACQUIRE_LOCK'],
    points: [[20, 15], [20, 29]],
    labels: [{ text: 'TRY_ACQUIRE_LOCK', at: [20, 22], side: 'right' }],
  },
  {
    from: 'acquiring_lock',
    signals: ['onError'],
    points: [[18, 43], [18, 57]],
    labels: [{ text: 'onError', at: [18, 50], side: 'left' }],
  },
  {
    from: 'waiting_to_acquire_lock',
    signals: ['after'],
    points: [[24, 57], [24, 43]],
    labels: [{ text: `after ${RETRY_SECONDS}s`, at: [24, 50], side: 'right' }],
  },
  {
    from: 'acquiring_lock',
    signals: ['onDone'],
    points: [[40, 38], [50, 38], [50, 64], [60, 64]],
    labels: [{ text: 'onDone', at: [50, 50], side: 'right' }],
  },
  {
    from: 'working',
    signals: ['after'],
    points: [[76, 71], [76, 85]],
    labels: [{ text: `after ${RENEW_SECONDS}s`, at: [76, 78], side: 'left' }],
  },
  {
    from: 'renew_lock',
    signals: ['onDone'],
    points: [[82, 85], [82, 71]],
    labels: [{ text: 'onDone', at: [82, 78], side: 'right' }],
  },
  {
    from: 'renew_lock',
    signals: ['onError'],
    points: [[60, 92], [40, 92]],
    labels: [{ text: 'onError', at: [50, 92], side: 'above' }],
  },
  {
    from: 'pause_work',
    signals: ['onDone', 'onError'],
    points: [[20, 85], [20, 71]],
    labels: [{ text: 'onDone<br>onError', at: [20, 78], side: 'right' }],
  },
  {
    from: 'cleanup',
    signals: ['onDone', 'onError'],
    points: [[80, 29], [80, 15]],
    labels: [{ text: 'onDone<br>onError', at: [80, 22], side: 'right' }],
  },
  {
    from: 'releasing_lock',
    signals: ['onDone', 'onError'],
    points: [[60, 8], [40, 8]],
    labels: [
      { text: 'onDone', at: [50, 8], side: 'above' },
      { text: 'onError', at: [50, 8], side: 'below' },
    ],
  },
];

/** STOP has no single source: every state answers it. */
export const STOP_STUB: Point[] = [[50, 33], [60, 33]];

/** The route the token takes for a signal. */
export function route(from: State, signal: Signal): Point[] {
  if (signal !== 'STOP') {
    return EDGES.find((e) => e.from === from && e.signals.includes(signal))?.points ?? [];
  }
  const [x, y] = BOXES[from];
  return [[x < 50 ? 40 : 60, y], [50, y], ...STOP_STUB];
}

/** What the machine's config says about a state, one row per line of the panel. */
export function definitionRows(state: State): { text: string; signal: string }[] {
  const { invoke, to } = LOCK_MACHINE[state];
  const rows = [
    { text: `invoke   ${invoke ?? '(nothing)'}`, signal: '' },
    ...Object.entries(to).map(([signal, target]) => ({
      text: `${(signal === 'TRY_ACQUIRE_LOCK' ? 'on TRY' : signal).padEnd(8)} → ${target}`,
      signal,
    })),
  ];
  return rows.length < 3 ? [...rows, { text: BLANK, signal: '' }] : rows;
}
