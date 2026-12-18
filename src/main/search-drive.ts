// Drives a service's own search live, for the global search feature (see search.ts and
// docs/privacy.md: Cénacle never stores or indexes conversation content, so finding a match means
// asking each service's own search to find it): open its search dialog, type the query into it,
// wait for its results to settle, read them with that provider's own extractor
// (search-claude.ts, search-chatgpt.ts, search-gemini.ts, search-perplexity.ts), then close the
// dialog again — leaving the account's page exactly as it was before, the same as a person who
// opened its search, looked, and pressed Escape.
//
// Confirmed against the real apps: all four open their conversation search on the same shortcut,
// Cmd/Ctrl+K. If a service ever changes its own, change its entry in OPEN_ACCELERATOR only —
// nothing else here depends on which it is.
//
// The open and close keystrokes are sent as real input (WebContents.sendInputEvent): a page's own
// keyboard-shortcut listener is far more likely to react correctly to that than to a keydown
// dispatched from a page script. Typing the query the same way (one 'char' event per character)
// sidesteps a different problem: a framework-controlled input (React and friends) ignores a
// script merely setting `.value`, because the browser's native 'input' event it listens for
// never fires on its own — real input events do.
//
// A search superseded by a newer one (the person kept typing) is cancelled, not just outlived:
// `DriveOptions.signal` (set by runSearch in index.ts) is checked at every checkpoint below — the
// next poll retry, the moment just after focusing, the moment just after reading the baseline —
// so a stale generation stops touching the page at the next opportunity rather than running out
// its full schedule for an answer nobody is waiting for any more. This can only ever stop *future*
// steps: an `executeJavaScript` call already issued cannot itself be interrupted (see
// withTimeout's own comment), so the one read in flight when the signal fires is always let
// finish before the next checkpoint notices.

import type { WebContents } from 'electron';
import type { SearchHit, SearchStatus } from '../shared/search';
import {
  chatgptSearchExtractScript,
  toSearchHits as chatgptToSearchHits,
  parseChatgptSearchOutcome,
} from './search-chatgpt';
import {
  claudeSearchExtractScript,
  toSearchHits as claudeToSearchHits,
  parseClaudeSearchOutcome,
} from './search-claude';
import {
  geminiSearchExtractScript,
  toSearchHits as geminiToSearchHits,
  parseGeminiSearchOutcome,
} from './search-gemini';
import {
  parsePerplexitySearchOutcome,
  perplexityReplayClickScript,
  perplexitySearchExtractScript,
  toSearchHits as perplexityToSearchHits,
} from './search-perplexity';

/** The keyboard shortcut that opens each provider's own conversation search — Cmd/Ctrl+K for all
 * four, confirmed against the real apps (see the file-level comment). */
export const OPEN_ACCELERATOR: Record<string, { key: string }> = {
  claude: { key: 'k' },
  chatgpt: { key: 'k' },
  gemini: { key: 'k' },
  perplexity: { key: 'k' },
};

/** The modifier `sendInputEvent` expects for "the platform's own Cmd/Ctrl". */
export function platformModifier(platform: string): 'meta' | 'control' {
  return platform === 'darwin' ? 'meta' : 'control';
}

export interface KeyEvent {
  type: 'rawKeyDown' | 'keyUp' | 'char';
  keyCode: string;
  modifiers?: Array<'meta' | 'control'>;
}

/** The two input events that open a provider's search: a key down then up, both carrying the
 * platform's own modifier. */
export function openKeyEvents(provider: string, platform: string): KeyEvent[] {
  const accel = OPEN_ACCELERATOR[provider] ?? OPEN_ACCELERATOR.claude;
  const modifiers = [platformModifier(platform)];
  return [
    { type: 'rawKeyDown', keyCode: accel.key, modifiers },
    { type: 'keyUp', keyCode: accel.key, modifiers },
  ];
}

/** The two input events that close it again (Escape — the same shortcut every service already
 * uses to dismiss its own dialogs, command-palette or not). */
export function closeKeyEvents(): KeyEvent[] {
  return [
    { type: 'rawKeyDown', keyCode: 'Escape' },
    { type: 'keyUp', keyCode: 'Escape' },
  ];
}

/** One real 'char' input event per character of `query`: the same shape Electron expects from
 * `sendInputEvent`, so typing it is indistinguishable, to the page, from someone typing it by
 * hand. Surrogate pairs (most emoji) are kept whole; nobody searches their conversations by emoji,
 * but a query pasted from one should not raise half of it as a lone character. */
