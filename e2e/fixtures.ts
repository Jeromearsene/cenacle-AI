import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { ElectronApplication, Page } from '@playwright/test';
import { test as base, _electron as electron, expect } from '@playwright/test';
import { parseState } from '../src/main/state';
import type { SavedUsage } from '../src/shared/quota';
import type { PublicState } from '../src/shared/types';

const APP_ROOT = path.resolve(__dirname, '..');

/** Fake "service": an empty page, and the list of browser identifiers received. */
export interface FakeService {
  url: string;
  /** User-Agent of each load of the "/" page, in order. */
  pageUserAgents: string[];
  /** The text of each message sent from a conversation page ("/new", "/chat/…"), in order. */
  messages: string[];
  /** "signed-out": "/new" sends the page to "/login", which has no message box. */
  mode: 'ok' | 'signed-out';
  /** How many times the sign-in page was asked for. */
  signInVisits: number;
}

export interface LaunchOptions {
  /** Interface language (tests default to English whatever the machine language is). */
  lang?: string;
  /** Layout changes glide instead of jumping (off in the tests, which look at the end state). */
  animations?: boolean;
  /** More environment variables for the app. */
  env?: Record<string, string>;
}

export interface Launched {
  app: ElectronApplication;
  sidebar: Page;
}

interface Fixtures {
  service: FakeService;
  userDataDir: string;
  /** Launches the app (can be done several times with the same data folder). */
  launch: (options?: LaunchOptions) => Promise<Launched>;
}

/** The "favicon" of the fake service: a 1×1 PNG. */
const FAVICON = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

/**
 * A conversation page: a message box and, once Enter is pressed, the message sent to the route the
 * app recognizes and a reply that is written (marked as streaming) for a moment.
 */
const CHAT_PAGE = `<!doctype html><title>faux chat</title>
<main id="thread"></main>
<div id="box" data-testid="chat-input" contenteditable="true" role="textbox" style="min-height:40px;border:1px solid #888"></div>
<script>
const box = document.getElementById('box');
box.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault();
  const prompt = box.innerText.trim();
  if (!prompt) return;
  box.textContent = '';
  history.pushState({}, '', '/chat/abc');
  fetch('/api/organizations/o/chat_conversations/abc/completion', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  });
  const reply = document.createElement('div');
  reply.setAttribute('data-testid', 'assistant-message');
  reply.setAttribute('data-turn-key', 'turn-' + Date.now());
  reply.setAttribute('data-is-streaming', 'true');
  document.getElementById('thread').appendChild(reply);
  setTimeout(() => reply.setAttribute('data-is-streaming', 'false'), 1500);
});
</script>`;

async function startService(): Promise<{ service: FakeService; close: () => Promise<void> }> {
  const pageUserAgents: string[] = [];
  const service: FakeService = {
    url: '',
    pageUserAgents,
    messages: [],
    mode: 'ok',
    signInVisits: 0,
  };
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.png') {
      res.setHeader('content-type', 'image/png');
      res.end(FAVICON);
      return;
    }
    // The request a service page makes to send a message (see providers.ts): accepted and
    // streamed, or refused (the limit is reached) when the conversation is called "refused". Any
    // other request of a conversation (its title, say) is answered with plain JSON.
    if (req.method === 'POST' && req.url?.startsWith('/api/organizations/')) {
      const route = req.url.split('?')[0] ?? '';
      const message = route.endsWith('/completion') || route.endsWith('/retry_completion');
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        if (message) {
          try {
            const { prompt } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (typeof prompt === 'string') service.messages.push(prompt);
          } catch {
            /* the pages of the other tests send no body */
          }
        }
        res.statusCode = req.url?.includes('/refused/') ? 429 : 200;
        res.setHeader(
          'content-type',
          message ? 'text/event-stream; charset=utf-8' : 'application/json'
        );
        res.end(message ? 'event: message_stop\ndata: {}\n\n' : '{}');
      });
      return;
    }
    // Conversation pages (the page "/" below stays what the other tests expect).
    const pathname = (req.url ?? '').split('?')[0] ?? '';
    if (req.method === 'GET' && pathname === '/new' && service.mode === 'signed-out') {
      res.statusCode = 302;
      res.setHeader('location', '/login');
      res.end();
      return;
    }
    if (req.method === 'GET' && (pathname === '/new' || pathname.startsWith('/chat/'))) {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end(CHAT_PAGE);
      return;
    }
    if (req.method === 'GET' && pathname === '/login') {
      service.signInVisits++;
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<!doctype html><title>sign in</title><h1>sign in</h1>');
      return;
    }
    // Only the pages shown to the user: the app also fetches the start page to find the icon.
    if (req.url === '/' && req.headers['sec-fetch-dest'] !== 'empty') {
      pageUserAgents.push(String(req.headers['user-agent'] ?? ''));
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(
      '<!doctype html><link rel="icon" href="/favicon.png"><title>faux service</title><h1>faux service</h1>' +
        '<input id="field" value="bonjour"> <a id="lien" href="https://example.com/">un lien</a>' +
        // a notification created at load time: the dressing must already be in place
        "<script>window.earlyNotificationTitle = new Notification('early').title</script>"
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  service.url = `http://127.0.0.1:${port}/`;
  return {
    service,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/** Starts the app on `userDataDir`, against the fake service at `serviceUrl`. */
function startApp(
  userDataDir: string,
  serviceUrl: string,
  { lang = 'en', animations = false, env = {} }: LaunchOptions = {}
): Promise<ElectronApplication> {
  // On Linux, Chromium's sandbox is refused as root (container) and on GitHub runners
  // (Ubuntu 24.04 restricts user namespaces).
  const asRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  const noSandbox = process.platform === 'linux' && (asRoot || Boolean(process.env.CI));
  return electron.launch({
    args: [APP_ROOT, `--user-data-dir=${userDataDir}`, ...(noSandbox ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      MULTI_TEST_URL: serviceUrl,
      CENACLE_LANG: lang,
      CENACLE_ANIMATIONS: animations ? '1' : '0',
      // Without the icons shipped with the app, so that the tests see the ones the fake
      // service announces (a test can point to a folder of its own).
      CENACLE_ICONS_DIR: path.join(userDataDir, 'no-icons'),
      ...env,
    },
  });
}

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured object
  service: async ({}, use) => {
    const { service, close } = await startService();
    await use(service);
    await close();
  },

  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured object
  userDataDir: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'multi-e2e-'));
    await use(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  },

  launch: async ({ service, userDataDir }, use, testInfo) => {
    // The sidebar is missing when the app started but its interface never showed up: the app
    // still has to be closed.
    const launched: { app: ElectronApplication; sidebar?: Page }[] = [];
    await use(async ({ lang = 'en', animations = false, env = {} }: LaunchOptions = {}) => {
      const app = await startApp(userDataDir, service.url, { lang, animations, env });
      const running: (typeof launched)[number] = { app };
      launched.push(running);
      const sidebar = await findSidebar(app);
      running.sidebar = sidebar;
      return { app, sidebar };
    });
    // On failure, a screenshot of the interface helps understand what happened.
    if (testInfo.status !== testInfo.expectedStatus) {
      for (const [i, { sidebar }] of launched.entries()) {
        await sidebar
          ?.screenshot({ path: testInfo.outputPath(`interface-${i}.png`) })
          .catch(() => {});
      }
    }
    for (const { app } of launched) await app.close().catch(() => {});
  },
});

