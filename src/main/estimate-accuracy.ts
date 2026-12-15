// What the diagnostics journal says about how good an estimated usage window was.
//
// The end of a window is deduced from the first message sent after the previous one ended (see
// quota.ts). It is only an estimate: a message sent from a phone or another browser is never seen
// and opens the window earlier. When the page finally shows its usage banner, the banner gives the
// real end: the gap between the two is the error of the estimate, written down here so that a
// week of use tells how far it drifts, without capturing anything.
//
// No dependency on Electron: testable without launching the app.
import type { QuotaInfo, QuotaSession } from '../shared/quota';
import { type Detail, momentDetail } from './diagnostics-log';

const TEN_MIN = 10 * 60_000;

/**
 * How far a deduced end was from the one the banner then gave, as journal details. `errorMin` is
 * the banner's end minus the estimate, in minutes: negative when the window really ends earlier
 * than estimated (a message was sent elsewhere first), positive when it ends later. The banner
 * only gives a time of day, so a gap of a minute or two is the banner's rounding, not an error.
 *
 * `errorFlooredMin` is the same error if the estimate were rounded down to 10 minutes: two ends
 * read on a real page were both a multiple of 10 minutes (22:10, 21:20), so the service may round
 * the ends of its windows. If that error is 0 for a week of windows where `errorMin` is not, it does.
 */
export function checkEstimate(estimated: QuotaSession, read: QuotaInfo): Detail {
  return {
    openedAt: momentDetail(estimated.startedAt),
    estimatedEndsAt: momentDetail(estimated.resetsAt),
    readEndsAt: momentDetail(read.resetsAt),
    // `|| 0`: a gap of a few seconds early rounds to -0, which is no different from 0.
    errorMin: Math.round((read.resetsAt - estimated.resetsAt) / 60_000) || 0,
    errorFlooredMin:
      Math.round((read.resetsAt - Math.floor(estimated.resetsAt / TEN_MIN) * TEN_MIN) / 60_000) ||
      0,
    level: read.level,
  };
}

export interface WindowGaps {
  /** A usage window of this account ended at `at` (epoch milliseconds). */
  ended(id: string, at: number): void;
  /**
   * A message opened a window at `at`: the whole minutes since the previous one ended, or null
   * when that end was not told (restored from a file with no time, or never seen). Asked once per
   * end: the gap is only meaningful for the first message after it.
   */
  opened(id: string, at: number): number | null;
  /** Forgets an account (deleted). */
  forget(id: string): void;
}

/** Remembers when each account's last window ended, to tell how long the account then stayed idle. */
export function createWindowGaps(): WindowGaps {
  const endedAt = new Map<string, number>();
  return {
    ended(id, at) {
      endedAt.set(id, at);
    },
    opened(id, at) {
      const end = endedAt.get(id);
      endedAt.delete(id);
      // A clock that stepped back would give a negative gap: it says nothing.
      return end === undefined || at < end ? null : Math.round((at - end) / 60_000);
    },
    forget(id) {
      endedAt.delete(id);
    },
  };
}
