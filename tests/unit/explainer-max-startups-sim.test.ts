import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTING,
  dropChance,
  FETCHES,
  FIRST_ROLLS,
  MAX_JOBS,
  settingText,
  simulate,
  statusAt,
  totals,
  TUNED_SETTING,
} from '../../src/lib/explainers/max-startups-sim';

const POST = fs.readFileSync('src/content/posts/allowing-more-connections-on-self-hosted-gitlab.md', 'utf8');
const always = FIRST_ROLLS.map(() => 0);
const never = FIRST_ROLLS.map(() => 99);
const JOBS = Array.from({ length: MAX_JOBS }, (_, i) => i + 1);

it('uses the two settings and the number of repositories from the post', () => {
  const settings = [...POST.matchAll(/^MaxStartups (\S+)$/gm)].map(([, text]) => text);
  expect(settings).toEqual([settingText(DEFAULT_SETTING), settingText(TUNED_SETTING)]);
  expect(POST).toContain(`fetching ${FETCHES} different repositories in parallel`);
});

describe('drop chance', () => {
  it('starts at the rate and rises to 100 percent, as sshd does', () => {
    expect([9, 10, 55, 99, 100].map((n) => dropChance(DEFAULT_SETTING, n))).toEqual([0, 30, 65, 99, 100]);
    expect([59, 60, 180, 300].map((n) => dropChance(TUNED_SETTING, n))).toEqual([0, 60, 80, 100]);
  });

  it('never falls when the queue grows', () => {
    for (const setting of [DEFAULT_SETTING, TUNED_SETTING]) {
      for (let n = 1; n <= setting.full; n++) {
        expect(dropChance(setting, n)).toBeGreaterThanOrEqual(dropChance(setting, n - 1));
      }
    }
  });
});

describe('a burst of jobs', () => {
  it('keeps every job safe up to the start value, with any luck', () => {
    for (const setting of [DEFAULT_SETTING, TUNED_SETTING]) {
      for (const jobs of JOBS) {
        const burst = simulate(setting, jobs, always);
        const { dropped } = totals(burst, burst.connections.length);
        expect(dropped).toBe(Math.max(0, jobs * FETCHES - setting.start));
      }
    }
  });

  it('does not add a dropped connection to the queue', () => {
    const burst = simulate(DEFAULT_SETTING, MAX_JOBS, always);
    expect(burst.connections.at(-1)!.waiting).toBe(DEFAULT_SETTING.start);
  });

  it('gives each job the same number of connections', () => {
    const { connections } = simulate(DEFAULT_SETTING, 7, FIRST_ROLLS);
    for (let job = 0; job < 7; job++) expect(connections.filter((c) => c.job === job)).toHaveLength(FETCHES);
  });
});

it('says that jobs failed only when they did', () => {
  for (const rolls of [always, never, FIRST_ROLLS]) {
    for (const jobs of JOBS) {
      const burst = simulate(DEFAULT_SETTING, jobs, rolls);
      const end = burst.connections.length;
      expect(statusAt(burst, end).includes('failed')).toBe(totals(burst, end).failedJobs > 0);
    }
  }
});
