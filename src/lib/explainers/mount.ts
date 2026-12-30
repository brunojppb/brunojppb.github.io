import { mountLockMachine } from './lock-machine-view';
import { mountLockPool } from './lock-pool';
import { mountLockTerminals } from './lock-terminals';

const MOUNTS: Record<string, (root: HTMLElement) => void> = {
  'lock-terminals': mountLockTerminals,
  'lock-pool:acquire': (root) => mountLockPool(root, 'acquire'),
  'lock-pool:shutdown': (root) => mountLockPool(root, 'shutdown'),
  'lock-pool:crash': (root) => mountLockPool(root, 'crash'),
  'lock-machine': mountLockMachine,
};

/** Makes every explainer on the page interactive. */
export function mountExplainers(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-explainer]')) {
    MOUNTS[root.dataset.explainer!](root);
    root.dataset.ready = '';
  }
}