export function typeKeyEvents(query: string): KeyEvent[] {
  return [...query].map((keyCode) => ({ type: 'char', keyCode }));
}

/** Script run in the page right after opening a search dialog: whether the element now focused
 * looks like the dialog's own query field — no per-provider selector needed, since a command
 * palette's whole point is to focus its input the moment it mounts. */
export function focusedInputScript(): string {
  return `(() => {
    const el = document.activeElement;
    const tag = el ? el.tagName : null;
    const editable = !!el && (tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable);
    return { focused: editable, tag };
  })()`;
}

export interface FocusedInput {
  focused: boolean;
  tag: string | null;
}

/** Reads what the page sent back, whatever it is. */
export function parseFocusedInput(raw: unknown): FocusedInput {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    focused: value.focused === true,
    tag: typeof value.tag === 'string' ? value.tag : null,
  };
}

/** One entry per provider: how to read its search results once open (the four extractors already
 * built), behind one shared shape — `toHits` always takes `(accountId, origin, raw)`, even for
 * Claude and Perplexity, whose own `toSearchHits` needs no origin (a hit's target comes from the
 * id it was found under, not from resolving a relative href against it). `clickScript` is only
 * for a provider whose hits carry a `replay` target (Perplexity, so far, see SearchTarget) — the
 * script that clicks through to the one result that still carries a given id, once the results
 * list is showing again. */
export interface SearchDriver {
  extractScript(): string;
  parseOutcome(raw: unknown): unknown[];
  toHits(accountId: string, origin: string, raw: unknown[]): SearchHit[];
  clickScript?(resultId: string): string;
}

export const DRIVERS: Record<string, SearchDriver> = {
  claude: {
    extractScript: claudeSearchExtractScript,
    parseOutcome: (raw) => parseClaudeSearchOutcome(raw),
    toHits: (accountId, _origin, raw) =>
      claudeToSearchHits(accountId, raw as Parameters<typeof claudeToSearchHits>[1]),
  },
  chatgpt: {
    extractScript: chatgptSearchExtractScript,
    parseOutcome: (raw) => parseChatgptSearchOutcome(raw),
    toHits: (accountId, origin, raw) =>
      chatgptToSearchHits(accountId, origin, raw as Parameters<typeof chatgptToSearchHits>[2]),
  },
  gemini: {
    extractScript: geminiSearchExtractScript,
    parseOutcome: (raw) => parseGeminiSearchOutcome(raw),
    toHits: (accountId, origin, raw) =>
      geminiToSearchHits(accountId, origin, raw as Parameters<typeof geminiToSearchHits>[2]),
  },
  perplexity: {
    extractScript: perplexitySearchExtractScript,
    parseOutcome: (raw) => parsePerplexitySearchOutcome(raw),
    toHits: (accountId, _origin, raw) =>
      perplexityToSearchHits(accountId, raw as Parameters<typeof perplexityToSearchHits>[1]),
    clickScript: perplexityReplayClickScript,
  },
};

/** Polls `fn` on `schedule` (milliseconds between tries) until `done` accepts its result, the
 * schedule runs out, or `signal` fires — returning the last result either way (a timeout is
 * "whatever we had", not an error: a slow account just contributes its hits a little late, or — if
 * it never settles inside the budget — not at all this time, which reads as "no matches" rather
 * than failing the whole search; an abort reads the same way, since the caller has already stopped
 * waiting on this result by the time it fires — see DriveOptions.signal). A thrown read (the page
 * navigated away, closed, anything) is swallowed the same way: the previous result (or `fallback`)
 * stands.
 *
 * An abort can only cut short whichever *sleep* is in progress (via `raceAbort`) — not a `fn()`
 * call already issued, which is let finish normally (see the file-level comment) — so the most an
 * abort saves is the schedule's remaining entries, not the one currently in flight. */
export async function pollUntil<T>(
  fn: () => Promise<T>,
  done: (value: T) => boolean,
  schedule: number[],
  fallback: T,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) return fallback;
  let last = await fn().catch(() => fallback);
  for (const delay of schedule) {
    if (done(last) || signal?.aborted) return last;
    await raceAbort(sleep(delay), signal);
    if (signal?.aborted) return last;
    last = await fn().catch(() => last);
  }
  return last;
}

