import fs from 'node:fs';
import type { ElectronApplication } from '@playwright/test';
import {
  activeValueScript,
  type DiagnosisLog,
  formatDiagnosisReport,
  pageStateScript,
  parseActiveValue,
  parsePageState,
  runSearchDiagnosis,
  toResultsSample,
} from '../src/main/search-diagnose';
import {
  closeKeyEvents,
  DRIVERS,
  focusedInputScript,
  openKeyEvents,
  typeKeyEvents,
} from '../src/main/search-drive';
import { addAccount, expect, test, waitForServices } from './fixtures';

test.describe('search-diagnose: pure parsing', () => {
  test('reads a well-formed page state as is', () => {
    expect(parsePageState({ visibilityState: 'hidden', hidden: true, activeTag: 'BODY' })).toEqual({
      visibilityState: 'hidden',
      hidden: true,
      activeTag: 'BODY',
    });
  });

  test('garbage page state reads as "unknown", not hidden, nothing focused', () => {
    expect(parsePageState(null)).toEqual({
      visibilityState: 'unknown',
      hidden: false,
      activeTag: null,
    });
    expect(parsePageState({})).toEqual({
      visibilityState: 'unknown',
      hidden: false,
      activeTag: null,
    });
  });

  test('reads a well-formed active value as is, for an input', () => {
    expect(parseActiveValue({ tag: 'INPUT', value: 'synonyme' })).toEqual({
      tag: 'INPUT',
      value: 'synonyme',
    });
  });

  test('garbage active value reads as nothing focused', () => {
    expect(parseActiveValue(null)).toEqual({ tag: null, value: null });
    expect(parseActiveValue({})).toEqual({ tag: null, value: null });
  });

  test('reduces a provider’s raw hits to a count and the first title', () => {
    expect(toResultsSample([{ title: 'A widget' }, { title: 'B widget' }])).toEqual({
      count: 2,
      firstTitle: 'A widget',
    });
  });

  test('no hits is count 0 and no title, not a crash', () => {
    expect(toResultsSample([])).toEqual({ count: 0, firstTitle: null });
  });

  test('a first hit with no usable title still reports the count', () => {
    expect(toResultsSample([{ id: 'x' }])).toEqual({ count: 1, firstTitle: null });
  });

  test('the page-state and active-value scripts are plain IIFEs, not templated with user input', () => {
    // Unlike the per-provider extract scripts, these read nothing the query could reach into, so
    // there is nothing to inject — just confirm they are self-contained expressions.
    expect(pageStateScript().trim().startsWith('(() =>')).toBe(true);
    expect(activeValueScript().trim().startsWith('(() =>')).toBe(true);
  });
});

/** A fake WebContents that answers by recognizing *which* script it was asked to run — the real
 * four scripts a diagnosis run sends are fixed, known strings (pageStateScript, once for `before`
 * then again for `afterOpen`; focusedInputScript and activeValueScript, each sampled repeatedly
 * on a timer; the driver's own extractScript, sampled repeatedly too) — rather than a flat,
 * call-order list: a diagnosis run's sampling loops take a number of samples that depends on wall
 * clock, not a fixed count, so a fake indexed purely by call order (as in search-drive.spec.ts,
 * where every call is a single fixed poll) would read the wrong stage's answer under any timing
 * jitter. `pageState` is consumed in order (one answer per call); `results` the same, holding its
 * last answer once exhausted — the shape a service's panel slowly catching up produces; `focus`
 * and `value` are each one fixed answer reused for every sample. */
function fakeWebContents(
  provider: string,
  answers: {
    pageState: unknown[];
    focus: unknown;
    value: unknown;
    results: unknown[];
  }
) {
  const events: unknown[] = [];
  const extractScript = DRIVERS[provider].extractScript();
  let pageStateCall = 0;
  let resultsCall = 0;
  return {
    events,
    wc: {
      executeJavaScript: async (script: string) => {
        if (script === pageStateScript()) {
          const i = Math.min(pageStateCall, answers.pageState.length - 1);
          pageStateCall += 1;
          return answers.pageState[i];
        }
        if (script === focusedInputScript()) return answers.focus;
        if (script === activeValueScript()) return answers.value;
        if (script === extractScript) {
          const i = Math.min(resultsCall, answers.results.length - 1);
          resultsCall += 1;
          return answers.results[i];
        }
        return null;
      },
      sendInputEvent: (ev: unknown) => {
        events.push(ev);
      },
    },
  };
}

const fastOptions = {
  focusFor: 20,
  focusEvery: 5,
  valueFor: 20,
  valueEvery: 5,
  resultsFor: 20,
  resultsEvery: 5,
};

