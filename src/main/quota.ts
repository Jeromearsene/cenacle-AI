// Keeps the usage-limit state of every account and wakes up when a limit is reset.
// No dependency on Electron: testable without launching the app.
import {
  openSession,
  parseBanner,
  type QuotaInfo,
  type QuotaSession,
  type SavedUsage,
  type WeeklyUsage,
} from '../shared/quota';

export interface QuotaTracker {
  /** A banner text read in an account's page. Returns true when the state changed. */
  report(id: string, bannerText: string): boolean;
  /**
   * A message sent from an account was accepted by the service. When the previous usage window is
   * known to have ended, this message opens the next one: its end is deduced (see `sessions`).
   * Returns true when a window was opened.
   */
  messageSent(id: string): boolean;
  /** Forgets an account (deleted). */
  forget(id: string): void;
  /** Windows read from the service's banner: the exact reset time. */
  snapshot(): Record<string, QuotaInfo>;
  /** Windows deduced from the first message after a reset: an estimate, never read from a page. */
  sessions(): Record<string, QuotaSession>;
  /**
   * The weekly window an account's service told when it refused a message. It is kept until its
   * reset. Returns true when it changed; a reset in the past, or further than a week away, is not
   * taken.
   */
  reportWeekly(id: string, weekly: WeeklyUsage): boolean;
  /** The weekly windows known, by account id. */
  weekly(): Record<string, WeeklyUsage>;
  /** What must outlive the app: written to state.json, given back to `restore` at the next launch. */
  save(): Record<string, SavedUsage>;
  /**
   * Puts back what `save` returned. What ended while the app was closed is known to have ended:
   * the next message of that account opens a window. Nothing read from a page is trusted blindly:
   * the page shows its banner again when it loads, and that replaces what is restored.
   */
  restore(saved: Record<string, SavedUsage>): void;
  /**
   * The computer woke up from sleep. Timers can be late after it (the clock they count does not
   * always run while it sleeps): what ended meanwhile is told now, as it would have been at its
   * end, and the windows still open are timed again from the clock.
   */
  resume(): void;
  /** Stops the timers (the app quits). What `save` returns is unchanged. */
  dispose(): void;
}

/** A usage window that ended: the moment the next one can be opened. */
export interface WindowEnd {
  /** When the window ended (epoch milliseconds), even if it is told later (sleep, a launch). */
  endedAt: number;
  /** Read from the service's banner (true), or deduced from the first message (false). */
  exact: boolean;
}

interface Options {
  /** The state changed: the interface must be updated, and the state saved. */
  onChange: () => void;
  /** A limit was reset (`level` is the level it had). */
  onReset: (id: string, previous: QuotaInfo) => void;
  /**
   * A usage window ended, however it was known: a limit read from the banner, a window deduced
   * from the first message, or one that ended while the app was closed or the computer asleep
   * (told then, with its real end). Once per window.
   */
  onWindowEnded?: (id: string, end: WindowEnd) => void;
  now?: () => number;
}

// setTimeout cannot wait longer than this (about 24.8 days).
const MAX_DELAY = 2 ** 31 - 1;
// The weekly window lasts 7 days: a reset further than this (with some room) is not one.
const MAX_WEEKLY_AHEAD = 8 * 24 * 3600e3;
// A banner gives a time of day, so a limit never ends more than a day away (a little more for the
// change of clock). A saved time further than that is not from a banner: it is ignored.
const MAX_LIMIT_AHEAD = 25 * 3600e3;

