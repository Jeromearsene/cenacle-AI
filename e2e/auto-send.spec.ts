import {
  type AutoSendShape,
  type Clock,
  composerScript,
  isSignedOutUrl,
  newChatUrl,
  type PageDriver,
  parseComposer,
  parseWatch,
  type SendResult,
  sendMessage,
  watchScript,
  watchStateScript,
} from '../src/main/auto-send';
import { PROVIDERS } from '../src/main/providers';
import { evalIn, expect, test, waitForServices } from './fixtures';

const shape: AutoSendShape = {
  newChatPath: '/new',
  composer: '[data-testid="chat-input"]',
  streamingReply: '[data-testid="assistant-message"][data-is-streaming="true"]',
};

/** A clock that only moves when the code sleeps: a wait of two minutes takes no time. */
function virtualClock(): Clock {
  let at = 0;
  return {
    now: () => at,
    sleep: async (ms) => {
      at += ms;
    },
  };
}

interface FakePageOptions {
  url?: string;
  /** Where the page is once it loaded (a redirect), if not where it was asked for. */
  urlAfterLoad?: string;
  loadFails?: boolean;
  loadNeverEnds?: boolean;
  /** How many looks for the box find nothing before it shows up (Infinity: never). */
  boxAfterLooks?: number;
  /** After this many looks for the box, the page has been sent to another address. */
  redirectAfterLooks?: { looks: number; url: string };
  typingWorks?: boolean;
  reply?: 'ends' | 'never-starts' | 'never-ends';
  scriptsThrow?: boolean;
}

/** A page that behaves the way a service does, driven the way the app drives a window. */
function fakePage(options: FakePageOptions = {}) {
  const {
    url = 'https://service.test/new',
    urlAfterLoad = url,
    boxAfterLooks = 0,
    typingWorks = true,
    reply = 'ends',
  } = options;
  const actions: string[] = [];
  let boxLooks = 0;
  let loaded = false;
  let typed = 0;
  let sent = false;
  let stateLooks = 0;
  const page = {
    actions,
    closed: false,
    boxLooks: () => boxLooks,
    driver: {
      async load() {
        if (options.loadFails) throw new Error('ERR_INTERNET_DISCONNECTED');
        if (options.loadNeverEnds) await new Promise(() => {});
        loaded = true;
      },
      async run(script: string) {
        if (options.scriptsThrow) throw new Error('Script failed to execute');
        if (script.includes('getClientRects')) {
          boxLooks++;
          return { found: boxLooks > boxAfterLooks, length: typed };
        }
        if (script.includes('MutationObserver')) {
          actions.push('watch');
          return true;
        }
        if (script.includes('__cenacleReplyWatch')) {
          if (!sent || reply === 'never-starts') return { seen: false, active: false };
          stateLooks++;
          return { seen: true, active: reply === 'never-ends' || stateLooks < 3 };
        }
        throw new Error(`unexpected script: ${script.slice(0, 40)}`);
      },
      currentUrl() {
        const redirect = options.redirectAfterLooks;
        if (redirect && boxLooks >= redirect.looks) return redirect.url;
        return loaded ? (sent ? 'https://service.test/chat/abc' : urlAfterLoad) : '';
      },
      focus: () => actions.push('focus'),
      insertText(text: string) {
        actions.push(`insert:${text}`);
        if (typingWorks) typed += text.length;
      },
      pressEnter({ shift = false } = {}) {
        actions.push(shift ? 'shift+enter' : 'enter');
        if (!shift) {
          sent = true;
          typed = 0;
        }
      },
      close() {
        page.closed = true;
      },
    } satisfies PageDriver,
  };
  return page;
}

const send = (
  page: ReturnType<typeof fakePage>,
  text = 'Bonjour',
  timeouts: Parameters<typeof sendMessage>[2] = {}
): Promise<SendResult> =>
  sendMessage(
    page.driver,
    { url: 'https://service.test/new', text, shape },
    { clock: virtualClock(), ...timeouts }
  );