test.describe('runSearchDiagnosis', () => {
  test('opens, samples, and closes again regardless of what it finds', async () => {
    const { wc, events } = fakeWebContents('claude', {
      pageState: [
        { visibilityState: 'hidden', hidden: true, activeTag: 'BODY' }, // before
        { visibilityState: 'hidden', hidden: true, activeTag: 'INPUT' }, // afterOpen
      ],
      focus: { focused: true, tag: 'INPUT' },
      value: { tag: 'INPUT', value: 'widget' },
      results: [{ items: [] }],
    });
    const log = await runSearchDiagnosis(
      wc,
      'claude',
      DRIVERS.claude,
      'widget',
      'linux',
      fastOptions
    );
    expect(log.provider).toBe('claude');
    expect(log.query).toBe('widget');
    expect(log.before).toEqual({ visibilityState: 'hidden', hidden: true, activeTag: 'BODY' });
    expect(log.focus.length).toBeGreaterThan(0);
    expect(log.focus.every((s) => s.value.focused && s.value.tag === 'INPUT')).toBe(true);
    expect(log.afterOpen.activeTag).toBe('INPUT');
    expect(log.activeValue.length).toBeGreaterThan(0);
    expect(log.activeValue.every((s) => s.value.value === 'widget')).toBe(true);
    expect(log.results.length).toBeGreaterThan(0);
    expect(log.results.every((s) => s.value.count === 0)).toBe(true);
    // Every sample is tagged with how long it took to get there, starting at (or very near) zero.
    expect(log.focus[0].elapsedMs).toBeGreaterThanOrEqual(0);

    expect(events).toEqual([
      ...openKeyEvents('claude', 'linux'),
      ...typeKeyEvents('widget'),
      ...closeKeyEvents(),
    ]);
  });

  test('samples the results panel changing partway through, not just its final state', async () => {
    const { wc } = fakeWebContents('claude', {
      pageState: [
        { visibilityState: 'visible', hidden: false, activeTag: null },
        { visibilityState: 'visible', hidden: false, activeTag: 'INPUT' },
      ],
      focus: { focused: true, tag: 'INPUT' },
      value: { tag: 'INPUT', value: 'q' },
      results: [{ items: [] }, { items: [{ title: 'Found it' }] }],
    });
    const log = await runSearchDiagnosis(wc, 'claude', DRIVERS.claude, 'q', 'linux', {
      ...fastOptions,
      focusFor: 0,
      valueFor: 0,
      resultsFor: 15,
      resultsEvery: 5,
    });
    expect(log.results[0].value).toEqual({ count: 0, firstTitle: null });
    expect(log.results.at(-1)?.value).toEqual({ count: 1, firstTitle: 'Found it' });
  });

  test('a read that throws mid-run keeps the last known value, rather than rejecting the whole run', async () => {
    // The page this models is exactly the one this tool exists to probe (suspected of being
    // backgrounded, throttled, or about to navigate away): one sample failing must not cost every
    // later sample, the same resilience pollUntil already has in search-drive.ts.
    let resultsCalls = 0;
    const wc = {
      executeJavaScript: async (script: string) => {
        if (script === pageStateScript()) {
          return { visibilityState: 'hidden', hidden: true, activeTag: 'INPUT' };
        }
        if (script === focusedInputScript()) return { focused: true, tag: 'INPUT' };
        if (script === activeValueScript()) return { tag: 'INPUT', value: 'q' };
        if (script === DRIVERS.claude.extractScript()) {
          resultsCalls += 1;
          if (resultsCalls === 1) return { items: [{ title: 'First' }] };
          throw new Error('page navigated away');
        }
        return null;
      },
      sendInputEvent: () => {},
    };
    const log = await runSearchDiagnosis(wc, 'claude', DRIVERS.claude, 'q', 'linux', {
      ...fastOptions,
      focusFor: 0,
      valueFor: 0,
      resultsFor: 15,
      resultsEvery: 5,
    });
    expect(log.results[0].value).toEqual({ count: 1, firstTitle: 'First' });
    expect(log.results.every((s) => s.value.count === 1 && s.value.firstTitle === 'First')).toBe(
      true
    );
  });

  test('a read that never responds at all mid-run (a true hang, not a rejection) keeps the last known value too, rather than freezing the whole run', async () => {
    // Confirmed live: a service's own page can leave executeJavaScript itself never resolving —
    // not throwing, just never coming back. A plain .catch(), as in the "throws mid-run" test
    // above, cannot survive that; only PER_READ_TIMEOUT_MS (overridden here to stay fast) can.
    let resultsCalls = 0;
    const wc = {
      executeJavaScript: (script: string) => {
        if (script === pageStateScript()) {
          return Promise.resolve({ visibilityState: 'hidden', hidden: true, activeTag: 'INPUT' });
        }
        if (script === focusedInputScript())
          return Promise.resolve({ focused: true, tag: 'INPUT' });
        if (script === activeValueScript()) return Promise.resolve({ tag: 'INPUT', value: 'q' });
        if (script === DRIVERS.claude.extractScript()) {
          resultsCalls += 1;
          if (resultsCalls === 1) return Promise.resolve({ items: [{ title: 'First' }] });
          return new Promise<unknown>(() => {}); // every later read: never resolves, never rejects
        }
        return Promise.resolve(null);
      },
      sendInputEvent: () => {},
    };
    const log = await runSearchDiagnosis(wc, 'claude', DRIVERS.claude, 'q', 'linux', {
      ...fastOptions,
      focusFor: 0,
      valueFor: 0,
      resultsFor: 15,
      resultsEvery: 5,
      perReadTimeoutMs: 5,
    });
    expect(log.results[0].value).toEqual({ count: 1, firstTitle: 'First' });
    expect(log.results.every((s) => s.value.count === 1 && s.value.firstTitle === 'First')).toBe(
      true
    );
  });

  test('a read that throws from the very first sample falls back to "nothing yet", not a crash', async () => {
    const wc = {
      executeJavaScript: async (script: string) => {
        if (script === focusedInputScript()) throw new Error('boom');
        if (script === activeValueScript()) return { tag: null, value: null };
        if (script === DRIVERS.claude.extractScript()) return { items: [] };
        return null;
      },
      sendInputEvent: () => {},
    };
    const log = await runSearchDiagnosis(wc, 'claude', DRIVERS.claude, 'q', 'linux', {
      ...fastOptions,
      focusFor: 10,
      focusEvery: 5,
      valueFor: 0,
      resultsFor: 0,
    });
    expect(log.before).toEqual({ visibilityState: 'unknown', hidden: false, activeTag: null });
    expect(log.focus.every((s) => s.value.focused === false && s.value.tag === null)).toBe(true);
  });
});

