/** Finds a `data-part` node. The build writes the markup, so a miss is a bug. */
export function part(root: ParentNode, name: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(`[data-part="${name}"]`);
  if (!el) throw new Error(`Explainer markup has no part "${name}"`);
  return el;
}

/** Calls the action that a pressed button names in `data-do`. */
export function onAction(root: HTMLElement, actions: Record<string, () => void>): void {
  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('button[data-do]');
    if (button) actions[button.dataset.do!]?.();
  });
}
