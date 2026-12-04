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
import { expect, test } from './fixtures';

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