test.describe('sending a message from a page', () => {
  test('types the message, presses Enter and waits for the reply', async () => {
    const page = fakePage();
    const result = await send(page);
    expect(result).toEqual({
      ok: true,
      conversationUrl: 'https://service.test/chat/abc',
      replyStartedMs: expect.any(Number),
      replyFinished: true,
    });
    // the reply is watched before the message leaves, so that a quick one is not missed
    expect(page.actions).toEqual(['watch', 'focus', 'insert:Bonjour', 'enter']);
    expect(page.closed).toBe(true);
  });

  test('a message of several lines is typed line by line, never sent early', async () => {
    const page = fakePage();
    await send(page, 'one\ntwo\r\n\nfour');
    expect(page.actions).toEqual([
      'watch',
      'focus',
      'insert:one',
      'shift+enter',
      'insert:two',
      'shift+enter',
      'shift+enter',
      'insert:four',
      'enter',
    ]);
  });

  test('waits for the message box to show up', async () => {
    const page = fakePage({ boxAfterLooks: 5 });
    expect((await send(page)).ok).toBe(true);
    expect(page.boxLooks()).toBeGreaterThan(5);
  });

  test('a page that does not load says so, and is thrown away', async () => {
    const page = fakePage({ loadFails: true });
    expect(await send(page)).toEqual({ ok: false, reason: 'load-failed' });
    expect(page.closed).toBe(true);
    expect(page.actions).toEqual([]);
  });

  test('a page that never finishes loading is given up on', async () => {
    const page = fakePage({ loadNeverEnds: true });
    expect(await send(page, 'Bonjour', { timeouts: { load: 20 } })).toEqual({
      ok: false,
      reason: 'load-failed',
    });
    expect(page.closed).toBe(true);
  });

  test('a page sent to another site or to a sign-in page means the session ended', async () => {
    for (const urlAfterLoad of [
      'https://accounts.google.com/signin',
      'https://service.test/login?next=%2Fnew',
    ]) {
      const page = fakePage({ urlAfterLoad });
      expect(await send(page)).toEqual({ ok: false, reason: 'signed-out' });
      expect(page.boxLooks()).toBe(0); // nothing is typed into a sign-in page
      expect(page.closed).toBe(true);
    }
  });

  test('a redirect that comes after the load is the same', async () => {
    const page = fakePage({
      boxAfterLooks: Number.POSITIVE_INFINITY,
      redirectAfterLooks: { looks: 3, url: 'https://service.test/login' },
    });
    expect(await send(page)).toEqual({ ok: false, reason: 'signed-out' });
  });

  test('no message box at all is a page that changed', async () => {
    const page = fakePage({ boxAfterLooks: Number.POSITIVE_INFINITY });
    expect(await send(page)).toEqual({ ok: false, reason: 'no-composer' });
    expect(page.actions).toEqual([]);
    expect(page.closed).toBe(true);
  });

  test('a page whose scripts fail looks like a page without a box', async () => {
    const page = fakePage({ scriptsThrow: true });
    expect(await send(page)).toEqual({ ok: false, reason: 'no-composer' });
    expect(page.closed).toBe(true);
  });

  test('text that does not get into the box is not sent', async () => {
    const page = fakePage({ typingWorks: false });
    expect(await send(page)).toEqual({ ok: false, reason: 'not-typed' });
    expect(page.actions).not.toContain('enter');
    expect(page.closed).toBe(true);
  });

  test('a message that gets no reply was refused or lost', async () => {
    const page = fakePage({ reply: 'never-starts' });
    expect(await send(page)).toEqual({ ok: false, reason: 'not-sent' });
    expect(page.actions).toContain('enter');
    expect(page.closed).toBe(true);
  });

  test('a reply that is still being written when the wait ends is told so', async () => {
    const page = fakePage({ reply: 'never-ends' });
    const result = await send(page);
    expect(result.ok && result.replyFinished).toBe(false);
    expect(page.closed).toBe(true);
  });
});

test.describe('what the page tells', () => {
  test('where a new conversation starts', () => {
    expect(newChatUrl('https://claude.ai/', shape)).toBe('https://claude.ai/new');
    expect(newChatUrl('http://127.0.0.1:5000/some/page', shape)).toBe('http://127.0.0.1:5000/new');
  });

  test('away from the service: another site, a sign-in page, an address that is not one', () => {
    const origin = 'https://claude.ai';
    expect(isSignedOutUrl('https://claude.ai/new', origin)).toBe(false);
    expect(isSignedOutUrl('https://claude.ai/chat/abc', origin)).toBe(false);
    expect(isSignedOutUrl('https://claude.ai/login', origin)).toBe(true);
    expect(isSignedOutUrl('https://accounts.google.com/o/oauth2/auth', origin)).toBe(true);
    expect(isSignedOutUrl('', origin)).toBe(true);
    expect(isSignedOutUrl('about:blank', origin)).toBe(true);
  });

  test('an answer that is not what the script returns is read as nothing found', () => {
    for (const raw of [null, undefined, 'x', 42, [], {}]) {
      expect(parseComposer(raw)).toEqual({ found: false, length: 0 });
      expect(parseWatch(raw)).toEqual({ seen: false, active: false });
    }
    expect(parseComposer({ found: true, length: 5 })).toEqual({ found: true, length: 5 });
    expect(parseComposer({ found: true, length: Number.NaN })).toEqual({ found: true, length: 0 });
    expect(parseWatch({ seen: true, active: false })).toEqual({ seen: true, active: false });
  });

  test('a selector cannot break out of its script', () => {
    const script = composerScript('a"); window.hacked = 1; ("');
    expect(script).toContain(JSON.stringify('a"); window.hacked = 1; ("'));
  });

  test('Claude is set up to be sent from', () => {
    const claude = PROVIDERS.claude?.autoSend;
    expect(claude?.newChatPath).toBe('/new');
    // the reply mark is the one the preload already relies on
    expect(claude?.streamingReply).toContain('data-is-streaming="true"');
    expect(PROVIDERS.chatgpt?.autoSend).toBeUndefined();
  });
});

