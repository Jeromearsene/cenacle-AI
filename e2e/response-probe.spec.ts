import { EventEmitter } from 'node:events';
import {
  createResponseProbe,
  type DebuggerLike,
  type ProbedAnswer,
} from '../src/main/response-probe';
import { expect, test } from './fixtures';

const origin = 'https://claude.ai';
const now = Date.parse('2026-12-13T10:00:00Z');

/** A debugger that answers `getResponseBody` from a table and lets a test emit protocol events. */
class FakeDebugger extends EventEmitter implements DebuggerLike {
  attached = false;
  commands: string[] = [];
  bodies = new Map<string, { body: string; base64Encoded: boolean } | Error>();
  attachError: Error | null = null;

  attach() {
    if (this.attachError) throw this.attachError;
    this.attached = true;
  }
  detach() {
    this.attached = false;
  }
  isAttached() {
    return this.attached;
  }
  async sendCommand(method: string, params?: object) {
    this.commands.push(method);
    if (method !== 'Network.getResponseBody') return {};
    const body = this.bodies.get((params as { requestId: string }).requestId);
    if (!body) throw new Error('No resource with given identifier found');
    if (body instanceof Error) throw body;
    return body;
  }
  protocol(method: string, params: object) {
    this.emit('message', {}, method, params);
  }
  /** A whole exchange: the request, the start of its answer and its end. */
  exchange(
    requestId: string,
    request: { method: string; url: string },
    mimeType: string,
    size = 100
  ) {
    this.protocol('Network.requestWillBeSent', { requestId, request });
    this.protocol('Network.responseReceived', { requestId, response: { status: 200, mimeType } });
    this.protocol('Network.loadingFinished', { requestId, encodedDataLength: size });
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function probeOf(options = {}) {
  const dbg = new FakeDebugger();
  const answers: ProbedAnswer[] = [];
  const probe = createResponseProbe(dbg, origin, (answer) => answers.push(answer), {
    now: () => now,
    ...options,
  });
  return { dbg, answers, probe };
}

test.describe('response probe', () => {
  test('attaches, turns the network on, and reads the shape of a JSON answer', async () => {
    const { dbg, answers, probe } = probeOf();
    expect(await probe.start()).toEqual({ ok: true });
    expect(dbg.attached).toBe(true);
    expect(dbg.commands).toEqual(['Network.enable']);

    dbg.bodies.set('1', {
      body: JSON.stringify({ title: 'my secret plan', resets_at: Math.floor(now / 1000) + 3600 }),
      base64Encoded: false,
    });
    dbg.exchange('1', { method: 'GET', url: `${origin}/api/usage` }, 'application/json');
    await settle();
    expect(answers).toEqual([
      {
        at: now,
        method: 'GET',
        url: `${origin}/api/usage`,
        lines: ['{title:string,resets_at:time(+1h00m)}'],
        stream: false,
      },
    ]);
    expect(JSON.stringify(answers)).not.toContain('secret');
  });

  test('reads the events of a stream, by name', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    dbg.bodies.set('2', {
      body: 'event: message_start\ndata: {"type":"message_start"}\n\nevent: message_limit\ndata: {"resets_at":null}\n\n',
      base64Encoded: false,
    });
    dbg.exchange('2', { method: 'POST', url: `${origin}/api/c/completion` }, 'text/event-stream');
    await settle();
    expect(answers[0]).toMatchObject({
      stream: true,
      lines: ['message_start {type:string}', 'message_limit {resets_at:null}'],
    });
  });

  test('a JSON mime type with a suffix counts, other types and other sites do not', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    const ok = { body: '{"a":1}', base64Encoded: false };
    for (const id of ['a', 'b', 'c', 'd']) dbg.bodies.set(id, ok);
    dbg.exchange('a', { method: 'GET', url: `${origin}/x` }, 'application/problem+json');
    dbg.exchange('b', { method: 'GET', url: `${origin}/x` }, 'text/html');
    dbg.exchange('c', { method: 'GET', url: 'https://cdn.example.com/x' }, 'application/json');
    dbg.exchange('d', { method: 'GET', url: 'not a url' }, 'application/json');
    await settle();
    expect(answers.map((a) => a.url)).toEqual([`${origin}/x`]);
  });

  test('an answer that is too large, not JSON, or binary is told or skipped, never read as text', async () => {
    const { dbg, answers, probe } = probeOf({ maxBytes: 1000 });
    await probe.start();
    dbg.bodies.set('big', { body: '{}', base64Encoded: false });
    dbg.bodies.set('bad', { body: 'not json at all', base64Encoded: false });
    dbg.bodies.set('bin', { body: 'e30=', base64Encoded: true });
    dbg.exchange('big', { method: 'GET', url: `${origin}/big` }, 'application/json', 5000);
    dbg.exchange('bad', { method: 'GET', url: `${origin}/bad` }, 'application/json');
    dbg.exchange('bin', { method: 'GET', url: `${origin}/bin` }, 'application/json');
    await settle();
    expect(answers.map((a) => a.lines)).toEqual([
      ['(application/json, 5000 bytes: too large to read)'],
      ['(not valid JSON)'],
    ]);
    expect(JSON.stringify(answers)).not.toContain('not json at all');
  });

  test('a body that is gone is not an error', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    dbg.exchange('gone', { method: 'GET', url: `${origin}/gone` }, 'application/json');
    dbg.bodies.set('failing', new Error('Target closed'));
    dbg.exchange('failing', { method: 'GET', url: `${origin}/failing` }, 'application/json');
    await settle();
    expect(answers).toEqual([]);
  });

