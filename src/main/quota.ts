// Keeps the usage-limit state of every account and wakes up when a limit is reset.
// No dependency on Electron: testable without launching the app.
import {
  openSession,
  parseBanner,
  type QuotaInfo,
  type QuotaSession,
  type SavedUsage,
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
  /** What must outlive the app: written to state.json, given back to `restore` at the next launch. */
  save(): Record<string, SavedUsage>;
  /**
   * Puts back what `save` returned. What ended while the app was closed is known to have ended:
   * the next message of that account opens a window. Nothing read from a page is trusted blindly:
   * the page shows its banner again when it loads, and that replaces what is restored.
   */
  restore(saved: Record<string, SavedUsage>): void;
  /** Stops the timers (the app quits). What `save` returns is unchanged. */
  dispose(): void;
}

interface Options {
  /** The state changed: the interface must be updated, and the state saved. */
  onChange: () => void;
  /** A limit was reset (`level` is the level it had). */
  onReset: (id: string, previous: QuotaInfo) => void;
  now?: () => number;
}

// setTimeout cannot wait longer than this (about 24.8 days).
const MAX_DELAY = 2 ** 31 - 1;
// A banner gives a time of day, so a limit never ends more than a day away (a little more for the
// change of clock). A saved time further than that is not from a banner: it is ignored.
const MAX_LIMIT_AHEAD = 25 * 3600e3;

export function createQuotaTracker({ onChange, onReset, now = Date.now }: Options): QuotaTracker {
  const entries = new Map<string, { info: QuotaInfo; timer: NodeJS.Timeout }>();
  const deduced = new Map<string, { session: QuotaSession; timer: NodeJS.Timeout }>();
  // A limit read in a previous launch that has not ended yet, and whose banner is not shown (yet):
  // only its end is known, so the account can reopen a window then.
  const pendingEnds = new Map<string, { at: number; timer: NodeJS.Timeout }>();
  // Accounts whose last window is known to have ended: their next message opens a new one. An
  // account that was never seen at a limit is not in it, since a window may already be open
  // (started elsewhere) and a deduction from this message would be a guess.
  const reopenable = new Set<string>();

  const clear = (id: string) => {
    const entry = entries.get(id);
    if (entry) clearTimeout(entry.timer);
    entries.delete(id);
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

  const armSession = (id: string, session: QuotaSession) => {
    const timer = setTimeout(
      () => {
        clearSession(id);
        reopenable.add(id);
        onChange();
      },
      Math.min(MAX_DELAY, Math.max(0, session.resetsAt - now()))
    );
    deduced.set(id, { session, timer });
  };

  const armPending = (id: string, at: number) => {
    const timer = setTimeout(
      () => {
        pendingEnds.delete(id);
        reopenable.add(id);
        onChange();
      },
      Math.min(MAX_DELAY, Math.max(0, at - now()))
    );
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
      const delay = Math.min(MAX_DELAY, Math.max(0, info.resetsAt - now()));
      const timer = setTimeout(() => {
        const previous = clear(id);
        reopenable.add(id);
        if (previous) onReset(id, previous);
        onChange();
      }, delay);
      entries.set(id, { info, timer });
      onChange();
      return true;
    },
    messageSent(id) {
      // A window is already known (exact or deduced): further messages do not move its end.
      if (entries.has(id) || deduced.has(id) || !reopenable.has(id)) return false;
      reopenable.delete(id);
      armSession(id, openSession(now()));
      onChange();
      return true;
    },
    forget(id) {
      const wasReopenable = reopenable.delete(id);
      const hadSession = clearSession(id);
      const hadPending = clearPending(id);
      if (clear(id) || hadSession || hadPending || wasReopenable) onChange();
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
      ]);
      for (const id of ids) {
        const windowStartedAt = deduced.get(id)?.session.startedAt;
        const limitEndsAt = entries.get(id)?.info.resetsAt ?? pendingEnds.get(id)?.at;
        saved[id] = {
          ...(windowStartedAt === undefined ? {} : { windowStartedAt }),
          ...(limitEndsAt === undefined ? {} : { limitEndsAt }),
          ...(reopenable.has(id) ? { reopenable: true } : {}),
        };
      }
      return saved;
    },
    restore(saved) {
      const at = now();
      for (const [id, usage] of Object.entries(saved)) {
        let ended = usage.reopenable === true;
        // A start in the future comes from a clock that moved back: it is not trusted.
        if (usage.windowStartedAt !== undefined && usage.windowStartedAt <= at) {
          const session = openSession(usage.windowStartedAt);
          if (session.resetsAt > at) armSession(id, session);
          else ended = true;
        }
        if (usage.limitEndsAt !== undefined && usage.limitEndsAt <= at + MAX_LIMIT_AHEAD) {
          if (usage.limitEndsAt <= at) ended = true;
          else armPending(id, usage.limitEndsAt);
        }
        if (ended && !deduced.has(id) && !pendingEnds.has(id)) reopenable.add(id);
      }
    },
    dispose() {
      // Only the timers stop: the state stays, since a save can still come while the app quits
      // (closing the window schedules one), and it must not write an empty state over the good one.
      for (const { timer } of entries.values()) clearTimeout(timer);
      for (const { timer } of deduced.values()) clearTimeout(timer);
      for (const { timer } of pendingEnds.values()) clearTimeout(timer);
    },
  };
}
