import fs from 'node:fs';
import path from 'node:path';
import { encryptMessage } from '../src/main/web-push-crypto';
import { startFakeAutopush } from './fake-autopush';
import { evalIn, expect, openSettings, test, waitForServices } from './fixtures';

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
      const { app, sidebar } = await launch({ env: { CENACLE_AUTOPUSH_URL: fake.url } });
      const origin = new URL(service.url).origin;
      const [view] = await waitForServices(app, origin, 1);

      // The settings tell which accounts the service's own notifications reach.
      const panel = await openSettings(sidebar, 'notifications');
      const status = panel.getByTestId('push-status');
      await expect(status).toHaveAttribute('data-state', 'todo');
      await expect(status).toContainText('Still to do');
      // Without a subscription of the app, the page is told the permission was never asked: that
      // is what makes a Claude page subscribe when notifications are switched on.
      expect(await evalIn<string>(app, view as number, 'Notification.permission')).toBe('default');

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
      await expect(status).toHaveAttribute('data-state', 'done');
      await expect(status).toContainText('Set up for all 1 accounts');
      // The account itself says no message came yet.
      await panel
        .getByRole('radiogroup', { name: 'Account being set' })
        .getByRole('radio')
        .nth(1)
        .click();
      await expect(status).toHaveAttribute('data-state', 'on');
      await expect(status).toContainText('None received yet');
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
      await expect(status).toContainText('Last one received');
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
      expect(String(entry?.detail?.shape)).toBe('notification title body data');
      expect(fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8')).not.toContain(
        secret
      );
      expect(journaled(userDataDir, 'push-subscribed')[0]?.detail).toEqual({ host: 'push.test' });

      // Once the app holds the subscription, a page that loads again sees the permission granted.
      await evalIn(app, view as number, 'setTimeout(() => location.reload(), 0), true');
      await expect
        .poll(async () => {
          const [again] = await waitForServices(app, origin, 1);
          return evalIn<string>(app, again as number, 'Notification.permission').catch(() => '');
        }, SAVED)
        .toBe('granted');
    } finally {
      await fake.close();
    }
  });

  test('a connection to the push service is made at launch when subscriptions were made before', async ({
    launch,
    userDataDir,
  }) => {
    const fake = await startFakeAutopush();
    try {
      fs.writeFileSync(
        path.join(userDataDir, 'web-push.json'),
        JSON.stringify({ uaid: 'u-1', subscriptions: {} })
      );
      await launch({ env: { CENACLE_AUTOPUSH_URL: fake.url } });
      await expect.poll(() => fake.connections, SAVED).toBe(1);
      await expect
        .poll(() => fake.received[0], SAVED)
        .toMatchObject({
          messageType: 'hello',
          uaid: 'u-1',
        });
    } finally {
      await fake.close();
    }
  });
});
