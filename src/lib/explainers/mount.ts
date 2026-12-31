import { mountClickAwayCallback, mountClickAwayTarget } from './click-away-view';
import { mountDockerLayers } from './docker-layers-view';
import { mountFail2ban } from './fail2ban-view';
import { mountGitFlow } from './git-flow-view';
import { mountSplitDns } from './split-dns-view';
import { mountLockMachine } from './lock-machine-view';
import { mountLockPool } from './lock-pool';
import { mountLockTerminals } from './lock-terminals';
import { mountMaxStartups } from './max-startups-view';
import { mountMonorepo } from './monorepo-view';
import { mountRedisCluster } from './redis-cluster-view';
import { mountRetryTimeline } from './retry-timeline';

const MOUNTS: Record<string, (root: HTMLElement) => void> = {
  'click-away:target': mountClickAwayTarget,
  'click-away:callback': mountClickAwayCallback,
  'split-dns': mountSplitDns,
  'lock-terminals': mountLockTerminals,
  'lock-pool:acquire': (root) => mountLockPool(root, 'acquire'),
  'lock-pool:shutdown': (root) => mountLockPool(root, 'shutdown'),
  'lock-pool:crash': (root) => mountLockPool(root, 'crash'),
  'lock-machine': mountLockMachine,
  'docker-layers': mountDockerLayers,
  fail2ban: mountFail2ban,
  'git-flow': mountGitFlow,
  'max-startups': mountMaxStartups,
  monorepo: mountMonorepo,
  'redis-cluster': mountRedisCluster,
  'retry:immediate': (root) => mountRetryTimeline(root, 'immediate'),
  'retry:backoff': (root) => mountRetryTimeline(root, 'backoff'),
};

/** Makes every explainer on the page interactive. */
export function mountExplainers(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-explainer]')) {
    MOUNTS[root.dataset.explainer!](root);
    root.dataset.ready = '';
  }
}
