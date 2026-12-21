import type { ElectronApplication } from '@playwright/test';
import { type AutoMessageDeps, createAutoMessage, type Job } from '../src/main/auto-message';
import type { SendFailure, SendResult } from '../src/main/auto-send';
import { MAX_URL_LENGTH } from '../src/main/last-url';
import { parseState } from '../src/main/state';
import { MAX_SCHEDULED_LENGTH } from '../src/shared/types';
import { addAccount, editState, expect, readState, savedState, test, wakeAfter } from './fixtures';

const ok = (conversationUrl = 'https://service.test/chat/abc'): SendResult => ({
  ok: true,
  conversationUrl,
  replyStartedMs: 1000,
  replyFinished: true,
});
const fail = (reason: SendFailure): SendResult => ({ ok: false, reason });

interface Setup {
  isEnabled?: (id: string) => boolean;
  isWindowOpen?: (id: string) => boolean;
  onSkipped?: (id: string, job: Job) => void;
  chatUrl?: (id: string) => string | undefined;
  /** What the sender does; by default it answers from the list. */
  send?: (id: string, url: string | null) => Promise<SendResult>;
  sleep?: (ms: number) => Promise<void>;
  /** Replaces the greeting as what there is to send. */
  job?: (id: string, atLaunch: boolean) => Job | null;
}

