import { mock } from 'node:test';
import type { ElectronApplication, Page } from '@playwright/test';
import { PROVIDERS } from '../src/main/providers';
import { createQuotaTracker, type QuotaTracker, type WindowEnd } from '../src/main/quota';
import { isAcceptedMessage, responseType, type SentMessageShape } from '../src/main/sent-message';
import { parseState, parseUsage } from '../src/main/state';
import {
  formatRemaining,
  openSession,
  parseBanner,
  quotaTone,
  remainingRatio,
  WINDOW_MS,
} from '../src/shared/quota';
import {
  addAccount,
  editState,
  evalIn,
  expect,
  type Launched,
  publicState,
  savedState,
  test,
  waitForServices,
  wakeAfter,
} from './fixtures';

// Reading the banner: a pure function, no app needed.
test.describe('usage banner parsing', () => {
  const now = new Date(2026, 10, 26, 2, 18).getTime();
  const hoursOf = (ms: number) => new Date(ms).getHours();

  test('limit reached, in French and in English', () => {
    const fr = parseBanner('Vous n’avez plus de messages gratuits jusqu’à 06:00.', now);
    expect(fr?.level).toBe('reached');
    expect(hoursOf(fr?.resetsAt ?? 0)).toBe(6);
    const en = parseBanner('You are out of free messages until 6:00 PM', now);
    expect(en?.level).toBe('reached');
    expect(hoursOf(en?.resetsAt ?? 0)).toBe(18);
  });

  test('more than 90 % used is a warning', () => {
    const info = parseBanner(
      'Vous avez utilisé plus de 90 % de votre limite de 5 heures · Réinitialisation à 06:00',
      now
    );
    expect(info?.level).toBe('warning');
  });

  test('a time run into the text that follows it is still read', () => {
    // The text of a page can have no space between the banner's parts.
    const info = parseBanner(
      'Vous avez utilisé plus de 90 % de votre limite de 5 heures · Réinitialisation à 11:30Mettre à niveau',
      now
    );
    expect(info?.level).toBe('warning');
    expect(info && info.resetsAt - now).toBe(9 * 3600e3 + 12 * 60e3);
  });

  test('a reset given as a duration is read as one, not as a time of day', () => {
    const french = parseBanner(
      'Plus de 90 % de votre limite de 5 heures · Réinitialisation dans 2 h 30',
      now
    );
    expect(french?.level).toBe('warning');
    expect(french && french.resetsAt - now).toBe(150 * 60e3);
    expect(parseBanner('Réinitialisation dans 45 min', now)?.resetsAt).toBe(now + 45 * 60e3);
    expect(parseBanner('You will be back in 1 hour and 5 minutes', now)?.resetsAt).toBe(
      now + 65 * 60e3
    );
    expect(parseBanner('Resets in 3 hours', now)?.resetsAt).toBe(now + 3 * 3600e3);
    // A limit of "5 heures" is not a duration until the reset.
    expect(parseBanner('limite de 5 heures', now)).toBeNull();
  });

  test('a reset time already past today means tomorrow', () => {
    const info = parseBanner('reset at 02:00', now);
    expect(info && info.resetsAt - now).toBe(23 * 3600e3 + 42 * 60e3);
  });

  test('a banner without a time is ignored', () => {
    expect(parseBanner('Claude can make mistakes', now)).toBeNull();
  });

  test('hourglass ratio, tone and remaining time', () => {
    const info = parseBanner('until 06:00', now);
    if (!info) throw new Error('banner not parsed');
    expect(remainingRatio(info, now)).toBeCloseTo((3 * 60 + 42) / 300, 3);
    expect(remainingRatio(info, info.resetsAt)).toBe(0);
    expect(quotaTone(info, now)).toBe('full');
    expect(quotaTone(info, info.resetsAt - 5 * 60e3)).toBe('ok');
    expect(formatRemaining(3 * 3600e3 + 40 * 60e3)).toBe('3 h 40');
    expect(formatRemaining(45 * 60e3)).toBe('45 min');
  });
});

