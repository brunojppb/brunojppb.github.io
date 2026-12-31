import { describe, expect, it } from 'vitest';
import { outcomeText, resultText, startText, totalText } from '../../src/lib/explainers/docker-layers-scene';
import { build, secondsOf, type Edit, type Order } from '../../src/lib/explainers/docker-layers-sim';
import BUILDS from './fixtures/docker-layers-builds.json';

const ran = (order: string, edit: string) =>
  build(order as Order, edit as Edit)
    .flat()
    .filter((step) => !step.cached)
    .map((step) => step.id);

const median = (values: number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  return (sorted[Math.ceil(middle) - 1] + sorted[Math.floor(middle)]) / 2;
};

/** The seconds of a step in every build that ran it. */
const measured = (id: 'install' | 'build'): number[] => BUILDS.flatMap(({ ran }) => (ran as Record<string, number>)[id] ?? []);

describe('the Docker build model', () => {
  // The fixture is the output of real builds of the demo app of the post, with one cache for each order.
  it.each(BUILDS.map((b, i) => ({ i, ...b })))('runs the same steps as build $i: $order first, $edit changed', (b) => {
    expect(ran(b.order, b.edit).toSorted()).toEqual(Object.keys(b.ran).toSorted());
  });

  it.each(['install', 'build'] as const)('has the median time of %s', (id) => {
    expect(secondsOf(id)).toBe(Math.round(median(measured(id))));
  });

  it('installs the packages again after a code change only when the code comes first', () => {
    expect(ran('code', 'code')).toContain('install');
    expect(ran('packages', 'code')).toEqual(['copy', 'build', 'app', 'config']);
  });

  it('says how long each build takes', () => {
    expect(totalText('code', 'code')).toBe('TOTAL 23s');
    expect(totalText('packages', 'code')).toBe('TOTAL 3s');
    expect(totalText('packages', 'none')).toBe('TOTAL <1s');
    expect(resultText({ id: 'install', cached: true })).toBe('CACHED');
  });

  it('says what each edit repeats', () => {
    const slow = 'CODE FIRST installs all the packages again: 23s. PACKAGES FIRST: 3s.';
    expect(outcomeText('code')).toBe(slow);
    expect(outcomeText('nginx')).toBe(slow);
    expect(outcomeText('package')).toBe('Both orders install all the packages again: 23s each.');
    expect(outcomeText('none')).toBe('Every step comes from the cache, in both orders.');
    expect(startText('package')).toBe('package.json changed. Both orders build again.');
    expect(startText('none')).toBe('Nothing changed. Both orders build again.');
  });
});
