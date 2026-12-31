import type { Point } from './geometry';
import { at } from './geometry';
import { blocked, replay, type Lane, type Repo, type Step, type Support } from './git-flow-sim';

/** Commits that fit on the screen. Older ones leave on the left. */
const COLUMNS = 12;
const LANE_HEIGHT = 38;
export const LANES: Lane[] = ['master', 'hotfix', 'release', 'develop', 'feature'];
/** Room for two rows of tags above master. */
const TOP = 30;
export const GRAPH_HEIGHT = TOP + LANES.length * LANE_HEIGHT;

/** A complete cycle: two features, a release and a hotfix. */
export const FIRST_REPO: Repo = replay(['feature', 'feature', 'release', 'feature', 'release', 'hotfix', 'hotfix', 'feature']);

export const yOf = (lane: Lane): number => TOP + (LANES.indexOf(lane) + 0.5) * LANE_HEIGHT;

/** The width of a column in percent. The last label needs some room on its right. */
export const COLUMN_WIDTH = 100 / (COLUMNS + 0.7);

/** The first commit on the screen. */
export const firstColumn = (repo: Repo): number => Math.max(0, repo.commits.length - COLUMNS);

const pointOf = (repo: Repo, commit: number, first: number): Point => ({
  x: (commit - first + 0.5) * COLUMN_WIDTH,
  y: yOf(repo.commits[commit].lane),
});

/** The corners from a parent to its child. A new branch turns before its first commit, so it never touches the line of a merge. */
export function route(repo: Repo, parent: number, child: number, first = firstColumn(repo), edge = LEFT_EDGE): Point[] {
  const [a, b] = [pointOf(repo, parent, first), pointOf(repo, child, first)];
  if (a.y === b.y) return visiblePart([a, b], edge);
  const turn = repo.commits[child].parents.length === 1 ? b.x - COLUMN_WIDTH / 2 : b.x;
  return visiblePart([a, { x: turn, y: a.y }, { x: turn, y: b.y }, b], edge);
}

const LEFT_EDGE = -2;

/** The part of a line from the left edge of the screen. */
function visiblePart(corners: Point[], edge: number): Point[] {
  const start = Math.max(0, corners.findIndex(({ x }) => x > edge) - 1);
  const [from, ...rest] = corners.slice(start);
  return [{ ...from, x: Math.max(edge, from.x) }, ...rest];
}

/** `leaving` is the number of old columns that a slide still shows on the left. */
export function graphMarkup(repo: Repo, first = firstColumn(repo), leaving = 0): string {
  const edge = LEFT_EDGE - leaving * COLUMN_WIDTH;
  const newest = repo.commits.length - 1;
  const visible = repo.commits.map((commit, i) => ({ ...commit, i })).filter(({ i }) => i >= first - leaving);
  const lines = visible.flatMap(({ i, parents }) =>
    parents.map((parent) => {
      const corners = route(repo, parent, i, first, edge).map(({ x, y }) => `${x} ${y}`);
      return `<path d="M${corners.join('L')}"/>`;
    })
  );
  const commits = visible.map(
    ({ i, tag, parents }) => `<span class="explain-commit" data-merge="${parents.length > 1}" data-active="${i === newest}" style="transform:${at(pointOf(repo, i, first))}">${tag ? `<span data-high="${repo.commits[i - 2]?.tag !== undefined}">${tag}</span>` : ''}</span>`
  );
  return `<svg aria-hidden="true" viewBox="0 0 100 ${GRAPH_HEIGHT}" preserveAspectRatio="none">${lines.join('')}</svg>${commits.join('')}`;
}

export const KINDS: Support[] = ['feature', 'release', 'hotfix'];
/** What the command line shows when no press made a commit. */
export const OVERVIEW = ['git log --graph --all'];

export const actionText = (repo: Repo, kind: Support): string => `${repo.names[kind] ? 'MERGEAR' : 'CRIAR'} ${kind.toUpperCase()}`;

export const FIRST_TEXT = 'Um ciclo completo: duas features, uma release e um hotfix.';
export const RESTART_TEXT = 'A versão 1.1.5 está em produção. Crie a primeira feature.';

const CREATED: Record<Support, string> = {
  feature: 'nasce de develop.',
  release: 'nasce de develop. Nela só entram correções.',
  hotfix: 'nasce de master. O trabalho em develop continua.',
};

/** What a step did. `before` is the repository before the press, where the branch still has its name. */
export function stepText({ from, to, commands }: Step, before: Repo): string {
  if (from === 'master' || from === 'develop') return `${commands[0].split(' ')[3]} ${CREATED[to as Support]}`;
  const name = before.names[from]!;
  if (to === 'master') return `${name} entra em master com uma tag. Está em produção.`;
  if (to === 'release') return `${name} entrou em master e em ${before.names.release}, mas não em develop.`;
  if (from === 'feature') return `${name} entra em develop. Ainda não está em produção.`;
  return `${name} entrou em master e em develop, com as correções.`;
}

export function blockedText(repo: Repo, kind: Support): string | null {
  const reason = blocked(repo, kind);
  if (reason === 'nothing-new') return 'develop não tem feature nova. Mergeie uma feature primeiro.';
  if (reason === 'hotfix-first') return `Mergeie ${repo.names.hotfix} primeiro. A correção também entra na release.`;
  return null;
}