/** An account with a greeting to send, and a sender that answers from a list. */
function setup(answers: SendResult[], overrides: Setup = {}) {
  const log = {
    sends: [] as (string | null)[],
    sent: [] as string[],
    kinds: [] as string[],
    gaveUp: [] as SendFailure[],
    sleeps: [] as number[],
  };
  const isEnabled = overrides.isEnabled ?? (() => true);
  const chatUrl = overrides.chatUrl ?? (() => undefined);
  const deps: AutoMessageDeps = {
    job:
      overrides.job ??
      ((id) =>
        isEnabled(id)
          ? { kind: 'greeting', text: 'Hello', url: chatUrl(id) ?? null, replaceable: true }
          : null),
    isWindowOpen: overrides.isWindowOpen ?? (() => false),
    send: async (id, job, url) => {
      if (overrides.send) return overrides.send(id, url);
      log.sends.push(url);
      log.kinds.push(job.kind);
      return answers.shift() ?? fail('not-sent');
    },
    onSent: (_id, _job, url) => log.sent.push(url),
    onGaveUp: (_id, _job, reason) => log.gaveUp.push(reason),
    onSkipped: overrides.onSkipped,
    retryDelays: [10, 20, 30],
    sleep:
      overrides.sleep ??
      (async (ms) => {
        log.sleeps.push(ms);
      }),
  };
  return { greeting: createAutoMessage(deps), log };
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

const scheduled = (url: string | null = 'https://service.test/chat/mine'): Job => ({
  kind: 'scheduled',
  text: 'Continue',
  url,
  replaceable: false,
});

const resume = (url: string | null = 'https://service.test/chat/cut'): Job => ({
  kind: 'resume',
  text: 'Continue',
  url,
  replaceable: false,
});

test('a resume is sent in the conversation that was cut, and is never moved', async () => {
  const { greeting, log } = setup([ok('https://service.test/chat/cut')], { job: () => resume() });
  await greeting.windowEnded('a');
  expect(log.kinds).toEqual(['resume']);
  expect(log.sends).toEqual(['https://service.test/chat/cut']);
});

test('a resume that finds a window open is told so, and not sent', async () => {
  const skipped: string[] = [];
  const { greeting, log } = setup([ok()], {
    job: () => resume(),
    isWindowOpen: () => true,
    onSkipped: (_id, job) => skipped.push(job.kind),
  });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([]);
  expect(skipped).toEqual(['resume']);
});

test('a scheduled message is sent in its own conversation', async () => {
  const { greeting, log } = setup([ok('https://service.test/chat/mine')], {
    job: () => scheduled(),
  });
  await greeting.windowEnded('a');
  expect(log.kinds).toEqual(['scheduled']);
  expect(log.sends).toEqual(['https://service.test/chat/mine']);
  expect(log.sent).toEqual(['https://service.test/chat/mine']);
});

test('a scheduled message for a new conversation is sent in a new one', async () => {
  const { greeting, log } = setup([ok()], { job: () => scheduled(null) });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([null]);
});

test('a scheduled message is never moved to another conversation', async () => {
  const { greeting, log } = setup(
    [fail('no-composer'), fail('not-sent'), fail('not-sent'), fail('not-sent')],
    { job: () => scheduled() }
  );
  await greeting.windowEnded('a');
  expect(log.sends).toEqual(Array(4).fill('https://service.test/chat/mine'));
  expect(log.gaveUp).toEqual(['not-sent']);
  expect(log.sent).toEqual([]);
});

test('what is sent is asked for again before each attempt', async () => {
  let asked = 0;
  const { greeting, log } = setup([fail('load-failed'), ok()], {
    // The message is removed while the first attempt waits to be retried.
    job: () => (++asked <= 2 ? scheduled() : null),
  });
  await greeting.windowEnded('a');
  expect(log.sends).toHaveLength(1);
  expect(log.gaveUp).toEqual([]);
  expect(log.sent).toEqual([]);
});

test('a scheduled message that takes over from a greeting is sent where it belongs', async () => {
  let asked = 0;
  const { greeting, log } = setup([fail('load-failed'), ok()], {
    job: () =>
      ++asked <= 2
        ? {
            kind: 'greeting',
            text: 'Hello',
            url: 'https://service.test/chat/old',
            replaceable: true,
          }
        : scheduled(),
  });
  await greeting.windowEnded('a');
  expect(log.kinds).toEqual(['greeting', 'scheduled']);
  expect(log.sends).toEqual(['https://service.test/chat/old', 'https://service.test/chat/mine']);
});

test('the job is told when the window ended while the app was closed', async () => {
  const asked: boolean[] = [];
  const { greeting, log } = setup([ok()], {
    // Only a scheduled message is caught up with at launch.
    job: (_id, atLaunch) => {
      asked.push(atLaunch);
      return atLaunch ? scheduled() : null;
    },
  });
  await greeting.windowEnded('a');
  expect(log.sends).toEqual([]);
  await greeting.windowEnded('a', { atLaunch: true });
  expect(log.sends).toHaveLength(1);
  expect(asked).toContain(true);
});

test.describe('what state.json keeps', () => {
  test('a scheduled message is kept for an account that exists, with its text and conversation', () => {
    const parse = (scheduled: unknown) =>
      parseState({
        accounts: [{ id: 'abcd1234', name: 'Claude 1', color: '#d97757', provider: 'claude' }],
        scheduled,
      }).scheduled;
    const chat = 'https://claude.ai/chat/abc';
    expect(parse({ abcd1234: { text: 'Continue', url: chat } })).toEqual({
      abcd1234: { text: 'Continue', url: chat },
    });
    expect(parse({ abcd1234: { text: 'Continue', url: null } })).toEqual({
      abcd1234: { text: 'Continue', url: null },
    });
    expect(parse({ gone: { text: 'Continue', url: null } })).toEqual({});
    expect(parse({ abcd1234: { text: '   ', url: null } })).toEqual({});
    expect(parse({ abcd1234: { text: 'x'.repeat(MAX_SCHEDULED_LENGTH + 1), url: null } })).toEqual(
      {}
    );
    expect(parse({ abcd1234: { text: 'Continue' } })).toEqual({});
    expect(parse({ abcd1234: { text: 'Continue', url: 42 } })).toEqual({});
    expect(parse({ abcd1234: 'Continue' })).toEqual({});
    expect(parse('nope')).toEqual({});
  });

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
  const HOUR = 3600e3;

  /**
   * The window of an account ends as if this many hours had passed: the app's clock is moved
   * ahead for one wake from sleep, which tells what ended meanwhile (the limit the last launch
   * left is put back before the window shows). Waiting for the real end made these tests last 8
   * to 10 s, and fail whenever the launch took longer than the margin given.
   */
  const endsAfter = (hours: number, app: ElectronApplication) => wakeAfter(app, hours);

  /** Resolves once no hidden window is left: every send that was started is over. */
  const sendsOver = (app: ElectronApplication) =>
    expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), {
        timeout: 30_000,
      })
      .toBe(1);

  /** Ticks the account's box and gives it a usage limit that ends `inMs` from now, as a past launch left it. */
  async function leaveLimit(userDataDir: string, inMs: number) {
    const { id } = savedState(userDataDir).accounts[0];
    editState(userDataDir, (saved) => {
      const [account] = saved.accounts;
      account.autoGreeting = true;
      saved.usage = { [account.id]: { limitEndsAt: Date.now() + inMs } };
    });
    return id;
  }

  test('says hello when the window ends, and uses the same conversation after', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const first = await launch();
    await first.app.close();
    const id = await leaveLimit(userDataDir, HOUR);

    const { app } = await launch();
    await endsAfter(2, app);
    await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Hello']);
    // The state is saved a moment after the reply has been seen.
    const read = () => readState(userDataDir);
    await expect.poll(() => read().greetingChats[id], { timeout: 15_000 }).toMatch(/\/chat\/abc$/);
    await app.close();

    const saved = read();
    // The message opened the next window: it is saved as one that ends later.
    expect(saved.usage[id]?.windowStartedAt).toBeGreaterThan(0);
  });

  // "Nothing is sent" is only worth something if a send was possible at that very moment: each of
  // these tests has a second account that does send, and waits until every send is over.
  test('says nothing for a window that ended while the app was closed', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const first = await launch();
    await addAccount(first.sidebar, 'Claude');
    await first.app.close();
    editState(userDataDir, (saved) => {
      const [greeting, scheduled] = saved.accounts;
      greeting.autoGreeting = true;
      const ended = { limitEndsAt: Date.now() - 60_000 };
      saved.usage = { [greeting.id]: ended, [scheduled.id]: ended };
      saved.scheduled = { [scheduled.id]: { text: 'Continue the plan', url: null } };
    });

    const { app } = await launch();
    await expect.poll(() => service.messages, { timeout: 30_000 }).toContain('Continue the plan');
    await sendsOver(app);
    expect(service.messages).toEqual(['Continue the plan']);
  });

  test('says nothing when the box is not ticked', async ({ launch, service, userDataDir }) => {
    const first = await launch();
    await addAccount(first.sidebar, 'Claude');
    await first.app.close();
    editState(userDataDir, (saved) => {
      const [unticked, ticked] = saved.accounts;
      ticked.autoGreeting = true;
      // The unticked one ends first: had it something to send, it would be on its way by the
      // time the other one has said hello.
      saved.usage = {
        [unticked.id]: { limitEndsAt: Date.now() + HOUR },
        [ticked.id]: { limitEndsAt: Date.now() + 2 * HOUR },
      };
    });

    const { app } = await launch();
    await endsAfter(1.5, app);
    await endsAfter(2.5, app);
    await expect.poll(() => service.messages, { timeout: 30_000 }).toContain('Hello');
    await sendsOver(app);
    expect(service.messages).toEqual(['Hello']);
  });

  test.describe('a resume', () => {
    // An account that was interrupted by the limit last time: a resume waits in its conversation.
    async function leaveResume(userDataDir: string, serviceUrl: string, resumeText?: string) {
      const { id } = savedState(userDataDir).accounts[0];
      editState(userDataDir, (saved) => {
        const [account] = saved.accounts;
        account.autoGreeting = true;
        saved.usage = { [account.id]: { limitEndsAt: Date.now() + HOUR } };
        saved.resumes = { [account.id]: { url: new URL('/chat/cut', serviceUrl).toString() } };
        if (resumeText) saved.resumeText = resumeText;
      });
      return id;
    }

    test('goes out in place of the greeting, once, with the text that was chosen', async ({
      launch,
      service,
      userDataDir,
    }) => {
      const first = await launch();
      await first.app.close();
      const id = await leaveResume(userDataDir, service.url, 'Go on');

      const { app } = await launch();
      await endsAfter(2, app);
      await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Go on']);
      await sendsOver(app);
      // It was meant for that window only: nothing is left to send the next time.
      await expect.poll(() => readState(userDataDir).resumes, { timeout: 15_000 }).toEqual({});
      expect(service.messages).toEqual(['Go on']);
      expect(readState(userDataDir).greetingChats[id]).toBeUndefined();
    });

    test('says "Continue" when no text was chosen', async ({ launch, service, userDataDir }) => {
      const first = await launch();
      await first.app.close();
      await leaveResume(userDataDir, service.url);

      const { app } = await launch();
      await endsAfter(2, app);
      await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Continue']);
    });

    test('waits behind a scheduled message, which clears it', async ({
      launch,
      service,
      userDataDir,
    }) => {
      const first = await launch();
      await first.app.close();
      const id = await leaveResume(userDataDir, service.url);
      editState(userDataDir, (saved) => {
        saved.scheduled = { [id]: { text: 'My own message', url: null } };
      });

      const { app } = await launch();
      await endsAfter(2, app);
      await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['My own message']);
      await sendsOver(app);
      expect(service.messages).toEqual(['My own message']);
      await expect.poll(() => readState(userDataDir).resumes, { timeout: 15_000 }).toEqual({});
    });
  });

  test.describe('a scheduled message', () => {
    /** An account with a scheduled message, a greeting ticked, and a window that ends in `inMs`. */
    async function schedule(
      userDataDir: string,
      serviceUrl: string,
      inMs: number,
      url: string | null
    ) {
      const { id } = savedState(userDataDir).accounts[0];
      editState(userDataDir, (saved) => {
        const [account] = saved.accounts;
        account.autoGreeting = true;
        saved.usage = { [account.id]: { limitEndsAt: Date.now() + inMs } };
        saved.scheduled = {
          [account.id]: {
            text: 'Continue the plan',
            url: url && new URL(url, serviceUrl).toString(),
          },
        };
      });
      return id;
    }

    test('is sent in its conversation when the window ends, and goes before the greeting', async ({
      launch,
      service,
      userDataDir,
    }) => {
      const first = await launch();
      await first.app.close();
      const id = await schedule(userDataDir, service.url, HOUR, '/chat/abc');

      const { app } = await launch();
      await endsAfter(2, app);
      await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Continue the plan']);
      await expect
        .poll(() => readState(userDataDir).scheduled[id], { timeout: 15_000 })
        .toBe(undefined);
      // The message opened the next window: there is nothing left for the greeting to start.
      await sendsOver(app);
      expect(service.messages).toEqual(['Continue the plan']);
      await app.close();
    });

    test('is caught up with at launch when the window ended while the app was closed', async ({
      launch,
      service,
      userDataDir,
    }) => {
      const first = await launch();
      await first.app.close();
      const id = await schedule(userDataDir, service.url, -60_000, '/chat/abc');

      const { app } = await launch();
      await expect.poll(() => service.messages, { timeout: 30_000 }).toEqual(['Continue the plan']);
      await expect
        .poll(() => readState(userDataDir).scheduled[id], { timeout: 15_000 })
        .toBe(undefined);
      await app.close();
    });

    test('stays scheduled when it cannot be sent', async ({ launch, service, userDataDir }) => {
      const first = await launch();
      await first.app.close();
      const id = await schedule(userDataDir, service.url, -60_000, null);

      // The session ended: the hidden page is sent to the sign-in page.
      service.mode = 'signed-out';
      const { app } = await launch();
      // The send was attempted, and is over.
      await expect.poll(() => service.signInVisits, { timeout: 30_000 }).toBeGreaterThan(0);
      await sendsOver(app);
      expect(service.messages).toEqual([]);
      await app.close();
      expect(readState(userDataDir).scheduled[id]?.text).toBe('Continue the plan');
    });
  });
});