// Deducing the next reset from the first message sent after the previous window ended: the
// tracker alone, with a fake clock and fake timers, no app needed.
test.describe('next reset deduced from the first message', () => {
  const HOUR = 3600e3;
  const MIN = 60e3;
  // 14:00 local time; "until 18:00" is the next reset.
  const start = new Date(2026, 10, 28, 14, 0).getTime();
  const limitReached = 'You are out of free messages until 18:00.';

  /** Runs `body` with a tracker whose clock and timers are driven by `advance`. */
  function withTracker(
    body: (ctx: {
      tracker: ReturnType<typeof createQuotaTracker>;
      advance: (ms: number) => void;
      now: () => number;
      resets: string[];
      changes: () => number;
    }) => void
  ): void {
    mock.timers.enable({ apis: ['setTimeout'] });
    let clock = start;
    let changes = 0;
    const resets: string[] = [];
    const tracker = createQuotaTracker({
      now: () => clock,
      onChange: () => {
        changes++;
      },
      onReset: (id, previous) => resets.push(`${id}:${previous.level}`),
    });
    try {
      body({
        tracker,
        advance: (ms) => {
          clock += ms;
          mock.timers.tick(ms);
        },
        now: () => clock,
        resets,
        changes: () => changes,
      });
    } finally {
      tracker.dispose();
      mock.timers.reset();
    }
  }

  test('a window lasts 5 hours from the message that opens it', () => {
    expect(openSession(start)).toEqual({ startedAt: start, resetsAt: start + WINDOW_MS });
    expect(WINDOW_MS).toBe(5 * HOUR);
  });

  test('the first message after a limit is reset opens the next window', () => {
    withTracker(({ tracker, advance, now, resets }) => {
      tracker.report('a', limitReached); // limit reached at 14:00, back at 18:00
      advance(4 * HOUR);
      expect(resets).toEqual(['a:reached']);
      expect(tracker.snapshot()).toEqual({});
      expect(tracker.sessions()).toEqual({});

      advance(72 * MIN); // the user comes back at 19:12 and sends a message
      const sentAt = now();
      expect(tracker.messageSent('a')).toBe(true);
      const session = tracker.sessions().a;
      expect(session).toEqual({ startedAt: sentAt, resetsAt: sentAt + 5 * HOUR });
      // 19:12 + 5 h = 00:12 the next day
      expect(new Date(session?.resetsAt ?? 0).getHours()).toBe(0);
      expect(new Date(session?.resetsAt ?? 0).getMinutes()).toBe(12);
    });
  });

  test('later messages in the same window do not move its end', () => {
    withTracker(({ tracker, advance }) => {
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      expect(tracker.messageSent('a')).toBe(true);
      const first = tracker.sessions().a;
      advance(2 * HOUR);
      expect(tracker.messageSent('a')).toBe(false);
      expect(tracker.sessions().a).toEqual(first);
    });
  });

  // The first message while "reached" is always excused: it may be the reply that was already in
  // flight when the banner appeared, finishing as it normally would (see the e2e test further
  // down, "the first message after a reset..."). A SECOND one is not excused the same way: at that
  // point nothing in reality still matches a banner claiming no message can get through, so it is
  // proof the banner no longer holds (misread, or the window already ended unseen). Rather than
  // leave the account showing a limit it plainly is not under until that (possibly wrong) time
  // arrives, the message corrects it: the window is treated as over now.
  test('a second message while still "reached" corrects it, the first is excused', () => {
    withTracker(({ tracker, advance, now, resets }) => {
      tracker.report('a', limitReached); // claims reached until 18:00 (4 h away)
      advance(1 * HOUR); // well before that claimed reset
      expect(tracker.messageSent('a')).toBe(false); // excused: the reply already in flight
      expect(tracker.snapshot().a?.level).toBe('reached');
      advance(1 * HOUR); // still well before that claimed reset
      const sentAt = now();
      expect(tracker.messageSent('a')).toBe(true); // a further one: the banner does not hold
      expect(tracker.snapshot()).toEqual({});
      expect(resets).toEqual(['a:reached']);
      expect(tracker.sessions().a).toEqual({ startedAt: sentAt, resetsAt: sentAt + 5 * HOUR });
    });
  });

  // A "warning" banner (over 90 % used, not blocked) is not contradicted by a message going
  // through: it stays until its own reset, however many messages go through meanwhile.
  test('messages while only a warning stands do not touch it', () => {
    withTracker(({ tracker, advance }) => {
      tracker.report('a', 'You have used over 90% of your 5-hour limit · Resets at 18:00');
      advance(1 * HOUR);
      expect(tracker.messageSent('a')).toBe(false);
      advance(1 * HOUR);
      expect(tracker.messageSent('a')).toBe(false);
      expect(tracker.snapshot().a?.level).toBe('warning');
      expect(tracker.sessions()).toEqual({});
    });
  });

  test('without a known reset, a message is not turned into a guess', () => {
    withTracker(({ tracker }) => {
      expect(tracker.messageSent('a')).toBe(false);
      expect(tracker.sessions()).toEqual({});
    });
  });

  test('the window ends after 5 hours and the next message opens another', () => {
    withTracker(({ tracker, advance, now, resets }) => {
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      tracker.messageSent('a');
      advance(5 * HOUR - 1);
      expect(Object.keys(tracker.sessions())).toEqual(['a']);
      advance(1);
      expect(tracker.sessions()).toEqual({});
      // an estimated window that ends is not a "limit is back" event
      expect(resets).toEqual(['a:reached']);

      const sentAt = now() + 20 * MIN;
      advance(20 * MIN);
      expect(tracker.messageSent('a')).toBe(true);
      expect(tracker.sessions().a?.startedAt).toBe(sentAt);
    });
  });

  test('the banner replaces the estimate with the exact time', () => {
    withTracker(({ tracker, advance }) => {
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      tracker.messageSent('a'); // estimated: ends at 23:00
      expect(tracker.sessions().a).toBeDefined();
      // 90 % used, the page says the window resets at 22:30 (messages were sent elsewhere too)
      tracker.report('a', 'You have used over 90% of your 5-hour limit · Resets at 22:30');
      expect(tracker.sessions()).toEqual({});
      expect(tracker.snapshot().a?.level).toBe('warning');
      expect(new Date(tracker.snapshot().a?.resetsAt ?? 0).getHours()).toBe(22);
    });
  });

  test('a window that ended with a warning (not the limit) also reopens', () => {
    withTracker(({ tracker, advance, resets }) => {
      tracker.report('a', 'You have used over 90% of your 5-hour limit · Resets at 16:00');
      advance(2 * HOUR);
      expect(resets).toEqual(['a:warning']);
      expect(tracker.messageSent('a')).toBe(true);
    });
  });

  test('accounts are independent, and a deleted account is forgotten', () => {
    withTracker(({ tracker, advance, changes }) => {
      tracker.report('a', limitReached);
      tracker.report('b', limitReached);
      advance(4 * HOUR);
      expect(tracker.messageSent('a')).toBe(true);
      expect(Object.keys(tracker.sessions())).toEqual(['a']);
      const before = changes();
      tracker.forget('a');
      expect(tracker.sessions()).toEqual({});
      expect(changes()).toBe(before + 1);
      // 'b' was reset too and can still open its window; 'a', forgotten, cannot
      expect(tracker.messageSent('a')).toBe(false);
      expect(tracker.messageSent('b')).toBe(true);
    });
  });

  // What must outlive the app: a tracker is saved, thrown away, and a new one restores it after
  // some time with the app closed (no timer runs while it is closed). `sleep` is the computer
  // sleeping: the clock moves on, the timers do not (they are late once it wakes).
  function withClock(
    body: (ctx: {
      create: () => QuotaTracker;
      advance: (ms: number) => void;
      sleep: (ms: number) => void;
      now: () => number;
      resets: string[];
      ends: ({ id: string } & WindowEnd)[];
    }) => void
  ): void {
    mock.timers.enable({ apis: ['setTimeout'] });
    let clock = start;
    const resets: string[] = [];
    const ends: ({ id: string } & WindowEnd)[] = [];
    const created: QuotaTracker[] = [];
    const create = () => {
      const tracker = createQuotaTracker({
        now: () => clock,
        onChange: () => {},
        onReset: (id, previous) => resets.push(`${id}:${previous.level}`),
        onWindowEnded: (id, end) => ends.push({ id, ...end }),
      });
      created.push(tracker);
      return tracker;
    };
    try {
      body({
        create,
        advance: (ms) => {
          clock += ms;
          mock.timers.tick(ms);
        },
        sleep: (ms) => {
          clock += ms;
        },
        now: () => clock,
        resets,
        ends,
      });
    } finally {
      for (const tracker of created) tracker.dispose();
      mock.timers.reset();
    }
  }

  test('a deduced window survives a restart, then ends on time', () => {
    withClock(({ create, advance, now }) => {
      const before = create();
      before.report('a', limitReached);
      advance(4 * HOUR);
      before.messageSent('a'); // the limit ended at 18:00: this message opens the window
      const startedAt = now();
      const saved = before.save();
      expect(saved).toEqual({ a: { windowStartedAt: startedAt } });
      before.dispose();

      advance(2 * HOUR); // the app stays closed for 2 hours
      const after = create();
      after.restore(saved);
      expect(after.sessions().a).toEqual({ startedAt, resetsAt: startedAt + 5 * HOUR });
      expect(after.messageSent('a')).toBe(false); // the window is still open

      advance(3 * HOUR);
      expect(after.sessions()).toEqual({});
      expect(after.messageSent('a')).toBe(true);
    });
  });

  test('a window that ended while the app was closed lets the next message open another', () => {
    withClock(({ create, advance, now }) => {
      const before = create();
      before.report('a', limitReached);
      advance(4 * HOUR);
      before.messageSent('a');
      const saved = before.save();
      before.dispose();

      advance(6 * HOUR);
      const after = create();
      after.restore(saved);
      expect(after.sessions()).toEqual({});
      expect(after.messageSent('a')).toBe(true);
      expect(after.sessions().a?.startedAt).toBe(now());
    });
  });

  test('a limit that ended while the app was closed lets the next message open a window', () => {
    withClock(({ create, advance, now, resets }) => {
      const before = create();
      before.report('a', limitReached); // back at 18:00
      const saved = before.save();
      expect(saved.a?.limitEndsAt).toBe(start + 4 * HOUR);
      before.dispose();

      advance(5 * HOUR); // reopened at 19:00
      const after = create();
      after.restore(saved);
      expect(after.messageSent('a')).toBe(true);
      expect(after.sessions().a?.startedAt).toBe(now());
      // the user was not there to be told: no "limit is back" notification
      expect(resets).toEqual([]);
    });
  });

  test('a limit still standing at launch ends on time, without a banner to confirm it', () => {
    withClock(({ create, advance, resets }) => {
      const before = create();
      before.report('a', limitReached);
      const saved = before.save();
      before.dispose();

      advance(2 * HOUR); // reopened at 16:00, the limit stands until 18:00
      const after = create();
      after.restore(saved);
      expect(after.snapshot()).toEqual({}); // only the end is known, not what the page shows
      expect(after.save().a).toEqual({ limitEndsAt: start + 4 * HOUR });
      expect(after.messageSent('a')).toBe(false);

      advance(2 * HOUR);
      expect(after.messageSent('a')).toBe(true);
      expect(resets).toEqual([]);
    });
  });

  test('the banner shown again when the page loads takes over from what was restored', () => {
    withClock(({ create, advance, resets }) => {
      const before = create();
      before.report('a', limitReached);
      const saved = before.save();
      before.dispose();

      advance(2 * HOUR);
      const after = create();
      after.restore(saved);
      after.report('a', limitReached); // the page loads and shows its banner
      expect(after.snapshot().a?.level).toBe('reached');
      expect(after.messageSent('a')).toBe(false);

      advance(2 * HOUR); // now the limit really ends, and the user is told
      expect(resets).toEqual(['a:reached']);
      expect(after.messageSent('a')).toBe(true);
    });
  });

  test('nothing is kept for an account with nothing to remember, or one that was deleted', () => {
    withClock(({ create, advance }) => {
      const tracker = create();
      expect(tracker.save()).toEqual({});
      tracker.report('a', limitReached);
      tracker.forget('a');
      expect(tracker.save()).toEqual({});

      tracker.report('b', limitReached);
      advance(4 * HOUR); // 'b' is known to have ended
      expect(tracker.save()).toEqual({ b: { reopenable: true } });
      tracker.forget('b');
      expect(tracker.save()).toEqual({});
    });
  });

  test('a save that comes after the app stopped (quitting) still has everything', () => {
    withClock(({ create, advance }) => {
      const tracker = create();
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      tracker.messageSent('a');
      const saved = tracker.save();
      tracker.dispose();
      expect(tracker.save()).toEqual(saved);
      expect(Object.keys(saved)).toEqual(['a']);
    });
  });

  test('times that cannot come from the page are not trusted', () => {
    withClock(({ create, now }) => {
      const tracker = create();
      tracker.restore({
        a: { windowStartedAt: now() + HOUR }, // a clock that moved back
        b: { limitEndsAt: now() + 30 * HOUR }, // a banner never gives a time that far
      });
      expect(tracker.sessions()).toEqual({});
      expect(tracker.messageSent('a')).toBe(false);
      expect(tracker.messageSent('b')).toBe(false);
      expect(tracker.save()).toEqual({});
    });
  });

  // The end of a window is told once, with its own time, however it came to be known.
  test('a limit that is reset tells the window ended, with its exact end', () => {
    withClock(({ create, advance, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached); // back at 18:00
      advance(3 * HOUR);
      expect(ends).toEqual([]);
      advance(HOUR);
      expect(ends).toEqual([{ id: 'a', endedAt: start + 4 * HOUR, exact: true }]);
    });
  });

  test('a second message that corrects a stale "reached" banner tells the window ended now, as an estimate', () => {
    withClock(({ create, advance, now, resets, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached); // claims reached until 18:00
      advance(HOUR); // 15:00: a first message gets through (excused: already in flight)
      tracker.messageSent('a');
      advance(HOUR); // 16:00: a further one, still well before 18:00
      const sentAt = now();
      tracker.messageSent('a');
      // Told as ending now, not at the 18:00 the banner claimed, and not as an exact reset: this
      // is a correction, which must not be mistaken for a confirmed banner reading downstream
      // (the estimate-accuracy check in index.ts compares a deduced end to a later *exact* one).
      expect(ends).toEqual([{ id: 'a', endedAt: sentAt, exact: false }]);
      expect(resets).toEqual(['a:reached']);
    });
  });

  test('a window deduced from a message ends as an estimate', () => {
    withClock(({ create, advance, now, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      tracker.messageSent('a');
      const openedAt = now();
      advance(5 * HOUR);
      expect(ends).toEqual([
        { id: 'a', endedAt: start + 4 * HOUR, exact: true },
        { id: 'a', endedAt: openedAt + 5 * HOUR, exact: false },
      ]);
    });
  });

  test('a limit that ended while the computer slept is told on waking, with its real end', () => {
    withClock(({ create, sleep, resets, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached); // back at 18:00
      sleep(6 * HOUR); // 20:00: the timer did not ring
      expect(ends).toEqual([]);
      expect(tracker.snapshot().a?.level).toBe('reached');

      tracker.resume();
      expect(ends).toEqual([{ id: 'a', endedAt: start + 4 * HOUR, exact: true }]);
      expect(resets).toEqual(['a:reached']);
      expect(tracker.snapshot()).toEqual({});
      expect(tracker.messageSent('a')).toBe(true);
    });
  });

  test('a deduced window that ended while the computer slept is told on waking', () => {
    withClock(({ create, advance, sleep, now, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      tracker.messageSent('a');
      const openedAt = now();
      ends.length = 0;

      sleep(6 * HOUR);
      expect(tracker.sessions().a).toBeDefined();
      tracker.resume();
      expect(ends).toEqual([{ id: 'a', endedAt: openedAt + 5 * HOUR, exact: false }]);
      expect(tracker.sessions()).toEqual({});
      expect(tracker.messageSent('a')).toBe(true);
    });
  });

  test('waking up while a window is still open times it again from the clock', () => {
    withClock(({ create, advance, sleep, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached); // back at 18:00
      sleep(HOUR); // 15:00, but the timer still has its 4 hours to wait
      tracker.resume();
      expect(ends).toEqual([]);
      advance(3 * HOUR); // 18:00 by the clock
      expect(ends).toEqual([{ id: 'a', endedAt: start + 4 * HOUR, exact: true }]);
    });
  });

  test('waking up again tells nothing twice', () => {
    withClock(({ create, advance, resets, ends }) => {
      const tracker = create();
      tracker.report('a', limitReached);
      advance(4 * HOUR);
      expect(ends).toHaveLength(1);
      tracker.resume();
      tracker.resume();
      expect(ends).toHaveLength(1);
      expect(resets).toEqual(['a:reached']);
    });
  });

  test('a limit that ended while the app was closed is told at launch, with its end', () => {
    withClock(({ create, advance, resets, ends }) => {
      const before = create();
      before.report('a', limitReached); // back at 18:00
      const saved = before.save();
      before.dispose();

      advance(5 * HOUR);
      const after = create();
      after.restore(saved);
      expect(ends).toEqual([{ id: 'a', endedAt: start + 4 * HOUR, exact: true }]);
      expect(resets).toEqual([]); // no "limit is back" notification for a user who was away
      after.resume();
      expect(ends).toHaveLength(1);
    });
  });

  test('a window deduced before the app was closed is told at launch if it ended meanwhile', () => {
    withClock(({ create, advance, now, ends }) => {
      const before = create();
      before.report('a', limitReached);
      advance(4 * HOUR);
      before.messageSent('a');
      const openedAt = now();
      const saved = before.save();
      before.dispose();
      ends.length = 0;

      advance(6 * HOUR);
      const after = create();
      after.restore(saved);
      expect(ends).toEqual([{ id: 'a', endedAt: openedAt + 5 * HOUR, exact: false }]);
    });
  });

  test('a limit still standing at launch tells its end when it comes', () => {
    withClock(({ create, advance, resets, ends }) => {
      const before = create();
      before.report('a', limitReached);
      const saved = before.save();
      before.dispose();

      advance(2 * HOUR);
      const after = create();
      after.restore(saved);
      expect(ends).toEqual([]);
      advance(2 * HOUR);
      expect(ends).toEqual([{ id: 'a', endedAt: start + 4 * HOUR, exact: true }]);
      expect(resets).toEqual([]);
    });
  });

  test('a window already known to be over, without a time, tells nothing at launch', () => {
    withClock(({ create, ends }) => {
      const tracker = create();
      tracker.restore({ a: { reopenable: true } });
      expect(ends).toEqual([]);
      expect(tracker.messageSent('a')).toBe(true);
    });
  });
});

// What the state file keeps of it: only valid times, only for accounts that still exist.
test.describe('weekly window read from a refused message', () => {
  const DAY = 24 * 3600e3;
  const start = new Date(2026, 11, 13, 21, 0).getTime();

  function withTracker(
    body: (ctx: {
      tracker: ReturnType<typeof createQuotaTracker>;
      advance: (ms: number) => void;
      changes: () => number;
    }) => void
  ): void {
    mock.timers.enable({ apis: ['setTimeout'] });
    let clock = start;
    let changes = 0;
    const tracker = createQuotaTracker({
      now: () => clock,
      onChange: () => {
        changes++;
      },
      onReset: () => {},
    });
    try {
      body({
        tracker,
        advance: (ms) => {
          clock += ms;
          mock.timers.tick(ms);
        },
        changes: () => changes,
      });
    } finally {
      tracker.dispose();
      mock.timers.reset();
    }
  }

  test('is kept until it resets, then goes', () => {
    withTracker(({ tracker, advance, changes }) => {
      expect(tracker.reportWeekly('a', { resetsAt: start + 4 * DAY, utilization: 0.1 })).toBe(true);
      expect(tracker.weekly()).toEqual({ a: { resetsAt: start + 4 * DAY, utilization: 0.1 } });
      expect(changes()).toBe(1);
      advance(4 * DAY - 1000);
      expect(tracker.weekly().a).toBeDefined();
      advance(1000);
      expect(tracker.weekly()).toEqual({});
      expect(changes()).toBe(2);
    });
  });

  test('the same window told again changes nothing; a new one replaces it', () => {
    withTracker(({ tracker, changes }) => {
      const weekly = { resetsAt: start + 3 * DAY, utilization: 0.5 };
      tracker.reportWeekly('a', weekly);
      expect(tracker.reportWeekly('a', { ...weekly })).toBe(false);
      expect(changes()).toBe(1);
      expect(tracker.reportWeekly('a', { ...weekly, utilization: 0.6 })).toBe(true);
      expect(tracker.weekly().a?.utilization).toBe(0.6);
    });
  });

  test('a reset in the past, or beyond a week, is not a weekly window', () => {
    withTracker(({ tracker, changes }) => {
      expect(tracker.reportWeekly('a', { resetsAt: start - 1 })).toBe(false);
      expect(tracker.reportWeekly('a', { resetsAt: start + 30 * DAY })).toBe(false);
      expect(tracker.reportWeekly('a', { resetsAt: Number.NaN })).toBe(false);
      expect(tracker.weekly()).toEqual({});
      expect(changes()).toBe(0);
    });
  });

  test('is forgotten with the account, saved, and put back at the next launch', () => {
    withTracker(({ tracker }) => {
      tracker.reportWeekly('a', { resetsAt: start + 2 * DAY, utilization: 0.3 });
      tracker.reportWeekly('b', { resetsAt: start + 5 * DAY });
      tracker.forget('b');
      const saved = tracker.save();
      expect(saved).toEqual({ a: { weekly: { resetsAt: start + 2 * DAY, utilization: 0.3 } } });

      const next = createQuotaTracker({
        now: () => start + DAY,
        onChange: () => {},
        onReset: () => {},
      });
      next.restore(saved);
      expect(next.weekly()).toEqual({ a: { resetsAt: start + 2 * DAY, utilization: 0.3 } });
      next.dispose();
      // One that passed while the app was closed is not put back.
      const later = createQuotaTracker({
        now: () => start + 3 * DAY,
        onChange: () => {},
        onReset: () => {},
      });
      later.restore(saved);
      expect(later.weekly()).toEqual({});
      later.dispose();
    });
  });

  test('a weekly window that passed while the computer slept goes when it wakes', () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    let clock = start;
    const tracker = createQuotaTracker({ now: () => clock, onChange: () => {}, onReset: () => {} });
    try {
      tracker.reportWeekly('a', { resetsAt: start + DAY });
      tracker.reportWeekly('b', { resetsAt: start + 3 * DAY });
      // The clock moved on while the timers did not ring.
      clock += 2 * DAY;
      tracker.resume();
      expect(Object.keys(tracker.weekly())).toEqual(['b']);
    } finally {
      tracker.dispose();
      mock.timers.reset();
    }
  });
});

test.describe('saved usage in state.json', () => {
  const account = { id: 'abcd1234', name: 'Claude 1', color: '#d97757', provider: 'claude' };
  const parse = (usage: unknown) => parseState({ accounts: [account], usage }).usage;

  test('keeps the times and the flag', () => {
    const saved = { windowStartedAt: 1_000, limitEndsAt: 2_000, reopenable: true };
    expect(parse({ abcd1234: saved })).toEqual({ abcd1234: saved });
  });

  test('drops what is not a valid time, an unknown account and empty entries', () => {
    expect(parse({ ffff0000: { reopenable: true } })).toEqual({});
    expect(
      parse({
        abcd1234: { windowStartedAt: '1000', limitEndsAt: -5, reopenable: 'yes' },
      })
    ).toEqual({});
    expect(parse({ abcd1234: { windowStartedAt: Number.NaN, limitEndsAt: 0 } })).toEqual({});
    expect(parse({ abcd1234: 42 })).toEqual({});
    expect(parse({ abcd1234: { windowStartedAt: 5, other: 'ignored' } })).toEqual({
      abcd1234: { windowStartedAt: 5 },
    });
  });

  test('keeps the weekly window, with its use when it is a number', () => {
    expect(parse({ abcd1234: { weekly: { resetsAt: 9_000, utilization: 0.4 } } })).toEqual({
      abcd1234: { weekly: { resetsAt: 9_000, utilization: 0.4 } },
    });
    expect(parse({ abcd1234: { weekly: { resetsAt: 9_000, utilization: 'a lot' } } })).toEqual({
      abcd1234: { weekly: { resetsAt: 9_000 } },
    });
    expect(parse({ abcd1234: { weekly: { resetsAt: -1 } } })).toEqual({});
    expect(parse({ abcd1234: { weekly: 'soon' } })).toEqual({});
  });

  test('a state saved before this existed has none', () => {
    expect(parse(undefined)).toEqual({});
    expect(parse('nope')).toEqual({});
    expect(parseUsage(null, [account])).toEqual({});
    const old = parseState({ version: 4, accounts: [account], sidebarW: 220 });
    expect(old.usage).toEqual({});
    expect(old.version).toBe(6);
  });
});

// Telling that a message was sent: only the request is looked at, a pure function.
test.describe('message sent detection', () => {
  const origin = 'https://claude.ai';
  const shape = PROVIDERS.claude?.sentMessage as SentMessageShape;
  const conversation = `${origin}/api/organizations/o1/chat_conversations/c1`;
  const stream: Record<string, string[]> = { 'Content-Type': ['text/event-stream; charset=utf-8'] };
  const accepted = (
    url: string,
    {
      method = 'POST',
      statusCode = 200,
      responseHeaders = stream,
    }: { method?: string; statusCode?: number; responseHeaders?: Record<string, string[]> } = {}
  ) => isAcceptedMessage({ method, url, statusCode, responseHeaders }, origin, shape);

  test('a message accepted by the service', () => {
    expect(accepted(`${conversation}/completion`)).toBe(true);
    expect(accepted(`${conversation}/retry_completion`)).toBe(true);
  });

  test('a renamed route is still a message: the answer is a stream', () => {
    expect(accepted(`${conversation}/chat`)).toBe(true);
  });

  test('the type of the answer is read whatever the case of the header and its parameters', () => {
    expect(
      accepted(`${conversation}/completion`, {
        responseHeaders: { 'content-type': ['TEXT/event-stream'] },
      })
    ).toBe(true);
  });

  test('a message refused (limit reached, error) is not a message sent', () => {
    expect(accepted(`${conversation}/completion`, { statusCode: 429 })).toBe(false);
    expect(accepted(`${conversation}/completion`, { statusCode: 500 })).toBe(false);
  });

  test('a request that is not answered by a stream is not a message', () => {
    const json = { 'content-type': ['application/json'] };
    expect(accepted(`${conversation}/title`, { responseHeaders: json })).toBe(false);
    expect(accepted(`${conversation}/completion`, { responseHeaders: json })).toBe(false);
    expect(accepted(`${conversation}/completion`, { responseHeaders: {} })).toBe(false);
  });

  test('other requests of the page are not messages', () => {
    expect(accepted(`${conversation}/completion`, { method: 'GET' })).toBe(false);
    expect(accepted(`${origin}/api/organizations/o1/chat_conversations`)).toBe(false);
    expect(accepted(`${conversation}`)).toBe(false);
    expect(accepted(`${conversation}/completion/extra`)).toBe(false);
    expect(accepted(`${origin}/api/stream`)).toBe(false);
    expect(
      accepted('https://example.com/api/organizations/o1/chat_conversations/c1/completion')
    ).toBe(false);
    expect(accepted('not a url')).toBe(false);
  });

  test('responseType', () => {
    expect(responseType(undefined)).toBeNull();
    expect(responseType({ 'Content-Type': [] })).toBeNull();
    expect(responseType({ 'Content-Type': ['text/event-stream; charset=utf-8'] })).toBe(
      'text/event-stream'
    );
  });
});

// A banner shown by the (fake) service page appears in the interface.
const clockIn = (hours: number): string => {
  const d = new Date(Date.now() + hours * 3600e3);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const showBanner = (text: string) =>
  `(() => { document.querySelector('[data-testid="message-warning"]')?.remove();
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'message-warning');
    el.textContent = ${JSON.stringify(text)};
    document.body.append(el); })()`;

test('limit reached: pill, countdown and hourglass bar in the sidebar', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await expect(sidebar.locator('.quota-pill')).toHaveCount(0);

  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Full');
  await expect(sidebar.locator('.account .quota-bar')).toBeVisible();
  // the time of the reset, then the time left as plain text
  await expect(sidebar.locator('.account .quota-at')).toContainText('back at');
  await expect(sidebar.locator('.account .quota-left')).toHaveText(/^· in \d/);
  const now = Number(await sidebar.locator('.account .quota-bar').getAttribute('aria-valuenow'));
  expect(now).toBeGreaterThan(30);
  expect(now).toBeLessThan(50);
});

test('limit reached: the pill ends the reset line, and the hover buttons take the marks place', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  // two accounts: the grid gives each row its drawing of the grid
  await addAccount(sidebar, 'ChatGPT');
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));

  const row = sidebar.locator('#accounts .account').first();
  const pill = row.locator('.quota-detail .quota-pill');
  await expect(pill).toHaveText('Full');
  const box = async (selector: string) => {
    const found = await row.locator(selector).boundingBox();
    if (!found) throw new Error(`${selector} is not shown`);
    return found;
  };
  const line = await box('.quota-detail');
  const end = await box('.quota-pill');
  expect(end.x + end.width).toBeCloseTo(line.x + line.width, 0);

  await sidebar.mouse.move(0, 0);
  const rest = await box('.quota-pill');
  await expect(row.locator('[data-testid="grid-place"]')).toBeVisible();
  await row.hover();
  await expect(row.locator('.actions')).toBeVisible();
  await expect(row.locator('[data-testid="grid-place"]')).toBeHidden();
  expect(await box('.quota-pill')).toEqual(rest);
  // the button of the automatic messages ends the first line, the other buttons before it
  const last = await box('[data-testid="auto-button"]');
  expect(last.x + last.width).toBeCloseTo(line.x + line.width, 0);
  const buttons = await box('.actions');
  expect(buttons.x + buttons.width).toBeLessThan(last.x);

  // the middle of the first line is still the account, not one of the buttons
  await row.click({ position: { x: line.width / 2 + 8, y: 18 } });
  await expect(row).toHaveAttribute('aria-current', 'true');
});

