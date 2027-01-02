// Sends a message from a service's own page, in a window nobody sees (see hidden-window.ts). It is
// the page the user would use (same session, same sign-in), driven the way a person would: wait for
// the message box, type, press Enter, wait for the reply to start. The service cannot tell it from
// a message typed by hand, so the usage window it opens is the real one.
//
// This file decides what to do and in which order. How a page is driven (load it, run a script,
// type a key) is the `PageDriver`'s business, so the order can be tested without launching the app.
// Only facts are read from the page (is the box there, did a reply start): no text of a
// conversation. No dependency on Electron.
import { OAUTH_PATH } from './last-url';

/** What a service's page looks like when a message is sent from it. */
export interface AutoSendShape {
  /** Path, on the service's own site, of a page that starts a new conversation. */
  newChatPath: string;
  /** The path of a conversation (see landmark-check.ts). */
  conversationPath: RegExp;
  /** The box a message is typed in (CSS selectors: the last visible match is used). */
  composer: string;
  /** A reply being written, as the page marks it (the mark preload/service.ts already watches). */
  streamingReply: string;
}

/** How a page is driven. The app gives it a hidden window; the tests give it a fake page. */
export interface PageDriver {
  /** Loads an address; rejects when the page could not be loaded. */
  load(url: string): Promise<void>;
  /** Runs a script in the page and gives back what it returns. */
  run(script: string): Promise<unknown>;
  currentUrl(): string;
  focus(): void;
  /** Types text where the focus is (no line break: lines are typed one by one). */
  insertText(text: string): void;
  pressEnter(options?: { shift?: boolean }): void;
  /** Throws the page away. Always called, whatever happened. */
  close(): void;
}

export type SendFailure =
  /** The address could not be loaded (offline, DNS, timeout). */
  | 'load-failed'
  /** The page sent us to a sign-in page, or to another site: the session has ended. */
  | 'signed-out'
  /** No message box appeared: the service's markup has probably changed. */
  | 'no-composer'
  /** The text did not get into the box. */
  | 'not-typed'
  /** The text was sent but no reply started: refused (limit reached, full conversation) or lost. */
  | 'not-sent';

export type SendResult =
  | {
      ok: true;
      /** Where the conversation is now (a new one gets its address once the message is sent). */
      conversationUrl: string;
      /** How long after Enter the reply started. */
      replyStartedMs: number;
      /** False when the reply was still being written when the page was thrown away. */
      replyFinished: boolean;
    }
  | { ok: false; reason: SendFailure };

export interface Timeouts {
  load: number;
  /** For the message box to show up once the page is loaded. */
  composer: number;
  /** For the typed text to appear in the box. */
  typed: number;
  /** For a reply to start once the message is sent. */
  replyStart: number;
  /** For the reply to end, before the page is thrown away. */
  replyEnd: number;
  /** Between two looks at the page. */
  poll: number;
}

export const DEFAULT_TIMEOUTS: Timeouts = {
  load: 30_000,
  composer: 20_000,
  typed: 3_000,
  replyStart: 30_000,
  replyEnd: 120_000,
  poll: 150,
};

/** The address of the page that starts a new conversation, on the site of `baseUrl`. */
export function newChatUrl(baseUrl: string, shape: AutoSendShape): string {
  return new URL(shape.newChatPath, baseUrl).toString();
}

/**
 * Was the page sent away from the service: to a sign-in page (the session ended) or to another
 * site (an identity provider)? An address that cannot be read counts as away too.
 */
export function isSignedOutUrl(url: string, origin: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.origin !== origin || OAUTH_PATH.test(parsed.pathname);
  } catch {
    return true;
  }
}

/**
 * Looks for the message box, focuses it, and tells how much text it holds (never the text).
 * The last visible match is the box: a page may keep an older, hidden one around.
 */
export function composerScript(selector: string): string {
  return `(() => {
    const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const boxes = [...document.querySelectorAll(${JSON.stringify(selector)})].filter(visible);
    const box = boxes[boxes.length - 1];
    if (!box) return { found: false, length: 0 };
    box.focus();
    return { found: true, length: String(box.value ?? box.textContent ?? '').length };
  })()`;
}

/**
 * Starts watching for a reply that was not being written yet. It is a watch, not a look at the
 * moment, because a short reply can start and end between two looks.
 */
