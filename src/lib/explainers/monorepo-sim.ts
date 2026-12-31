export type App = 'web' | 'admin';
export type Change = 'add' | 'rename';

interface Release {
  version: string;
  /** True when each app must change its code. */
  breaking: boolean;
}

/** The same changes to one component library, in separate repositories and in a monorepo. */
export interface Library {
  releases: Release[];
  /** The release that each app with its own repository installed. */
  installed: Record<App, number>;
  pulls: { separate: number; monorepo: number };
}

export const NEW_LIBRARY: Library = {
  releases: [{ version: '1.0.0', breaking: false }],
  installed: { web: 0, admin: 0 },
  pulls: { separate: 0, monorepo: 0 },
};

export const latest = ({ releases }: Library): Release => releases.at(-1)!;

/** One pull request in each setup. In the monorepo, it also changes the code of the apps. */
export function change(library: Library, kind: Change): Library {
  const [major, minor] = latest(library).version.split('.').map(Number);
  const breaking = kind === 'rename';
  const version = breaking ? `${major + 1}.0.0` : `${major}.${minor + 1}.0`;
  const { separate, monorepo } = library.pulls;
  return { ...library, releases: [...library.releases, { version, breaking }], pulls: { separate: separate + 1, monorepo: monorepo + 1 } };
}

/** What an app with its own repository does not have yet. */
export function lag({ releases, installed }: Library, app: App): { versions: number; fixes: number } {
  const missing = releases.slice(installed[app] + 1);
  return { versions: missing.length, fixes: missing.filter((r) => r.breaking).length };
}

/** One more pull request, in the repository of the app. An app that is current needs none. */
export function upgrade(library: Library, app: App): Library {
  if (lag(library, app).versions === 0) return library;
  return {
    ...library,
    installed: { ...library.installed, [app]: library.releases.length - 1 },
    pulls: { ...library.pulls, separate: library.pulls.separate + 1 },
  };
}
