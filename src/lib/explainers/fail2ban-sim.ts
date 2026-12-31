/** The defaults of Fail2Ban 1.0.2: `maxretry`, `findtime` and `bantime` in `jail.conf`, in minutes. */
export const MAX_RETRY = 5;
const FIND_MINUTES = 10;
const BAN_MINUTES = 10;
/** The `recidive` jail counts bans, not failures. */
const DAY = 24 * 60;
export const WEEK = 7 * DAY;

export const MINUTES = 120;
export const PER_ROW = 15;
export const SPEED = { min: 1, max: 5, first: 1 };

interface Ticket {
  first: number;
  count: number;
}

/** Python rounds a half to the even number. */
function pythonRound(value: number): number {
  const floor = Math.floor(value);
  if (value - floor !== 0.5) return Math.round(value);
  return floor % 2 ? floor + 1 : floor;
}

/**
 * Counts a failure like Fail2Ban: when the failures cover more than `window`, it estimates how many fit in it.
 * See `adjustTime` in https://github.com/fail2ban/fail2ban/blob/1.0.2/fail2ban/server/ticket.py
 */
export function addFailure(ticket: Ticket | null, now: number, window: number): Ticket {
  if (!ticket) return { first: now, count: 1 };
  if (ticket.first >= now - window) return { first: ticket.first, count: ticket.count + 1 };
  return { first: now - window, count: pythonRound((ticket.count / (now - ticket.first)) * window) + 1 };
}

type Jail = 'sshd' | 'recidive';

export interface Minute {
  tries: boolean;
  /** The jail that keeps the address out during this minute. */
  blockedBy: Jail | null;
  /** The jail that starts a ban at the end of this minute. */
  ban: Jail | null;
  /** Minutes that the block still lasts after this one. */
  left: number;
  /** Failures that the sshd jail holds after this minute. */
  failures: number;
  /** Bans by the sshd jail so far. */
  bans: number;
}

interface Jails {
  failures: Ticket | null;
  repeats: Ticket | null;
}

/** Counts one failed login in both jails, and says which one starts a ban. */
function fail(jails: Jails, now: number, recidive: boolean): Jails & { held: number; ban: Jail | null } {
  const failures = addFailure(jails.failures, now, FIND_MINUTES);
  const held = failures.count;
  if (held < MAX_RETRY) return { failures, repeats: jails.repeats, held, ban: null };
  const repeats = recidive ? addFailure(jails.repeats, now, DAY) : null;
  return repeats && repeats.count >= MAX_RETRY
    ? { failures: null, repeats: null, held, ban: 'recidive' }
    : { failures: null, repeats, held, ban: 'sshd' };
}

/** One address that tries a password every `every` minutes. */
export function attack(every: number, recidive: boolean, minutes: number): Minute[] {
  let jails: Jails = { failures: null, repeats: null };
  let jail: Jail | null = null;
  let until = -1;
  let bans = 0;
  return Array.from({ length: minutes }, (_, minute) => {
    const tries = minute % every === 0;
    const blockedBy = minute <= until ? jail : null;
    if (!tries || blockedBy) {
      return { tries, blockedBy, ban: null, left: Math.max(0, until - minute), failures: jails.failures?.count ?? 0, bans };
    }
    const { held, ban, ...next } = fail(jails, minute, recidive);
    jails = next;
    if (ban) {
      bans++;
      jail = ban;
      until = minute + (ban === 'recidive' ? WEEK : BAN_MINUTES);
    }
    return { tries, blockedBy, ban, left: Math.max(0, until - minute), failures: held, bans };
  });
}

/** Passwords that reach the server. */
export const passwords = (minutes: Minute[]): number => minutes.filter((m) => m.tries && !m.blockedBy).length;

/** Passwords that reach the server in one week. */
export const inOneWeek = (every: number, recidive: boolean): string =>
  passwords(attack(every, recidive, WEEK)).toLocaleString('en-US');

/** How one minute looks: a password reached SSH, the address was blocked, or nothing came. */
export const cellOf = ({ tries, blockedBy }: Minute): 'hit' | 'ok' | 'quiet' =>
  blockedBy ? 'hit' : tries ? 'ok' : 'quiet';

export const clockText = (minutes: number): string =>
  `${Math.floor(minutes / 60)}H ${String(minutes % 60).padStart(2, '0')}M`;

/** The jail that blocks the address after a minute, if one does. */
const jailAfter = ({ left, ban, blockedBy }: Minute): Jail | null => (left > 0 ? (ban ?? blockedBy) : null);

export function firewallText(last: Minute | undefined): string {
  const jail = last && jailAfter(last);
  if (!jail) return 'OPEN';
  return jail === 'recidive' ? 'BLOCKS FOR 1 WEEK' : `BLOCKS ${last.left} MIN MORE`;
}

function endText(minutes: Minute[], recidive: boolean, week: string): string {
  const { bans } = minutes[minutes.length - 1];
  if (minutes.some((m) => m.ban === 'recidive')) return `Ban ${bans} lasts 1 week. Only ${week} passwords arrive in a week.`;
  if (bans) return `${bans} bans in 2 hours. Still, ${week} passwords arrive in a week.`;
  return `No ban${recidive ? ', also with recidive' : ' at this speed'}. ${week} passwords arrive in a week.`;
}

/** What the reader sees after `shown` minutes. */
export function statusAt(minutes: Minute[], shown: number, recidive: boolean, week: string): string {
  if (shown === 0) return 'No try yet. The firewall lets every address in.';
  if (shown === minutes.length) return endText(minutes, recidive, week);
  const last = minutes[shown - 1];
  switch (jailAfter(last)) {
    case 'recidive':
      return `Ban ${MAX_RETRY} in one day. Now recidive blocks the address for 1 week.`;
    case 'sshd':
      return `Ban ${last.bans}${recidive ? ` of ${MAX_RETRY}` : ''}. The firewall blocks the address for ${BAN_MINUTES} minutes.`;
    default:
      return last.blockedBy
        ? 'The ban is over. The address can try again.'
        : `Fail2Ban counts ${last.failures} failures now. It blocks at ${MAX_RETRY} in ${FIND_MINUTES} minutes.`;
  }
}

/** Like `statusAt`, for a fast run: it changes only when a ban starts or the run ends. */
export function summaryAt(minutes: Minute[], shown: number, recidive: boolean, week: string): string {
  const last = minutes[shown - 1];
  if (shown === minutes.length || jailAfter(last) === 'recidive') return statusAt(minutes, shown, recidive, week);
  return last.bans
    ? `Bans so far: ${last.bans}. Each one lasts ${BAN_MINUTES} minutes.`
    : `No ban so far. Fail2Ban never counts ${MAX_RETRY} failures in ${FIND_MINUTES} minutes.`;
}
