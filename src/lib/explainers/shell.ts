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

interface Slider {
  action: string;
  label: string;
  /** The `data-part` that shows the value. */
  part: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  /** The value as the reader sees it. */
  text: string;
  /** The value as a screen reader says it. */
  spoken: string;
}

/** A labelled slider above the buttons. */
export const slider = (s: Slider): string =>
  `<label class="explain-range"><span>${s.label} <span aria-hidden="true" data-part="${s.part}">${s.text}</span></span><input type="range" min="${s.min}" max="${s.max}" step="${s.step ?? 1}" value="${s.value}" aria-valuetext="${s.spoken}" autocomplete="off" data-do="${s.action}"></label>`;
