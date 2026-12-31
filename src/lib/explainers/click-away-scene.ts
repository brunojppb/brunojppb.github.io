import type { Point } from './geometry';
import { FIRST_RENDER, inModal, NAMES, renderParent, type Box, type DomNode, type Renders } from './click-away-sim';

/** Where a message stops at each node. The heights match `explainers-click-away.css`. */
export const STOPS: Record<DomNode, Point> = {
  document: { x: 50, y: 14 },
  overlay: { x: 50, y: 42 },
  modal: { x: 50, y: 69 },
  header: { x: 50, y: 95 },
  body: { x: 50, y: 138 },
  footer: { x: 50, y: 188 },
  ok: { x: 74, y: 188 },
};

export const CLOSED_TEXT = 'The modal is closed, and its listener is gone. Open it again.';
export const OPEN_TEXT = 'The modal is open. Its listener is on document.';

export const tapText = (target: Box): string => `You tapped ${NAMES[target]}. The event goes up to document.`;
export const COVERED_TEXT = 'The overlay covers the page, so the target is .shadow-overlay.';

export const verdictText = (target: Box): string =>
  inModal(target)
    ? `${NAMES[target]} is inside the modal, so the modal stays open.`
    : `${NAMES[target]} is outside the modal. onClose() closes it.`;

export const RENDER_MAP_HEIGHT = 176;

const column = (x: number): Record<'parent' | 'modal', Point> => ({ parent: { x, y: 24 }, modal: { x, y: 150 } });

export const VERSIONS = [
  { id: 'first', name: 'FIRST VERSION', ...column(25) },
  { id: 'hook', name: 'useClickAway', ...column(75) },
] as const;

/** The modal is open since render 1, and the parent rendered twice since then. */
export const FIRST_RENDERS: Renders = renderParent(renderParent(FIRST_RENDER));

export const callback = (n: number): string => `onClose #${n}`;

export const heldText = (s: Renders, id: 'first' | 'hook'): string => (s.open ? callback(s[id]) : 'CLOSED');

export function renderText(s: Renders): string {
  if (!s.open) return `Render ${s.count}. The modal is closed, so nothing holds an onClose.`;
  return `Render ${s.count} makes onClose #${s.count}. Only the hook stores it.`;
}

export const openText = (s: Renders): string => `Render ${s.count} opens the modal. Both versions now hold onClose #${s.count}.`;

export const START_TEXT = 'The modal opened in render 1. The parent rendered twice since.';
export const LISTENERS_TEXT = 'You tapped outside. Each listener calls the onClose that it holds.';

/** How old a called `onClose` is. */
export function ageText(renders: number): string {
  if (renders === 0) return 'CURRENT';
  return `${renders} RENDER${renders === 1 ? '' : 'S'} OLD`;
}

/** The result of a tap outside, from the state before the tap. */
export const callText = (s: Renders): string =>
  s.first === s.hook
    ? `Both called the current onClose #${s.hook}. Open it again, render, then tap.`
    : `The first version called the old onClose #${s.first}. The hook called #${s.hook}.`;
