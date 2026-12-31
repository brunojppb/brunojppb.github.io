import { describe, expect, it } from 'vitest';
import { addFailure, attack, cellOf, firewallText, inOneWeek, MINUTES, passwords, SPEED, statusAt, summaryAt, WEEK } from '../../src/lib/explainers/fail2ban-sim';
import REAL_COUNTS from './fixtures/fail2ban-failures.json';

/** What the FailManager class of Fail2Ban 1.0.2 gives for one week, with its default values. */
const REAL = [
  { every: 1, tries: 3360, bans: 672, counts: [1, 2, 3, 4, 5, 1, 2, 3, 4, 5], withRecidive: 25 },
  { every: 2, tries: 2520, bans: 504, counts: [1, 2, 3, 4, 5, 1, 2, 3, 4, 5], withRecidive: 25 },
  { every: 3, tries: 3360, bans: 0, counts: [1, 2, 3, 4, 4, 4, 4, 4, 4, 4], withRecidive: 3360 },
  { every: 4, tries: 2520, bans: 0, counts: [1, 2, 3, 3, 3, 3, 3, 3, 3, 3], withRecidive: 2520 },
  { every: 5, tries: 2016, bans: 0, counts: [1, 2, 3, 3, 3, 3, 3, 3, 3, 3], withRecidive: 2016 },
];

describe('the Fail2Ban model', () => {
  it('has a measured week for every speed of the slider', () => {
    expect(REAL.map((r) => r.every)).toEqual(Array.from({ length: SPEED.max }, (_, i) => i + SPEED.min));
  });

  it.each(REAL)('counts like Fail2Ban at one try every $every minutes', ({ every, tries, bans, counts, withRecidive }) => {
    const week = attack(every, false, WEEK);
    expect(passwords(week)).toBe(tries);
    expect(week.at(-1)!.bans).toBe(bans);
    expect(week.filter((m) => m.tries && !m.blockedBy).slice(0, 10).map((m) => m.failures)).toEqual(counts);
    expect(passwords(attack(every, true, WEEK))).toBe(withRecidive);
  });

  it('counts like FailManager.addFailure for any times of the failures', () => {
    for (const { minutes, counts } of REAL_COUNTS) {
      let ticket: ReturnType<typeof addFailure> | null = null;
      expect(minutes.map((now) => (ticket = addFailure(ticket, now, 10)).count)).toEqual(counts);
    }
  });

  it('starts the week of recidive at the fifth ban', () => {
    const bans = attack(1, true, MINUTES).flatMap((m, minute) => (m.ban ? [[minute, m.ban]] : []));
    expect(bans).toEqual([[4, 'sshd'], [19, 'sshd'], [34, 'sshd'], [49, 'sshd'], [64, 'recidive']]);
  });

  it('blocks for exactly 10 minutes', () => {
    const row = attack(1, false, 15).map(cellOf);
    expect(row).toEqual([...Array(5).fill('ok'), ...Array(10).fill('hit')]);
  });
});

describe('the text of the figure', () => {
  const at = (every: number, recidive: boolean, shown: number) =>
    statusAt(attack(every, recidive, MINUTES), shown, recidive, inOneWeek(every, recidive));

  it('says what happened at each point', () => {
    expect(at(1, false, 0)).toBe('No try yet. The firewall lets every address in.');
    expect(at(1, false, 4)).toBe('Fail2Ban counts 4 failures now. It blocks at 5 in 10 minutes.');
    expect(at(1, false, 5)).toBe('Ban 1. The firewall blocks the address for 10 minutes.');
    expect(at(1, false, 15)).toBe('The ban is over. The address can try again.');
    expect(at(1, true, 20)).toBe('Ban 2 of 5. The firewall blocks the address for 10 minutes.');
    expect(at(1, true, 65)).toBe('Ban 5 in one day. Now recidive blocks the address for 1 week.');
    expect(at(1, false, MINUTES)).toBe('8 bans in 2 hours. Still, 3,360 passwords arrive in a week.');
    expect(at(1, true, MINUTES)).toBe('Ban 5 lasts 1 week. Only 25 passwords arrive in a week.');
    expect(at(3, true, MINUTES)).toBe('No ban, also with recidive. 3,360 passwords arrive in a week.');
  });

  it('changes the summary of a fast run only at a ban and at the end', () => {
    const summaries = (every: number, recidive: boolean) => {
      const run = attack(every, recidive, MINUTES);
      return new Set(run.map((_, i) => summaryAt(run, i + 1, recidive, inOneWeek(every, recidive)))).size;
    };
    expect([summaries(1, false), summaries(1, true), summaries(3, false)]).toEqual([10, 7, 2]);
  });

  it('shows the firewall as it is after the minute', () => {
    const run = attack(1, true, MINUTES);
    expect([undefined, run[3], run[4], run[13], run[14], run[64]].map(firewallText)).toEqual([
      'OPEN', 'OPEN', 'BLOCKS 10 MIN MORE', 'BLOCKS 1 MIN MORE', 'OPEN', 'BLOCKS FOR 1 WEEK',
    ]);
  });
});
