import {
  COLD_FOCUS_SCHEDULE,
  COLD_RESULTS_SCHEDULE,
  closeKeyEvents,
  DRIVERS,
  openKeyEvents,
  openReplay,
  parseFocusedInput,
  platformModifier,
  pollUntil,
  searchAccount,
  typeKeyEvents,
  withTimeout,
} from '../src/main/search-drive';
import { expect, test } from './fixtures';

const noSleep = async () => {};

test.describe('search-drive: pure parsing and key events (no app)', () => {
  test('the platform modifier is meta on macOS, control everywhere else', () => {
    expect(platformModifier('darwin')).toBe('meta');
    expect(platformModifier('win32')).toBe('control');
    expect(platformModifier('linux')).toBe('control');
  });

  test('opening sends a key down then up, with the platform modifier', () => {
    expect(openKeyEvents('claude', 'darwin')).toEqual([
      { type: 'rawKeyDown', keyCode: 'k', modifiers: ['meta'] },
      { type: 'keyUp', keyCode: 'k', modifiers: ['meta'] },
    ]);
    expect(openKeyEvents('claude', 'linux')).toEqual([
      { type: 'rawKeyDown', keyCode: 'k', modifiers: ['control'] },
      { type: 'keyUp', keyCode: 'k', modifiers: ['control'] },
    ]);
  });

  test('an unknown provider still gets a (best-guess) open shortcut, not a crash', () => {
    expect(openKeyEvents('unknown-provider', 'darwin')).toEqual(openKeyEvents('claude', 'darwin'));
  });

  test('closing is Escape, no modifier', () => {
    expect(closeKeyEvents()).toEqual([
      { type: 'rawKeyDown', keyCode: 'Escape' },
      { type: 'keyUp', keyCode: 'Escape' },
    ]);
  });

  test('typing is one char event per character, including spaces and accents', () => {
    expect(typeKeyEvents('No é')).toEqual([
      { type: 'char', keyCode: 'N' },
      { type: 'char', keyCode: 'o' },
      { type: 'char', keyCode: ' ' },
      { type: 'char', keyCode: 'é' },
    ]);
    expect(typeKeyEvents('')).toEqual([]);
  });

  test('reads a well-formed focus outcome as is', () => {
    expect(parseFocusedInput({ focused: true, tag: 'INPUT' })).toEqual({
      focused: true,
      tag: 'INPUT',
    });
  });

  test('whatever the page sends back, garbage in means "not focused", not a crash', () => {
    expect(parseFocusedInput(null)).toEqual({ focused: false, tag: null });
    expect(parseFocusedInput({})).toEqual({ focused: false, tag: null });
  });

  test('one driver is registered for each of the four providers', () => {
    expect(Object.keys(DRIVERS).sort()).toEqual(['chatgpt', 'claude', 'gemini', 'perplexity']);
  });
});

