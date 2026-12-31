import { build, secondsOf, totalSeconds, type Edit, type Order, type Step, type StepId } from './docker-layers-sim';

export const ORDERS: { id: Order; name: string }[] = [
  { id: 'code', name: 'CODE FIRST' },
  { id: 'packages', name: 'PACKAGES FIRST' },
];
export const FIRST_EDIT: Edit = 'code';

/** The short form of each instruction. */
export const COMMAND: Record<StepId, string> = {
  node: 'FROM node',
  manifest: 'COPY package.json',
  copy: 'COPY . /app',
  install: 'RUN npm install',
  build: 'RUN npm run build',
  app: 'COPY --from=build',
  config: 'COPY nginx.conf',
};

const EDITED: Record<Edit, string> = {
  code: 'App.js',
  package: 'package.json',
  nginx: 'nginx.conf',
  none: 'NOTHING',
};
export const clockText = (edit: Edit): string => `CHANGED ${EDITED[edit]}`;

export const startText = (edit: Edit): string => `${edit === 'none' ? 'Nothing' : EDITED[edit]} changed. Both orders build again.`;

const time = (seconds: number): string => (seconds === 0 ? '<1s' : `${seconds}s`);

export const resultText = ({ id, cached }: Step): string => (cached ? 'CACHED' : time(secondsOf(id)));
export const totalText = (order: Order, edit: Edit): string => `TOTAL ${time(totalSeconds(order, edit))}`;

/** What the reader learns from a build. */
export function outcomeText(edit: Edit): string {
  const slow = ORDERS.filter(({ id }) => build(id, edit).flat().some((step) => step.id === 'install' && !step.cached));
  if (slow.length === 0) return 'Every step comes from the cache, in both orders.';
  const [first] = slow;
  if (slow.length === ORDERS.length) return `Both orders install all the packages again: ${time(totalSeconds(first.id, edit))} each.`;
  const other = ORDERS.find((order) => order !== first)!;
  return `${first.name} installs all the packages again: ${time(totalSeconds(first.id, edit))}. ${other.name}: ${time(totalSeconds(other.id, edit))}.`;
}

/** The length of the bar of a step, as a percentage of the slowest step. */
export const barPercent = (id: StepId): number => Math.max(2, (secondsOf(id) / secondsOf('install')) * 100);
