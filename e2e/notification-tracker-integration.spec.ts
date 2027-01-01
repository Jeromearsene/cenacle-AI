// The native notification raised for a conversation closes by itself once the user is back on
// that very conversation; one about the account itself (no conversation of its own) closes as soon
// as the account is looked at, wherever its page is. See src/main/notification-tracker.ts.
import type { ElectronApplication } from '@playwright/test';
import { encryptMessage } from '../src/main/web-push-crypto';
import { startFakeAutopush } from './fake-autopush';
import { addAccount, evalIn, expect, test, waitForServices } from './fixtures';

const SERVER_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 6)]).toString('base64url');
const SAVED = { timeout: 20_000 };

/** A test machine may have no notification service: what matters is what the app does with the
 *  `Notification` it creates, not whether the system actually displays it. */
const trackNotifications = (app: ElectronApplication) =>
  app.evaluate(({ Notification }) => {
    Notification.isSupported = () => true;
    const open = new Map<Electron.Notification, string>();
    Object.assign(globalThis, { openTitles: () => [...open.values()] });
    Notification.prototype.show = function (this: Electron.Notification) {
      open.set(this, this.title);
    };
    Notification.prototype.close = function (this: Electron.Notification) {
      open.delete(this);
      this.emit('close');
    };
  });
const openTitles = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => (globalThis as unknown as { openTitles(): string[] }).openTitles());

/** Subscribes the account's page to the (fake) push service, as the real one would, and returns
 *  the keys needed to encrypt a message to it. */
async function subscribe(app: ElectronApplication, id: number) {
  const seen = JSON.parse(
    await evalIn<string>(
      app,
      id,
      `navigator.serviceWorker.register('/probe-sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(async (registration) => {
          const made = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: ${JSON.stringify(SERVER_KEY)},
          });
          const json = made.toJSON();
          return JSON.stringify({ p256dh: json.keys.p256dh, auth: json.keys.auth });
        })`
    )
  ) as { p256dh: string; auth: string };
  return seen;
}

function sendPush(
  fake: Awaited<ReturnType<typeof startFakeAutopush>>,
  keys: { p256dh: string; auth: string },
  content: Record<string, unknown>
) {
  const register = fake.received.find((m) => m.messageType === 'register');
  const body = encryptMessage(Buffer.from(JSON.stringify(content)), {
    publicKey: keys.p256dh,
    auth: keys.auth,
  });
  fake.send({
    messageType: 'notification',
    channelID: register?.channelID,
    version: '1',
    data: body.toString('base64url'),
    headers: { encoding: 'aes128gcm' },
  });
}

test('closes once the user is back on that very conversation, not on another one', async ({
  launch,
  service,
}) => {
  const fake = await startFakeAutopush();
  try {
    const { app, sidebar } = await launch({ env: { CENACLE_AUTOPUSH_URL: fake.url } });
    await addAccount(sidebar, 'ChatGPT'); // now active and on screen: Claude is not looked at
    const origin = new URL(service.url).origin;
    const [claudeId] = await waitForServices(app, origin, 2);
    await trackNotifications(app);
    const keys = await subscribe(app, claudeId as number);

    sendPush(fake, keys, {
      notification: { title: 'Reply ready', body: 'text' },
      data: { url: '/chat/deadbeef' },
    });
    await expect.poll(() => openTitles(app), SAVED).toContain('Claude 1 · Reply ready');

    // Back to Claude, but its page is still on another address: the notification stays.
    await sidebar.locator('#accounts .account').first().click();
    await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
    expect(await openTitles(app)).toContain('Claude 1 · Reply ready');

    // The very conversation the notification was about: it closes.
    await evalIn(app, claudeId as number, `history.pushState({}, '', '/chat/deadbeef')`);
    await expect.poll(() => openTitles(app), SAVED).not.toContain('Claude 1 · Reply ready');
  } finally {
    await fake.close();
  }
});

test('one about the account itself closes as soon as the account is looked at', async ({
  launch,
  service,
}) => {
  const fake = await startFakeAutopush();
  try {
    const { app, sidebar } = await launch({ env: { CENACLE_AUTOPUSH_URL: fake.url } });
    await addAccount(sidebar, 'ChatGPT');
    const origin = new URL(service.url).origin;
    const [claudeId] = await waitForServices(app, origin, 2);
    await trackNotifications(app);
    const keys = await subscribe(app, claudeId as number);

    // No conversation of its own this time (no `data.url`): just a title and a body.
    sendPush(fake, keys, { notification: { title: 'Reply ready', body: 'text' } });
    await expect.poll(() => openTitles(app), SAVED).toContain('Claude 1 · Reply ready');

    // Looking at the account closes it, even on its home page.
    await sidebar.locator('#accounts .account').first().click();
    await expect.poll(() => openTitles(app), SAVED).not.toContain('Claude 1 · Reply ready');
  } finally {
    await fake.close();
  }
});
