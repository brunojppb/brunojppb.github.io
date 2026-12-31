import { describe, expect, it } from 'vitest';
import { changeText, totals, upgradeText, versionOf } from '../../src/lib/explainers/monorepo-scene';
import { change, lag, latest, NEW_LIBRARY, upgrade, type App, type Change, type Library } from '../../src/lib/explainers/monorepo-sim';
import TRACES from './fixtures/monorepo-pnpm.json';

const isChange = (action: string): action is Change => action === 'add' || action === 'rename';
const act = (library: Library, action: string) => (isChange(action) ? change(library, action) : upgrade(library, action as App));
const replay = (...actions: string[]) => actions.reduce(act, NEW_LIBRARY);

describe('the monorepo model', () => {
  // The fixture is what pnpm 12 installed, and how many type errors tsc then found, for the same actions.
  // Each rename changes a different prop, and each app uses each prop once.
  it.each(TRACES.map((trace, i) => ({ i, trace })))('has the versions and the type errors of real packages, trace $i', ({ trace }) => {
    let library = NEW_LIBRARY;
    for (const step of trace) {
      if (!isChange(step.action)) expect(lag(library, step.action as App).fixes).toBe(step.upgradeErrors);
      library = act(library, step.action);
      const errors = latest(library).breaking ? 1 : 0;
      if (isChange(step.action)) expect(step.monorepoErrors).toEqual([errors, errors]);
      expect(versionOf(library, 'separate', 'web')).toBe(step.web);
      expect(versionOf(library, 'separate', 'admin')).toBe(step.admin);
      expect(versionOf(library, 'monorepo', 'web')).toBe(step.monorepo);
    }
  });

  it('needs one pull request in the monorepo, and one for each repository without it', () => {
    expect(replay('rename', 'web', 'admin').pulls).toEqual({ separate: 3, monorepo: 1 });
  });

  it('needs no pull request for an app that is current', () => {
    expect(replay('web')).toEqual(NEW_LIBRARY);
  });
});

describe('the monorepo messages', () => {
  it('counts what waits only in the separate repositories', () => {
    const library = replay('rename', 'web', 'rename');
    expect(totals(library, 'separate')).toEqual(['3 PULL REQUESTS', '2 APPS BEHIND', '3 FIXES WAITING']);
    expect(totals(library, 'monorepo')).toEqual(['2 PULL REQUESTS', '0 APPS BEHIND', '0 FIXES WAITING']);
    expect(totals(replay('rename', 'web'), 'separate')).toEqual(['2 PULL REQUESTS', '1 APP BEHIND', '1 FIX WAITING']);
  });

  it('says what each action does', () => {
    expect(changeText(replay('add'), 'add')).toContain('1.1.0 adds an optional prop');
    expect(changeText(replay('rename'), 'rename')).toContain('2.0.0 is a breaking change');
    expect(upgradeText(replay('add', 'rename'), 'web')).toContain('2 versions, 1 fix.');
    expect(upgradeText(NEW_LIBRARY, 'admin')).toContain('already has 1.0.0');
  });
});