test('limit reached: the reset line and the bar start under the logo', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-bar')).toBeVisible();
  const logo = (await sidebar.locator('.account .provider-logo').boundingBox()) as { x: number };
  const at = (await sidebar.locator('.account .quota-at').boundingBox()) as { x: number };
  const bar = (await sidebar.locator('.account .quota-bar').boundingBox()) as { x: number };
  expect(at.x).toBeCloseTo(logo.x, 0);
  expect(bar.x).toBeCloseTo(logo.x, 0);
});

test('more than 90 % used: warning pill', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showBanner(`You have used over 90% of your 5-hour limit · Resets at ${clockIn(3)}`)
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('90%+');
});

test('the limit stays when the banner disappears, and the column header shows it', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-pill')).toBeVisible();
  await evalIn(
    app,
    id as number,
    `document.querySelector('[data-testid="message-warning"]')?.remove()`
  );
  await scanned(app, id as number);
  await expect(sidebar.locator('.account .quota-pill')).toBeVisible();

  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.cell-head .quota-pill')).toContainText('back');
});

test('in the grid, the usage tone washes the headers of the other cells, not the focused one', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  const ids = await waitForServices(app, service.url, 2);
  for (const id of ids) {
    await evalIn(app, id, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  }
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.cell-head .quota-bar')).toHaveCount(2);

  // the pill and the bar carry the tone of the focused cell, on its own tint
  await expect(sidebar.locator('.cell-head.active .quota-pill')).toBeVisible();
  await expect(sidebar.locator('.cell-head.active .quota-wash')).toHaveCount(0);
  await expect(sidebar.locator('.cell-head:not(.active) .quota-wash')).toHaveCount(1);
});