test.describe('formatDiagnosisReport', () => {
  test('renders a readable, chronological report from a log', () => {
    const log: DiagnosisLog = {
      provider: 'claude',
      query: 'widget',
      before: { visibilityState: 'hidden', hidden: true, activeTag: 'BODY' },
      focus: [
        { elapsedMs: 0, value: { focused: false, tag: null } },
        { elapsedMs: 60, value: { focused: true, tag: 'INPUT' } },
      ],
      afterOpen: { visibilityState: 'hidden', hidden: true, activeTag: 'INPUT' },
      activeValue: [{ elapsedMs: 65, value: { tag: 'INPUT', value: 'widget' } }],
      results: [
        { elapsedMs: 70, value: { count: 0, firstTitle: null } },
        { elapsedMs: 220, value: { count: 1, firstTitle: 'A widget' } },
      ],
    };
    const report = formatDiagnosisReport(log);
    expect(report).toContain('Search diagnosis — claude — query: "widget"');
    expect(report).toContain('Before: visibilityState=hidden hidden=true activeElement=BODY');
    expect(report).toContain('+    0ms  focused=false tag=none');
    expect(report).toContain('+   60ms  focused=true tag=INPUT');
    expect(report).toContain(
      'After opening: visibilityState=hidden hidden=true activeElement=INPUT'
    );
    expect(report).toContain('+   65ms  tag=INPUT value="widget"');
    expect(report).toContain('+   70ms  count=0 firstTitle=null');
    expect(report).toContain('+  220ms  count=1 firstTitle="A widget"');
  });
});

