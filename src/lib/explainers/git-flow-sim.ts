export type Support = 'feature' | 'release' | 'hotfix';
export type Lane = 'master' | 'develop' | Support;

interface Commit {
  lane: Lane;
  /** Positions in the history. The first parent is the branch that receives a merge. */
  parents: number[];
  tag?: string;
}

/** A repository. A commit is its position in `commits`, which is also its place in time. */
export interface Repo {
  commits: Commit[];
  /** The last commit of each branch that exists. */
  heads: { master: number; develop: number } & Partial<Record<Support, number>>;
  /** The names of the open support branches. */
  names: Partial<Record<Support, string>>;
  version: string;
  /** How many feature branches existed so far. */
  features: number;
}

/** One commit, and the commands that made it. */
export interface Step {
  repo: Repo;
  from: Lane;
  to: Lane;
  commands: string[];
}

/** Production runs 1.1.5, and develop has its first commit. */
export const NEW_REPO: Repo = {
  commits: [
    { lane: 'master', parents: [], tag: '1.1.5' },
    { lane: 'develop', parents: [0] },
  ],
  heads: { master: 0, develop: 1 },
  names: {},
  version: '1.1.5',
  features: 0,
};

/** Where each support branch starts. */
const BASE: Record<Support, 'master' | 'develop'> = { feature: 'develop', release: 'develop', hotfix: 'master' };

function nextVersion(version: string, kind: 'release' | 'hotfix'): string {
  const [major, minor, patch = 0] = version.split('.').map(Number);
  return kind === 'release' ? `${major}.${minor + 1}` : `${major}.${minor}.${patch + 1}`;
}

function add(repo: Repo, commit: Commit): Repo {
  const heads = { ...repo.heads, [commit.lane]: repo.commits.length };
  return { ...repo, commits: [...repo.commits, commit], heads, version: commit.tag ?? repo.version };
}

/** Creates a support branch, with one commit on it. */
function create(repo: Repo, kind: Support): Step[] {
  const features = repo.features + Number(kind === 'feature');
  const name = `${kind}-${kind === 'feature' ? features : nextVersion(repo.version, kind)}`;
  const base = BASE[kind];
  const next = add({ ...repo, features, names: { ...repo.names, [kind]: name } }, { lane: kind, parents: [repo.heads[base]] });
  return [{ repo: next, from: base, to: kind, commands: [`git checkout -b ${name} ${base}`] }];
}

/** The branches that receive a support branch, in order. An open release takes the place of develop for a hotfix. */
function targets(repo: Repo, kind: Support): Lane[] {
  if (kind === 'feature') return ['develop'];
  return ['master', kind === 'hotfix' && repo.names.release ? 'release' : 'develop'];
}

/** Merges a support branch into its targets, then deletes it. */
function finish(repo: Repo, kind: Support): Step[] {
  const name = repo.names[kind]!;
  const source = repo.heads[kind]!;
  const steps: Step[] = [];
  let now = repo;
  for (const to of targets(repo, kind)) {
    const tag = to === 'master' ? name.split('-')[1] : undefined;
    now = add(now, { lane: to, parents: [now.heads[to]!, source], tag });
    steps.push({ repo: now, from: kind, to, commands: [`git checkout ${to === 'release' ? repo.names.release : to}`, `git merge --no-ff ${name}`, ...(tag ? [`git tag -a ${tag}`] : [])] });
  }
  const last = steps.at(-1)!;
  last.repo = { ...now, heads: { ...now.heads, [kind]: undefined }, names: { ...now.names, [kind]: undefined } };
  return steps;
}

/** The commits that a branch contains. */
function history(repo: Repo, head: number): Set<number> {
  const seen = new Set<number>();
  const queue = [head];
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    if (seen.has(at)) continue;
    seen.add(at);
    queue.push(...repo.commits[at].parents);
  }
  return seen;
}

/** Counts what each main branch has, from the graph itself. */
export function tally(repo: Repo): { live: number; waiting: number; missing: number } {
  const master = history(repo, repo.heads.master);
  const develop = history(repo, repo.heads.develop);
  const count = (lane: Lane, test: (at: number) => boolean) => repo.commits.filter((c, at) => c.lane === lane && test(at)).length;
  return {
    live: count('feature', (at) => master.has(at)),
    waiting: count('feature', (at) => develop.has(at) && !master.has(at)),
    missing: count('hotfix', (at) => master.has(at) && !develop.has(at)),
  };
}

/** Why a press does nothing now, or null. */
export function blocked(repo: Repo, kind: Support): 'nothing-new' | 'hotfix-first' | null {
  if (kind !== 'release') return null;
  if (repo.names.release) return repo.names.hotfix ? 'hotfix-first' : null;
  return tally(repo).waiting === 0 ? 'nothing-new' : null;
}

/** The repository after a merge, before its tag exists. */
export function untagged(repo: Repo, version: string): Repo {
  return { ...repo, version, commits: repo.commits.map((c, at) => (at === repo.commits.length - 1 ? { ...c, tag: undefined } : c)) };
}

/** Creates the branch, or merges it when it is open. */
export const press = (repo: Repo, kind: Support): Step[] => (repo.names[kind] ? finish(repo, kind) : create(repo, kind));

/** The repository after a list of presses. */
export const replay = (kinds: Support[], start = NEW_REPO): Repo => kinds.reduce((repo, kind) => press(repo, kind).at(-1)!.repo, start);
