import { describe, expect, it } from 'vitest';
import { blockedText, stepText } from '../../src/lib/explainers/git-flow-scene';
import { blocked, NEW_REPO, press, replay, tally, type Support } from '../../src/lib/explainers/git-flow-sim';
import GRAPHS from './fixtures/git-flow-graphs.json';

describe('the Git Flow model', () => {
  // The fixture is what real Git made from the commands in the post, for the same presses.
  it.each(GRAPHS.map((graph, i) => ({ i, graph })))('makes the same graph as Git, run $i', ({ graph }) => {
    const repo = replay(graph.pressed as Support[]);
    expect(repo.commits.map((c) => c.parents)).toEqual(graph.parents);
    expect(Object.fromEntries(repo.commits.flatMap((c, at) => (c.tag ? [[c.tag, at]] : [])))).toEqual(graph.tags);
    expect(tally(repo)).toEqual({ live: graph.live, waiting: graph.waiting, missing: graph.missing });
  });

  it('sends a hotfix to an open release, and develop gets it with that release', () => {
    const during = replay(['feature', 'feature', 'release', 'hotfix']);
    const steps = press(during, 'hotfix');
    expect(steps.map((s) => s.to)).toEqual(['master', 'release']);
    expect(tally(steps.at(-1)!.repo).missing).toBe(1);
    expect(tally(replay(['release'], steps.at(-1)!.repo)).missing).toBe(0);
  });

  it('names each command and each target of a complete cycle', () => {
    let repo = NEW_REPO;
    const seen = (['feature', 'feature', 'release', 'hotfix', 'hotfix', 'release'] as Support[]).flatMap((kind) => {
      const before = repo;
      const steps = press(repo, kind);
      repo = steps.at(-1)!.repo;
      return steps.map((step) => [step.commands.join(' && '), stepText(step, before)]);
    });
    expect(seen).toEqual([
      ['git checkout -b feature-1 develop', 'feature-1 nasce de develop.'],
      ['git checkout develop && git merge --no-ff feature-1', 'feature-1 entra em develop. Ainda não está em produção.'],
      ['git checkout -b release-1.2 develop', 'release-1.2 nasce de develop. Nela só entram correções.'],
      ['git checkout -b hotfix-1.1.6 master', 'hotfix-1.1.6 nasce de master. O trabalho em develop continua.'],
      ['git checkout master && git merge --no-ff hotfix-1.1.6 && git tag -a 1.1.6', 'hotfix-1.1.6 entra em master com uma tag. Está em produção.'],
      ['git checkout release-1.2 && git merge --no-ff hotfix-1.1.6', 'hotfix-1.1.6 entrou em master e em release-1.2, mas não em develop.'],
      ['git checkout master && git merge --no-ff release-1.2 && git tag -a 1.2', 'release-1.2 entra em master com uma tag. Está em produção.'],
      ['git checkout develop && git merge --no-ff release-1.2', 'release-1.2 entrou em master e em develop, com as correções.'],
    ]);
    expect(press(repo, 'feature')[0].commands).toEqual(['git checkout -b feature-2 develop']);
  });

  it('says why a release cannot start or end', () => {
    expect(blockedText(NEW_REPO, 'release')).toContain('não tem feature nova');
    expect(blockedText(replay(['feature', 'feature', 'release', 'hotfix']), 'release')).toContain('Mergeie hotfix-1.1.6 primeiro');
  });

  it('starts a release only with a new feature, and ends it only without an open hotfix', () => {
    expect(blocked(NEW_REPO, 'release')).toBe('nothing-new');
    const ready = replay(['feature', 'feature']);
    expect(blocked(ready, 'release')).toBeNull();
    expect(blocked(replay(['release', 'hotfix'], ready), 'release')).toBe('hotfix-first');
  });
});
