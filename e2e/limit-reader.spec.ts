import type { LimitAnswer } from '../src/main/limit-answer';
import { createLimitReader } from '../src/main/limit-reader';
import { FakeDebugger } from './fake-debugger';
import { expect, test } from './fixtures';

const origin = 'https://claude.ai';
const path = /^\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/[^/]+$/;
const url = `${origin}/api/organizations/o1/chat_conversations/c1/completion`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const limitBody = JSON.stringify({
  error: {
    details: {
      message_limit: {
        resetsAt: 1_800_000_000,
        windows: {
          a: { resets_at: 1_800_000_000, utilization: 1 },
          b: { resets_at: 1_800_400_000, utilization: 0.2 },
        },
      },
    },
  },
});

function readerOf() {
  const dbg = new FakeDebugger();
  const answers: LimitAnswer[] = [];
  const reader = createLimitReader(dbg, origin, path, (answer) => answers.push(answer));
  return { dbg, answers, reader };
}

/** A whole exchange with a status (FakeDebugger.exchange always says 200). */
function exchange(
  dbg: FakeDebugger,
  requestId: string,
  request: { method: string; url: string },
  status: number,
  mimeType = 'application/json',
  size = 400
) {
  dbg.protocol('Network.requestWillBeSent', { requestId, request });
  dbg.protocol('Network.responseReceived', { requestId, response: { status, mimeType } });
  dbg.protocol('Network.loadingFinished', { requestId, encodedDataLength: size });
}

test.describe('reader of refused messages', () => {
  test('attaches with small buffers, and reads the windows of a refused message', async () => {
    const { dbg, answers, reader } = readerOf();
    expect(reader.start()).toEqual({ ok: true });
    expect(reader.isRunning()).toBe(true);
    expect(dbg.commands).toEqual(['Network.enable']);

    dbg.bodies.set('1', { body: limitBody, base64Encoded: false });
    exchange(dbg, '1', { method: 'POST', url }, 429);
    await settle();
    expect(answers).toHaveLength(1);
    expect(answers[0]?.weekly?.resetsAt).toBe(1_800_400_000 * 1000);
  });

  test('only a refused message is read: not a message that went through, not another request', async () => {
    const { dbg, answers, reader } = readerOf();
    reader.start();
    for (const id of ['ok', 'get', 'other', 'site', 'type']) {
      dbg.bodies.set(id, { body: limitBody, base64Encoded: false });
    }
    exchange(dbg, 'ok', { method: 'POST', url }, 200);
    exchange(dbg, 'get', { method: 'GET', url }, 429);
    exchange(dbg, 'other', { method: 'POST', url: `${origin}/api/bootstrap` }, 429);
    exchange(
      dbg,
      'site',
      { method: 'POST', url: url.replace(origin, 'https://cdn.example.com') },
      429
    );
    exchange(dbg, 'type', { method: 'POST', url }, 429, 'text/event-stream');
    await settle();
    expect(answers).toEqual([]);
    expect(dbg.commands.filter((c) => c === 'Network.getResponseBody')).toEqual([]);
  });

  test('a body that is not what is expected, too large or gone is not an error', async () => {
    const { dbg, answers, reader } = readerOf();
    reader.start();
    dbg.bodies.set('text', { body: 'not json', base64Encoded: false });
    dbg.bodies.set('empty', { body: '{}', base64Encoded: false });
    dbg.bodies.set('bin', { body: 'e30=', base64Encoded: true });
    dbg.bodies.set('big', { body: limitBody, base64Encoded: false });
    exchange(dbg, 'text', { method: 'POST', url }, 429);
    exchange(dbg, 'empty', { method: 'POST', url }, 429);
    exchange(dbg, 'bin', { method: 'POST', url }, 429);
    exchange(dbg, 'big', { method: 'POST', url }, 429, 'application/json', 1_000_000);
    exchange(dbg, 'gone', { method: 'POST', url }, 429);
    await settle();
    expect(answers).toEqual([]);
  });

  test('says why it could not attach, and is not running', () => {
    const { dbg, reader } = readerOf();
    dbg.attachError = new Error('Another debugger is already attached to the WebContents.');
    expect(reader.start()).toEqual({
      ok: false,
      reason: 'Another debugger is already attached to the WebContents.',
    });
    expect(reader.isRunning()).toBe(false);
  });

  test('starting twice attaches once; stopping turns the network off, detaches, and can start again', async () => {
    const { dbg, answers, reader } = readerOf();
    reader.start();
    reader.start();
    expect(dbg.commands).toEqual(['Network.enable']);

    reader.stop();
    expect(dbg.commands).toEqual(['Network.enable', 'Network.disable']);
    expect(dbg.attached).toBe(false);
    expect(reader.isRunning()).toBe(false);
    expect(dbg.listenerCount('message')).toBe(0);
    // Stopped: nothing is read any more.
    dbg.bodies.set('1', { body: limitBody, base64Encoded: false });
    exchange(dbg, '1', { method: 'POST', url }, 429);
    await settle();
    expect(answers).toEqual([]);

    expect(reader.start()).toEqual({ ok: true });
    dbg.bodies.set('2', { body: limitBody, base64Encoded: false });
    exchange(dbg, '2', { method: 'POST', url }, 429);
    await settle();
    expect(answers).toHaveLength(1);
  });

  test('when the page or DevTools takes the debugger, it stops quietly and can start again', () => {
    const { dbg, reader } = readerOf();
    reader.start();
    dbg.attached = false;
    dbg.emit('detach', {}, 'target closed');
    expect(reader.isRunning()).toBe(false);
    expect(dbg.listenerCount('message')).toBe(0);
    expect(reader.start()).toEqual({ ok: true });
    expect(dbg.listenerCount('message')).toBe(1);
    expect(dbg.listenerCount('detach')).toBe(1);
  });
});
