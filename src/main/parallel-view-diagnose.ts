// "Test parallel account view" (View → Development, dev builds only, see index.ts's
// toggleParallelViewTest): opens a second, visible window on the exact same session partition as
// the active account, pointed at the same address, so a person can watch the two side by side and
// work in each window in turn.
//
// Built to answer one open question before a pinned conversation (see the "épingler des
// discussions" feature) relies on exactly this: can two WebContentsViews share one account's
// session at the same time without one of them knocking the other out — a stale-session banner, a
// forced reload, a "signed in elsewhere" message — the way some services serialize tabs with a
// BroadcastChannel or a leader-election lock in IndexedDB? Nothing here reads a service's own
// markup or guesses at what a message means: the same principle as search-diagnose.ts's own
// uninterpreted timeline, one level up — every console message, navigation and title change on
// both sides is written down, in order, and a person's own eyes judge whether either page broke.

import { BrowserWindow, type WebContents } from 'electron';

export type ParallelViewSide = 'original' | 'second';

export interface ParallelViewEvent {
  elapsedMs: number;
  side: ParallelViewSide;
  kind: 'console' | 'navigate' | 'navigate-in-page' | 'title';
  detail: string;
}

export interface ParallelViewSession {
  /** Stops watching both sides, closes the second window if it is still open, and returns the
   * whole timeline, oldest first. */
  stop(): ParallelViewEvent[];
}

/** Watches one WebContents's own signals onto `events`, tagged `side`, timed from `startedAt`.
 * Returns the function that undoes it — called once, from `stop()`, on each side. */
function watch(
  wc: WebContents,
  side: ParallelViewSide,
  startedAt: number,
  events: ParallelViewEvent[]
): () => void {
  const push = (kind: ParallelViewEvent['kind'], detail: string) =>
    events.push({ elapsedMs: Date.now() - startedAt, side, kind, detail });
  const onConsole = (_e: unknown, level: number, message: string) =>
    push('console', `level=${level} ${message}`);
  const onNavigate = (_e: unknown, url: string) => push('navigate', url);
  const onNavigateInPage = (_e: unknown, url: string) => push('navigate-in-page', url);
  const onTitle = (_e: unknown, title: string) => push('title', title);
  wc.on('console-message', onConsole);
  wc.on('did-navigate', onNavigate);
  wc.on('did-navigate-in-page', onNavigateInPage);
  wc.on('page-title-updated', onTitle);
  return () => {
    if (wc.isDestroyed()) return;
    wc.removeListener('console-message', onConsole);
    wc.removeListener('did-navigate', onNavigate);
    wc.removeListener('did-navigate-in-page', onNavigateInPage);
    wc.removeListener('page-title-updated', onTitle);
  };
}

/** Opens the second window on `partition` at `url`, and starts watching it and `original` (the
 * active account's own, already-open WebContents) on one shared timeline. */
export function startParallelView({
  partition,
  url,
  title,
  original,
}: {
  partition: string;
  url: string;
  title: string;
  original: WebContents;
}): ParallelViewSession {
  const startedAt = Date.now();
  const events: ParallelViewEvent[] = [];

  const second = new BrowserWindow({
    width: 1000,
    height: 760,
    title,
    webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  // This window is only ever the second pair of eyes on the same session: it must never leave it
  // for somewhere else, the same rule the app's own window holds itself to.
  second.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  void second.loadURL(url);

  const stopOriginal = watch(original, 'original', startedAt, events);
  const stopSecond = watch(second.webContents, 'second', startedAt, events);
  let secondClosed = false;
  second.on('closed', () => {
    secondClosed = true;
  });

  return {
    stop() {
      stopOriginal();
      if (!secondClosed) {
        stopSecond();
        second.close();
      }
      return events.slice().sort((a, b) => a.elapsedMs - b.elapsedMs);
    },
  };
}

/** Lays the raw timeline out for a person to read, the same way search-diagnose.ts's own
 * formatDiagnosisReport does: no verdict, every event in order, exactly as it happened. */
export function formatParallelViewReport(provider: string, events: ParallelViewEvent[]): string {
  const lines = events.map(
    (e) => `+${(e.elapsedMs / 1000).toFixed(1)}s  [${e.side}]  ${e.kind}  ${e.detail}`
  );
  return (
    `Parallel view test — ${provider}\n\n` +
    (lines.length
      ? lines.join('\n')
      : '(no console message, navigation or title change on either side during the test)')
  );
}