test('in the grid, the usage bar runs along the bottom of the focused header, under its ribbon', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  const head = sidebar.locator('.cell-head');

  // no bar: the focused cell has its ribbon along the top edge (an inset shadow)
  await expect(head).toHaveCount(1);
  await expect(head).toHaveCSS('box-shadow', /0px 3px 0px 0px inset/);

  // a bar: the ribbon stays, and the bar runs along the bottom edge of the header, 3 px tall
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  const bar = head.locator('.quota-bar');
  await expect(bar).toBeVisible();
  await expect(head).toHaveCSS('box-shadow', /0px 3px 0px 0px inset/);
  const geometry = async () => {
    const h = (await head.boundingBox()) as { y: number; height: number };
    const b = (await bar.boundingBox()) as { y: number; height: number };
    // the header has a 1 px border under the bar
    return { height: Math.round(b.height), gap: Math.round(h.y + h.height - (b.y + b.height)) };
  };
  await expect.poll(geometry).toEqual({ height: 3, gap: 1 });
});

test('the French interface says "Plein"', async ({ launch, service }) => {
  const { app, sidebar } = await launch({ lang: 'fr' });
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showBanner(`Vous n’avez plus de messages jusqu’à ${clockIn(1)}.`)
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Plein');
});

test('the pill stays on the line of the bar, even in the narrowest sidebar', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch({ lang: 'fr' });
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showBanner(`You have used over 90% of your 5-hour limit · Resets at ${clockIn(3)}`)
  );
  const row = sidebar.locator('#accounts .account').first();
  await expect(row.locator('.quota-pill')).toHaveText('90 %+');
  const middle = async (selector: string) => {
    const box = await row.locator(selector).boundingBox();
    if (!box) throw new Error(`${selector} is not shown`);
    return box.y + box.height / 2;
  };
  const expectTwoLines = async () => {
    expect(await middle('.quota-pill')).toBeCloseTo(await middle('.quota-bar'), 0);
    expect(await middle('.quota-left')).toBeCloseTo(await middle('.quota-at'), 0);
  };
  const left = () => row.locator('.quota-left').innerText();

  await expectTwoLines();
  expect(await left()).toMatch(/^· dans \d/);

  // as narrow as the handle goes: the duration loses its word rather than its line
  const handle = (await sidebar.locator('.sidebar-handle').boundingBox()) as {
    x: number;
    y: number;
  };
  await sidebar.mouse.move(handle.x + 2, handle.y + 100);
  await sidebar.mouse.down();
  await sidebar.mouse.move(0, handle.y + 100, { steps: 12 });
  await sidebar.mouse.up();
  await expect.poll(left).toMatch(/^· \d/);
  await expectTwoLines();
});

