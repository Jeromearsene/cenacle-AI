import {
  closeKeyEvents,
  DRIVERS,
  openKeyEvents,
  parseFocusedInput,
  platformModifier,
  pollUntil,
  searchAccount,
  typeKeyEvents,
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
});

/** A fake WebContents: scripted executeJavaScript answers (by call index, shared across every
 * script since the fake doesn't parse which one it received), a recorder of every input event
 * sent, and of every `setBackgroundThrottling` call, so a test can assert the open/type/close
 * sequence — and that throttling is lifted for it and restored afterwards — without launching the
 * app. */
function fakeWebContents(answers: unknown[]) {
  const events: unknown[] = [];
  const throttleCalls: boolean[] = [];
  let call = 0;
  return {
    events,
    throttleCalls,
    wc: {
      executeJavaScript: async () => answers[Math.min(call++, answers.length - 1)],
      sendInputEvent: (ev: unknown) => {
        events.push(ev);
      },
      setBackgroundThrottling: (allowed: boolean) => {
        throttleCalls.push(allowed);
      },
    },
  };
}

test.describe('searchAccount', () => {
  test('an unknown provider sends nothing and reports search-unavailable', async () => {
    const { wc, events, throttleCalls } = fakeWebContents([]);
    const result = await searchAccount(wc, 'not-a-provider', 'acc1', 'https://example.com', 'q');
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
    // Nothing is ever going to touch this page, so its throttling is left alone too.
    expect(throttleCalls).toEqual([]);
  });

  test('an empty query sends nothing either — nothing to search for', async () => {
    const { wc, events, throttleCalls } = fakeWebContents([]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', '');
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    expect(events).toEqual([]);
    expect(throttleCalls).toEqual([]);
  });

  test('the dialog never focusing means search-unavailable, and nothing is typed or closed', async () => {
    const { wc, events, throttleCalls } = fakeWebContents([{ focused: false, tag: null }]);
    const result = await searchAccount(wc, 'claude', 'acc1', 'https://claude.ai', 'widget', {
      focusSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result).toEqual({ status: 'search-unavailable', hits: [] });
    // Only the open shortcut was sent — no typing, no Escape.
    expect(events).toEqual(openKeyEvents('claude', process.platform));
    // Throttling is still lifted for the attempt, and restored once it gives up — a backgrounded
    // page that never even focuses its own dialog is the clearest sign it needed this.
    expect(throttleCalls).toEqual([false, true]);
  });

  test('the page stays unthrottled for the whole live sequence, and only for it', async () => {
    const { wc, throttleCalls } = fakeWebContents([{ focused: true, tag: 'INPUT' }, { items: [] }]);
    await searchAccount(wc, 'perplexity', 'acc2', 'https://www.perplexity.ai', 'q', {
      focusSchedule: [1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
    });
    // A hidden account's page is otherwise left throttled (see placeViews in main/index.ts) — this
    // is lifted only around the drive itself, and restored once it ends, success or not: a page
    // sitting hidden the rest of the time earns no CPU for it.
    expect(throttleCalls).toEqual([false, true]);
  });

  test('the full sequence: open, wait for focus, type, wait for results, close', async () => {
    const { wc, events } = fakeWebContents([
      // focus poll: not yet, then focused
      { focused: false, tag: null },
      { focused: true, tag: 'INPUT' },
      // results poll: empty, then one real Claude-shaped hit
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
    const { wc, events } = fakeWebContents([{ focused: true, tag: 'INPUT' }, { items: [] }]);
    const result = await searchAccount(wc, 'perplexity', 'acc2', 'https://www.perplexity.ai', 'q', {
      focusSchedule: [1],
      resultsSchedule: [1, 1],
      sleep: noSleep,
    });
    expect(result).toEqual({ status: 'ok', hits: [] });
    expect(events.at(-1)).toEqual({ type: 'keyUp', keyCode: 'Escape' });
  });
});