/** Resolves the moment `p` settles or `signal` fires, whichever comes first — so an abort mid-wait
 * cuts that wait short instead of still sitting it out (see pollUntil). A no-op wrapper (just
 * returns `p`) when there is no signal to race at all. */
function raceAbort(p: Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  if (!signal) return p;
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => resolve();
    signal.addEventListener('abort', onAbort, { once: true });
    void p.then(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    });
  });
}

/** How long to wait, and how many times, for the dialog to focus its input after the open
 * shortcut, and then for its results to settle after the query is typed. Short and a few tries:
 * the account whose results are still not in gets left out of this run rather than holding up the
 * rest (see pollUntil) — frequent in practice would mean the schedule itself needs lengthening.
 *
 * RESULTS_SCHEDULE used to stop at 900ms past the first read (2.3s of polling in all) — enough
 * for a provider whose results panel is an instant client-side filter over data it already has
 * (confirmed live: Claude's own resting list of recent conversations is there from the first
 * read, no separate loading state at all). Confirmed live too, on a provider that is not like
 * that: ChatGPT's panel visibly shows a loading placeholder — not the final answer — for a beat
 * after every query, including one it had already answered moments before, because its answer is
 * a real round trip, not a lookup against data already in the page. The old budget was tuned
 * against the first kind, and gave the second nowhere near enough room. */
export const FOCUS_SCHEDULE = [60, 120, 200, 320];
export const RESULTS_SCHEDULE = [150, 250, 400, 600, 900, 1200, 1800];

/** The longer leash a freshly cold-loaded account's search gets (see COLD_LOAD_TIMEOUT_MS in
 * index.ts, which waits for a page's own network load to finish before handing it to
 * searchAccount at all): 'did-stop-loading' marks the end of that network load, not of a
 * service's own client-side hydration — confirmed live, a search against an account loaded this
 * way found nothing, then found its one real match once that same account had been opened by
 * hand in the meantime (which gave its data-fetch plenty of real time to finish, before being
 * searched again). FOCUS_SCHEDULE and RESULTS_SCHEDULE above are calibrated for a page that is
 * already up and running, not for one whose own conversation data may still be in flight —
 * pollUntil only ever retries as many times as its schedule has entries, independent of
 * whatever overall timeout wraps it (see pollUntil and withTimeout), so a bigger timeoutMs alone
 * would not have bought this case a single extra try. Generous, for the same one-off reason
 * COLD_LOAD_TIMEOUT_MS is: this is not something a person sits and watches the way they would an
 * account they just clicked themselves. */
export const COLD_FOCUS_SCHEDULE = [...FOCUS_SCHEDULE, 500, 800, 1200];
export const COLD_RESULTS_SCHEDULE = [
  ...RESULTS_SCHEDULE,
  1200,
  1500,
  2000,
  2000,
  2000,
  2000,
  2000,
];
export const COLD_SEARCH_TIMEOUT_MS = 23000;

/** The hard ceiling on one account's whole search (confirmed live: a service's own page can leave
 * `executeJavaScript` itself never resolving — not rejecting, just never settling — most likely
 * when a native "no results, try X instead" state of its own triggers a navigation or a busy
 * render mid-read). `pollUntil`'s retries only forgive a *rejected* read; nothing else here can
 * survive a read that simply never comes back, and without this, that one account would block its
 * whole generation forever (see runSearch in index.ts, and searchSettled in shared/search-groups,
 * which a stuck generation keeps from ever becoming true — so a query typed while it hangs is
 * queued, per SearchPanel.tsx, but never gets to run either). Generous: well past the FOCUS_ and
 * RESULTS_SCHEDULE budgets combined (≈6s), so a merely slow account is never cut off early. */
export const ACCOUNT_SEARCH_TIMEOUT_MS = 10000;

