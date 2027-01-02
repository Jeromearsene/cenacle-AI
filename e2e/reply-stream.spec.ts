import { createReplyTracker, isReplyStream, titleKind } from '../src/main/reply-stream';
import { expect, test } from './fixtures';

const origin = 'https://chatgpt.com';
const stream = {
  id: 7,
  method: 'POST',
  url: `${origin}/backend-api/f/conversation?x=secret`,
  statusCode: 200,
  responseHeaders: { 'Content-Type': ['text/event-stream; charset=utf-8'] },
};

test.describe('the end of a long reply, told from the network', () => {
  test('only the answer to a message, streamed, on the service itself, is a reply', () => {
    expect(isReplyStream(stream, origin)).toBe(true);
    expect(isReplyStream({ ...stream, method: 'GET' }, origin)).toBe(false);
    expect(isReplyStream({ ...stream, statusCode: 429 }, origin)).toBe(false);
    expect(isReplyStream({ ...stream, responseHeaders: {} }, origin)).toBe(false);
    expect(
      isReplyStream(
        { ...stream, responseHeaders: { 'content-type': ['application/json'] } },
        origin
      )
    ).toBe(false);
    expect(isReplyStream({ ...stream, url: 'https://evil.example/x' }, origin)).toBe(false);
    expect(isReplyStream({ ...stream, url: 'not a url' }, origin)).toBe(false);
  });

  test('a long reply tells how long it lasted, with its address without identifiers or query', () => {
    let now = 1000;
    const tracker = createReplyTracker(() => now);
    tracker.started(stream, origin);
    now += 42_000;
    expect(tracker.completed(7)).toEqual({
      path: '/backend-api/f/conversation',
      ms: 42_000,
      ended: 'done',
    });
    // Each reply is told once.
    expect(tracker.completed(7)).toBeUndefined();
  });

  test('a short stream, and a request that was not a reply, are left out', () => {
    let now = 0;
    const tracker = createReplyTracker(() => now);
    tracker.started(stream, origin);
    now += 1500;
    expect(tracker.completed(7)).toBeUndefined();
    expect(tracker.completed(99)).toBeUndefined();
    tracker.started({ ...stream, id: 8, method: 'GET' }, origin);
    now += 60_000;
    expect(tracker.completed(8)).toBeUndefined();
  });

  test('a reply that ends on an error tells which one, and nothing else about it', () => {
    let now = 0;
    const tracker = createReplyTracker(() => now);
    tracker.started(stream, origin);
    now += 10_000;
    expect(tracker.failed(7, 'net::ERR_ABORTED')).toEqual({
      path: '/backend-api/f/conversation',
      ms: 10_000,
      ended: 'error',
      error: 'net::ERR_ABORTED',
    });
    tracker.started({ ...stream, id: 9 }, origin);
    now += 10_000;
    expect(tracker.failed(9, 'something with the name of a conversation')?.error).toBe('other');
  });

  test('many streams open at once do not grow what is kept', () => {
    let now = 0;
    const tracker = createReplyTracker(() => now);
    for (let id = 1; id <= 200; id++) tracker.started({ ...stream, id }, origin);
    now += 10_000;
    expect(tracker.completed(1)).toBeUndefined();
    expect(tracker.completed(200)).toBeDefined();
  });

  test('the title of the page is told as what it is, never as what it says', () => {
    expect(titleKind('', 'ChatGPT')).toBe('empty');
    expect(titleKind('  ', 'ChatGPT')).toBe('empty');
    expect(titleKind('ChatGPT', 'ChatGPT')).toBe('plain');
    expect(titleKind('chatgpt', 'ChatGPT')).toBe('plain');
    expect(titleKind('Trafic ferroviaire Toulouse–Cahors', 'ChatGPT')).toBe('named');
  });
});