export function createQuotaTracker({
  onChange,
  onReset,
  onWindowEnded,
  now = () => Date.now(),
}: Options): QuotaTracker {
  const entries = new Map<string, { info: QuotaInfo; timer: NodeJS.Timeout }>();
  const deduced = new Map<string, { session: QuotaSession; timer: NodeJS.Timeout }>();
  // A limit read in a previous launch that has not ended yet, and whose banner is not shown (yet):
  // only its end is known, so the account can reopen a window then.
  const pendingEnds = new Map<string, { at: number; timer: NodeJS.Timeout }>();
  // Accounts whose last window is known to have ended: their next message opens a new one. An
  // account that was never seen at a limit is not in it, since a window may already be open
  // (started elsewhere) and a deduction from this message would be a guess.
  const reopenable = new Set<string>();

  const weeklies = new Map<string, { usage: WeeklyUsage; timer: NodeJS.Timeout }>();

  const clearWeekly = (id: string) => {
    const entry = weeklies.get(id);
    if (entry) clearTimeout(entry.timer);
    return weeklies.delete(id);
  };

  const armWeekly = (id: string, usage: WeeklyUsage) => {
    const timer = setTimeout(() => {
      weeklies.delete(id);
      onChange();
    }, delayUntil(usage.resetsAt));
    weeklies.set(id, { usage, timer });
  };

  // A "reached" entry that has already excused one message: the reply that was already in flight
  // when the banner appeared is expected to still finish, so the first message after "reached" is
  // not, on its own, proof of anything (see `messageSent`). Cleared whenever the entry itself is
  // (a fresh banner reading, same as a first one; a natural reset; a correction).
  const tolerated = new Set<string>();

  const clear = (id: string) => {
    const entry = entries.get(id);
    if (entry) clearTimeout(entry.timer);
    entries.delete(id);
    tolerated.delete(id);
    return entry?.info;
  };

  const clearSession = (id: string) => {
    const entry = deduced.get(id);
    if (entry) clearTimeout(entry.timer);
    return deduced.delete(id);
  };

  const clearPending = (id: string) => {
    const entry = pendingEnds.get(id);
    if (entry) clearTimeout(entry.timer);
    return pendingEnds.delete(id);
  };

  const delayUntil = (at: number) => Math.min(MAX_DELAY, Math.max(0, at - now()));

  // What happens when a window ends, whether its timer rings or `resume` finds it past its end.
  // The end told is the window's own, not the moment it was noticed.
  const expireLimit = (id: string) => {
    const previous = clear(id);
    reopenable.add(id);
    if (previous) {
      onReset(id, previous);
      onWindowEnded?.(id, { endedAt: previous.resetsAt, exact: true });
    }
    onChange();
  };

  // A "reached" entry contradicted by a SECOND message getting through (see `messageSent`; the
  // first is always excused as the reply already in flight when the banner appeared): the banner
  // was misread, or the window had already ended without being seen either way. Ended now, not at
  // the time it claimed — `exact: false`, since nothing confirms the real end was exactly `now()`,
  // only that it was no later.
  const correctLimit = (id: string) => {
    const previous = clear(id);
    reopenable.add(id);
    if (previous) {
      onReset(id, previous);
      onWindowEnded?.(id, { endedAt: now(), exact: false });
    }
    onChange();
  };

  const expireSession = (id: string) => {
    const session = deduced.get(id)?.session;
    clearSession(id);
    reopenable.add(id);
    if (session) onWindowEnded?.(id, { endedAt: session.resetsAt, exact: false });
    onChange();
  };

  const expirePending = (id: string) => {
    const end = pendingEnds.get(id)?.at;
    clearPending(id);
    reopenable.add(id);
    if (end !== undefined) onWindowEnded?.(id, { endedAt: end, exact: true });
    onChange();
  };

  const armLimit = (id: string, info: QuotaInfo) => {
    const timer = setTimeout(() => expireLimit(id), delayUntil(info.resetsAt));
    entries.set(id, { info, timer });
  };

  const armSession = (id: string, session: QuotaSession) => {
    const timer = setTimeout(() => expireSession(id), delayUntil(session.resetsAt));
    deduced.set(id, { session, timer });
  };

  const armPending = (id: string, at: number) => {
    const timer = setTimeout(() => expirePending(id), delayUntil(at));
    pendingEnds.set(id, { at, timer });
  };

  return {
    report(id, bannerText) {
      const info = parseBanner(bannerText, now());
      if (!info) return false;
      const current = entries.get(id)?.info;
      if (current && current.level === info.level && current.resetsAt === info.resetsAt) {
        return false;
      }
      clear(id);
      // The banner gives the exact time: it replaces any estimate or restored end for this window.
      clearSession(id);
      clearPending(id);
      reopenable.delete(id);
      armLimit(id, info);
      onChange();
      return true;
    },
    messageSent(id) {
      // A "reached" banner says no message can get through before its reset. The first one still
      // getting through is excused: it may be the reply that was already in flight when the banner
      // appeared, finishing as it normally would. A further one is not excused the same way — at
      // that point the banner no longer holds (misread, or the window ended unseen), and is
      // treated as over now rather than silently left standing until a reset that may never come
      // (see `correctLimit`).
      if (entries.get(id)?.info.level === 'reached') {
        if (tolerated.has(id)) correctLimit(id);
        else tolerated.add(id);
      }
      // A window is already known otherwise (a warning banner, still true; or an estimate already
      // open): further messages do not move its end.
      if (entries.has(id) || deduced.has(id) || !reopenable.has(id)) return false;
      reopenable.delete(id);
      armSession(id, openSession(now()));
      onChange();
      return true;
    },
    reportWeekly(id, weekly) {
      const at = now();
      if (!Number.isFinite(weekly.resetsAt) || weekly.resetsAt <= at) return false;
      if (weekly.resetsAt > at + MAX_WEEKLY_AHEAD) return false;
      const current = weeklies.get(id)?.usage;
      if (
        current &&
        current.resetsAt === weekly.resetsAt &&
        current.utilization === weekly.utilization
      ) {
        return false;
      }
      clearWeekly(id);
      armWeekly(id, weekly);
      onChange();
      return true;
    },
    weekly() {
      return Object.fromEntries([...weeklies].map(([id, { usage }]) => [id, usage]));
    },
    forget(id) {
      const hadWeekly = clearWeekly(id);
      const wasReopenable = reopenable.delete(id);
      const hadSession = clearSession(id);
      const hadPending = clearPending(id);
      if (clear(id) || hadSession || hadPending || wasReopenable || hadWeekly) onChange();
    },
    snapshot() {
      return Object.fromEntries([...entries].map(([id, { info }]) => [id, info]));
    },
    sessions() {
      return Object.fromEntries([...deduced].map(([id, { session }]) => [id, session]));
    },
    save() {
      const saved: Record<string, SavedUsage> = {};
      const ids = new Set([
        ...entries.keys(),
        ...deduced.keys(),
        ...pendingEnds.keys(),
        ...reopenable,
        ...weeklies.keys(),
      ]);
      for (const id of ids) {
        const windowStartedAt = deduced.get(id)?.session.startedAt;
        const limitEndsAt = entries.get(id)?.info.resetsAt ?? pendingEnds.get(id)?.at;
        saved[id] = {
          ...(windowStartedAt === undefined ? {} : { windowStartedAt }),
          ...(limitEndsAt === undefined ? {} : { limitEndsAt }),
          ...(reopenable.has(id) ? { reopenable: true } : {}),
          ...(weeklies.has(id) ? { weekly: weeklies.get(id)?.usage } : {}),
        };
      }
      return saved;
    },
    restore(saved) {
      const at = now();
      const ends: [string, WindowEnd][] = [];
      for (const [id, usage] of Object.entries(saved)) {
        // A weekly window read in a previous launch, still to come: kept until its reset.
        const weekly = usage.weekly;
        if (weekly && weekly.resetsAt > at && weekly.resetsAt <= at + MAX_WEEKLY_AHEAD) {
          armWeekly(id, weekly);
        }
        let ended = usage.reopenable === true;
        // When what ended while the app was closed ended, if a time says so (the latest one).
        let end: WindowEnd | undefined;
        // A start in the future comes from a clock that moved back: it is not trusted.
        if (usage.windowStartedAt !== undefined && usage.windowStartedAt <= at) {
          const session = openSession(usage.windowStartedAt);
          if (session.resetsAt > at) {
            armSession(id, session);
          } else {
            ended = true;
            end = { endedAt: session.resetsAt, exact: false };
          }
        }
        if (usage.limitEndsAt !== undefined && usage.limitEndsAt <= at + MAX_LIMIT_AHEAD) {
          if (usage.limitEndsAt <= at) {
            ended = true;
            if (!end || usage.limitEndsAt > end.endedAt) {
              end = { endedAt: usage.limitEndsAt, exact: true };
            }
          } else {
            armPending(id, usage.limitEndsAt);
          }
        }
        if (ended && !deduced.has(id) && !pendingEnds.has(id)) {
          reopenable.add(id);
          if (end) ends.push([id, end]);
        }
      }
      // Told once everything is back, so that a listener finds the tracker complete.
      for (const [id, end] of ends) onWindowEnded?.(id, end);
    },
    resume() {
      for (const [id, { info, timer }] of [...entries]) {
        clearTimeout(timer);
        if (info.resetsAt <= now()) expireLimit(id);
        else armLimit(id, info);
      }
      for (const [id, { session, timer }] of [...deduced]) {
        clearTimeout(timer);
        if (session.resetsAt <= now()) expireSession(id);
        else armSession(id, session);
      }
      for (const [id, { at, timer }] of [...pendingEnds]) {
        clearTimeout(timer);
        if (at <= now()) expirePending(id);
        else armPending(id, at);
      }
      for (const [id, { usage, timer }] of [...weeklies]) {
        clearTimeout(timer);
        if (usage.resetsAt <= now()) {
          weeklies.delete(id);
          onChange();
        } else {
          armWeekly(id, usage);
        }
      }
    },
    dispose() {
      // Only the timers stop: the state stays, since a save can still come while the app quits
      // (closing the window schedules one), and it must not write an empty state over the good one.
      for (const { timer } of entries.values()) clearTimeout(timer);
      for (const { timer } of deduced.values()) clearTimeout(timer);
      for (const { timer } of pendingEnds.values()) clearTimeout(timer);
      for (const { timer } of weeklies.values()) clearTimeout(timer);
    },
  };
}