/** Races `promise` against a hard deadline, rejecting with a plain timeout error if it loses —
 * the one thing that can rescue a read that never settles (see ACCOUNT_SEARCH_TIMEOUT_MS above).
 * The original promise is left running; there is no way to cancel `executeJavaScript` once
 * issued, so its eventual result (if any) is simply ignored. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

export interface DriveResult {
  status: SearchStatus;
  hits: SearchHit[];
}

export interface DriveOptions {
  platform?: string;
  focusSchedule?: number[];
  resultsSchedule?: number[];
  sleep?: (ms: number) => Promise<void>;
  /** Overrides ACCOUNT_SEARCH_TIMEOUT_MS — tests only. */
  timeoutMs?: number;
  /** Set by runSearch (see index.ts) once a newer search has superseded this one: makes this
   * account's own sequence stop at its next checkpoint instead of running out its full schedule
   * (see the file-level comment and pollUntil). Not used by openReplay, which nothing ever
   * supersedes the way a fresh keystroke supersedes a running search. */
  signal?: AbortSignal;
  /** Called the moment this account's own page has focused its own dialog to open it (see
   * openAndType) — the moment a visible account's view takes the embedding window's native focus
   * for itself, away from whatever native UI is actually driving this search. Set by runSearch
   * (see index.ts) to claim that focus straight back; left unset by openReplay, which is driving
   * this page because the person is about to look at it, so there is nothing to claim back from
   * it. */
  onFocused?: () => void;
}

type DriveWebContents = Pick<WebContents, 'executeJavaScript' | 'sendInputEvent'>;

/** The part `searchAccount` and `openReplay` share: open the dialog, wait for it to focus its own
 * input, read whatever its results panel already shows at that point, then type the query into
 * it. `focused: false` means the dialog never focused within budget — the caller's own job
 * (reading results, or clicking through to one) never had anything to work with.
 *
 * `baseline` is that pre-type read — most services' own command palette shows something before
 * any query narrows it (confirmed live: Claude's opens straight onto a "recent conversations"
 * list, same markup as real results). Without it, the results poll below can mistake that resting
 * list for an answer to the query — its own first read happens immediately after typing, often
 * before the page has had a chance to react at all, and a non-empty resting list satisfies
 * "found something" just as well as real results would (confirmed live: two different queries in
 * a row kept showing that same unchanged list). The caller compares what it reads against this
 * baseline, so a read that merely repeats it back is not mistaken for a real reaction to the
 * query. */
async function openAndType(
  wc: DriveWebContents,
  provider: string,
  query: string,
  options: DriveOptions,
  driver: SearchDriver
): Promise<{ focused: boolean; baseline: unknown[] }> {
  const {
    platform = process.platform,
    focusSchedule = FOCUS_SCHEDULE,
    sleep,
    signal,
    onFocused,
  } = options;
  // Superseded before ever touching the page (the common case when two searches are fired close
  // together — see runSearch's own chaining in index.ts): nothing was opened, so there is nothing
  // to close either.
  if (signal?.aborted) return { focused: false, baseline: [] };
  for (const ev of openKeyEvents(provider, platform)) wc.sendInputEvent(ev);

  const focus = await pollUntil(
    () => wc.executeJavaScript(focusedInputScript()).then(parseFocusedInput),
    (f) => f.focused,
    focusSchedule,
    { focused: false, tag: null },
    sleep,
    signal
  );
  if (!focus.focused) return { focused: false, baseline: [] };
  // The page just focused its own input to open its dialog — on a visible account this takes the
  // embedding window's own native focus along with it (an embedded view's own DOM focus() does
  // that regardless of what that focus() was itself triggered by), which is `onFocused`'s cue to
  // claim it straight back for whatever native UI is driving this search (see runSearch's own
  // comment in index.ts: a screen recording caught the global search box itself going dead this
  // way, mid-query, until the person noticed and clicked back into it).
  onFocused?.();
  if (signal?.aborted) {
    // Focused, but superseded before typing anything into it: leave the page the same "as if
    // nothing happened" way a failed focus already does, rather than leaving its dialog open for
    // whatever opens next on this same page.
    for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);
    return { focused: false, baseline: [] };
  }

  const baseline = await wc
    .executeJavaScript(driver.extractScript())
    .then((raw) => driver.parseOutcome(raw))
    .catch(() => [] as unknown[]);

  if (signal?.aborted) {
    for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);
    return { focused: false, baseline: [] };
  }

  for (const ev of typeKeyEvents(query)) wc.sendInputEvent(ev);
  return { focused: true, baseline };
}

/** The part of `searchAccount` actually worth timing out (see ACCOUNT_SEARCH_TIMEOUT_MS): kept
 * separate so the timeout race wraps the whole sequence, including `openAndType`'s own first
 * read, without this function needing to know it is being raced at all. */
