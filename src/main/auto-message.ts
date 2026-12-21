// Sends a message by itself when a usage window ends, so that the next window starts without
// waiting for the user to come back (the service counts a window from the first message). What it
// sends is decided by the caller, one "job" at a time: a message the user scheduled, the resume of
// a conversation the limit cut short, or a greeting.
//
// This file decides whether to send, retries when it fails, and tells what happened. How a message
// is sent (a hidden window, see auto-send.ts) and where things are stored are given by the caller,
// so the decisions can be tested without launching the app. No dependency on Electron.
import type { SendFailure, SendResult } from './auto-send';

/** What there is to send to an account, now. */
export interface Job {
  /** Tells two jobs apart: what was learnt about one conversation is not true of another job. */
  kind: 'scheduled' | 'resume' | 'greeting';
  text: string;
  /** The conversation to write in, or null for a new one. */
  url: string | null;
  /**
   * May a conversation that cannot be used be replaced by a new one? A greeting may: any
   * conversation will do. A message meant for one conversation may not.
   */
  replaceable: boolean;
}

export interface AutoMessageDeps {
  /**
   * What to send to an account at this moment, if anything. Asked again before every attempt:
   * the user may have unticked a box or removed a message since. `atLaunch` is true for a window
   * that ended while the app was closed.
   */
  job(id: string, atLaunch: boolean): Job | null;
  /** A usage window is already open (the user was quicker): there is nothing to start. */
  isWindowOpen(id: string): boolean;
  /** Sends the job in the conversation at `url` (the job's own, or a new one when it is null). */
  send(id: string, job: Job, url: string | null): Promise<SendResult>;
  /** The message went out; `conversationUrl` is where it is. */
  onSent(id: string, job: Job, conversationUrl: string): void;
  /** Every attempt failed; `reason` is the one of the last. */
  onGaveUp(id: string, job: Job, reason: SendFailure): void;
  /**
   * The job was not sent because a usage window was found open (told at most once per call of
   * `windowEnded`). A message the user scheduled stays for the next window: they may want to know.
   */
  onSkipped?(id: string, job: Job): void;
  /** Waits before each new attempt, in milliseconds. */
  retryDelays?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  /** Told what is decided and why, for the diagnostics journal. Never receives message text. */
  trace?: (event: AutoMessageTrace) => void;
  now?: () => number;
}

/** Why nothing (more) is sent to an account. */
export type StopReason = 'already-running' | 'no-job' | 'window-open' | 'cancelled';

/** A step of the decision path of one account, in the order it happens. */
export type AutoMessageTrace =
  | { type: 'ignored'; id: string; reason: StopReason; atLaunch: boolean }
  | { type: 'attempt'; id: string; attempt: number; kind: Job['kind']; newChat: boolean }
  | { type: 'result'; id: string; attempt: number; ok: true; ms: number }
  | { type: 'result'; id: string; attempt: number; ok: false; reason: SendFailure; ms: number }
  | { type: 'stopped'; id: string; attempt: number; reason: StopReason }
  | { type: 'sent'; id: string; kind: Job['kind']; attempt: number }
  | { type: 'gave-up'; id: string; kind: Job['kind']; reason: SendFailure };

export interface AutoMessage {
  /**
   * The usage window of an account ended. Resolves once the message is sent, or given up on.
   * An account already being served is left alone: a window is told once, but an attempt can last
   * longer than the next one is expected.
   */
  windowEnded(id: string, options?: { atLaunch?: boolean }): Promise<void>;
  /** Stops what is being done for an account (deleted): no further attempt. */
  cancel(id: string): void;
  /** The app quits: no further attempt for anyone. */
  dispose(): void;
}

/** Soon after the end (the service may count a few seconds late), then less and less often. */
export const DEFAULT_RETRY_DELAYS: readonly number[] = [30_000, 120_000, 600_000];

