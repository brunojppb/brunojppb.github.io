import type { Point } from './geometry';
import { change, lag, latest, NEW_LIBRARY, upgrade, type App, type Change, type Library } from './monorepo-sim';

export type Setup = 'separate' | 'monorepo';
export const SETUPS: { id: Setup; name: string }[] = [
  { id: 'separate', name: '3 REPOS' },
  { id: 'monorepo', name: 'MONOREPO' },
];
export const APPS: { id: App; name: string }[] = [
  { id: 'web', name: 'WEB APP' },
  { id: 'admin', name: 'ADMIN' },
];

export const MAP_HEIGHT = 212;
/** The center of each setup. */
export const CENTER: Record<Setup, number> = { separate: 25, monorepo: 75 };
const APP_OFFSET: Record<App, number> = { web: -11.8, admin: 11.8 };
/** Where the line splits to the two apps. */
const SPLIT_Y = 134;

export const libraryAt = (setup: Setup): Point => ({ x: CENTER[setup], y: 50 });
export const NPM_AT: Point = { x: CENTER.separate, y: 107 };
export const appAt = (setup: Setup, app: App): Point => ({ x: CENTER[setup] + APP_OFFSET[app], y: 173 });

/** The way of a release to npm. It starts low in the library, so its label stops in the middle of the gap. */
export const PUBLISH_ROUTE: Point[] = [{ x: CENTER.separate, y: 59 }, NPM_AT];

/** The way of a release to an app: from npm, or from the library in the same repository. */
export function routeTo(setup: Setup, app: App): Point[] {
  const from = setup === 'separate' ? NPM_AT : libraryAt(setup);
  const to = appAt(setup, app);
  return [from, { x: from.x, y: SPLIT_Y }, { x: to.x, y: SPLIT_Y }, to];
}

/** Version 2.0.0 is out, the web app upgraded once, and the admin never did. */
export const FIRST_LIBRARY: Library = change(upgrade(change(NEW_LIBRARY, 'add'), 'web'), 'rename');

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const versionOf = (library: Library, setup: Setup, app: App): string =>
  (setup === 'separate' ? library.releases[library.installed[app]] : latest(library)).version;

export const isLatest = (library: Library, setup: Setup, app: App): boolean => setup === 'monorepo' || lag(library, app).versions === 0;

export const lagText = (library: Library, setup: Setup, app: App): string => (isLatest(library, setup, app) ? 'LATEST' : 'BEHIND');

/** The totals of a setup. */
export function totals(library: Library, setup: Setup): string[] {
  const lags = setup === 'separate' ? APPS.map(({ id }) => lag(library, id)) : [];
  return [
    count(library.pulls[setup], 'PULL REQUEST', 'PULL REQUESTS'),
    count(lags.filter((l) => l.versions > 0).length, 'APP BEHIND', 'APPS BEHIND'),
    count(lags.reduce((sum, l) => sum + l.fixes, 0), 'FIX WAITING', 'FIXES WAITING'),
  ];
}

export const FIRST_TEXT = 'Button 2.0.0 is a breaking change. Both separate apps still need a fix.';
export const RESET_TEXT = 'All the apps have Button 1.0.0. Now change it.';

/** What a change did. `library` is the state after it. */
export function changeText(library: Library, kind: Change): string {
  const { version } = latest(library);
  return kind === 'add'
    ? `${version} adds an optional prop. Only the monorepo apps get it now.`
    : `${version} is a breaking change. Only the monorepo PR fixes the apps.`;
}

const APP_TEXT: Record<App, string> = { web: 'web app', admin: 'admin' };

/** What an upgrade does. `library` is the state before it. */
export function upgradeText(library: Library, app: App): string {
  const { versions, fixes } = lag(library, app);
  if (versions === 0) return `The separate ${APP_TEXT[app]} already has ${latest(library).version}. No upgrade is needed.`;
  return `The separate ${APP_TEXT[app]} needs one more PR: ${count(versions, 'version', 'versions')}, ${count(fixes, 'fix', 'fixes')}.`;
}
