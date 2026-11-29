// Keeps the usage-limit state of every account and wakes up when a limit is reset.
// No dependency on Electron: testable without launching the app.
import { openSession, parseBanner, type QuotaInfo, type QuotaSession } from '../shared/quota';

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
  dispose(): void;
}

interface Options {
  /** The state changed: the interface must be updated. */
  onChange: () => void;
  /** A limit was reset (`level` is the level it had). */
  onReset: (id: string, previous: QuotaInfo) => void;
  now?: () => number;
}

// setTimeout cannot wait longer than this (about 24.8 days).
const MAX_DELAY = 2 ** 31 - 1;

export function createQuotaTracker({ onChange, onReset, now = Date.now }: Options): QuotaTracker {
  const entries = new Map<string, { info: QuotaInfo; timer: NodeJS.Timeout }>();
  const deduced = new Map<string, { session: QuotaSession; timer: NodeJS.Timeout }>();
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

  return {
    report(id, bannerText) {
      const info = parseBanner(bannerText, now());
      if (!info) return false;
      const current = entries.get(id)?.info;
      if (current && current.level === info.level && current.resetsAt === info.resetsAt) {
        return false;
      }
      clear(id);
      // The banner gives the exact time: it replaces any estimate for this window.
      clearSession(id);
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
      const session = openSession(now());
      const timer = setTimeout(
        () => {
          clearSession(id);
          reopenable.add(id);
          onChange();
        },
        Math.min(MAX_DELAY, session.resetsAt - session.startedAt)
      );
      deduced.set(id, { session, timer });
      onChange();
      return true;
    },
    forget(id) {
      reopenable.delete(id);
      const hadSession = clearSession(id);
      if (clear(id) || hadSession) onChange();
    },
    snapshot() {
      return Object.fromEntries([...entries].map(([id, { info }]) => [id, info]));
    },
    sessions() {
      return Object.fromEntries([...deduced].map(([id, { session }]) => [id, session]));
    },
    dispose() {
      for (const { timer } of entries.values()) clearTimeout(timer);
      for (const { timer } of deduced.values()) clearTimeout(timer);
      entries.clear();
      deduced.clear();
      reopenable.clear();
    },
  };
}