export { expect };

interface SharedApp {
  /** The app of this worker, put back as it was at launch (started by the first call). */
  fresh(saved?: unknown): Promise<Launched>;
  service: FakeService;
  userDataDir: string;
}

/**
 * `test` with one app per worker instead of one per test: `launch()` puts the running app back as
 * it was at launch (see `resetForTests` in the main process) instead of starting another one. Only
 * for tests that start the app with the default options and do not close it, restart it or read
 * its data folder; a test that passes options gets an app of its own, as with `test`.
 */
export const sharedTest = test.extend<
  { launch: Fixtures['launch']; service: FakeService },
  { sharedApp: SharedApp }
>({
  sharedApp: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured object
    async ({}, use) => {
      const { service, close } = await startService();
      const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'multi-e2e-'));
      let started: Launched | undefined;
      let app: ElectronApplication | undefined;
      await use({
        service,
        userDataDir,
        async fresh(saved) {
          if (!app) {
            app = await startApp(userDataDir, service.url);
          } else {
            await app.evaluate(
              (_electron, saved) =>
                (
                  globalThis as unknown as { __resetForTests(s?: unknown): Promise<void> }
                ).__resetForTests(saved),
              saved
            );
          }
          started = { app, sidebar: await findSidebar(app) };
          return started;
        },
      });
      await app?.close().catch(() => {});
      fs.rmSync(userDataDir, { recursive: true, force: true });
      await close();
    },
    { scope: 'worker' },
  ],

  // The fake service of the worker, as new for each test.
  service: async ({ sharedApp }, use) => {
    const { service } = sharedApp;
    service.messages.length = 0;
    service.pageUserAgents.length = 0;
    service.mode = 'ok';
    service.signInVisits = 0;
    await use(service);
  },

  launch: async ({ launch, sharedApp }, use, testInfo) => {
    let shared: Launched | undefined;
    await use(async (options) => {
      // Not the default app: this one cannot be shared, it gets its own.
      if (options) return launch(options);
      shared = await sharedApp.fresh();
      return shared;
    });
    if (shared && testInfo.status !== testInfo.expectedStatus) {
      await shared.sidebar
        .screenshot({ path: testInfo.outputPath('interface-0.png') })
        .catch(() => {});
    }
  },
});

/** The interface page (sidebar), to tell apart from the service pages. */
async function findSidebar(app: ElectronApplication): Promise<Page> {
  // (the account switcher's panel is the same page under another address)
  const isSidebar = (p: Page) =>
    !p.isClosed() && p.url().includes('renderer/index.html') && !p.url().endsWith('#switcher');
  await expect
    .poll(() => app.windows().some(isSidebar), { message: 'interface window' })
    .toBe(true);
  const page = app.windows().find(isSidebar) as Page;
  await page.waitForSelector('.account');
  // The interface listens to the menu (View → Development → ...) from effects, which run just
  // after the first paint. A menu entry chosen before that is lost for good, so let them run:
  // the next frame, then the timer that Preact schedules from it.
  await page.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done, 0)))
  );
  return page;
}

