/** A control. The script finds it by its `data-do` action. */
export const button = (action: string, label: string, kind: 'main' | 'plain' = 'plain'): string =>
  `<button type="button" class="explain-button" data-kind="${kind}" data-do="${action}">${label}</button>`;

export interface Shell {
  title: string;
  clock: string;
  label: string;
  stage: string;
  status: string;
  controls: string;
  caption: string;
}

/** The parts of every figure, in their fixed order. */
export const shell = (s: Shell): string => `
<div class="explain-bar"><span>${s.title}</span><span data-part="clock">${s.clock}</span></div>
<div class="explain-stage" role="group" aria-label="${s.label}">${s.stage}</div>
<p class="explain-status" role="status" aria-live="polite" data-part="status">${s.status}</p>
<div class="explain-controls">${s.controls}</div>
<figcaption>${s.caption}</figcaption>`;