test('icon rail: the time the limit comes back is written under the logo', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await sidebar.getByRole('button', { name: 'Collapse the sidebar to icons' }).click();
  const tile = sidebar.locator('#accounts .account');
  const label = tile.locator('.quota-rail');
  await expect(label).toHaveCount(0);
  const height = async () => (await tile.boundingBox())?.height;
  expect(await height()).toBe(44);

  // limit reached: the time it comes back, under the logo and inside the account's tile
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(label).toHaveText(/^\d{1,2}:\d{2}$/);
  const box = async (selector: string) => {
    const found = await tile.locator(selector).boundingBox();
    if (!found) throw new Error(`${selector} is not shown`);
    return found;
  };
  const logo = await box('.provider-logo');
  const text = await box('.quota-rail');
  const whole = (await tile.boundingBox()) as { y: number; height: number };
  expect(text.y).toBeGreaterThanOrEqual(logo.y + logo.height);
  expect(text.y + text.height).toBeLessThanOrEqual(whole.y + whole.height);

  // close to the limit: "90%+", as the pill says it
  await evalIn(
    app,
    id as number,
    showBanner(`You have used over 90% of your 5-hour limit · Resets at ${clockIn(3)}`)
  );
  await expect(label).toHaveText('90%+');

  // about to come back: the minutes left
  await evalIn(
    app,
    id as number,
    showBanner('You are out of free messages. Your limit resets in 10 minutes.')
  );
  await expect(label).toHaveText(/^\d+ min$/);
});

