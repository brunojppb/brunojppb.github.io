import {
  FIRST_RENDERS,
  heldText,
  OPEN_TEXT,
  RENDER_MAP_HEIGHT,
  START_TEXT,
  VERSIONS,
} from './click-away-scene';
import { at, type Point } from './geometry';
import { button, shell } from './shell';

const row = (name: string, part: string): string => `<span>${name}</span><span data-part="${part}">-</span>`;

/** The page with an open modal, and the check of its listener. */
export const clickAwayTarget = (): string =>
  shell({
    title: 'CLICK AWAY',
    clock: 'onClose() CALLS 0',
    label: 'A modal on a page, as nested DOM nodes',
    stage: `<div class="explain-map explain-dom" data-part="page" data-open="true"><div class="explain-dom-name" data-box="document"><span>document</span><span data-part="listener">1 LISTENER</span></div><p class="explain-dom-closed">NO MODAL</p>
<div class="explain-dom-overlay" data-box="overlay"><span>.shadow-overlay</span>
<div class="explain-dom-modal" data-box="modal"><span>.my-modal</span>
<div data-box="header">Super important Action</div><div data-box="body">This is an important message.</div><div data-box="footer"><span data-box="ok">Ok</span></div>
</div></div><div aria-hidden="true" data-part="packets"></div></div>
<div class="explain-check">${row('event.target', 'target')}${row('contains()', 'contains')}${row('onClose()', 'result')}</div>`,
    status: OPEN_TEXT,
    controls: button('outside', 'TAP OUTSIDE', 'main') + button('inside', 'TAP INSIDE') + button('open', 'OPEN AGAIN'),
    caption:
      'Tap anywhere on the page above, or use the buttons. The modal has no listener of its own. The event goes up to document, and one question decides: does the modal contain the node that you tapped? The Cancel button is left out: it closes the modal with its own click handler.',
  });

/** The same renders and taps, for both versions of the code. */
export function clickAwayCallback(): string {
  const node = (id: string, name: string, detail: string, point: Point): string =>
    `<div class="explain-node" data-node="${id}" data-used="true" data-active="false" style="transform:${at(point)}"><span>${name}</span><span data-part="detail">${detail}</span></div>`;
  const nodes = VERSIONS.map(
    ({ id, name, parent, modal }) =>
      node('parent', 'PARENT', `RENDER ${FIRST_RENDERS.count}`, parent) + node(id, name, heldText(FIRST_RENDERS, id), modal)
  ).join('');
  const lines = VERSIONS.map(({ parent, modal }) => `<path d="M${parent.x} ${parent.y}V${modal.y}"/>`).join('');
  const calls = VERSIONS.map(
    ({ id }) => `<div data-calls="${id}"><span>CALLED <span data-part="called">-</span></span><span data-part="age">-</span></div>`
  ).join('');
  return shell({
    title: 'WHICH onClose?',
    clock: `RENDER ${FIRST_RENDERS.count}`,
    label: 'Two pages, one for each version of the modal',
    stage: `<div class="explain-map explain-renders" style="height:${RENDER_MAP_HEIGHT}px"><svg aria-hidden="true" viewBox="0 0 100 ${RENDER_MAP_HEIGHT}" preserveAspectRatio="none">${lines}</svg><div aria-hidden="true" data-part="packets"></div>${nodes}</div>
<div class="explain-calls">${calls}</div>`,
    status: START_TEXT,
    controls: button('outside', 'TAP OUTSIDE', 'main') + button('render', 'RENDER PARENT') + button('open', 'OPEN AGAIN'),
    caption:
      'Two pages with the same renders and taps. Each render of the parent makes a new onClose, here with the number of that render. Tap outside and compare the versions. Then open the modal again, render the parent a few times, and tap outside once more.',
  });
}
