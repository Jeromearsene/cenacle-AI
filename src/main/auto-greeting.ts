// Says "hello" in an account when its usage window has ended, so that the next window starts
// without waiting for the user to come back (the service counts a window from the first message).
//
// This file decides whether to send, retries when it fails, and tells what happened. How a message
// is sent (a hidden window, see auto-send.ts) and where things are stored are given by the caller,
// so the decisions can be tested without launching the app. No dependency on Electron.
import type { SendFailure, SendResult } from './auto-send';

export interface GreetingDeps {
  /** The account exists, its provider can do it, and the user ticked the box. */
  isEnabled(id: string): boolean;
  /** A usage window is already open (the user was quicker): there is nothing to start. */
  isWindowOpen(id: string): boolean;
  /** The conversation used for the previous greeting, if there is one. */
  chatUrl(id: string): string | undefined;
  /** Sends the greeting in the conversation at `url`, or in a new one when it is null. */
  send(id: string, url: string | null): Promise<SendResult>;
  /** The greeting went out; `conversationUrl` is where it is. */
  onSent(id: string, conversationUrl: string): void;
  /** Every attempt failed; `reason` is the one of the last. */
  onGaveUp(id: string, reason: SendFailure): void;
  /** Waits before each new attempt, in milliseconds. */
  retryDelays?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
}

export interface AutoGreeting {
  /**
   * The usage window of an account ended. Resolves once the greeting is sent, or given up on.
   * An account already being greeted is left alone: a window is told once, but an attempt can
   * last longer than the next one is expected.
   */
  windowEnded(id: string): Promise<void>;
  /** Stops what is being done for an account (deleted, box unticked): no further attempt. */
  cancel(id: string): void;
  /** The app quits: no further attempt for anyone. */
  dispose(): void;
}

/** Soon after the end (the service may count a few seconds late), then less and less often. */
export const DEFAULT_RETRY_DELAYS: readonly number[] = [30_000, 120_000, 600_000];

// A conversation that refused the greeting twice in a row is given up on for a new one: a single
// refusal can be the limit not being lifted yet, which a new conversation would not change.
const REFUSALS_BEFORE_NEW_CHAT = 2;

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createAutoGreeting(deps: GreetingDeps): AutoGreeting {
  const delays = deps.retryDelays ?? DEFAULT_RETRY_DELAYS;
  const sleep = deps.sleep ?? realSleep;
  // Who is being greeted, with a number that changes when the work is cancelled and started again.
  const running = new Map<string, number>();
  let generation = 0;
  let disposed = false;

  const stillWanted = (id: string, mine: number) =>
    !disposed && running.get(id) === mine && deps.isEnabled(id) && !deps.isWindowOpen(id);

  async function greet(id: string, mine: number): Promise<void> {
    let url: string | null = deps.chatUrl(id) ?? null;
    let refusals = 0;
    let reason: SendFailure = 'not-sent';
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (attempt > 0) await sleep(delays[attempt - 1] as number);
      if (!stillWanted(id, mine)) return;

      const result = await deps.send(id, url).catch((): SendResult => ({ ok: false, reason }));
      if (running.get(id) !== mine || disposed) return;
      if (result.ok) {
        deps.onSent(id, result.conversationUrl);
        return;
      }
      reason = result.reason;
      // Nothing will change by trying again: the user has to sign in.
      if (reason === 'signed-out') break;
      if (
        url &&
        (reason === 'no-composer' ||
          (reason === 'not-sent' && ++refusals >= REFUSALS_BEFORE_NEW_CHAT))
      ) {
        url = null;
        refusals = 0;
      }
    }
    if (stillWanted(id, mine)) deps.onGaveUp(id, reason);
  }

  return {
    async windowEnded(id) {
      if (disposed || running.has(id)) return;
      if (!deps.isEnabled(id) || deps.isWindowOpen(id)) return;
      const mine = ++generation;
      running.set(id, mine);
      try {
        await greet(id, mine);
      } finally {
        if (running.get(id) === mine) running.delete(id);
      }
    },
    cancel(id) {
      running.delete(id);
    },
    dispose() {
      disposed = true;
      running.clear();
    },
  };
}