test.describe('View → Development → Diagnose search', () => {
  /** Answers the dialog for the test and clicks the menu entry — same trick as the other
   * View → Development tools (see e.g. send-capture.spec.ts). */
  const trigger = async (app: ElectronApplication) => {
    await app.evaluate(({ dialog, Menu }) => {
      const g = globalThis as Record<string, unknown>;
      const shown = (g.__shown as string[] | undefined) ?? [];
      g.__shown = shown;
      dialog.showMessageBox = (async (...args: unknown[]) => {
        const options = args[args.length - 1] as { detail?: string };
        shown.push(options.detail ?? '');
        return { response: 0, checkboxChecked: false };
      }) as typeof dialog.showMessageBox;
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      const dev = view?.submenu?.items.find((item) => item.label === 'Development');
      dev?.submenu?.items.find((item) => item.id === 'diagnose-search')?.click();
    });
  };
  const shown = (app: ElectronApplication) =>
    app.evaluate(() => (globalThis as Record<string, unknown>).__shown as string[]);
  // Same helper as search-orchestration.spec.ts: the service pages are separate native views
  // stacked above the window's own page, so this is how their visibility is checked from here.
  const nativeViewsVisible = (app: ElectronApplication) =>
    app.evaluate(({ BrowserWindow }) =>
      (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).map((v) =>
        (v as unknown as { getVisible(): boolean }).getVisible()
      )
    );

  test('diagnoses every account on its own, with one click and nothing to pick or copy first', async ({
    launch,
    service,
  }) => {
    // Four accounts, run one after another (not in parallel), each sampling its results panel
    // for resultsFor's own default (9000ms, search-diagnose.ts) on top of its focus/value
    // sampling — comfortably past the suite's plain 60s test timeout in the worst case, not just
    // past the default expect.poll's own.
    test.setTimeout(120_000);
    const { app, sidebar } = await launch();
    // The default account is Claude; add one of each other provider, so the combined report is
    // checked against more than a single, repeated provider.
    await addAccount(sidebar, 'ChatGPT');
    await addAccount(sidebar, 'Gemini');
    await addAccount(sidebar, 'Perplexity');
    await waitForServices(app, service.url, 4);
    const visibleBefore = await nativeViewsVisible(app);

    await trigger(app);
    // Four accounts, run one after another (not in parallel — see diagnoseSearch), each sampling
    // its results panel for resultsFor's own default (9000ms, search-diagnose.ts) on top of its
    // focus/value sampling: comfortably past a minute in the worst case, so the poll timeout
    // needs real headroom over that, not just over how long a single account takes.
    await expect.poll(async () => (await shown(app)).length, { timeout: 60000 }).toBe(1);
    const detail = (await shown(app))[0] as string;
    // "4 account(s) diagnosed …" — the count is the one thing this dialog needs to get right;
    // the rest of the English sentence isn't this test's concern.
    expect(detail).toContain('4 account(s) diagnosed');

    const report = await app.evaluate(({ clipboard }) => clipboard.readText());
    for (const provider of ['claude', 'chatgpt', 'gemini', 'perplexity']) {
      expect(report).toContain(
        `Search diagnosis — ${provider} — query: "cenacle-diagnostic-query"`
      );
    }
    // One report per account, separated, not concatenated into one.
    expect(report.split('='.repeat(72))).toHaveLength(4);
    // Each account's raw timeline is followed by what searchAccount itself — the exact function
    // the live global search calls — actually concludes from that same page: the fixture service
    // has no command palette of its own (see fixtures.ts), so its own open shortcut never focuses
    // anything and every account settles on "search-unavailable" within budget, every time.
    const verdicts = [
      ...report.matchAll(
        /concludes for this same query, right now[^\n]*\n\s*status=(\S+) hits=(\d+)/g
      ),
    ];
    expect(verdicts).toHaveLength(4);
    for (const [, status, hits] of verdicts) {
      expect(status).toBe('search-unavailable');
      expect(hits).toBe('0');
    }

    const file = detail.split('\n').find((line) => line.endsWith('.txt')) as string;
    expect(fs.readFileSync(file, 'utf8')).toBe(report);

    // Every account's page is visible again (or not) exactly as it was before the tool hid them
    // all for the run, not left hidden behind it once it's done.
    expect(await nativeViewsVisible(app)).toEqual(visibleBefore);
  });

  test('a second click while one is already running is turned away, not raced', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    await waitForServices(app, service.url, 1);

    await app.evaluate(({ dialog, Menu }) => {
      const g = globalThis as Record<string, unknown>;
      const shownHere = (g.__shown as string[] | undefined) ?? [];
      g.__shown = shownHere;
      dialog.showMessageBox = (async (...args: unknown[]) => {
        const options = args[args.length - 1] as { detail?: string };
        shownHere.push(options.detail ?? '');
        return { response: 0, checkboxChecked: false };
      }) as typeof dialog.showMessageBox;
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      const dev = view?.submenu?.items.find((item) => item.label === 'Development');
      const item = dev?.submenu?.items.find((i) => i.id === 'diagnose-search');
      // Both clicks happen in the very same tick: the running-guard is set synchronously, before
      // the first click's own diagnosis ever awaits anything, so the second always sees it
      // already set rather than sometimes racing it.
      item?.click();
      item?.click();
    });

    // The "already running" dialog resolves almost at once; the real diagnosis only finishes
    // once its full run (hiding the one account's page, sampling it, restoring it) is done.
    await expect.poll(async () => (await shown(app)).length, { timeout: 30000 }).toBe(2);
    const [first, second] = await shown(app);
    expect(first).toContain('already running');
    expect(second).toContain('1 account(s) diagnosed');
  });
});
