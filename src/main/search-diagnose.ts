// "Diagnose search…" (View → Development, dev builds only — see the `!app.isPackaged` guard in
// index.ts): runs the exact same open-the-search / type-the-query sequence search-drive.ts drives
// live, against the active account's page, but samples every step closely and keeps every sample
// instead of stopping at the first one that looks done — so the whole timeline, not just
// search-drive.ts's own final answer, is there to read.
//
// Built for one open question (confirmed live: a query typed into the panel never changes what it
// shows, for at least one provider): does the real input ever actually receive the typed
// characters, does the results panel ever react to them at all — however late — and does that
// track with the account's page being hidden behind the search panel the whole time (see
// placeViews in index.ts and the background-throttling fix in search-drive.ts)?
//
// No dependency on Electron beyond the same narrow slice of WebContents search-drive.ts already
// takes: the formatting logic can be tested without launching the app.

import type { SearchDriver } from './search-drive';
import {
  closeKeyEvents,
  type FocusedInput,
  focusedInputScript,
  type KeyEvent,
  openKeyEvents,
  parseFocusedInput,
  typeKeyEvents,
  withTimeout,
} from './search-drive';

/** The ceiling on one single sample read (see sampleFor below) — generous next to how fast any of
 * these reads should normally be (well under 100ms), but short enough that a hang doesn't cost the
 * whole per-sample budget. Confirmed live: a service's own page can leave `executeJavaScript`
 * itself never resolving (not throwing — just never coming back), which the plain `.catch()`
 * below, built only to forgive a rejection, cannot survive on its own. Without this, that one
 * read would freeze this whole diagnosis (and, one level up, every account still waiting behind
 * it in diagnoseSearch's loop) rather than just that one sample. */
const PER_READ_TIMEOUT_MS = 3000;

/** One sample of a value taken repeatedly over the course of the diagnosis, each tagged with how
 * many milliseconds had elapsed since the run started. */
export interface Sample<T> {
  elapsedMs: number;
  value: T;
}

export interface ActiveValue {
  tag: string | null;
  /** `.value` for an input/textarea, `.textContent` for a contentEditable field — whichever the
   * focused element actually is. Null if nothing is focused, or it is neither. */
  value: string | null;
}

export interface ResultsSample {
  count: number;
  /** The first item's own title, if there is one — short enough to show every sample of it side
   * by side and see whether, and when, it ever changes. */
  firstTitle: string | null;
}

export interface DiagnosisLog {
  provider: string;
  query: string;
  before: { visibilityState: string; hidden: boolean; activeTag: string | null };
  focus: Sample<FocusedInput>[];
  afterOpen: { visibilityState: string; hidden: boolean; activeTag: string | null };
  activeValue: Sample<ActiveValue>[];
  results: Sample<ResultsSample>[];
}

/** Script run once, right before anything is sent: a baseline to compare the rest against. */
export function pageStateScript(): string {
  return `(() => ({
    visibilityState: document.visibilityState,
    hidden: document.hidden,
    activeTag: document.activeElement ? document.activeElement.tagName : null,
  }))()`;
}

export interface PageState {
  visibilityState: string;
  hidden: boolean;
  activeTag: string | null;
}

export function parsePageState(raw: unknown): PageState {
  const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    visibilityState: typeof v.visibilityState === 'string' ? v.visibilityState : 'unknown',
    hidden: v.hidden === true,
    activeTag: typeof v.activeTag === 'string' ? v.activeTag : null,
  };
}

/** Script run after the typed characters are sent: whatever is focused right now, read back as a
 * plain value — the one direct way to tell whether they actually reached the real field, rather
 * than inferring it from whether the results panel later changes. */
export function activeValueScript(): string {
  return `(() => {
    const el = document.activeElement;
    if (!el) return { tag: null, value: null };
    const tag = el.tagName;
    const value = 'value' in el ? String(el.value) : el.isContentEditable ? el.textContent : null;
    return { tag, value };
  })()`;
}

export function parseActiveValue(raw: unknown): ActiveValue {
  const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    tag: typeof v.tag === 'string' ? v.tag : null,
    value: typeof v.value === 'string' ? v.value : null,
  };
}

/** Reduces whatever a provider's own extractor returned to the one thing worth comparing sample
 * to sample: how many results, and the first one's title. */
export function toResultsSample(raw: unknown[]): ResultsSample {
  const first = raw[0];
  const title =
    typeof first === 'object' &&
    first !== null &&
    typeof (first as { title?: unknown }).title === 'string'
      ? (first as { title: string }).title
      : null;
  return { count: raw.length, firstTitle: title };
}

type DiagnoseWebContents = {
  executeJavaScript(script: string): Promise<unknown>;
  sendInputEvent(event: KeyEvent): void;
};

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Samples `read()` every `everyMs`, for `totalMs`, tagging each with its own elapsed time since
 * `start`. Always takes the first sample immediately (elapsed 0), the same as `pollUntil` in
 * search-drive.ts, then keeps going on a fixed interval rather than stopping at the first sample
 * that looks done — the point here is the whole trajectory, not the final answer.
 *
 * A read that throws, or that never comes back at all within PER_READ_TIMEOUT_MS, keeps the
 * previous value instead of failing — or freezing — the whole run, the same resilience
 * `pollUntil` has against a rejection (and for the same reason: a page already suspected of being
 * backgrounded, throttled, or navigating away mid-diagnosis is exactly the page most likely to
 * have one read fail, or hang, without that meaning the whole account should be given up on). A
 * hang that repeats shows up in the report as the same value holding still for several samples in
 * a row — itself a useful signal, not hidden. `fallback` is what a failure on the very first
 * sample falls back to, before there is a previous value. */