async function searchAccountInner(
  wc: DriveWebContents,
  provider: string,
  accountId: string,
  origin: string,
  query: string,
  options: DriveOptions,
  driver: SearchDriver
): Promise<DriveResult> {
  const { resultsSchedule = RESULTS_SCHEDULE, sleep, signal } = options;
  const { focused, baseline } = await openAndType(wc, provider, query, options, driver);
  if (!focused) return { status: 'search-unavailable', hits: [] };
  // See openAndType: a read that just repeats this same (possibly non-empty) resting list back
  // is the dialog not having reacted yet, not an answer.
  const baselineHits = JSON.stringify(driver.toHits(accountId, origin, baseline));

  // A signal that fires partway through this poll (see pollUntil) just means the schedule stops
  // early, the same as one that genuinely ran out — whatever hits had been read by then are still
  // returned below, same as any other early stop.
  const hits = await pollUntil(
    () =>
      wc
        .executeJavaScript(driver.extractScript())
        .then((raw) => driver.toHits(accountId, origin, driver.parseOutcome(raw))),
    (h) => h.length > 0 && JSON.stringify(h) !== baselineHits,
    resultsSchedule,
    [] as SearchHit[],
    sleep,
    signal
  );

  for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);
  return { status: 'ok', hits };
}

/**
 * Runs the whole sequence against one account's page: open, type, read, close. `wc` only needs
 * `executeJavaScript` and `sendInputEvent` — Electron's WebContents satisfies that, and so does a
 * lighter stand-in in tests. Bounded by ACCOUNT_SEARCH_TIMEOUT_MS no matter what the page itself
 * does (see withTimeout): a hung read never leaves this unresolved.
 */
export async function searchAccount(
  wc: DriveWebContents,
  provider: string,
  accountId: string,
  origin: string,
  query: string,
  options: DriveOptions = {}
): Promise<DriveResult> {
  const driver = DRIVERS[provider];
  if (!driver || query.length === 0) return { status: 'search-unavailable', hits: [] };

  return withTimeout(
    searchAccountInner(wc, provider, accountId, origin, query, options, driver),
    options.timeoutMs ?? ACCOUNT_SEARCH_TIMEOUT_MS,
    `search(${provider})`
  ).catch(() => ({ status: 'search-unavailable', hits: [] }));
}

/**
 * Reopens a Perplexity `replay` result (see SearchTarget): the id-only result has no URL of its
 * own, so reopening it means doing again, live, exactly what finding it the first time did —
 * reopen the search, retype the same query, wait for the list — and then, the one extra step,
 * click through to the option that still carries this id. False at any point along the way
 * (dialog never focused, results never came back, or this particular id is no longer among them —
 * the account's own history can change between searching and opening) leaves the dialog closed
 * again, the same "as if nothing happened" guarantee searchAccount gives on its own failure path.
 */
async function openReplayInner(
  wc: DriveWebContents,
  provider: string,
  resultId: string,
  query: string,
  options: DriveOptions,
  driver: SearchDriver
): Promise<boolean> {
  const { resultsSchedule = RESULTS_SCHEDULE, sleep } = options;
  const { focused, baseline } = await openAndType(wc, provider, query, options, driver);
  if (!focused) return false;
  const baselineKey = JSON.stringify(baseline);

  const found = await pollUntil(
    () => wc.executeJavaScript(driver.extractScript()).then((raw) => driver.parseOutcome(raw)),
    (items) => items.length > 0 && JSON.stringify(items) !== baselineKey,
    resultsSchedule,
    [] as unknown[],
    sleep
  );
  if (found.length === 0) {
    for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);
    return false;
  }

  // biome-ignore lint/style/noNonNullAssertion: driver?.clickScript already checked by the caller
  const clicked = await wc.executeJavaScript(driver.clickScript!(resultId)).catch(() => false);
  if (clicked !== true) {
    for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);
    return false;
  }
  return true;
}

/** Bounded the same way as searchAccount (see ACCOUNT_SEARCH_TIMEOUT_MS) and for the same
 * reason — a replay click is still one or two `executeJavaScript` reads away from ever settling
 * on its own. */
export async function openReplay(
  wc: DriveWebContents,
  provider: string,
  resultId: string,
  query: string,
  options: DriveOptions = {}
): Promise<boolean> {
  const driver = DRIVERS[provider];
  if (!driver?.clickScript || query.length === 0) return false;

  return withTimeout(
    openReplayInner(wc, provider, resultId, query, options, driver),
    options.timeoutMs ?? ACCOUNT_SEARCH_TIMEOUT_MS,
    `replay(${provider})`
  ).catch(() => false);
}
