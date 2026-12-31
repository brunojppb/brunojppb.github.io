import { onAction, part, say } from './dom';
import {
  APPS,
  changeText,
  FIRST_LIBRARY,
  isLatest,
  lagText,
  PUBLISH_ROUTE,
  RESET_TEXT,
  routeTo,
  SETUPS,
  totals,
  upgradeText,
  versionOf,
  type Setup,
} from './monorepo-scene';
import { change, lag, latest, NEW_LIBRARY, upgrade, type App, type Change, type Library } from './monorepo-sim';
import { carry, openMap, READ_MS } from './packet';

export function mountMonorepo(root: HTMLElement): void {
  const { stage, play, packets, nodes } = openMap(root);
  let library = FIRST_LIBRARY;

  function light(isLit: (node: HTMLElement) => boolean): void {
    for (const node of nodes) node.dataset.active = String(isLit(node));
  }

  function showApp(node: HTMLElement, now: Library): void {
    const setup = node.dataset.setup as Setup;
    const app = node.dataset.app as App;
    node.dataset.used = String(isLatest(now, setup, app));
    part(node, 'version').textContent = versionOf(now, setup, app);
    part(node, 'lag').textContent = lagText(now, setup, app);
  }

  function showSetup(now: Library, setup: Setup): void {
    for (const node of nodes) {
      if (node.dataset.setup !== setup) continue;
      if (node.dataset.node === 'app') showApp(node, now);
      else part(node, 'version').textContent = latest(now).version;
    }
    const rows = root.querySelectorAll(`[data-totals="${setup}"] > span`);
    for (const [i, text] of totals(now, setup).entries()) rows[i].textContent = text;
  }

  function show(now: Library): void {
    light(() => false);
    part(root, 'clock').textContent = `BUTTON ${latest(now).version}`;
    for (const { id } of SETUPS) showSetup(now, id);
  }

  function changeButton(kind: Change): void {
    play(async () => {
      show(library);
      // The state is final at the press, so a press during the motion starts from it.
      library = change(library, kind);
      const { version } = latest(library);
      say(root, changeText(library, kind));
      part(root, 'clock').textContent = `BUTTON ${version}`;
      light((node) => node.dataset.node === 'library');
      // Each setup changes when its own release arrives: the monorepo does not wait for npm.
      const arrive = (setup: Setup, isTarget: (node: HTMLElement) => boolean): void => {
        showSetup(library, setup);
        for (const node of nodes) if (node.dataset.setup === setup || isTarget(node)) node.dataset.active = String(isTarget(node));
      };
      await Promise.all([
        carry(stage, packets, version, PUBLISH_ROUTE, true).then(() => arrive('separate', (node) => node.dataset.node === 'npm')),
        Promise.all(APPS.map(({ id }) => carry(stage, packets, version, routeTo('monorepo', id)))).then(() =>
          arrive('monorepo', (node) => node.dataset.setup === 'monorepo' && node.dataset.node === 'app')
        ),
      ]);
      await stage.wait(READ_MS);
      light(() => false);
    });
  }

  function upgradeApp(app: App): void {
    play(async () => {
      show(library);
      say(root, upgradeText(library, app));
      if (lag(library, app).versions === 0) return;
      library = upgrade(library, app);
      light((node) => node.dataset.node === 'npm');
      await carry(stage, packets, latest(library).version, routeTo('separate', app));
      show(library);
      light((node) => node.dataset.setup === 'separate' && node.dataset.app === app);
      await stage.wait(READ_MS);
      light(() => false);
    });
  }

  onAction(root, {
    add: () => changeButton('add'),
    rename: () => changeButton('rename'),
    web: () => upgradeApp('web'),
    admin: () => upgradeApp('admin'),
    reset() {
      play(async () => {
        library = NEW_LIBRARY;
        show(library);
        say(root, RESET_TEXT);
      });
    },
  });
}