test.describe('pollUntil', () => {
  test('returns the first result right away when it is already done', async () => {
    let calls = 0;
    const result = await pollUntil(
      async () => {
        calls += 1;
        return 'ready';
      },
      (v) => v === 'ready',
      [1000, 1000],
      'fallback',
      noSleep
    );
    expect(result).toBe('ready');
    expect(calls).toBe(1);
  });

  test('retries on the given schedule until done, then stops', async () => {
    const seen: string[] = [];
    let calls = 0;
    const result = await pollUntil(
      async () => {
        calls += 1;
        return calls < 3 ? 'loading' : 'ready';
      },
      (v) => v === 'ready',
      [10, 10, 10, 10],
      'fallback',
      async (ms) => {
        seen.push(`slept ${ms}`);
      }
    );
    expect(result).toBe('ready');
    expect(calls).toBe(3);
    expect(seen).toEqual(['slept 10', 'slept 10']);
  });

  test('exhausting the schedule returns the last value seen, not the fallback', async () => {
    const result = await pollUntil(
      async () => 'still-loading',
      (v) => v === 'ready',
      [5, 5],
      'fallback',
      noSleep
    );
    expect(result).toBe('still-loading');
  });

  test('a read that throws keeps the previous value instead of failing the whole poll', async () => {
    let calls = 0;
    const result = await pollUntil(
      async () => {
        calls += 1;
        if (calls === 1) return 'first';
        throw new Error('page navigated away');
      },
      (v) => v === 'never',
      [5, 5],
      'fallback',
      noSleep
    );
    expect(result).toBe('first');
  });

  test('a first read that throws falls back, rather than crashing', async () => {
    const result = await pollUntil(
      async () => {
        throw new Error('boom');
      },
      () => true,
      [5],
      'fallback',
      noSleep
    );
    expect(result).toBe('fallback');
  });

  test('a signal already aborted before the call starts returns the fallback without even trying once', async () => {
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    const result = await pollUntil(
      async () => {
        calls += 1;
        return 'ready';
      },
      (v) => v === 'ready',
      [1000, 1000],
      'fallback',
      noSleep,
      controller.signal
    );
    expect(result).toBe('fallback');
    expect(calls).toBe(0);
  });

  test('stops retrying the moment the signal fires, without waiting out the rest of the schedule', async () => {
    const controller = new AbortController();
    let calls = 0;
    const result = await pollUntil(
      async () => {
        calls += 1;
        // Fires partway through the schedule — at this point a caller has decided this result is
        // no longer wanted (see DriveOptions.signal and runSearch's own comment in index.ts), so
        // the remaining three scheduled retries below must never happen.
        if (calls === 2) controller.abort();
        return 'loading';
      },
      () => false,
      [1000, 1000, 1000, 1000],
      'fallback',
      noSleep,
      controller.signal
    );
    expect(result).toBe('loading');
    expect(calls).toBe(2);
  });

  test('an abort mid-sleep cuts that sleep short instead of still waiting it out', async () => {
    // A real (not stubbed) sleep this time: the point is that raceAbort actually races the clock,
    // not merely that pollUntil remembers to check `signal.aborted` between reads (the previous
    // test already covers that with an instant, stubbed sleep).
    const controller = new AbortController();
    const start = Date.now();
    const resultPromise = pollUntil(
      async () => 'loading',
      () => false,
      [5000],
      'fallback',
      (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      controller.signal
    );
    setTimeout(() => controller.abort(), 20);
    const result = await resultPromise;
    expect(result).toBe('loading');
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

/** A fake WebContents: scripted executeJavaScript answers (by call index, shared across every
 * script since the fake doesn't parse which one it received) and a recorder of every input event
 * sent, so a test can assert the open/type/close sequence without launching the app. */
function fakeWebContents(answers: unknown[]) {
  const events: unknown[] = [];
  let call = 0;
  return {
    events,
    wc: {
      executeJavaScript: async () => answers[Math.min(call++, answers.length - 1)],
      sendInputEvent: (ev: unknown) => {
        events.push(ev);
      },
    },
  };
}

test.describe('searchAccount', () => {
  test('an unknown provider sends nothing and reports search-unavailable', async () => {
    const { wc, events } = fakeWebContents([]);
    const result = await searchAccount(wc, 'not-a-provider', 'acc1', 'https://example.com', 'q');
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
  });

  test('an empty query sends nothing either — nothing to search for', async () => {
    const { wc, events } = fakeWebContents([]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', '');
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
  });

  test('the dialog never focusing means search-unavailable, and nothing is typed or closed', async () => {
    const { wc, events } = fakeWebContents([{ focused: false, tag: null }]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    // Only the open shortcut was sent — no typing, no Escape.
    expect(events).toEqual(openKeyEvents('claude', process.platform));
  });

  test('the full sequence: open, wait for focus, type, wait for results, close', async () => {
    const { wc, events } = fakeWebContents([
      // focus poll: not yet, then focused
      { focused: false, tag: null },
      { focused: true, tag: 'INPUT' },
      // baseline read, right after focus and before typing: nothing resting in the panel yet
      { items: [] },
      // results poll: still empty, then one real Claude-shaped hit
      { items: [] },
      {
        items: [
          {
            id: 'command-palette-item-00000000-0000-4000-8000-000000000001',
            title: 'A widget',
            date: null,
          },
        ],
      },
    ]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1, 1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result.status).toBe('ok');
    expect(result.hits).toEqual([
      {
        accountId: 'acc1',
        provider: 'claude',
        title: 'A widget',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://claude.ai/chat/00000000-0000-4000-8000-000000000001' },
      },
    ]);
    expect(events).toEqual([
      ...openKeyEvents('claude', process.platform),
      ...typeKeyEvents('widget'),
      ...closeKeyEvents(),
    ]);
  });

  test('results that never settle still close the dialog and return whatever came back', async () => {
    const { wc, events } = fakeWebContents([
      { focused: true, tag: 'INPUT' },
      { items: [] }, // baseline
      { items: [] }, // every results read after it
    ]);
    const result = await searchAccount(wc, 'perplexity', 'acc2', 'https://www.perplexity.ai', 'q', {
      focusSchedule: [1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result).toEqual({ status: 'ok', hits: [] });
    expect(events.at(-1)).toEqual({ type: 'keyUp', keyCode: 'Escape' });
  });

  test('a resting "recent" list present before any typing is not mistaken for the answer to the query', async () => {
    // Exactly the shape confirmed live and by the diagnostic tool: the panel already shows a
    // non-empty list (Claude's own default "recent conversations") the moment it focuses, before
    // the query has even been typed — and that same list is still all that reads back on the
    // very first results poll, immediately after typing (the page hasn't reacted yet). A done
    // check that only asked "non-empty?" would stop right there and report this stale list as
    // the search's own answer; it must instead recognize this is the same list as the baseline
    // and keep polling.
    const resting = {
      items: [
        {
          id: 'command-palette-item-00000000-0000-4000-8000-0000000000f1',
          title: 'An old, unrelated conversation',
          date: null,
        },
      ],
    };
    const realHit = {
      items: [
        {
          id: 'command-palette-item-00000000-0000-4000-8000-000000000002',
          title: 'A widget, for real this time',
          date: null,
        },
      ],
    };
    const { wc, events } = fakeWebContents([
      { focused: true, tag: 'INPUT' },
      resting, // baseline, read right after focus
      resting, // first results poll: the same resting list, unchanged — not an answer yet
      resting, // second results poll: still unchanged
      realHit, // third: the page has finally reacted to the typed query
    ]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      resultsSchedule: [1, 1, 1],
      sleep: noSleep,
    });
    expect(result.status).toBe('ok');
    expect(result.hits).toEqual([
      {
        accountId: 'acc1',
        provider: 'claude',
        title: 'A widget, for real this time',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://claude.ai/chat/00000000-0000-4000-8000-000000000002' },
      },
    ]);
    expect(events).toEqual([
      ...openKeyEvents('claude', process.platform),
      ...typeKeyEvents('widget'),
      ...closeKeyEvents(),
    ]);
  });

  test('a resting list that never changes is still returned once the schedule is exhausted, not hidden', async () => {
    // The fallback of last resort: if the page genuinely never reacts within budget (a provider
    // that broke, or this run just getting unlucky), pollUntil's own documented behavior — return
    // the last value seen rather than erroring out — still applies, even though that last value
    // happens to be non-empty and identical to the baseline.
    const resting = {
      items: [
        {
          id: 'command-palette-item-00000000-0000-4000-8000-0000000000f2',
          title: 'Still the same old conversation',
          date: null,
        },
      ],
    };
    const { wc } = fakeWebContents([{ focused: true, tag: 'INPUT' }, resting, resting, resting]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result.status).toBe('ok');
    expect(result.hits).toEqual([
      {
        accountId: 'acc1',
        provider: 'claude',
        title: 'Still the same old conversation',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://claude.ai/chat/00000000-0000-4000-8000-0000000000f2' },
      },
    ]);
  });

  test('a cold-loaded account whose data is still catching up needs the longer cold schedule to find its result at all', async () => {
    // Exactly the shape confirmed live: a freshly cold-loaded page's own 'did-stop-loading' having
    // fired (see COLD_LOAD_TIMEOUT_MS / waitForLoad in index.ts) says nothing about whether its
    // client-side conversation data has arrived yet — the panel can keep answering empty for
    // several reads past the plain (warm-page) schedule's own budget before its one real match
    // ever shows up. Same exact sequence of page answers run against both schedules: the plain
    // one gives up with nothing, the cold one — COLD_FOCUS_SCHEDULE / COLD_RESULTS_SCHEDULE —
    // reaches the real hit.
    const empty = { items: [] };
    const realHit = {
      items: [
        {
          id: 'command-palette-item-00000000-0000-4000-8000-000000000003',
          title: 'Analyse UX du site Cenacle',
          date: null,
        },
      ],
    };
    const answers = [
      { focused: true, tag: 'INPUT' }, // focus: right away
      empty, // baseline
      empty,
      empty,
      empty,
      empty,
      empty,
      empty,
      empty, // results poll: still nothing, 8 reads over
      realHit, // the 9th results read: the account has finally caught up
    ];

    const plain = await searchAccount(
      fakeWebContents(answers).wc,
      'claude',
      'acc1',
      'https://claude.ai',
      'UI/UX',
      { focusSchedule: [1], resultsSchedule: [1, 1, 1, 1, 1], sleep: noSleep }
    );
    expect(plain).toEqual({ status: 'ok', hits: [] });

    const cold = await searchAccount(
      fakeWebContents(answers).wc,
      'claude',
      'acc1',
      'https://claude.ai',
      'UI/UX',
      { focusSchedule: COLD_FOCUS_SCHEDULE, resultsSchedule: COLD_RESULTS_SCHEDULE, sleep: noSleep }
    );
    expect(cold.status).toBe('ok');
    expect(cold.hits).toEqual([
      {
        accountId: 'acc1',
        provider: 'claude',
        title: 'Analyse UX du site Cenacle',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://claude.ai/chat/00000000-0000-4000-8000-000000000003' },
      },
    ]);
  });

  test('a page whose results read never responds at all (a true hang, not a rejection or an empty answer) still settles, as search-unavailable, within the timeout budget', async () => {
    // Confirmed live: a service's own "no results, try X instead" state can leave
    // executeJavaScript itself never resolving — not throwing, just never coming back. pollUntil's
    // retries only forgive a *rejected* read (see the "throws" tests above); nothing in it can
    // rescue one that simply never settles. Only the hard timeout around the whole call can.
    const events: unknown[] = [];
    let call = 0;
    const answers = [{ focused: true, tag: 'INPUT' }, { items: [] }]; // focus, then the baseline read
    const wc = {
      executeJavaScript: () => {
        const i = call++;
        if (i < answers.length) return Promise.resolve(answers[i]);
        return new Promise<unknown>(() => {}); // the results read: never resolves, never rejects
      },
      sendInputEvent: (ev: unknown) => {
        events.push(ev);
      },
    };
    const result = await searchAccount(
      wc,
      'perplexity',
      'acc1',
      'https://www.perplexity.ai',
      'pokemon',
      { focusSchedule: [1], resultsSchedule: [1, 1], sleep: noSleep, timeoutMs: 20 }
    );
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
  });

  test('a signal already aborted before the call starts sends nothing at all', async () => {
    // The common case when two searches are fired close together (see runSearch's own chaining in
    // index.ts): this account's own turn comes up only after it is already superseded again.
    const { wc, events } = fakeWebContents([]);
    const controller = new AbortController();
    controller.abort();
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1, 1],
      sleep: noSleep,
      signal: controller.signal,
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
  });

  test('a signal that fires right after focusing still closes the dialog, having never typed into it', async () => {
    const events: unknown[] = [];
    const controller = new AbortController();
    let call = 0;
    const wc = {
      executeJavaScript: async () => {
        const i = call++;
        if (i === 0) {
          // Superseded the instant the page reports itself focused — before the baseline read,
          // let alone typing anything.
          controller.abort();
          return { focused: true, tag: 'INPUT' };
        }
        return { items: [] };
      },
      sendInputEvent: (ev: unknown) => events.push(ev),
    };
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      sleep: noSleep,
      signal: controller.signal,
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    // Opened, then closed again — leaving the page as if nothing had happened, same as a focus
    // that never succeeds at all — but never typed into.
    expect(events).toEqual([...openKeyEvents('claude', process.platform), ...closeKeyEvents()]);
  });

  test('a signal that fires right after the baseline read still closes the dialog, having never typed into it', async () => {
    const events: unknown[] = [];
    const controller = new AbortController();
    let call = 0;
    const wc = {
      executeJavaScript: async () => {
        const i = call++;
        if (i === 0) return { focused: true, tag: 'INPUT' }; // focus
        if (i === 1) {
          controller.abort(); // right after the baseline read comes back, before typing
          return { items: [] };
        }
        return { items: [] };
      },
      sendInputEvent: (ev: unknown) => events.push(ev),
    };
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      sleep: noSleep,
      signal: controller.signal,
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([...openKeyEvents('claude', process.platform), ...closeKeyEvents()]);
  });

  test('a signal that fires mid-results-poll stops the remaining retries early, same as a schedule running out', async () => {
    const empty = { items: [] };
    const controller = new AbortController();
    let call = 0;
    const wc = {
      executeJavaScript: async () => {
        const i = call++;
        if (i === 0) return { focused: true, tag: 'INPUT' }; // focus
        if (i === 1) return empty; // baseline
        if (i === 2) {
          // This one read still completes normally — only the *next* one must never happen.
          controller.abort();
          return empty;
        }
        throw new Error('should not be reached — the abort should have stopped further polling');
      },
      sendInputEvent: () => {},
    };
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      resultsSchedule: [1, 1, 1],
      sleep: noSleep,
      signal: controller.signal,
    });
    // Typed before the abort fired, so still reported 'ok' — the same "whatever we had" outcome a
    // schedule running out on its own gives (see pollUntil's own comment), just reached early.
    expect(result).toEqual({ status: 'ok', hits: [] });
    expect(call).toBe(3);
  });

  test('calls onFocused the moment the page focuses its own dialog, before reading the baseline or typing', async () => {
    // Confirmed live: a visible account's own page taking native window focus to open its dialog
    // left the global search box itself dead, the person's own further keystrokes going nowhere,
    // until they noticed and clicked back into it (see DriveOptions.onFocused's own comment and
    // runSearch in index.ts, which uses this hook to reclaim focus right away). `calls` records
    // when onFocused ran relative to the rest of the sequence, not just whether it ran at all.
    const calls: string[] = [];
    let call = 0;
    const wc = {
      executeJavaScript: async () => {
        const i = call++;
        calls.push(`read-${i}`);
        if (i === 0) return { focused: true, tag: 'INPUT' }; // focus
        return { items: [] }; // baseline, then the results poll
      },
      sendInputEvent: () => {},
    };
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      resultsSchedule: [1],
      sleep: noSleep,
      onFocused: () => calls.push('focused'),
    });
    expect(result).toEqual({ status: 'ok', hits: [] });
    // Right after the focus read, before the baseline read (let alone typing or the results poll,
    // which here runs its one scheduled retry since the resting list never changes).
    expect(calls).toEqual(['read-0', 'focused', 'read-1', 'read-2', 'read-3']);
  });

  test('never calls onFocused when the dialog never focuses at all', async () => {
    const calls: string[] = [];
    const { wc } = fakeWebContents([]);
    await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1, 1],
      sleep: noSleep,
      onFocused: () => calls.push('focused'),
    });
    expect(calls).toEqual([]);
  });

  test('never calls onFocused when already superseded before the page is ever touched', async () => {
    const calls: string[] = [];
    const { wc, events } = fakeWebContents([{ focused: true, tag: 'INPUT' }]);
    const controller = new AbortController();
    controller.abort();
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1],
      sleep: noSleep,
      signal: controller.signal,
      onFocused: () => calls.push('focused'),
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
    expect(calls).toEqual([]);
  });
});

