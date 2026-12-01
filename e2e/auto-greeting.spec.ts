import fs from 'node:fs';
import path from 'node:path';
import { createAutoGreeting, type GreetingDeps } from '../src/main/auto-greeting';
import type { SendFailure, SendResult } from '../src/main/auto-send';
import { MAX_URL_LENGTH } from '../src/main/last-url';
import { parseState } from '../src/main/state';
import { expect, test } from './fixtures';

const ok = (conversationUrl = 'https://service.test/chat/abc'): SendResult => ({
  ok: true,
  conversationUrl,
  replyStartedMs: 1000,
  replyFinished: true,
});
const fail = (reason: SendFailure): SendResult => ({ ok: false, reason });

/** An account that has what it takes, and a sender that answers from a list. */
function setup(answers: SendResult[], overrides: Partial<GreetingDeps> = {}) {
  const log = {
    sends: [] as (string | null)[],
    sent: [] as string[],
    gaveUp: [] as SendFailure[],
    sleeps: [] as number[],
  };
  const deps: GreetingDeps = {
    isEnabled: () => true,
    isWindowOpen: () => false,
    chatUrl: () => undefined,
    send: async (_id, url) => {
      log.sends.push(url);
      return answers.shift() ?? fail('not-sent');
    },
    onSent: (_id, url) => log.sent.push(url),
    onGaveUp: (_id, reason) => log.gaveUp.push(reason),
    retryDelays: [10, 20, 30],
    sleep: async (ms) => {
      log.sleeps.push(ms);
    },
    ...overrides,
  };
  return { greeting: createAutoGreeting(deps), log };
}

test('a window that ended gets its greeting, in a new conversation the first time', async () => {
  const { greeting, log } = setup([ok()]);
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([null]);
  expect(log.sent).toEqual(['https://service.test/chat/abc']);
  expect(log.gaveUp).toEqual([]);
});

test('the conversation of the previous greeting is used again', async () => {
  const { greeting, log } = setup([ok()], { chatUrl: () => 'https://service.test/chat/old' });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual(['https://service.test/chat/old']);
});

test('nothing is sent when the box is not ticked', async () => {
  const { greeting, log } = setup([ok()], { isEnabled: () => false });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([]);
  expect(log.gaveUp).toEqual([]);
});

test('nothing is sent when a window is already open', async () => {
  const { greeting, log } = setup([ok()], { isWindowOpen: () => true });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([]);
});

test('a failed attempt is tried again after a delay, then it works', async () => {
  const { greeting, log } = setup([fail('load-failed'), fail('load-failed'), ok()]);
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(3);
  expect(log.sleeps).toEqual([10, 20]);
  expect(log.sent).toHaveLength(1);
  expect(log.gaveUp).toEqual([]);
});

test('it gives up after the last delay, with the reason of the last attempt', async () => {
  const { greeting, log } = setup([
    fail('load-failed'),
    fail('load-failed'),
    fail('load-failed'),
    fail('no-composer'),
  ]);
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(4);
  expect(log.sleeps).toEqual([10, 20, 30]);
  expect(log.gaveUp).toEqual(['no-composer']);
  expect(log.sent).toEqual([]);
});

test('a signed-out session is not tried again', async () => {
  const { greeting, log } = setup([fail('signed-out'), ok()]);
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(1);
  expect(log.gaveUp).toEqual(['signed-out']);
});

test('a conversation that has no message box any more is replaced at once', async () => {
  const { greeting, log } = setup([fail('no-composer'), ok('https://service.test/chat/new')], {
    chatUrl: () => 'https://service.test/chat/gone',
  });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual(['https://service.test/chat/gone', null]);
  expect(log.sent).toEqual(['https://service.test/chat/new']);
});

test('a conversation that refuses once is kept, twice is replaced', async () => {
  const { greeting, log } = setup([fail('not-sent'), fail('not-sent'), ok()], {
    chatUrl: () => 'https://service.test/chat/full',
  });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([
    'https://service.test/chat/full',
    'https://service.test/chat/full',
    null,
  ]);
});

test('the attempts stop when the box is unticked meanwhile', async () => {
  let enabled = true;
  const { greeting, log } = setup([fail('load-failed'), ok()], {
    isEnabled: () => enabled,
    sleep: async () => {
      enabled = false;
    },
  });
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(1);
  expect(log.gaveUp).toEqual([]);
  expect(log.sent).toEqual([]);
});

test('the attempts stop when the user opens a window first', async () => {
  let open = false;
  const { greeting, log } = setup([fail('load-failed'), ok()], {
    isWindowOpen: () => open,
    sleep: async () => {
      open = true;
    },
  });
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(1);
  expect(log.gaveUp).toEqual([]);
});

test('a window told again while its greeting is being sent is not greeted twice', async () => {
  let release: (r: SendResult) => void = () => {};
  const { greeting, log } = setup([], {
    send: (_id, url) => {
      log.sends.push(url);
      return new Promise<SendResult>((resolve) => {
        release = resolve;
      });
    },
  });
  const first = greeting.windowEnded('a');
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(1);
  release(ok());
  await first;
  expect(log.sent).toHaveLength(1);
});

