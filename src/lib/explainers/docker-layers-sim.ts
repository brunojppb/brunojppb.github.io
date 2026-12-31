/** What changed since the last build. */
export type Edit = 'code' | 'package' | 'nginx' | 'none';
/** What the Dockerfile copies first. */
export type Order = 'code' | 'packages';
export type StepId = 'node' | 'manifest' | 'copy' | 'install' | 'build' | 'app' | 'config';

const STAGES: Record<Order, StepId[][]> = {
  code: [
    ['node', 'copy', 'install', 'build'],
    ['app', 'config'],
  ],
  packages: [
    ['node', 'manifest', 'install', 'copy', 'build'],
    ['app', 'config'],
  ],
};

/** The edits that change the files of a step. The compiled app changes only with the code. */
const CHANGED_BY: Partial<Record<StepId, Edit[]>> = {
  manifest: ['package'],
  copy: ['code', 'package', 'nginx'],
  app: ['code'],
  config: ['nginx'],
};

/** Medians of real builds. The other steps took less than a second. */
const SECONDS: Partial<Record<StepId, number>> = { install: 20, build: 3 };

export const secondsOf = (id: StepId): number => SECONDS[id] ?? 0;

export interface Step {
  id: StepId;
  cached: boolean;
}

/** The steps of each stage. A step runs when its files changed, or when a step before it in its stage ran. */
export function build(order: Order, edit: Edit): Step[][] {
  return STAGES[order].map((stage) => {
    let cached = true;
    return stage.map((id) => {
      cached &&= !CHANGED_BY[id]?.includes(edit);
      return { id, cached };
    });
  });
}

/** How long a build takes. */
export const totalSeconds = (order: Order, edit: Edit): number =>
  build(order, edit)
    .flat()
    .reduce((sum, { id, cached }) => sum + (cached ? 0 : secondsOf(id)), 0);
