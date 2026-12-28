import fs from 'node:fs';
import path from 'node:path';
import { encryptMessage } from '../src/main/web-push-crypto';
import { startFakeAutopush } from './fake-autopush';
import { evalIn, expect, test, waitForServices } from './fixtures';

function journaled(userDataDir: string, event: string) {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8'));
    return (
      saved.entries as { event: string; account?: string; detail?: Record<string, unknown> }[]
    )
      .filter((entry) => entry.event === event)
      .map((entry) => ({ account: entry.account, detail: entry.detail }));
  } catch {
    return [];
  }
}

const SAVED = { timeout: 20_000 };
const SERVER_KEY = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 6)]).toString('base64url');

test.describe('push subscriptions made by the app', () => {
  test('a page is given a subscription on the push service, and what arrives there is read', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const fake = await startFakeAutopush();
    try {
      const { app } = await launch({ env: { CENACLE_AUTOPUSH_URL: fake.url } });
      const origin = new URL(service.url).origin;
      const [first] = await waitForServices(app, origin, 1);
      await app.evaluate(({ Menu }) => {
        Menu.getApplicationMenu()?.getMenuItemById('push-native')?.click();
      });
      await evalIn(app, first as number, `setTimeout(() => location.reload(), 0), true`);
      await expect
        .poll(() => journaled(userDataDir, 'first-run-emulation'), SAVED)
        .not.toHaveLength(0);
      const [view] = await waitForServices(app, origin, 1);

      const seen = JSON.parse(
        await evalIn<string>(
          app,
          view as number,
          `navigator.serviceWorker.register('/probe-sw.js')
            .then(() => navigator.serviceWorker.ready)
            .then(async (registration) => {
              const made = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: ${JSON.stringify(SERVER_KEY)},
              });
              const json = made.toJSON();
              return JSON.stringify({
                endpoint: made.endpoint,
                p256dh: json.keys.p256dh,
                auth: json.keys.auth,
                same: (await registration.pushManager.getSubscription()) === made,
              });
            })`
        )
      ) as { endpoint: string; p256dh: string; auth: string; same: boolean };
      const register = fake.received.find((m) => m.messageType === 'register');
      expect(register?.key).toBe(SERVER_KEY);
      expect(seen.endpoint).toBe(`https://push.test/wpush/v2/${String(register?.channelID)}`);
      expect(seen.same).toBe(true);
      expect(Buffer.from(seen.p256dh, 'base64url')).toHaveLength(65);

      // A message sent to that address, as the service of the account would send it.
      const secret = 'a title that is never kept';
      const body = encryptMessage(
        Buffer.from(JSON.stringify({ notification: { title: secret, body: 'text' }, data: {} })),
        { publicKey: seen.p256dh, auth: seen.auth }
      );
      fake.send({
        messageType: 'notification',
        channelID: register?.channelID,
        version: '1',
        data: body.toString('base64url'),
        headers: { encoding: 'aes128gcm' },
      });
      await expect.poll(() => journaled(userDataDir, 'push-received'), SAVED).not.toHaveLength(0);
      const [entry] = journaled(userDataDir, 'push-received');
      expect(entry?.account).toMatch(/\(claude\) #/);
      expect(entry?.detail).toMatchObject({
        readable: true,
        title: true,
        body: true,
        chat: false,
        encoding: 'aes128gcm',
        headers: 'encoding',
      });
      expect(String(entry?.detail?.shape)).toBe(
        'notification;notification.title;notification.body;data'
      );
      expect(fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8')).not.toContain(
        secret
      );
      expect(journaled(userDataDir, 'push-subscribed')[0]?.detail).toEqual({ host: 'push.test' });
    } finally {
      await fake.close();
    }
  });

  test('without the test, the page is told that no push service is there', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    const outcome = await evalIn<string>(
      app,
      view as number,
      `navigator.serviceWorker.register('/probe-sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((registration) =>
          registration.pushManager
            .subscribe({ userVisibleOnly: true, applicationServerKey: ${JSON.stringify(SERVER_KEY)} })
            .then(() => 'subscribed', (error) => error.name)
        )`
    );
    expect(outcome).not.toBe('subscribed');
  });
});