export function watchScript(selector: string): string {
  return `(() => {
    const SELECTOR = ${JSON.stringify(selector)};
    const keys = () => [...document.querySelectorAll(SELECTOR)]
      .map((el, i) => el.getAttribute('data-turn-key') || el.id || String(i));
    const watch = { before: new Set(keys()), seen: false, active: false };
    const check = () => {
      watch.active = keys().some((key) => !watch.before.has(key));
      if (watch.active) watch.seen = true;
    };
    new MutationObserver(check).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-is-streaming'],
    });
    window.__cenacleReplyWatch = watch;
    return true;
  })()`;
}

/** What the watch has seen: a new reply started (`seen`), and is being written now (`active`). */
export function watchStateScript(): string {
  return `(() => {
    const watch = window.__cenacleReplyWatch;
    return watch ? { seen: watch.seen, active: watch.active } : { seen: false, active: false };
  })()`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** What `composerScript` answered, whatever the page returned. */
export function parseComposer(raw: unknown): { found: boolean; length: number } {
  if (!isRecord(raw)) return { found: false, length: 0 };
  return {
    found: raw.found === true,
    length: typeof raw.length === 'number' && Number.isFinite(raw.length) ? raw.length : 0,
  };
}

/** What `watchStateScript` answered, whatever the page returned. */
export function parseWatch(raw: unknown): { seen: boolean; active: boolean } {
  if (!isRecord(raw)) return { seen: false, active: false };
  return { seen: raw.seen === true, active: raw.active === true };
}

/** Types a message line by line: Enter alone would send it, Shift+Enter makes a new line. */
export function typeMessage(driver: PageDriver, text: string): void {
  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (index > 0) driver.pressEnter({ shift: true });
    if (line) driver.insertText(line);
  });
}

export interface Clock {
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

const realClock: Clock = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: Date.now,
};

/**
 * Looks until `look` gives something, or `timeout` ms have passed (then null). A look that fails
 * (a page that is changing, a script that cannot run yet) is a look that found nothing.
 */
async function waitFor<T>(
  look: () => Promise<T | null>,
  timeout: number,
  poll: number,
  clock: Clock
): Promise<T | null> {
  const deadline = clock.now() + timeout;
  for (;;) {
    const found = await look().catch(() => null);
    if (found !== null) return found;
    if (clock.now() >= deadline) return null;
    await clock.sleep(poll);
  }
}

function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

export interface SendRequest {
  /** The page to send from: a new conversation, or one that exists. */
  url: string;
  text: string;
  shape: AutoSendShape;
}

/**
 * Sends `text` from the page at `url`, then throws the page away. Stops at the first step that
 * does not work and says which one, so that a change in the service shows where to look.
 */
export async function sendMessage(
  driver: PageDriver,
  { url, text, shape }: SendRequest,
  options: { timeouts?: Partial<Timeouts>; clock?: Clock } = {}
): Promise<SendResult> {
  const timeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts };
  const clock = options.clock ?? realClock;
  const origin = new URL(url).origin;
  const fail = (reason: SendFailure): SendResult => ({ ok: false, reason });
  const composer = async () => {
    const box = parseComposer(await driver.run(composerScript(shape.composer)));
    return box.found ? box : null;
  };
  try {
    try {
      await withTimeout(driver.load(url), timeouts.load);
    } catch {
      return fail('load-failed');
    }
    if (isSignedOutUrl(driver.currentUrl(), origin)) return fail('signed-out');

    const box = await waitFor(composer, timeouts.composer, timeouts.poll, clock);
    if (!box)
      return fail(isSignedOutUrl(driver.currentUrl(), origin) ? 'signed-out' : 'no-composer');

    await driver.run(watchScript(shape.streamingReply));
    driver.focus();
    typeMessage(driver, text);
    const typed = await waitFor(
      async () => {
        const now = await composer();
        return now && now.length > 0 ? now : null;
      },
      timeouts.typed,
      timeouts.poll,
      clock
    );
    if (!typed) return fail('not-typed');

    driver.pressEnter();
    const sentAt = clock.now();
    const watch = async () => parseWatch(await driver.run(watchStateScript()));
    const started = await waitFor(
      async () => ((await watch()).seen ? true : null),
      timeouts.replyStart,
      timeouts.poll,
      clock
    );
    if (!started) return fail('not-sent');
    const replyStartedMs = clock.now() - sentAt;

    const ended = await waitFor(
      async () => ((await watch()).active ? null : true),
      timeouts.replyEnd,
      timeouts.poll,
      clock
    );
    return {
      ok: true,
      conversationUrl: driver.currentUrl(),
      replyStartedMs,
      replyFinished: ended !== null,
    };
  } finally {
    driver.close();
  }
}
