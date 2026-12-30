// A limit on the notifications that come in a rush: the first few are shown, and what comes after
// is counted and told in one go once the rush is over. It happens when the app starts after being
// closed for a while: the push service gives at once everything it kept for the accounts.
// Electron-free, so it is tested with a timer of its own.

export interface BurstOptions {
  /** How many are shown in a rush. */
  max: number;
  /** A rush is over after this long (ms) without a new one. */
  quietMs: number;
  /** What was held back, once the rush is over. */
  onHeld: (count: number) => void;
  /** For the tests. */
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export interface Burst {
  /** Whether this one may be shown; false when the rush is already past its limit. */
  allow(): boolean;
  /** Drops the timer (the application quits). */
  stop(): void;
}

export function createBurst(options: BurstOptions): Burst {
  const setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout));
  let shown = 0;
  let held = 0;
  let timer: unknown;

  const over = () => {
    timer = undefined;
    const count = held;
    shown = 0;
    held = 0;
    if (count > 0) options.onHeld(count);
  };
  const again = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = setTimer(over, options.quietMs);
  };

  return {
    allow() {
      again();
      if (shown < options.max) {
        shown += 1;
        return true;
      }
      held += 1;
      return false;
    },
    stop() {
      if (timer !== undefined) clearTimer(timer);
      timer = undefined;
    },
  };
}
