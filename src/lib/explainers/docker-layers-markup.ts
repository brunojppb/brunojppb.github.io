import { barPercent, clockText, COMMAND, FIRST_EDIT, ORDERS, outcomeText, resultText, totalText } from './docker-layers-scene';
import { build, type Step } from './docker-layers-sim';
import { button, shell } from './shell';

const escape = (text: string): string => text.replace('<', '&lt;');

const row = (step: Step): string =>
  `<div role="listitem" class="explain-step" data-step="${step.id}" data-state="${step.cached ? 'cached' : 'ran'}"><span>${COMMAND[step.id]}</span><span data-part="result">${escape(resultText(step))}</span><i aria-hidden="true" data-part="bar" style="width:${barPercent(step.id)}%"></i></div>`;

/** The first frame is the end of a build after a change to the code. */
export function dockerLayers(): string {
  const columns = ORDERS.map(({ id, name }) => {
    const [compile, final] = build(id, FIRST_EDIT);
    return `<div role="group" aria-label="${name}" data-order="${id}"><span class="explain-order">${name}</span><span>BUILD IMAGE</span><div role="list" class="explain-steps">${compile.map(row).join('')}</div><span>FINAL IMAGE</span><div role="list">${final.map(row).join('')}</div><span data-part="total">${escape(totalText(id, FIRST_EDIT))}</span></div>`;
  });
  return shell({
    title: 'REBUILD',
    clock: clockText(FIRST_EDIT),
    label: 'The steps of the same image, with the code or the packages copied first',
    stage: `<div class="explain-builds">${columns.join('')}</div>`,
    status: outcomeText(FIRST_EDIT),
    controls:
      button('code', 'EDIT App.js', 'main') +
      button('package', 'ADD A PACKAGE') +
      button('nginx', 'EDIT nginx.conf') +
      button('none', 'BUILD AGAIN'),
    caption:
      'Edit App.js and compare the two npm install steps. PACKAGES FIRST is the Dockerfile of this post. COPY . /app reads all the code, so each change here repeats the later steps of the build image. The final image changes only with the compiled app or nginx.conf. The times are medians of real builds, and play about 10 times faster. Small steps are not shown, and the totals leave them out.',
  });
}