test.describe('openReplay', () => {
  test('a page whose results read never responds at all still settles, as false, within the timeout budget', async () => {
    // Same guarantee as searchAccount's own hang test above, for the other entry point that
    // drives a page the same way (reopening a Perplexity replay result).
    let call = 0;
    const answers = [{ focused: true, tag: 'INPUT' }, { items: [] }];
    const wc = {
      executeJavaScript: () => {
        const i = call++;
        if (i < answers.length) return Promise.resolve(answers[i]);
        return new Promise<unknown>(() => {});
      },
      sendInputEvent: () => {},
    };
    const ok = await openReplay(wc, 'perplexity', 'some-id', 'pokemon', {
      focusSchedule: [1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
      timeoutMs: 20,
    });
    expect(ok).toBe(false);
  });
});

test.describe('withTimeout', () => {
  test('resolves with whichever settles first — the promise, when it is faster', async () => {
    const result = await withTimeout(Promise.resolve('fast'), 50, 'label');
    expect(result).toBe('fast');
  });

  test('rejects once the deadline passes, for a promise that never settles', async () => {
    await expect(withTimeout(new Promise(() => {}), 10, 'a hung read')).rejects.toThrow(
      /a hung read timed out after 10ms/
    );
  });

  test('still rejects with the original error when the promise itself rejects first', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 50, 'label')).rejects.toThrow(
      'boom'
    );
  });
});