test.describe('a job skipped because a window is open', () => {
  const scheduled: Job = {
    kind: 'scheduled',
    text: 'Later',
    url: null,
    replaceable: false,
  };

  test('is told when the window is found open at its end', async () => {
    const skipped: string[] = [];
    const { greeting, log } = setup([ok()], {
      job: () => scheduled,
      isWindowOpen: () => true,
      onSkipped: (id, job) => skipped.push(`${id}:${job.kind}`),
    });
    await greeting.windowEnded('a');
    expect(skipped).toEqual(['a:scheduled']);
    expect(log.sends).toEqual([]);
  });

  test('is told once when the user opens a window between two attempts', async () => {
    let open = false;
    const skipped: string[] = [];
    const { greeting } = setup([fail('load-failed'), ok()], {
      job: () => scheduled,
      isWindowOpen: () => open,
      sleep: async () => {
        open = true;
      },
      onSkipped: (id) => skipped.push(id),
    });
    await greeting.windowEnded('a');
    expect(skipped).toEqual(['a']);
  });

  test('is not told when the message was sent, failed for good, or is gone', async () => {
    const skipped: string[] = [];
    const onSkipped = (id: string) => skipped.push(id);
    await setup([ok()], { job: () => scheduled, onSkipped }).greeting.windowEnded('a');
    await setup([], { job: () => scheduled, onSkipped }).greeting.windowEnded('a');
    await setup([ok()], { job: () => null, onSkipped }).greeting.windowEnded('a');
    expect(skipped).toEqual([]);
  });
});
