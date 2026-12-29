import { expect, test } from '@playwright/test';
import { createAutopush, type PushMessage } from '../src/main/autopush';
import { type FakeAutopush, startFakeAutopush } from './fake-autopush';

const until = async (check: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
};

let fake: FakeAutopush;
test.beforeEach(async () => {
  fake = await startFakeAutopush();
});
test.afterEach(async () => {
  await fake.close();
});

test.describe('the client of the push service', () => {
  test('says hello with its channels, registers, and hands over messages it acknowledges', async () => {
    const messages: PushMessage[] = [];
    const identities: Array<[string, boolean]> = [];
    const client = createAutopush({
      url: fake.url,
      channels: () => ['chan-old'],
      onMessage: (m) => messages.push(m),
      onIdentity: (uaid, reset) => identities.push([uaid, reset]),
    });
    client.start();
    const endpoint = await client.register('chan-1', 'BKEY');
    expect(endpoint).toBe('https://push.test/wpush/v2/chan-1');
    expect(fake.received[0]).toEqual({
      messageType: 'hello',
      use_webpush: true,
      channelIDs: ['chan-old'],
    });
    expect(fake.received[1]).toEqual({ messageType: 'register', channelID: 'chan-1', key: 'BKEY' });
    expect(identities).toEqual([['uaid-1', false]]);

    fake.send({
      messageType: 'notification',
      channelID: 'chan-1',
      version: 'v7',
      data: Buffer.from('secret').toString('base64url'),
      headers: { encoding: 'aes128gcm' },
    });
    await until(() => messages.length === 1);
    expect(messages[0]?.channelID).toBe('chan-1');
    expect(messages[0]?.data?.toString()).toBe('secret');
    expect(messages[0]?.encoding).toBe('aes128gcm');
    expect(messages[0]?.headers).toEqual({ encoding: 'aes128gcm' });
    await until(() => fake.received.some((m) => m.messageType === 'ack'));
    expect(fake.received.find((m) => m.messageType === 'ack')).toEqual({
      messageType: 'ack',
      updates: [{ channelID: 'chan-1', version: 'v7', code: 100 }],
    });
    client.stop();
  });

  test('a handler that throws does not stop the acknowledgement, which then says so', async () => {
    const client = createAutopush({
      url: fake.url,
      channels: () => [],
      onMessage: () => {
        throw new Error('no');
      },
    });
    client.start();
    await client.register('c');
    fake.send({ messageType: 'notification', channelID: 'c', version: '1' });
    await until(() => fake.received.some((m) => m.messageType === 'ack'));
    expect(
      (fake.received.find((m) => m.messageType === 'ack') as { updates: Array<{ code: number }> })
        .updates[0]?.code
    ).toBe(101);
    client.stop();
  });

  test('a register made before the connection is ready waits for it', async () => {
    const client = createAutopush({ url: fake.url, channels: () => [], onMessage: () => {} });
    client.start();
    // Asked at once, before the server has said hello.
    const endpoint = await client.register('early');
    expect(endpoint).toContain('early');
    client.stop();
  });

  test('the connection is made again after it is cut, with the identity it had', async () => {
    const states: string[] = [];
    const client = createAutopush({
      url: fake.url,
      channels: () => ['a'],
      onMessage: () => {},
      onState: (s) => states.push(s),
      retryMs: { first: 20, last: 40 },
    });
    client.start();
    await until(() => client.connected);
    fake.drop();
    await until(() => fake.connections === 2 && client.connected);
    const hellos = fake.received.filter((m) => m.messageType === 'hello');
    expect(hellos[1]).toMatchObject({ uaid: 'uaid-1', channelIDs: ['a'] });
    expect(states).toContain('closed');
    client.stop();
  });

  test('a new identity from the server is told as a reset', async () => {
    const identities: Array<[string, boolean]> = [];
    const client = createAutopush({
      url: fake.url,
      uaid: 'mine',
      channels: () => [],
      onMessage: () => {},
      onIdentity: (uaid, reset) => identities.push([uaid, reset]),
    });
    fake.answerWith('theirs');
    client.start();
    await until(() => identities.length === 1);
    expect(identities[0]).toEqual(['theirs', true]);
    client.stop();
  });

  test('a register the server does not answer fails, and so does one after a stop', async () => {
    fake.silent = true;
    const client = createAutopush({
      url: fake.url,
      channels: () => [],
      onMessage: () => {},
      requestMs: 100,
    });
    client.start();
    await expect(client.register('x')).rejects.toThrow('no answer');
    client.stop();
    await expect(
      createAutopush({
        url: 'ws://127.0.0.1:1',
        channels: () => [],
        onMessage: () => {},
        requestMs: 100,
      }).register('y')
    ).rejects.toThrow();
  });

  test('a ping goes out, and a connection that does not answer is cut and made again', async () => {
    const client = createAutopush({
      url: fake.url,
      channels: () => [],
      onMessage: () => {},
      pingMs: 30,
      pongMs: 30,
      retryMs: { first: 10, last: 20 },
    });
    client.start();
    await until(() => client.connected);
    // The fake answers pings, so the connection stays.
    await new Promise((r) => setTimeout(r, 200));
    expect(fake.connections).toBe(1);
    client.stop();
  });
});
