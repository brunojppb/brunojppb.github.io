import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  COLUMN_MS,
  COLUMNS,
  MAX_RETRIES,
  settledAt,
  simulate,
  statusAt,
  totals,
  waitMs,
} from '../../src/lib/explainers/retry-sim';

const POST = fs.readFileSync('src/content/posts/retrying-api-calls-with-exponential-backoff.md', 'utf8');
const QUIET = Array.from({ length: 20 }, (_, i) => (i + 1) * 100);

describe('the model and the post', () => {
  it('waits as the retry function in the post does', () => {
    const [, formula] = POST.match(/const timeToWait = (.+);/)!;
    const fromPost = new Function('retries', `return ${formula}`);
    for (let retry = 1; retry <= MAX_RETRIES; retry++) expect(waitMs(retry)).toBe(fromPost(retry));
  });

  it('uses the retry limit of the test in the post', () => {
    expect(POST).toMatch(new RegExp(`onRetry called[^]*?},\\s+${MAX_RETRIES}\\s+\\);`));
  });

  it('fails twice, waits 200 and 400ms, then works, as the list in the post says', () => {
    for (const { cells } of simulate('backoff').apps) {
      const story = cells.join(' ').trim().replace(/(wait ?)+/g, (run) => `${(run.match(/wait/g)!.length * COLUMN_MS)} `);
      expect(story.trim()).toBe('fail 200 fail 400 ok');
    }
  });
});

describe('retry at once', () => {
  it('never gives the API a quiet moment', () => {
    for (const quietMs of QUIET) {
      const outage = simulate('immediate', quietMs);
      expect(outage.api.every((cell) => cell === 'hit')).toBe(true);
      expect(totals(outage, COLUMNS).answered).toBe(0);
    }
  });
});

describe('backoff', () => {
  it('answers every app or none, and never needs fewer tries for a longer outage', () => {
    let before = 0;
    for (const quietMs of QUIET) {
      const { apps } = simulate('backoff', quietMs);
      expect(new Set(apps.map((a) => a.answered)).size).toBe(1);
      expect(new Set(apps.map((a) => a.calls.length)).size).toBe(1);
      expect(apps[0].calls.length).toBeGreaterThanOrEqual(before);
      before = apps[0].calls.length;
    }
    expect(before).toBe(MAX_RETRIES + 1);
  });

  it('comes back only after the quiet time', () => {
    for (const quietMs of QUIET) {
      const { api } = simulate('backoff', quietMs);
      const up = api.indexOf('up');
      if (up < 0) continue;
      expect(api.slice(up - quietMs / COLUMN_MS, up).every((cell) => cell === 'quiet')).toBe(true);
    }
  });
});

describe('the end of a run', () => {
  it('comes after the last call of every app', () => {
    for (const quietMs of QUIET) {
      const outage = simulate('backoff', quietMs);
      const end = settledAt(outage);
      expect(totals(outage, end)).toEqual(totals(outage, COLUMNS));
    }
  });
});

describe('messages', () => {
  it('says that a try works only when it did', () => {
    for (const quietMs of QUIET) {
      const outage = simulate('backoff', quietMs);
      for (let shown = 1; shown < COLUMNS; shown++) {
        const works = statusAt(outage, shown).includes('works');
        expect(works).toBe(outage.apps[0].cells.slice(0, shown).includes('ok'));
      }
      expect(statusAt(outage, COLUMNS).startsWith('Every app has its answer')).toBe(outage.apps[0].answered);
    }
  });
});
