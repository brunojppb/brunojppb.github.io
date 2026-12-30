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

/** Writes the status line. The same text again would make a screen reader repeat it. */
export function say(root: HTMLElement, text: string): void {
  const status = part(root, 'status');
  if (status.textContent !== text) status.textContent = text;
}