/** Web contents of the services (one per account already displayed), in creation order. */
export async function serviceIds(app: ElectronApplication, origin: string): Promise<number[]> {
  const ids = await app.evaluate(
    ({ webContents }, o) =>
      webContents
        .getAllWebContents()
        .filter((wc) => wc.getURL().startsWith(o))
        .map((wc) => wc.id),
    origin
  );
  return ids.sort((a, b) => a - b);
}

/**
 * Waits until at least `count` service pages are loaded, then returns their ids. Prefer it to
 * `serviceIds` alone: on a slow machine (Windows, macOS CI), an account's page does not always
 * have an address yet when it is looked up.
 */
export async function waitForServices(
  app: ElectronApplication,
  origin: string,
  count: number
): Promise<number[]> {
  await expect
    .poll(async () => (await serviceIds(app, origin)).length, {
      message: `at least ${count} service page(s) loaded`,
    })
    .toBeGreaterThanOrEqual(count);
  return serviceIds(app, origin);
}

/** Runs JavaScript in a service page. */
export async function evalIn<T>(app: ElectronApplication, id: number, code: string): Promise<T> {
  return app.evaluate(
    ({ webContents }, { id, code }) => webContents.fromId(id)?.executeJavaScript(code),
    { id, code }
  ) as Promise<T>;
}

/** Adds an account of the given service (by its label) and keeps the proposed name. */
export async function addAccount(sidebar: Page, label: string): Promise<void> {
  await sidebar.getByRole('button', { name: '+ Add account' }).click();
  await sidebar.getByRole('menuitem', { name: label }).click();
  await sidebar.locator('input.rename').press('Enter');
}

export const accountNames = (sidebar: Page): Promise<string[]> =>
  sidebar.locator('#accounts .account .name').allTextContents();

/** Opens the settings panel. Found by its id, not by its name: tests change the language. */
export async function openSettings(sidebar: Page) {
  await sidebar.locator('#settings > button').click();
  return sidebar.locator('[role="dialog"]');
}

/** The state the main process gives to the interface. */
export const publicState = (sidebar: Page): Promise<PublicState> =>
  sidebar.evaluate(() =>
    (window as unknown as { multi: { getState(): Promise<PublicState> } }).multi.getState()
  );

/** The parts of state.json that tests read or change between two launches. */
export interface SavedState {
  accounts: { id: string; autoGreeting?: boolean }[];
  usage?: Record<string, SavedUsage>;
  scheduled?: Record<string, { text: string; url: string | null }>;
  providerIcons?: Record<string, string>;
}

const stateFile = (userDataDir: string): string => path.join(userDataDir, 'state.json');

/** state.json as it is written. */
export const savedState = (userDataDir: string): SavedState =>
  JSON.parse(fs.readFileSync(stateFile(userDataDir), 'utf8'));

/** state.json as the app reads it. */
export const readState = (userDataDir: string) => parseState(savedState(userDataDir));

/** Rewrites state.json, between two launches. */
export function editState(userDataDir: string, edit: (saved: SavedState) => void): void {
  const saved = savedState(userDataDir);
  edit(saved);
  fs.writeFileSync(stateFile(userDataDir), JSON.stringify(saved));
}

/** A view of the window: the service pages are separate views placed by the main process. */
export interface NativeView {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

export const nativeViews = (app: ElectronApplication): Promise<NativeView[]> =>
  app.evaluate(({ BrowserWindow }) =>
    (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).map((v) => ({
      ...(v as unknown as { getBounds(): Electron.Rectangle }).getBounds(),
      visible: (v as unknown as { getVisible(): boolean }).getVisible(),
    }))
  );

export const nativeViewsVisible = async (app: ElectronApplication): Promise<boolean[]> =>
  (await nativeViews(app)).map((v) => v.visible);

export const visibleViewX = async (app: ElectronApplication): Promise<number[]> =>
  (await nativeViews(app)).filter((v) => v.visible).map((v) => v.x);

/** Answers every dialog of the app with the button `response`, and records what each one says. */
export const answerDialogs = (app: ElectronApplication, response = 0) =>
  app.evaluate(({ dialog }, response) => {
    const g = globalThis as Record<string, unknown>;
    const shown = (g.__shown as string[] | undefined) ?? [];
    g.__shown = shown;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      shown.push((args[args.length - 1] as { detail?: string }).detail ?? '');
      return { response, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
  }, response);

/** The details of the dialogs recorded since `answerDialogs`. */
export const shownDialogs = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => ((globalThis as Record<string, unknown>).__shown ?? []) as string[]);

/** Chooses an entry of View → Development, by its id. */
export const chooseDevelopmentEntry = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, id) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
    const development = view?.submenu?.items.find((item) => item.label === 'Development');
    development?.submenu?.items.find((item) => item.id === id)?.click();
  }, id);