let markers = 0;

/**
 * Resolves once the page's preload has looked at everything the page showed so far, so that what
 * has not appeared by then will not. A scan reads the banner first, then the replies, and sends in
 * that order: a marker with no time, which the app ignores, is shown as a banner and awaited. Done
 * twice: the second one is sent after anything the scan that saw the first one reported.
 */
async function scanned(app: ElectronApplication, id: number): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const store = globalThis as { banners?: string[] };
    if (store.banners) return;
    const banners: string[] = [];
    store.banners = banners;
    ipcMain.on('account:quota-banner', (_event, text) => banners.push(String(text)));
  });
  const banners = () => app.evaluate(() => (globalThis as { banners?: string[] }).banners);
  for (let i = 0; i < 2; i++) {
    const marker = `scan marker ${++markers}`;
    await evalIn(app, id, showBanner(marker));
    // The page reports a banner 400 ms after it changes (src/preload/service.ts): polling with the
    // default intervals (100, 250, 500, then every second) finds it at about 850 ms, not 400.
    await expect.poll(banners, { intervals: [50] }).toContain(marker);
  }
}

// The real banner has no marker we can count on: it is recognized by what it says.
const showMarkup = (html: string) =>
  `(() => { const el = document.createElement('div'); el.innerHTML = ${JSON.stringify(html)};
    document.body.append(el); })()`;