  test('a request that failed is forgotten', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    dbg.bodies.set('x', { body: '{}', base64Encoded: false });
    dbg.protocol('Network.requestWillBeSent', {
      requestId: 'x',
      request: { method: 'GET', url: `${origin}/x` },
    });
    dbg.protocol('Network.loadingFailed', { requestId: 'x' });
    dbg.protocol('Network.loadingFinished', { requestId: 'x', encodedDataLength: 2 });
    await settle();
    expect(answers).toEqual([]);
  });

  test('stops reading after a number of answers', async () => {
    const { dbg, answers, probe } = probeOf({ maxAnswers: 2 });
    await probe.start();
    for (const id of ['1', '2', '3']) {
      dbg.bodies.set(id, { body: '{}', base64Encoded: false });
      dbg.exchange(id, { method: 'GET', url: `${origin}/${id}` }, 'application/json');
    }
    await settle();
    expect(answers.map((a) => a.url)).toEqual([`${origin}/1`, `${origin}/2`]);
  });

  test('says why it could not attach (DevTools open on the page, say)', async () => {
    const { dbg, probe } = probeOf();
    dbg.attachError = new Error('Another debugger is already attached to the target.');
    expect(await probe.start()).toEqual({
      ok: false,
      reason: 'Another debugger is already attached to the target.',
    });
    expect(dbg.listenerCount('message')).toBe(0);
  });

  test('stopping turns the network off, detaches and stops listening', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    probe.stop();
    expect(dbg.attached).toBe(false);
    expect(dbg.commands).toContain('Network.disable');
    expect(dbg.listenerCount('message')).toBe(0);
    expect(dbg.listenerCount('detach')).toBe(0);
    dbg.bodies.set('late', { body: '{}', base64Encoded: false });
    dbg.exchange('late', { method: 'GET', url: `${origin}/late` }, 'application/json');
    await settle();
    expect(answers).toEqual([]);
  });

  test('when the page detaches the debugger, nothing more is read', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    dbg.emit('detach', {}, 'target closed');
    dbg.bodies.set('late', { body: '{}', base64Encoded: false });
    dbg.exchange('late', { method: 'GET', url: `${origin}/late` }, 'application/json');
    await settle();
    expect(answers).toEqual([]);
  });

  test('what the protocol sends that does not look right is ignored', async () => {
    const { dbg, answers, probe } = probeOf();
    await probe.start();
    dbg.protocol('Network.requestWillBeSent', { request: { method: 'GET', url: `${origin}/x` } });
    dbg.protocol('Network.requestWillBeSent', { requestId: 'y', request: 'oops' });
    dbg.protocol('Network.responseReceived', { requestId: 'unknown', response: {} });
    dbg.emit('message', {}, 'Network.loadingFinished', null);
    dbg.emit('message', {});
    await settle();
    expect(answers).toEqual([]);
  });
});
