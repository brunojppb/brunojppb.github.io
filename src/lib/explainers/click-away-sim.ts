/** The boxes of the modal page that a tap can hit. */
export type Box = 'overlay' | 'modal' | 'header' | 'body' | 'footer' | 'ok';
export type DomNode = Box | 'document';

/** The parent of each node. The React root, `body` and `html` are left out. */
const PARENT: Record<Box, DomNode> = {
  overlay: 'document',
  modal: 'overlay',
  header: 'modal',
  body: 'modal',
  footer: 'modal',
  ok: 'footer',
};

export const NAMES: Record<DomNode, string> = {
  document: 'document',
  overlay: '.shadow-overlay',
  modal: '.my-modal',
  header: '.modal-header',
  body: '.modal-body',
  footer: '.modal-footer',
  ok: 'button',
};

/** The nodes that a pointer event visits, from its target up to `document`. */
export function bubblePath(target: Box): DomNode[] {
  const path: DomNode[] = [target];
  for (let node: DomNode = target; node !== 'document'; path.push(node)) node = PARENT[node];
  return path;
}

/** The answer of `modalRef.current.contains(event.target)`. A node contains itself. */
export const inModal = (target: Box): boolean => bubblePath(target).includes('modal');

/** Two pages with the same renders and taps, one for each version of the code in the post. */
export interface Renders {
  /** How often the parent rendered. Render 4 makes `onClose` number 4. */
  count: number;
  open: boolean;
  /** The `onClose` that the listener of the first version calls. */
  first: number;
  /** The `onClose` in the `callbackRef` of `useClickAway`. */
  hook: number;
}

/** A modal that mounts takes the `onClose` of that render, in both versions. */
const mount = (count: number): Renders => ({ count, open: true, first: count, hook: count });

export const FIRST_RENDER = mount(1);

export function renderParent(s: Renders): Renders {
  const count = s.count + 1;
  return { ...s, count, hook: count };
}

/** The parent renders again to show the modal. */
export const openModal = (s: Renders): Renders => (s.open ? s : mount(s.count + 1));

/** Closing the modal renders the parent again. */
export const tapOutside = (s: Renders): Renders => (s.open ? { ...s, open: false, count: s.count + 1 } : s);