test('accounts are greeted independently', async () => {
  const { greeting, log } = setup([ok(), ok()]);
  await Promise.all([greeting.windowEnded('a'), greeting.windowEnded('b')]);
  expect(log.sends).toHaveLength(2);
  expect(log.sent).toHaveLength(2);
});

test('a cancelled account hears nothing more', async () => {
  let release: (r: SendResult) => void = () => {};
  const { greeting, log } = setup([], {
    send: (_id, url) => {
      log.sends.push(url);
      return new Promise<SendResult>((resolve) => {
        release = resolve;
      });
    },
  });
  const first = greeting.windowEnded('a');
  greeting.cancel('a');
  release(ok());
  await first;
  expect(log.sent).toEqual([]);
  expect(log.gaveUp).toEqual([]);
});

test('nothing happens once the app is quitting', async () => {
  const { greeting, log } = setup([ok()]);
  greeting.dispose();
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([]);
});

test('a sender that throws counts as a failed attempt', async () => {
  let calls = 0;
  const { greeting, log } = setup([], {
    send: async () => {
      if (++calls === 1) throw new Error('boom');
      return ok();
    },
  });
  await greeting.windowEnded('a');
  expect(calls).toBe(2);
  expect(log.sent).toHaveLength(1);
});

test.describe('what state.json keeps', () => {
  const account = (extra: Record<string, unknown> = {}) => ({
    id: 'abcd1234',
    name: 'Claude 1',
    color: '#d97757',
    provider: 'claude',
    ...extra,
  });

  test('the switch is kept only when it is ticked', () => {
    const parse = (extra: Record<string, unknown>) =>
      parseState({ accounts: [account(extra)] }).accounts[0]?.autoGreeting;
    expect(parse({ autoGreeting: true })).toBe(true);
    expect(parse({ autoGreeting: false })).toBeUndefined();
    expect(parse({ autoGreeting: 'yes' })).toBeUndefined();
    expect(parse({})).toBeUndefined();
  });

  test('a conversation is kept for an account that exists, with the shape of an address', () => {
    const parse = (chats: unknown) =>
      parseState({ accounts: [account()], greetingChats: chats }).greetingChats;
    expect(parse({ abcd1234: 'https://claude.ai/chat/abc' })).toEqual({
      abcd1234: 'https://claude.ai/chat/abc',
    });
    expect(parse({ gone: 'https://claude.ai/chat/abc' })).toEqual({});
    expect(parse({ abcd1234: 42 })).toEqual({});
    expect(parse({ abcd1234: 'x'.repeat(MAX_URL_LENGTH + 1) })).toEqual({});
    expect(parse('nope')).toEqual({});
    expect(parseState({ accounts: [account()] }).greetingChats).toEqual({});
  });
});

test.describe('in the app', () => {
  /** Ticks the account's box and gives it a usage limit that ends `inMs` from now, as a past launch left it. */
  async function leaveLimit(userDataDir: string, inMs: number) {
    const file = path.join(userDataDir, 'state.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    const [account] = saved.accounts;
    account.autoGreeting = true;
    saved.usage = { [account.id]: { limitEndsAt: Date.now() + inMs } };
    fs.writeFileSync(file, JSON.stringify(saved));
    return account.id as string;
  }

  test('says hello when the window ends, and uses the same conversation after', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const first = await launch();
    await first.app.close();
    const id = await leaveLimit(userDataDir, 4000);

    const { app } = await launch();
    await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Hello']);
    // The state is saved a moment after the reply has been seen.
    const read = () =>
      parseState(JSON.parse(fs.readFileSync(path.join(userDataDir, 'state.json'), 'utf8')));
    await expect.poll(() => read().greetingChats[id], { timeout: 15_000 }).toMatch(/\/chat\/abc$/);
    await app.close();

    const saved = read();
    // The message opened the next window: it is saved as one that ends later.
    expect(saved.usage[id]?.windowStartedAt).toBeGreaterThan(0);
  });

  test('says nothing for a window that ended while the app was closed', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const first = await launch();
    await first.app.close();
    await leaveLimit(userDataDir, -60_000);

    const { app } = await launch();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(service.messages).toEqual([]);
    await app.close();
  });

  test('says nothing when the box is not ticked', async ({ launch, service, userDataDir }) => {
    const first = await launch();
    await first.app.close();
    const id = await leaveLimit(userDataDir, 3000);
    const file = path.join(userDataDir, 'state.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete saved.accounts.find((a: { id: string }) => a.id === id).autoGreeting;
    fs.writeFileSync(file, JSON.stringify(saved));

    const { app } = await launch();
    await new Promise((resolve) => setTimeout(resolve, 6000));
    expect(service.messages).toEqual([]);
    await app.close();
  });
});