// The scripts run in a real page, against markup shaped like the services'.
test.describe('the scripts, in a page', () => {
  test('the box is the last visible match, and it is focused', async ({ launch, service }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    await evalIn(
      app,
      id as number,
      `document.body.innerHTML = ${JSON.stringify(
        `<div data-testid="chat-input" contenteditable="true" id="old" style="display:none">old</div>
         <div data-testid="chat-input" contenteditable="true" id="box">hello</div>`
      )}`
    );
    const box = parseComposer(await evalIn(app, id as number, composerScript(shape.composer)));
    expect(box).toEqual({ found: true, length: 5 });
    expect(await evalIn<string>(app, id as number, 'document.activeElement.id')).toBe('box');

    await evalIn(app, id as number, 'document.body.innerHTML = ""');
    expect(
      parseComposer(await evalIn(app, id as number, composerScript(shape.composer))).found
    ).toBe(false);
  });

  test('the watch sees a new reply, even one that ends before the next look', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    const run = <T>(code: string) => evalIn<T>(app, id as number, code);
    // a reply that was already being written is not the one that answers the message
    await run(
      `document.body.innerHTML = '<div data-testid="assistant-message" data-is-streaming="true" data-turn-key="old"></div>'`
    );
    await run(watchScript(shape.streamingReply));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(parseWatch(await run(watchStateScript()))).toEqual({ seen: false, active: false });

    // a reply that starts and ends between two looks is still seen: it is written for 50 ms, and
    // looked at once, long after it ended
    await run(`(() => {
      const reply = document.createElement('div');
      reply.setAttribute('data-testid', 'assistant-message');
      reply.setAttribute('data-turn-key', 'new');
      reply.setAttribute('data-is-streaming', 'true');
      document.body.appendChild(reply);
      setTimeout(() => reply.setAttribute('data-is-streaming', 'false'), 50);
    })()`);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(parseWatch(await run(watchStateScript()))).toEqual({ seen: true, active: false });
  });
});

test.describe('View → Development → Send test message', () => {
  /** Chooses the entry, answering every dialog with button `answer`; returns what they said. */
  async function choose(
    app: import('@playwright/test').ElectronApplication,
    answer: number
  ): Promise<void> {
    await app.evaluate(({ dialog, Menu }, response) => {
      const shown: string[] = [];
      (globalThis as Record<string, unknown>).__shown = shown;
      dialog.showMessageBox = (async (...args: unknown[]) => {
        shown.push((args[args.length - 1] as { detail?: string }).detail ?? '');
        return { response, checkboxChecked: false };
      }) as typeof dialog.showMessageBox;
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      const dev = view?.submenu?.items.find((item) => item.label === 'Development');
      dev?.submenu?.items.find((item) => item.id === 'send-test-message')?.click();
    }, answer);
  }
  const shown = (app: import('@playwright/test').ElectronApplication) =>
    app.evaluate(() => (globalThis as Record<string, unknown>).__shown as string[]);
  const windowCount = (app: import('@playwright/test').ElectronApplication) =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);

  test('sends the message from a window nobody sees, then throws it away', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    const windowsBefore = await windowCount(app);

    await choose(app, 0);
    await expect.poll(async () => (await shown(app)).length).toBe(2);
    const [confirm, result] = await shown(app);
    expect(confirm).toContain('Bonjour');
    expect(result).toContain('the message was sent');
    expect(result).toContain('/chat/abc');
    // the message really went through the box of a page: typed, then Enter
    expect(service.messages).toEqual(['Bonjour']);
    // the page the user looks at was not touched, and no window is left behind
    expect(await evalIn<string>(app, id as number, 'location.pathname')).toBe('/');
    await expect.poll(() => windowCount(app)).toBe(windowsBefore);
  });

  test('asks first: a refusal sends nothing', async ({ launch, service }) => {
    const { app } = await launch();
    await waitForServices(app, service.url, 1);
    await choose(app, 1);
    await expect.poll(async () => (await shown(app)).length).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await shown(app)).toHaveLength(1);
    expect(service.messages).toEqual([]);
  });

  test('an account that is signed out is told so, and nothing is typed', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    await waitForServices(app, service.url, 1);
    service.mode = 'signed-out';
    await choose(app, 0);
    await expect.poll(async () => (await shown(app)).length).toBe(2);
    expect((await shown(app))[1]).toContain('signed out');
    expect(service.messages).toEqual([]);
  });
});