// A conversation that refused a greeting twice in a row is given up on for a new one: a single
// refusal can be the limit not being lifted yet, which a new conversation would not change.
const REFUSALS_BEFORE_NEW_CHAT = 2;

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createAutoMessage(deps: AutoMessageDeps): AutoMessage {
  const delays = deps.retryDelays ?? DEFAULT_RETRY_DELAYS;
  const sleep = deps.sleep ?? realSleep;
  const now = deps.now ?? Date.now;
  const trace = (event: AutoMessageTrace) => {
    try {
      deps.trace?.(event);
    } catch {
      // A journal that fails must not change what is sent.
    }
  };
  // Who is being served, with a number that changes when the work is cancelled and started again.
  const running = new Map<string, number>();
  let generation = 0;
  let disposed = false;

  const stillRunning = (id: string, mine: number) => !disposed && running.get(id) === mine;

  async function serve(id: string, mine: number, atLaunch: boolean): Promise<void> {
    let kind: Job['kind'] | undefined;
    let source: string | null = null;
    let url: string | null = null;
    let refusals = 0;
    let reason: SendFailure = 'not-sent';
    let last: Job | undefined;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (attempt > 0) await sleep(delays[attempt - 1] as number);
      if (!stillRunning(id, mine)) {
        trace({ type: 'stopped', id, attempt, reason: 'cancelled' });
        return;
      }
      if (deps.isWindowOpen(id)) {
        trace({ type: 'stopped', id, attempt, reason: 'window-open' });
        const pending = deps.job(id, atLaunch);
        if (pending) deps.onSkipped?.(id, pending);
        return;
      }
      const job = deps.job(id, atLaunch);
      if (!job) {
        trace({ type: 'stopped', id, attempt, reason: 'no-job' });
        return;
      }
      last = job;
      if (job.kind !== kind || job.url !== source) {
        kind = job.kind;
        source = job.url;
        url = job.url;
        refusals = 0;
      }

      trace({ type: 'attempt', id, attempt, kind: job.kind, newChat: url === null });
      const started = now();
      const result = await deps.send(id, job, url).catch((): SendResult => ({ ok: false, reason }));
      const ms = now() - started;
      if (!stillRunning(id, mine)) {
        trace({ type: 'stopped', id, attempt, reason: 'cancelled' });
        return;
      }
      if (result.ok) {
        trace({ type: 'result', id, attempt, ok: true, ms });
        deps.onSent(id, job, result.conversationUrl);
        trace({ type: 'sent', id, kind: job.kind, attempt });
        return;
      }
      trace({ type: 'result', id, attempt, ok: false, reason: result.reason, ms });
      reason = result.reason;
      // Nothing will change by trying again: the user has to sign in.
      if (reason === 'signed-out') break;
      if (
        job.replaceable &&
        url &&
        (reason === 'no-composer' ||
          (reason === 'not-sent' && ++refusals >= REFUSALS_BEFORE_NEW_CHAT))
      ) {
        url = null;
        refusals = 0;
      }
    }
    if (last && stillRunning(id, mine) && !deps.isWindowOpen(id) && deps.job(id, atLaunch)) {
      trace({ type: 'gave-up', id, kind: last.kind, reason });
      deps.onGaveUp(id, last, reason);
    } else if (last) {
      const why: StopReason = !stillRunning(id, mine)
        ? 'cancelled'
        : deps.isWindowOpen(id)
          ? 'window-open'
          : 'no-job';
      trace({ type: 'stopped', id, attempt: delays.length + 1, reason: why });
      if (why === 'window-open') deps.onSkipped?.(id, last);
    }
  }

  return {
    async windowEnded(id, { atLaunch = false } = {}) {
      if (disposed) return;
      if (running.has(id)) {
        trace({ type: 'ignored', id, reason: 'already-running', atLaunch });
        return;
      }
      const job = deps.job(id, atLaunch);
      if (!job) {
        trace({ type: 'ignored', id, reason: 'no-job', atLaunch });
        return;
      }
      if (deps.isWindowOpen(id)) {
        trace({ type: 'ignored', id, reason: 'window-open', atLaunch });
        deps.onSkipped?.(id, job);
        return;
      }
      const mine = ++generation;
      running.set(id, mine);
      try {
        await serve(id, mine, atLaunch);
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
