import { parseLimitAnswer } from '../src/main/limit-answer';
import { expect, test } from './fixtures';

const now = Date.parse('2026-12-13T20:28:36Z');
const HOUR = 3600e3;
const seconds = (ms: number) => Math.floor(ms / 1000);

// The answer to a refused message, as the session recording showed it (the names of the windows
// are what the page calls them; the parser does not depend on them).
const answer = (windows: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  type: 'error',
  error: {
    type: 'rate_limit_error',
    message: 'a text that is never kept',
    details: {
      error_code: 'exceeded_limit',
      message_limit: {
        type: 'exceeded_limit',
        resetsAt: seconds(now + 0.7 * HOUR),
        windows,
        ...extra,
      },
    },
  },
});

test.describe('answer to a refused message', () => {
  test('the short window and the weekly one, told apart by their names', () => {
    const result = parseLimitAnswer(
      answer(
        {
          '7d': { status: 'allowed', resets_at: seconds(now + 4 * 24 * HOUR), utilization: 0.1 },
          '5h': { status: 'rejected', resets_at: seconds(now + 0.7 * HOUR), utilization: 1.01 },
        },
        { representativeClaim: 'five_hour' }
      )
    );
    expect(result?.claim).toBe('five_hour');
    expect(result?.resetsAt).toBe(seconds(now + 0.7 * HOUR) * 1000);
    expect(result?.session).toEqual({
      name: '5h',
      resetsAt: seconds(now + 0.7 * HOUR) * 1000,
      utilization: 1.01,
    });
    expect(result?.weekly).toEqual({
      resetsAt: seconds(now + 4 * 24 * HOUR) * 1000,
      utilization: 0.1,
    });
    // Soonest reset first.
    expect(result?.windows.map((w) => w.name)).toEqual(['5h', '7d']);
  });

  test('names the parser does not know: the window that resets last is the weekly one', () => {
    const result = parseLimitAnswer(
      answer({
        'my private note': { resets_at: seconds(now + 6 * 24 * HOUR), utilization: 0.4 },
        'another one': { resets_at: seconds(now + HOUR), utilization: 1 },
      })
    );
    expect(result?.weekly?.resetsAt).toBe(seconds(now + 6 * 24 * HOUR) * 1000);
    expect(result?.session?.resetsAt).toBe(seconds(now + HOUR) * 1000);
    // A name that is not a plain word is not kept.
    expect(result?.windows.map((w) => w.name)).toEqual([null, null]);
  });

  test('moments as milliseconds or ISO dates, utilization optional', () => {
    const result = parseLimitAnswer(
      answer({
        a: { resets_at: new Date(now + HOUR).toISOString() },
        b: { resets_at: now + 5 * 24 * HOUR },
      })
    );
    expect(result?.session).toMatchObject({ resetsAt: now + HOUR });
    expect(result?.weekly).toEqual({ resetsAt: now + 5 * 24 * HOUR });
  });

  test('a lone window is not told apart: no weekly window is invented', () => {
    const result = parseLimitAnswer(answer({ only: { resets_at: seconds(now + HOUR) } }));
    expect(result?.weekly).toBeUndefined();
    expect(result?.session?.resetsAt).toBe(seconds(now + HOUR) * 1000);
  });

  test('a limit without windows still tells when it resets', () => {
    const result = parseLimitAnswer(answer({}));
    expect(result?.windows).toEqual([]);
    expect(result?.resetsAt).toBe(seconds(now + 0.7 * HOUR) * 1000);
    expect(result?.weekly).toBeUndefined();
  });

  test('nothing of the text is kept, and a claim that is not a word is dropped', () => {
    const result = parseLimitAnswer(
      answer(
        { '5h': { resets_at: seconds(now + HOUR) } },
        { representativeClaim: 'a sentence here' }
      )
    );
    expect(result?.claim).toBeNull();
    expect(JSON.stringify(result)).not.toContain('never kept');
  });

  test('what is not the answer to a refused message is nothing', () => {
    expect(parseLimitAnswer(null)).toBeNull();
    expect(parseLimitAnswer('x')).toBeNull();
    expect(parseLimitAnswer({})).toBeNull();
    expect(parseLimitAnswer({ error: { details: {} } })).toBeNull();
    expect(parseLimitAnswer({ error: { details: { message_limit: { windows: {} } } } })).toBeNull();
    expect(
      parseLimitAnswer({
        error: { details: { message_limit: { windows: { a: { resets_at: 'soon' } } } } },
      })
    ).toBeNull();
    expect(
      parseLimitAnswer({ error: { details: { message_limit: { windows: [1, 2] } } } })
    ).toBeNull();
  });
});
