import { at, type Point } from './geometry';
import {
  appAt,
  APPS,
  CENTER,
  FIRST_LIBRARY,
  FIRST_TEXT,
  isLatest,
  lagText,
  libraryAt,
  MAP_HEIGHT,
  NPM_AT,
  routeTo,
  SETUPS,
  totals,
  versionOf,
} from './monorepo-scene';
import { latest } from './monorepo-sim';
import { button, shell } from './shell';

const node = (kind: string, point: Point, attributes: string, lines: string): string =>
  `<div class="explain-node" data-node="${kind}" data-active="false" ${attributes} style="transform:${at(point)}">${lines}</div>`;

const line = (points: Point[]): string => `<path d="M${points.map(({ x, y }) => `${x} ${y}`).join('L')}"/>`;

/** The first frame shows both setups after two changes and one upgrade. */
export function monorepo(): string {
  const { version } = latest(FIRST_LIBRARY);
  const lines = [line([libraryAt('separate'), NPM_AT]), ...SETUPS.flatMap(({ id }) => APPS.map((app) => line(routeTo(id, app.id))))];
  // Each name comes before its nodes, so a screen reader says which setup they belong to.
  const setups = SETUPS.map(({ id: setup, name }) => [
    `<span class="explain-repo-name" style="left:${CENTER[setup]}%">${name}</span>`,
    node('library', libraryAt(setup), `data-setup="${setup}"`, `<span>COMPONENTS</span><span data-part="version">${version}</span>`),
    setup === 'separate' ? node('npm', NPM_AT, '', '<span>npm</span>') : '',
    ...APPS.map(({ id, name: app }) =>
      node(
        'app',
        appAt(setup, id),
        `data-setup="${setup}" data-app="${id}" data-used="${isLatest(FIRST_LIBRARY, setup, id)}"`,
        `<span>${app}</span><span data-part="version">${versionOf(FIRST_LIBRARY, setup, id)}</span><span data-part="lag">${lagText(FIRST_LIBRARY, setup, id)}</span>`
      )
    ),
  ]);
  const results = SETUPS.map(
    ({ id, name }) =>
      `<div role="group" aria-label="${name}" data-totals="${id}">${totals(FIRST_LIBRARY, id).map((text) => `<span>${text}</span>`).join('')}</div>`
  );
  return shell({
    title: 'SHARED BUTTON',
    clock: `BUTTON ${version}`,
    label: 'The same component library and apps, in three repositories and in one',
    stage: `<div class="explain-map explain-repos" style="height:${MAP_HEIGHT}px"><div class="explain-repo"></div><svg aria-hidden="true" viewBox="0 0 100 ${MAP_HEIGHT}" preserveAspectRatio="none">${lines.join('')}</svg><div aria-hidden="true" data-part="packets"></div>${setups.flat().join('')}</div>
<div class="explain-calls">${results.join('')}</div>`,
    status: FIRST_TEXT,
    controls:
      button('rename', 'RENAME A PROP', 'main') +
      button('add', 'ADD A PROP') +
      button('web', 'UPGRADE WEB') +
      button('admin', 'UPGRADE ADMIN') +
      button('reset', 'RESET'),
    caption:
      'Rename a prop, then upgrade the apps. With separate repositories, each app chooses when to upgrade, and its fix waits until then. In the monorepo, one pull request changes the library and fixes both apps, or their type check fails. Each rename changes a different prop, and each app uses it once. Admin is the internal web app. Reviews and CI are not shown.',
  });
}