async function sampleFor<T>(
  read: () => Promise<T>,
  start: number,
  totalMs: number,
  everyMs: number,
  fallback: T,
  perReadTimeoutMs: number
): Promise<Sample<T>[]> {
  const samples: Sample<T>[] = [];
  const deadline = start + totalMs;
  let last = fallback;
  for (;;) {
    last = await withTimeout(read(), perReadTimeoutMs, 'sample read').catch(() => last);
    samples.push({ elapsedMs: Date.now() - start, value: last });
    const now = Date.now();
    if (now >= deadline) return samples;
    await sleep(Math.min(everyMs, deadline - now));
  }
}

export interface DiagnoseOptions {
  /** How long to sample the focus state for, and how often (ms). */
  focusFor?: number;
  focusEvery?: number;
  /** How long to sample the active element's value for, and how often (ms) — short: this is only
   * about whether the characters landed, not whether anything settles. */
  valueFor?: number;
  valueEvery?: number;
  /** How long to sample the results panel for, and how often (ms) — long, and on a loose
   * interval: search-drive.ts itself only waits a few seconds (RESULTS_SCHEDULE), so this is
   * deliberately well past that budget, to see whether a slow service ever catches up outside
   * it. */
  resultsFor?: number;
  resultsEvery?: number;
  /** Overrides PER_READ_TIMEOUT_MS — tests only. */
  perReadTimeoutMs?: number;
}

/**
 * Runs the whole instrumented sequence against the active account's page and returns every
 * sample taken along the way. Leaves the page as it found it either way (closed with Escape at
 * the end), the same guarantee `searchAccount` gives in search-drive.ts.
 */
export async function runSearchDiagnosis(
  wc: DiagnoseWebContents,
  provider: string,
  driver: SearchDriver,
  query: string,
  platform: string,
  options: DiagnoseOptions = {}
): Promise<DiagnosisLog> {
  const {
    focusFor = 1500,
    focusEvery = 60,
    valueFor = 400,
    valueEvery = 80,
    resultsFor = 9000,
    resultsEvery = 250,
    perReadTimeoutMs = PER_READ_TIMEOUT_MS,
  } = options;
  const start = Date.now();
  // Same guard as sampleFor's own reads, for the two one-off reads outside any sampling loop —
  // a hang here is just as able to freeze the whole diagnosis as one inside the loop.
  const readOnce = (script: string) =>
    withTimeout(wc.executeJavaScript(script), perReadTimeoutMs, 'one-off read').catch(() => null);

  const before = parsePageState(await readOnce(pageStateScript()));

  for (const ev of openKeyEvents(provider, platform)) wc.sendInputEvent(ev);
  const focus = await sampleFor(
    () => wc.executeJavaScript(focusedInputScript()).then(parseFocusedInput),
    start,
    focusFor,
    focusEvery,
    { focused: false, tag: null },
    perReadTimeoutMs
  );

  const afterOpen = parsePageState(await readOnce(pageStateScript()));

  for (const ev of typeKeyEvents(query)) wc.sendInputEvent(ev);
  const activeValue = await sampleFor(
    () => wc.executeJavaScript(activeValueScript()).then(parseActiveValue),
    start,
    valueFor,
    valueEvery,
    { tag: null, value: null },
    perReadTimeoutMs
  );

  const results = await sampleFor(
    () =>
      wc
        .executeJavaScript(driver.extractScript())
        .then((raw) => toResultsSample(driver.parseOutcome(raw))),
    start,
    resultsFor,
    resultsEvery,
    { count: 0, firstTitle: null },
    perReadTimeoutMs
  );

  for (const ev of closeKeyEvents()) wc.sendInputEvent(ev);

  return { provider, query, before, focus, afterOpen, activeValue, results };
}

const line = (elapsedMs: number, text: string) =>
  `  +${String(elapsedMs).padStart(5, ' ')}ms  ${text}`;

/** Turns a log into the plain-text report shown and saved — one line per sample, in order, so
 * reading top to bottom is reading the timeline as it happened. */
export function formatDiagnosisReport(log: DiagnosisLog): string {
  const lines: string[] = [];
  lines.push(`Search diagnosis — ${log.provider} — query: ${JSON.stringify(log.query)}`);
  lines.push('');
  lines.push(
    `Before: visibilityState=${log.before.visibilityState} hidden=${log.before.hidden} activeElement=${log.before.activeTag ?? 'none'}`
  );
  lines.push('');
  lines.push('Focus, after the open shortcut:');
  for (const s of log.focus) {
    lines.push(line(s.elapsedMs, `focused=${s.value.focused} tag=${s.value.tag ?? 'none'}`));
  }
  lines.push('');
  lines.push(
    `After opening: visibilityState=${log.afterOpen.visibilityState} hidden=${log.afterOpen.hidden} activeElement=${log.afterOpen.activeTag ?? 'none'}`
  );
  lines.push('');
  lines.push('The focused field’s own value, after the query is typed (did the characters land?):');
  for (const s of log.activeValue) {
    lines.push(
      line(s.elapsedMs, `tag=${s.value.tag ?? 'none'} value=${JSON.stringify(s.value.value)}`)
    );
  }
  lines.push('');
  lines.push('Results panel, read the same way search-drive.ts’s own extractor does:');
  for (const s of log.results) {
    lines.push(
      line(s.elapsedMs, `count=${s.value.count} firstTitle=${JSON.stringify(s.value.firstTitle)}`)
    );
  }
  return lines.join('\n');
}
