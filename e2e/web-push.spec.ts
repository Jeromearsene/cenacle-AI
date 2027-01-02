import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  chatPath,
  chatShapeOf,
  createWebPush,
  isServerKey,
  linkShape,
  readContent,
  type WebPushStore,
} from '../src/main/web-push';
import { encryptMessage } from '../src/main/web-push-crypto';
import { startFakeAutopush } from './fake-autopush';

const serverKey = (fill: number) =>
  Buffer.concat([Buffer.from([4]), Buffer.alloc(64, fill)]).toString('base64url');

const until = async (check: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
};

test.describe('subscriptions made here', () => {
  test('a key of an application server is told from anything else', () => {
    const real = serverKey(7);
    expect(isServerKey(real)).toBe(true);
    expect(isServerKey('short')).toBe(false);
    expect(isServerKey(42)).toBe(false);
    expect(isServerKey(`${real}!`)).toBe(false);
    expect(isServerKey(Buffer.alloc(66, 1).toString('base64url'))).toBe(false);
  });

  test('a subscription is made, kept, given again for the same key, and its messages are read', async () => {
    const fake = await startFakeAutopush();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-push-'));
    const file = path.join(dir, 'web-push.json');
    const key = serverKey(9);
    const got: Array<[string, string | null]> = [];
    const make = () =>
      createWebPush({
        url: fake.url,
        load: () =>
          fs.existsSync(file)
            ? (JSON.parse(fs.readFileSync(file, 'utf8')) as WebPushStore)
            : undefined,
        save: (store) => fs.writeFileSync(file, JSON.stringify(store)),
        onMessage: (id, received) =>
          got.push([id, received.plain ? received.plain.toString('utf8') : null]),
      });
    const push = make();
    const first = await push.subscribe('acc-1', key);
    expect(first.endpoint).toMatch(/^https:\/\/push\.test\/wpush\/v2\//);
    expect(Buffer.from(first.p256dh, 'base64url')).toHaveLength(65);
    expect(Buffer.from(first.auth, 'base64url')).toHaveLength(16);
    expect(fake.received.find((m) => m.messageType === 'register')?.key).toBe(key);
    expect(push.has('acc-1')).toBe(true);
    // Nothing has come yet.
    expect(push.subscribed()).toEqual({ 'acc-1': { lastAt: null } });
    // The same key again: the same subscription, with nothing asked of the service.
    const registers = fake.received.filter((m) => m.messageType === 'register').length;
    expect(await push.subscribe('acc-1', key)).toEqual(first);
    expect(fake.received.filter((m) => m.messageType === 'register')).toHaveLength(registers);

    // A message for it, encrypted as the application server would.
    const stored = JSON.parse(fs.readFileSync(file, 'utf8')) as WebPushStore;
    const channel = stored.subscriptions['acc-1']?.channelID as string;
    const body = encryptMessage(Buffer.from('{"title":"Hi"}'), {
      publicKey: first.p256dh,
      auth: first.auth,
    });
    fake.send({
      messageType: 'notification',
      channelID: channel,
      version: '1',
      data: body.toString('base64url'),
      headers: { encoding: 'aes128gcm' },
    });
    await until(() => got.length === 1);
    expect(got[0]).toEqual(['acc-1', '{"title":"Hi"}']);
    // The moment a message last came is kept with the subscription.
    const lastAt = push.subscribed()['acc-1']?.lastAt;
    expect(lastAt).toBeGreaterThan(Date.now() - 60_000);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as WebPushStore;
    expect(saved.subscriptions['acc-1']?.lastAt).toBe(lastAt);

    // One that is not for these keys is told as unreadable, not lost.
    const wrong = encryptMessage(Buffer.from('x'), {
      publicKey: first.p256dh,
      auth: Buffer.alloc(16).toString('base64url'),
    });
    fake.send({
      messageType: 'notification',
      channelID: channel,
      version: '2',
      data: wrong.toString('base64url'),
    });
    await until(() => got.length === 2);
    expect(got[1]).toEqual(['acc-1', null]);

    // After a restart the subscription is still there, and the identity is the same.
    push.stop();
    const again = make();
    expect(again.has('acc-1')).toBe(true);
    expect(await again.subscribe('acc-1', key)).toEqual(first);
    again.stop();

    // Another key is another subscription, and the old channel is given up.
    const other = make();
    const changed = await other.subscribe('acc-1', serverKey(3));
    expect(changed.endpoint).not.toBe(first.endpoint);
    await until(() =>
      fake.received.some((m) => m.messageType === 'unregister' && m.channelID === channel)
    );
    other.forget('acc-1');
    expect(other.has('acc-1')).toBe(false);
    other.stop();
    await fake.close();
  });

  test('a push service that forgot this installation empties the subscriptions', async () => {
    const fake = await startFakeAutopush();
    let saved: WebPushStore | undefined;
    const push = createWebPush({
      url: fake.url,
      load: () => ({
        uaid: 'old',
        subscriptions: {
          a: {
            channelID: 'c',
            endpoint: 'https://push.test/x',
            key: serverKey(5),
            keys: { privateKey: 'p', publicKey: 'q', auth: 'r' },
          },
        },
      }),
      save: (store) => {
        saved = store;
      },
      onMessage: () => {},
    });
    fake.answerWith('new');
    push.start();
    await until(() => saved?.uaid === 'new');
    expect(saved?.subscriptions).toEqual({});
    expect(push.has('a')).toBe(false);
    push.stop();
    await fake.close();
  });
});

test.describe('what a message says', () => {
  const origin = 'https://claude.ai';
  const read = (value: unknown) => readContent(Buffer.from(JSON.stringify(value)), origin);

  test('the title, the text and the conversation are found where a service puts them', () => {
    const chat = '/chat/3f2a1c9e-1111-4222-8333-444455556666';
    expect(
      read({ notification: { title: 'Hello', body: 'It works' }, data: { targetUrl: chat } })
    ).toMatchObject({ title: 'Hello', body: 'It works', chat });
    expect(read({ data: { title: 'T', body: 'B', targetUrl: `${origin}${chat}` } })).toMatchObject({
      title: 'T',
      body: 'B',
      chat,
    });
    expect(read({ title: 'Top', body: 'Level' })).toMatchObject({ title: 'Top', body: 'Level' });
    expect(read({ data: { notification: { title: 'Deep' } } })?.title).toBe('Deep');
  });

  test('only the field names are kept as the shape, never a value', () => {
    const content = read({
      from: '12345',
      data: { title: 'secret title', odd: { x: 1 } },
      'a b': 1,
    });
    expect(content?.shape).toBe('from data title odd x ?');
    expect(content?.shape).not.toContain('secret');
  });

  test('the conversation is found in the fields a service uses, in a text inside the message, or by its id', () => {
    const id = '3f2a1c9e-1111-4222-8333-444455556666';
    expect(read({ data: { url: `/chat/${id}` } })?.chat).toBe(`/chat/${id}`);
    expect(
      read({ data: { payload: JSON.stringify({ targetUrl: `${origin}/chat/${id}` }) } })?.chat
    ).toBe(`/chat/${id}`);
    expect(read({ data: { conversation_uuid: id, other: 'x' } })?.chat).toBe(`/chat/${id}`);
    expect(read({ data: { conversationUuid: id } })?.chat).toBe(`/chat/${id}`);
    expect(read({ data: { chat_id: 'not-a-uuid' } })?.chat).toBeUndefined();
    expect(read({ data: { hub_chat: 'true', account_uuid: id } })?.chat).toBeUndefined();
    expect(read({ data: { payload: JSON.stringify({ a: 1 }) } })?.shape).toBe('data payload a');
  });

  test('the kind of every field is kept as a hint of where the conversation is, never its value', () => {
    const id = '3f2a1c9e-1111-4222-8333-444455556666';
    const content = read({
      data: {
        account_uuid: id,
        hub_chat: 'true',
        title: 'secret words',
        link: 'https://claude.ai/x',
        path: '/x',
        count: 3,
        payload: JSON.stringify({ conversation: id, nested: { a: 1 } }),
      },
    });
    expect(content?.data).toBe(
      'account_uuid=uuid hub_chat=bool title=str link=url path=path count=num payload=json'
    );
    expect(content?.inner).toBe('conversation=uuid nested=obj');
    expect(`${content?.data} ${content?.inner}`).not.toContain('secret');
  });

  test('a conversation is found inside the request of the message too', () => {
    const id = '3f2a1c9e-1111-4222-8333-444455556666';
    const content = read({
      data: {
        title: 'T',
        payload: JSON.stringify({
          service: 'notify',
          method: 'send',
          request: { meta: { conversation_uuid: id }, kind: 'completion' },
        }),
      },
    });
    expect(content?.chat).toBe(`/chat/${id}`);
    expect(content?.request).toBe('meta=obj kind=str');
    // an id that is not named as a conversation is not taken for one
    expect(
      read({ data: { payload: JSON.stringify({ request: { user_uuid: id } }) } })?.chat
    ).toBeUndefined();
  });

  test('what is not an object, or not JSON, gives nothing, unless it is a sentence', () => {
    expect(readContent(Buffer.from('[1,2]'), origin)).toBeUndefined();
    expect(readContent(Buffer.from('"x"'), origin)).toBeUndefined();
    expect(readContent(Buffer.from('{broken'), origin)).toBeUndefined();
    expect(readContent(Buffer.from('bad\u0001text'), origin)).toBeUndefined();
    expect(readContent(Buffer.alloc(0), origin)).toBeUndefined();
    // A message that is only a sentence is the text to show.
    expect(readContent(Buffer.from('Your answer is ready'), origin)).toMatchObject({
      body: 'Your answer is ready',
      shape: 'text',
    });
  });

  test('a conversation is only one of the service itself', () => {
    const id = '3f2a1c9e-1111-4222-8333-444455556666';
    expect(chatPath(`/chat/${id}`, origin)).toBe(`/chat/${id}`);
    expect(chatPath(`https://evil.example/chat/${id}`, origin)).toBeUndefined();
    expect(chatPath('/settings', origin)).toBeUndefined();
    expect(chatPath('javascript:alert(1)', origin)).toBeUndefined();
    expect(chatPath(undefined, origin)).toBeUndefined();
    expect(chatPath(`/chat/${id}/../x`, origin)).toBeUndefined();
  });

  test('a long title or text is cut and spaces are made one', () => {
    const content = read({ title: `a${' '.repeat(5)}b`, body: 'x'.repeat(1000) });
    expect(content?.title).toBe('a b');
    expect(content?.body).toHaveLength(300);
  });
});

test.describe('the state of the connection', () => {
  test('the state of the connection to the push service is passed on', async () => {
    const fake = await startFakeAutopush();
    const states: string[] = [];
    const push = createWebPush({
      url: fake.url,
      load: () => undefined,
      save: () => {},
      onMessage: () => {},
      onState: (state) => states.push(state),
    });
    push.start();
    await until(() => states.includes('connected'));
    expect(states[0]).toBe('connecting');
    push.stop();
    await fake.close();
  });
});

test.describe('what a message of Perplexity says', () => {
  const origin = 'https://www.perplexity.ai';
  const shape = chatShapeOf('perplexity');
  const read = (value: unknown) => readContent(Buffer.from(JSON.stringify(value)), origin, shape);

  test('its thread pages are taken for a conversation, and only those', () => {
    expect(chatPath('/search/is-the-line-open-AbC123', origin, shape)).toBe(
      '/search/is-the-line-open-AbC123'
    );
    expect(chatPath(`${origin}/page/my-page-x1`, origin, shape)).toBe('/page/my-page-x1');
    expect(chatPath('/chat/3f2a1c9e-1111-4222-8333-444455556666', origin, shape)).toBeUndefined();
    expect(chatPath('https://evil.example/search/abc', origin, shape)).toBeUndefined();
    expect(chatPath('/search/a/b', origin, shape)).toBeUndefined();
    // The page of a computer task, as a message names it (`/computer/<kind>/<uuid>`).
    const task = '3f2a1c9e-1111-4222-8333-444455556666';
    expect(chatPath(`${origin}/computer/tasks/${task}`, origin, shape)).toBe(
      `/computer/tasks/${task}`
    );
    expect(chatPath('/computer/tasks/x', origin, shape)).toBeUndefined();
    expect(chatPath(`/computer/Tasks/${task}`, origin, shape)).toBeUndefined();
    expect(chatPath(`/computer/tasks/${task}/more`, origin, shape)).toBeUndefined();
    expect(chatPath('/settings', origin, shape)).toBeUndefined();
    // Another service's shape is its own: a Claude path is not one of Perplexity.
    expect(chatShapeOf('unknown').path.test('/chat/3f2a1c9e-1111')).toBe(true);
  });

  test('a title, a text and a thread are found in the usual places, under other names too', () => {
    expect(
      read({ title: 'Done', body: 'Your answer is ready', url: '/search/the-answer-Q1w2e3' })
    ).toMatchObject({
      title: 'Done',
      body: 'Your answer is ready',
      chat: '/search/the-answer-Q1w2e3',
    });
    expect(
      read({ heading: 'H', message: 'M', deep_link: `${origin}/search/x-yz789` })
    ).toMatchObject({ title: 'H', body: 'M', chat: '/search/x-yz789' });
    expect(read({ data: { text: 'T', path: '/search/abc-123' } })).toMatchObject({
      body: 'T',
      chat: '/search/abc-123',
    });
    // The usual names come first.
    expect(read({ title: 'A', heading: 'B', body: 'C', message: 'D' })).toMatchObject({
      title: 'A',
      body: 'C',
    });
  });

  test('the kinds of the fields of the message itself are kept, never a value', () => {
    const content = read({
      title: 'secret words',
      url: '/search/abc-123',
      count: 2,
      thread_id: '3f2a1c9e-1111-4222-8333-444455556666',
    });
    expect(content?.top).toBe('title=str url=path count=num thread_id=uuid');
    expect(content?.top).not.toContain('secret');
    // A conversation is not found by the id alone, as Perplexity's id is not known to be a page.
    expect(content?.chat).toBe('/search/abc-123');
    expect(read({ thread_id: '3f2a1c9e-1111-4222-8333-444455556666' })?.chat).toBeUndefined();
  });
});

test.describe('what a message of ChatGPT says', () => {
  const origin = 'https://chatgpt.com';
  const shape = chatShapeOf('chatgpt');
  const id = '3f2a1c9e-1111-4222-8333-444455556666';

  test('its conversations are taken for a conversation, and only those', () => {
    expect(chatPath(`/c/${id}`, origin, shape)).toBe(`/c/${id}`);
    expect(chatPath(`${origin}/g/g-abc123-my-gpt/c/${id}`, origin, shape)).toBe(
      `/g/g-abc123-my-gpt/c/${id}`
    );
    expect(chatPath(`/chat/${id}`, origin, shape)).toBeUndefined();
    expect(chatPath('/c/x', origin, shape)).toBeUndefined();
    expect(chatPath(`https://evil.example/c/${id}`, origin, shape)).toBeUndefined();
  });

  test('a conversation named by its id alone is found', () => {
    const content = readContent(
      Buffer.from(JSON.stringify({ title: 'Done', body: 'Ready', conversation_id: id })),
      origin,
      shape
    );
    expect(content?.chat).toBe(`/c/${id}`);
  });
});

test.describe('how an address is told in the journal', () => {
  const origin = 'https://www.perplexity.ai';

  test('it tells where it points and its shape, never its words', () => {
    expect(
      linkShape(
        'https://www.perplexity.ai/search/trafic-ferroviaire-AbC123?utm_source=push&x=1',
        origin
      )
    ).toBe('same /search/:25 ?utm_source&x');
    expect(linkShape('/page/some-secret-title', origin)).toBe('same /page/:17');
    expect(linkShape('https://perplexity.ai/search/abc', origin)).toBe('www /search/:3');
    expect(linkShape('https://example.com/a/b#x', origin)).toBe('example.com /a/:1 #');
    expect(linkShape(12, origin)).toBe('?');
    expect(linkShape('/search/trafic-ferroviaire-AbC123', origin)).not.toContain('trafic');
  });

  test('the site with or without www. is its own, and a message keeps the shape of its links', () => {
    const shape = chatShapeOf('perplexity');
    expect(chatPath('https://perplexity.ai/search/abc-123', origin, shape)).toBe('/search/abc-123');
    expect(chatPath('https://evil.example/search/abc-123', origin, shape)).toBeUndefined();
    const content = readContent(
      Buffer.from(
        JSON.stringify({ title: 't', url: 'https://www.perplexity.ai/x/secret-word?a=1' })
      ),
      origin,
      shape
    );
    expect(content?.links).toBe('url=same /x/:11 ?a');
    expect(content?.chat).toBeUndefined();
  });
});