test('a banner without any marker is recognized, even with a link inside the sentence', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch({ lang: 'fr' });
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showMarkup(
      `<div><p>Vous n’avez plus de <u>messages</u> gratuits jusqu’à ${clockIn(1)}.</p><button>Mettre à niveau</button></div>`
    )
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Plein');
});

test('the page tells whether it found the banner by its marker or by reading the page', async ({
  launch,
  service,
}) => {
  const { app } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await app.evaluate(({ ipcMain }) => {
    const store = globalThis as { found?: string[] };
    const found: string[] = [];
    store.found = found;
    ipcMain.on('account:quota-banner', (_event, _text, how) => found.push(String(how)));
  });
  const found = () => app.evaluate(() => (globalThis as { found?: string[] }).found);

  await evalIn(
    app,
    id as number,
    showBanner(`You have used over 90% of your usage limit. Resets at ${clockIn(2)}.`)
  );
  await expect.poll(found, { intervals: [50] }).toEqual(['marked']);

  // The same notice without its marker: the page has to recognize it by what it says.
  await evalIn(
    app,
    id as number,
    `document.querySelector('[data-testid="message-warning"]')?.remove()`
  );
  await evalIn(
    app,
    id as number,
    showMarkup(`<div><p>Vous n’avez plus de messages gratuits jusqu’à ${clockIn(3)}.</p></div>`)
  );
  await expect.poll(found, { intervals: [50] }).toEqual(['marked', 'scan']);
});

test('a time in a conversation is not mistaken for a banner', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  const long = `The rate limit of this API is described in the documentation. ${'Lorem ipsum dolor sit amet. '.repeat(10)} The window resets at ${clockIn(2)}.`;
  await evalIn(
    app,
    id as number,
    showMarkup(`<p>See you tomorrow, I am free until ${clockIn(2)}.</p><p>${long}</p>`)
  );
  // Then a real banner, with no marker either, further down the page. The page is read from the
  // top: had one of the texts above been taken for a banner, it would be reported instead of this
  // warning.
  await evalIn(
    app,
    id as number,
    showMarkup(
      `<div><p>You have used over 90% of your usage limit. Resets at ${clockIn(3)}.</p></div>`
    )
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('90%+');
});

// What the service's page shows when a message is sent (markup as captured on the real page, see
// View → Development → Capture conversation DOM): the user's message, then a reply that is
// `data-is-streaming="true"` while it is written.
const userMessage = (key: string) =>
  `(() => { const el = document.createElement('div');
    el.setAttribute('data-testid', 'user-message');
    el.setAttribute('data-turn-key', ${JSON.stringify(key)});
    document.body.append(el); })()`;

const reply = (key: string, streaming: boolean) =>
  `(() => {
    const key = ${JSON.stringify(`${key}-hub-reply`)};
    let el = document.querySelector('[data-turn-key="' + key + '"]');
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('data-testid', 'assistant-message');
      el.setAttribute('data-turn-key', key);
      document.body.append(el);
    }
    el.setAttribute('data-is-streaming', ${JSON.stringify(String(streaming))});
  })()`;

// The deduced window's end, to the millisecond: the time shown would not change within a minute.
const windowEnd = async (sidebar: Page) =>
  Object.values((await publicState(sidebar)).sessions)[0]?.resetsAt;

test('the first message after a reset opens a window and shows the next reset', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  const page = (script: string) => evalIn(app, id as number, script);

  // No reset seen yet: the window may have been opened elsewhere, so nothing is guessed.
  await page(userMessage('a'));
  await page(reply('a', true));
  await scanned(app, id as number);
  await expect(sidebar.locator('.session-detail')).toHaveCount(0);
  await page(reply('a', false));

  // The limit is reached, then reset.
  await page(showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Full');
  await page(reply('b', true));
  await scanned(app, id as number);
  await expect(sidebar.locator('.session-detail')).toHaveCount(0);
  await page(reply('b', false));
  await wakeAfter(app, 3);
  await expect(sidebar.locator('.account .quota-pill')).toHaveCount(0);

  // A message the service refuses (the user's message, but no reply that streams) opens nothing,
  // and neither does a reply that is already complete; the first reply that streams opens the window.
  await page(userMessage('c'));
  await page(reply('old', false));
  await scanned(app, id as number);
  await expect(sidebar.locator('.session-detail')).toHaveCount(0);
  await page(reply('d', true));
  await expect(sidebar.locator('.account .session-detail')).toBeVisible();
  await expect(sidebar.locator('.account .session-at')).toContainText('resets ≈');
  await expect(sidebar.locator('.account .session-left')).toHaveText(/^· in 5 h 0\d$/);
  const percent = Number(
    await sidebar.locator('.account .session-bar').getAttribute('aria-valuenow')
  );
  expect(percent).toBeGreaterThan(95);
  // Like the line and the bar of a limit, they span the whole row, from the left edge of the logo.
  const at = (await sidebar.locator('.account .session-at').boundingBox()) as { x: number };
  const logo = (await sidebar.locator('.account .provider-logo').boundingBox()) as { x: number };
  const bar = (await sidebar.locator('.account .session-bar').boundingBox()) as {
    x: number;
    width: number;
  };
  const row = (await sidebar.locator('.account .session-detail').boundingBox()) as {
    width: number;
  };
  expect(at.x).toBeCloseTo(logo.x, 0);
  expect(bar.x).toBeCloseTo(logo.x, 0);
  expect(bar.width).toBeCloseTo(row.width, 0);
  // The estimate is not a limit: no pill, and the provider tag stays.
  await expect(sidebar.locator('.account .quota-pill')).toHaveCount(0);

  // A second message does not move the end of the window.
  const end = await windowEnd(sidebar);
  expect(end).toBeGreaterThan(Date.now());
  await page(reply('d', false));
  await page(reply('e', true));
  await scanned(app, id as number);
  expect(await windowEnd(sidebar)).toBe(end);

  // The cell header of the grid shows it too.
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.cell-head .session-at')).toContainText('resets ≈');
});

test('the estimated window and the end of a limit survive a restart of the app', async ({
  launch,
  service,
  userDataDir,
}) => {
  // A first launch only creates state.json; its account is the one used below.
  const first = await launch();
  await first.app.close();
  const { id } = savedState(userDataDir).accounts[0];
  // The app was closed while the account was at its limit, which ended an hour ago.
  editState(userDataDir, (saved) => {
    saved.usage = { [id]: { limitEndsAt: Date.now() - 3600e3 } };
  });

  // So the first message sent now opens a window…
  const second = await launch({ lang: 'fr' });
  const [view] = await waitForServices(second.app, service.url, 1);
  await evalIn(second.app, view as number, reply('a', true));
  const reset = second.sidebar.locator('.account .session-at');
  await expect(reset).toContainText('réinit. ≈');
  const text = await reset.textContent();
  // …which is kept: written to state.json, and shown again after another restart.
  await expect
    .poll(() => typeof savedState(userDataDir).usage?.[id]?.windowStartedAt)
    .toBe('number');
  await second.app.close();

  const third = await launch({ lang: 'fr' });
  await expect(third.sidebar.locator('.account .session-at')).toHaveText(text ?? '');
  const left = third.sidebar.locator('.account .session-left');
  await expect(left).toHaveText(/^· dans (5 h 0\d|4 h 5\d)$/);
});

// A window that ended is known from the state saved at the last launch: no need to wait for a reset.
test.describe('a reply that streams opens the window', () => {
  const launchReopenable = async (
    launch: () => Promise<Launched>,
    userDataDir: string
  ): Promise<Launched> => {
    const first = await launch();
    await first.app.close();
    editState(userDataDir, (saved) => {
      saved.usage = { [saved.accounts[0].id]: { reopenable: true } };
    });
    return launch();
  };

  test('a retried reply counts, and only the first one sets the end', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app, sidebar } = await launchReopenable(launch, userDataDir);
    const [id] = await waitForServices(app, service.url, 1);
    const page = (script: string) => evalIn(app, id as number, script);

    // A conversation opened: its replies are complete, and the user's messages are just there.
    await page(userMessage('a'));
    await page(reply('a', false));
    await scanned(app, id as number);
    await expect(sidebar.locator('.session-detail')).toHaveCount(0);

    // A message is sent: the reply streams.
    await page(userMessage('b'));
    await page(reply('b', true));
    await expect(sidebar.locator('.account .session-detail')).toBeVisible();
    const end = await windowEnd(sidebar);
    expect(end).toBeGreaterThan(Date.now());

    // The reply ends, and is retried (the same reply streams again): the end does not move.
    await page(reply('b', false));
    await scanned(app, id as number);
    await page(reply('b', true));
    await scanned(app, id as number);
    expect(await windowEnd(sidebar)).toBe(end);
  });

  test('a page that is not a conversation says nothing', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app, sidebar } = await launchReopenable(launch, userDataDir);
    const [id] = await waitForServices(app, service.url, 1);
    // Something else that streams, which is not a reply.
    await evalIn(
      app,
      id as number,
      `(() => { const el = document.createElement('div');
        el.setAttribute('data-testid', 'status-line');
        el.setAttribute('data-is-streaming', 'true');
        document.body.append(el); })()`
    );
    await scanned(app, id as number);
    await expect(sidebar.locator('.session-detail')).toHaveCount(0);
  });
});

// The answer to a message the service refuses (the limit is reached) tells the weekly window too,
// which the banner of the page does not: it is read through the page's debugger and kept.
test('the weekly window told by a refused message is read, kept and saved', async ({
  launch,
  service,
  userDataDir,
}) => {
  const { app, sidebar } = await launch();
  const [view] = await waitForServices(app, service.url, 1);
  const id = (await publicState(sidebar)).accounts[0]?.id as string;
  // state.json is written a moment after a change: what is read below is polled.
  const weeklyOf = () => {
    try {
      return savedState(userDataDir).usage?.[id]?.weekly;
    } catch {
      return undefined;
    }
  };
  const send = (conversation: string) =>
    evalIn(
      app,
      view as number,
      `fetch('/api/organizations/o1/chat_conversations/${conversation}/completion', { method: 'POST', body: 'x' }).then((r) => r.status)`
    );

  // A message that goes through tells nothing about the weekly window.
  expect(await send('c1')).toBe(200);
  expect(weeklyOf()).toBeUndefined();

  // The reader may still be attaching on the first tries: a refused message is sent again.
  await expect
    .poll(
      async () => {
        expect(await send('refused')).toBe(429);
        return weeklyOf()?.utilization;
      },
      { timeout: 15_000 }
    )
    .toBe(0.1);
  const weekly = weeklyOf() as { resetsAt: number };
  const days = (weekly.resetsAt - Date.now()) / 86400e3;
  expect(days).toBeGreaterThan(3.9);
  expect(days).toBeLessThan(4.1);
});
