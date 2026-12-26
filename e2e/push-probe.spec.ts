import fs from 'node:fs';
import path from 'node:path';
import {
  type CompletedRequest,
  createProbeLimiter,
  maskPath,
  readProbeReport,
  readPushRequest,
  watchPushRequests,
} from '../src/main/push-probe';
import { evalIn, expect, test, waitForServices } from './fixtures';

const report = (event: string, detail: unknown) => JSON.stringify({ event, detail });

test.describe('what a page reports about notifications', () => {
  test('a known report is read with the keys that event may carry', () => {
    expect(
      readProbeReport(
        report('push-subscribe', {
          ok: false,
          error: 'AbortError: Registration failed - push service not available',
          userVisibleOnly: true,
          keyStart: 'BDOU99-h',
          keyBytes: 65,
        })
      )
    ).toEqual({
      event: 'push-subscribe',
      detail: {
        ok: false,
        error: 'AbortError: Registration failed - push service not available',
        userVisibleOnly: true,
        keyStart: 'BDOU99-h',
        keyBytes: 65,
      },
    });
  });

  test('the shape of what a page sends about notifications is read, never a value', () => {
    expect(
      readProbeReport(
        report('notification-body', {
          what: 'POST request',
          path: '/api/organizations/:id/device_check_token',
          status: 200,
          shape: 'token=str(163);platform=str(3);on=true;list=list(2)',
          body: 'secret',
        })
      )
    ).toEqual({
      event: 'notification-body',
      detail: {
        what: 'POST request',
        path: '/api/organizations/:id/device_check_token',
        status: 200,
        shape: 'token=str(163);platform=str(3);on=true;list=list(2)',
      },
    });
    expect(
      readProbeReport(report('notification-body', { shape: 'a{"x":"y"}' }))?.detail?.shape
    ).toBe('a??x?:?y??');
  });

  test('an event that is not listed is refused', () => {
    expect(readProbeReport(report('send-message', { text: 'hello' }))).toBeUndefined();
    expect(readProbeReport(report('__proto__', {}))).toBeUndefined();
    expect(readProbeReport(report('constructor', {}))).toBeUndefined();
    expect(readProbeReport(report('toString', {}))).toBeUndefined();
  });

  test('a key that the event does not list is dropped, and so is a value of the wrong kind', () => {
    const read = readProbeReport(
      report('sw-register', { ok: true, scope: 'https://claude.ai/secret/path', title: 'Hi' })
    );
    expect(read).toEqual({ event: 'sw-register', detail: { ok: true } });
    expect(
      readProbeReport(report('notification-support', { notification: 'yes', registrations: -1 }))
    ).toEqual({ event: 'notification-support', detail: {} });
    expect(readProbeReport(report('notification-support', { registrations: 1.5 }))?.detail).toEqual(
      {}
    );
    expect(
      readProbeReport(report('notification-support', { registrations: 5000 }))?.detail
    ).toEqual({});
  });

  test('a word that is not one of the few allowed is dropped', () => {
    expect(
      readProbeReport(report('notification-permission', { result: 'my conversation is about X' }))
    ).toEqual({ event: 'notification-permission', detail: {} });
    expect(
      readProbeReport(report('notification-permission', { result: 'granted' }))?.detail
    ).toEqual({ result: 'granted' });
  });

  test('a text is cleaned and cut', () => {
    const read = readProbeReport(
      report('push-subscribe', {
        error: `Err\n  at   https://claude.ai/chat/abc?x=<b>1</b> ${'x'.repeat(300)}`,
        keyStart: 'BDOU99-hZZZZ',
      })
    );
    const error = String(read?.detail.error);
    expect(error.length).toBeLessThanOrEqual(120);
    expect(error).not.toMatch(/[\n<>&#]/);
    expect(error).not.toContain('  ');
    expect(read?.detail.keyStart).toBe('BDOU99-h');
  });

  test('what is not a report is refused', () => {
    for (const raw of [
      undefined,
      null,
      42,
      {},
      '',
      'not json',
      '[]',
      'null',
      '"push-subscribe"',
      JSON.stringify({ detail: {} }),
      JSON.stringify({ event: 7 }),
      report('push-subscribe', {}).padEnd(1501, ' '),
    ]) {
      expect(readProbeReport(raw)).toBeUndefined();
    }
  });

  test('a report without details is still a report', () => {
    expect(readProbeReport(JSON.stringify({ event: 'sw-register' }))).toEqual({
      event: 'sw-register',
      detail: {},
    });
  });

  test('the visibility, the service workers and the permission questions are read too', () => {
    expect(readProbeReport(report('page-visibility', { state: 'hidden', focus: false }))).toEqual({
      event: 'page-visibility',
      detail: { state: 'hidden', focus: false },
    });
    expect(readProbeReport(report('page-visibility', { state: 'my title' }))?.detail).toEqual({});
    expect(
      readProbeReport(
        report('sw-registration', { scope: 'root', script: '/sw.js', state: 'active', extra: 1 })
      )
    ).toEqual({
      event: 'sw-registration',
      detail: { scope: 'root', script: '/sw.js', state: 'active' },
    });
    expect(
      readProbeReport(
        report('permissions-query', { ok: true, name: 'notifications', state: 'granted' })
      )
    ).toEqual({
      event: 'permissions-query',
      detail: { ok: true, name: 'notifications', state: 'granted' },
    });
    expect(
      readProbeReport(report('sw-post-message', { kind: 'PUSH_REGISTRATION_CALL', data: 'x' }))
    ).toEqual({
      event: 'sw-post-message',
      detail: { kind: 'PUSH_REGISTRATION_CALL' },
    });
    expect(readProbeReport(report('sw-reply', { kind: 'my own sentence!' }))?.detail).toEqual({
      kind: 'my own sentence?',
    });
    expect(
      readProbeReport(
        report('sw-console', { level: 'error', text: 'AbortError: push service not available' })
      )
    ).toEqual({
      event: 'sw-console',
      detail: { level: 'error', text: 'AbortError: push service not available' },
    });
    expect(readProbeReport(report('sw-console', { level: 'log', text: 'hello' }))?.detail).toEqual({
      text: 'hello',
    });
    // The page asks about many other things: only these two are of interest.
    expect(readProbeReport(report('permissions-query', { name: 'geolocation' }))?.detail).toEqual(
      {}
    );
  });
});

test.describe('what a page asks of its server about notifications', () => {
  const origin = 'https://claude.ai';
  const done = (
    url: string,
    method = 'GET',
    more: Partial<CompletedRequest> = {}
  ): CompletedRequest => ({
    url,
    method,
    statusCode: 200,
    resourceType: 'xhr',
    webContentsId: 3,
    ...more,
  });
  const ORG = '3f2a1c9e-1111-4222-8333-444455556666';

  test('an address keeps its words and loses what could name something', () => {
    expect(maskPath(`/api/organizations/${ORG}/notification_preferences`)).toBe(
      '/api/organizations/:id/notification_preferences'
    );
    expect(maskPath('/api/users/jerome@example.com/push')).toBe('/api/users/:id/push');
    expect(maskPath('/api/v1/push/12345')).toBe('/api/v1/push/:id');
    expect(maskPath('/api/push/AbC123dEf456')).toBe('/api/push/:id');
    expect(maskPath('/')).toBe('/');
    expect(maskPath('/a/b/c/d/e/f/g/h/i/j')).toBe('/a/b/c/d/e/f/g/h');
  });

  test('a change of the notification settings is kept, without its query', () => {
    const read = readPushRequest(
      done(`${origin}/api/organizations/${ORG}/notification_preferences?token=secret`, 'PUT'),
      origin
    );
    expect(read).toEqual({
      method: 'PUT',
      path: '/api/organizations/:id/notification_preferences',
      status: 200,
      from: 'page',
    });
    expect(JSON.stringify(read)).not.toContain('secret');
    expect(JSON.stringify(read)).not.toContain(ORG);
  });

  test('a request of push is kept whatever its method, a read of the settings is not', () => {
    expect(readPushRequest(done(`${origin}/api/push/vapid`), origin)?.path).toBe('/api/push/vapid');
    expect(
      readPushRequest(done(`${origin}/api/web_push/subscriptions`, 'DELETE'), origin)?.method
    ).toBe('DELETE');
    expect(readPushRequest(done(`${origin}/api/account/settings`), origin)).toBeUndefined();
    expect(readPushRequest(done(`${origin}/api/account/settings`, 'PATCH'), origin)?.path).toBe(
      '/api/account/settings'
    );
    // A message sent to the service, a page of the app: not about notifications.
    expect(
      readPushRequest(
        done(`${origin}/api/organizations/${ORG}/chat_conversations/${ORG}/completion`, 'POST'),
        origin
      )
    ).toBeUndefined();
    expect(readPushRequest(done(`${origin}/chat/${ORG}`), origin)).toBeUndefined();
  });

  test('another site, a script, a preflight and what is not an address are left out', () => {
    expect(readPushRequest(done('https://example.com/api/push/vapid'), origin)).toBeUndefined();
    expect(
      readPushRequest(
        done(`${origin}/static/push-chunk.js`, 'GET', { resourceType: 'script' }),
        origin
      )
    ).toBeUndefined();
    expect(readPushRequest(done(`${origin}/api/push`, 'OPTIONS'), origin)).toBeUndefined();
    expect(readPushRequest(done('not an address'), origin)).toBeUndefined();
  });

  test('every request to the servers of the push service is kept, with its host and no query', () => {
    const read = readPushRequest(
      done(
        'https://fcmregistrations.googleapis.com/v1/projects/some-project-123/registrations?key=SECRETKEY',
        'POST',
        { webContentsId: undefined }
      ),
      origin
    );
    expect(read).toEqual({
      method: 'POST',
      path: '/v1/projects/:id/registrations',
      status: 200,
      from: 'other',
      host: 'fcmregistrations.googleapis.com',
    });
    expect(JSON.stringify(read)).not.toContain('SECRETKEY');
    expect(
      readPushRequest(
        done('https://firebaseinstallations.googleapis.com/v1/projects/p/installations'),
        origin
      )?.host
    ).toBe('firebaseinstallations.googleapis.com');
    // Only over https, and only these hosts.
    expect(readPushRequest(done('http://fcm.googleapis.com/fcm/send/abc'), origin)).toBeUndefined();
    expect(readPushRequest(done('https://www.googleapis.com/push'), origin)).toBeUndefined();
  });

  test('a request that no page sent (a service worker) is told apart', () => {
    const { webContentsId: _page, ...worker } = done(`${origin}/api/push/vapid`);
    expect(readPushRequest(worker, origin)?.from).toBe('other');
  });

  test('the observer listens to the service and its push servers, and tells a request once in a while', () => {
    const calls: { urls: string[] }[] = [];
    let listener: ((details: CompletedRequest) => void) | undefined;
    const ses = {
      webRequest: {
        onCompleted: (filter: { urls: string[] }, fn: (details: CompletedRequest) => void) => {
          calls.push(filter);
          listener = fn;
        },
      },
    };
    const told: unknown[] = [];
    watchPushRequests(ses as never, origin, (detail) => told.push(detail));
    expect(calls).toEqual([
      {
        urls: [
          `${origin}/*`,
          'https://fcmregistrations.googleapis.com/*',
          'https://firebaseinstallations.googleapis.com/*',
          'https://fcm.googleapis.com/*',
        ],
      },
    ]);
    const push = done(`${origin}/api/push/vapid`);
    listener?.(push);
    listener?.(push);
    listener?.(done(`${origin}/api/push/subscriptions`, 'POST'));
    listener?.(done(`${origin}/api/bootstrap`));
    expect(told).toHaveLength(2);
  });
});

test.describe('how often a page may report', () => {
  test('each account gets a few entries a minute, then has to wait', () => {
    const clock = { now: 1_000_000 };
    const limiter = createProbeLimiter({ now: () => clock.now, perMinute: 3 });
    expect([1, 2, 3, 4].map(() => limiter.allow('a'))).toEqual([true, true, true, false]);
    // Another account is not held back by the first one.
    expect(limiter.allow('b')).toBe(true);
    // A refused entry is not counted: the window opens again 60 s after the accepted ones.
    clock.now += 59_000;
    expect(limiter.allow('a')).toBe(false);
    clock.now += 1_001;
    expect(limiter.allow('a')).toBe(true);
  });
});

/** What the app has written in its diagnostics journal so far, for one event. */
function journaled(userDataDir: string, event: string) {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8'));
    return (
      saved.entries as { event: string; account?: string; detail?: Record<string, unknown> }[]
    )
      .filter((entry) => entry.event === event)
      .map((entry) => ({ account: entry.account, detail: entry.detail }));
  } catch {
    // Not written yet (it is saved a moment after the first entry).
    return [];
  }
}

// The journal is saved about 2 s after a change.
const SAVED = { timeout: 20_000 };

test.describe('notifications and push in the diagnostics journal', () => {
  test('a notification raised by the page is journaled, without its title', async ({
    launch,
    userDataDir,
  }) => {
    await launch();
    // The fake service raises one as soon as it loads.
    await expect
      .poll(() => journaled(userDataDir, 'notification-shown'), SAVED)
      .not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'notification-shown');
    expect(entry?.account).toMatch(/\(claude\) #/);
    expect(typeof entry?.detail?.watched).toBe('boolean');
    expect(JSON.stringify(entry)).not.toContain('early');
  });

  test('a failed push subscription is journaled, and the page still gets its error', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    // A call that fails by itself (wrong receiver): the page must get the same error as without
    // the probe, whatever the way the browser refuses it.
    const refused = await evalIn<string>(
      app,
      view as number,
      `(async () => {
        try {
          await PushManager.prototype.subscribe.call({}, { userVisibleOnly: true, applicationServerKey: 'BDOU99-hZZZZ' });
          return 'accepted';
        } catch (error) {
          return error instanceof TypeError ? 'TypeError' : String(error && error.name);
        }
      })()`
    );
    expect(refused).toBe('TypeError');

    await expect.poll(() => journaled(userDataDir, 'push-subscribe'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'push-subscribe');
    expect(entry?.detail).toMatchObject({
      ok: false,
      userVisibleOnly: true,
      keyStart: 'BDOU99-h',
    });
    expect(String(entry?.detail?.error)).toContain('TypeError');
  });

  test('a service worker that cannot be registered is journaled with its scope kind only', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    const failed = await evalIn<boolean>(
      app,
      view as number,
      `navigator.serviceWorker.register('/missing-sw.js').then(() => false, () => true)`
    );
    expect(failed).toBe(true);

    await expect.poll(() => journaled(userDataDir, 'sw-register'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'sw-register');
    expect(entry?.detail).toMatchObject({ ok: false, scope: 'root' });
    expect(JSON.stringify(entry)).not.toContain('missing-sw');
  });

  test('what the page could use is journaled once it has loaded', async ({
    launch,
    userDataDir,
  }) => {
    await launch();
    await expect
      .poll(() => journaled(userDataDir, 'notification-support'), SAVED)
      .not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'notification-support');
    expect(entry?.detail).toMatchObject({ notification: true });
    expect(['granted', 'denied', 'default']).toContain(entry?.detail?.permission);
  });

  test('a report that is not one of the known ones does not reach the journal', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      view as number,
      `window.dispatchEvent(new CustomEvent('cenacle:push-probe', { detail: JSON.stringify({ event: 'send-message', detail: { text: 'secret-text' } }) }))`
    );
    // A known one afterwards shows that the journal was written, and that the other is not in it.
    await evalIn(
      app,
      view as number,
      `window.dispatchEvent(new CustomEvent('cenacle:push-probe', { detail: JSON.stringify({ event: 'push-permission-state', detail: { ok: true, state: 'granted' } }) }))`
    );
    await expect
      .poll(() => journaled(userDataDir, 'push-permission-state'), SAVED)
      .not.toHaveLength(0);
    const raw = fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8');
    expect(raw).not.toContain('secret-text');
    expect(raw).not.toContain('send-message');
  });

  test('a change of settings the page sends to its server is journaled without query or body', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    const org = '3f2a1c9e-1111-4222-8333-444455556666';
    const status = await evalIn<number>(
      app,
      view as number,
      `fetch('/api/organizations/${org}/notification_preferences?token=secret-token', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ push: 'secret-body' }),
      }).then((response) => response.status)`
    );
    expect(status).toBe(200);

    await expect
      .poll(() => journaled(userDataDir, 'notification-request'), SAVED)
      .not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'notification-request');
    expect(entry?.account).toMatch(/\(claude\) #/);
    expect(entry?.detail).toEqual({
      method: 'PUT',
      path: '/api/organizations/:id/notification_preferences',
      status: 200,
      from: 'page',
    });
    const raw = fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8');
    for (const secret of ['secret-token', 'secret-body', org]) expect(raw).not.toContain(secret);
  });

  test('whether the page believes it is on screen is journaled at load', async ({
    launch,
    userDataDir,
  }) => {
    await launch();
    await expect.poll(() => journaled(userDataDir, 'page-visibility'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'page-visibility');
    expect(['visible', 'hidden']).toContain(entry?.detail?.state);
    expect(typeof entry?.detail?.focus).toBe('boolean');
  });

  test('a question about the permission to notify is journaled, another one is not', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      view as number,
      `navigator.permissions.query({ name: 'geolocation' }).then(() => true, () => true)`
    );
    const state = await evalIn<string>(
      app,
      view as number,
      `navigator.permissions.query({ name: 'notifications' }).then((status) => status.state)`
    );

    await expect.poll(() => journaled(userDataDir, 'permissions-query'), SAVED).not.toHaveLength(0);
    const entries = journaled(userDataDir, 'permissions-query');
    expect(entries.map((entry) => entry.detail?.name)).toEqual(['notifications']);
    expect(entries[0]?.detail).toMatchObject({ ok: true, state });
  });

  test('a service worker the page has registered is journaled once the page reloads', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      view as number,
      `navigator.serviceWorker.register('/probe-sw.js').then(() => navigator.serviceWorker.ready).then(() => true)`
    );
    await evalIn(app, view as number, `setTimeout(() => location.reload(), 0), true`);

    await expect.poll(() => journaled(userDataDir, 'sw-registration'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'sw-registration');
    expect(entry?.detail).toEqual({ scope: 'root', script: '/probe-sw.js', state: 'active' });
  });

  test('the fields a page sends about its notification settings are journaled, not their values', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    const org = '3f2a1c9e-1111-4222-8333-444455556666';
    await evalIn(
      app,
      view as number,
      `fetch('/api/organizations/${org}/device_check_token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: 'secret-token', platform: 'web', on: true, tags: ['a', 'b'] }),
      }).then((response) => response.status)`
    );

    await expect.poll(() => journaled(userDataDir, 'notification-body'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'notification-body');
    expect(entry?.detail).toEqual({
      what: 'POST request',
      path: '/api/organizations/:id/device_check_token',
      status: 0,
      shape: 'token=str(12);platform=str(3);on=true;tags=list(2);tags.item=str(1)',
    });
    const raw = fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8');
    for (const secret of ['secret-token', org]) expect(raw).not.toContain(secret);
  });

  test('with the test on, a page finds the permission to ask for, then granted', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const origin = new URL(service.url).origin;
    const [first] = await waitForServices(app, origin, 1);
    const before = await evalIn<string>(app, first as number, 'Notification.permission');
    await app.evaluate(({ Menu }) => {
      const item = Menu.getApplicationMenu()?.getMenuItemById('push-first-run');
      item?.click();
    });
    await evalIn(app, first as number, `setTimeout(() => location.reload(), 0), true`);

    await expect
      .poll(() => journaled(userDataDir, 'first-run-emulation'), SAVED)
      .not.toHaveLength(0);
    const [view] = await waitForServices(app, origin, 1);
    expect(
      await evalIn<string>(
        app,
        view as number,
        `navigator.permissions.query({ name: 'notifications' }).then((status) => status.state)`
      )
    ).toBe('prompt');
    expect(await evalIn<string>(app, view as number, 'Notification.permission')).toBe('default');
    expect(await evalIn<string>(app, view as number, 'Notification.requestPermission()')).toBe(
      'granted'
    );
    expect(await evalIn<string>(app, view as number, 'Notification.permission')).toBe('granted');
    expect(
      await evalIn<string>(
        app,
        view as number,
        `navigator.permissions.query({ name: 'notifications' }).then((status) => status.state)`
      )
    ).toBe('granted');
    expect(['granted', 'denied', 'default']).toContain(before);
    // Not on until it is asked for: the entry of the menu is the only way to turn it on.
    expect(journaled(userDataDir, 'push-first-run')[0]?.detail).toEqual({ on: true });
  });

  test('with the second test on, a page that subscribes is given a subscription of the right shape', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const origin = new URL(service.url).origin;
    const [first] = await waitForServices(app, origin, 1);
    await app.evaluate(({ Menu }) => {
      Menu.getApplicationMenu()?.getMenuItemById('push-fake-subscription')?.click();
    });
    await evalIn(app, first as number, `setTimeout(() => location.reload(), 0), true`);
    await expect
      .poll(() => journaled(userDataDir, 'first-run-emulation'), SAVED)
      .not.toHaveLength(0);
    expect(journaled(userDataDir, 'first-run-emulation')[0]?.detail).toEqual({ fake: true });

    const [view] = await waitForServices(app, origin, 1);
    const seen = JSON.parse(
      await evalIn<string>(
        app,
        view as number,
        `navigator.serviceWorker.register('/probe-sw.js')
          .then(() => navigator.serviceWorker.ready)
          .then(async (registration) => {
            const key = 'BDOU99-hZZZZ';
            const made = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
            const again = await registration.pushManager.getSubscription();
            const json = made.toJSON();
            return JSON.stringify({
              same: again === made,
              host: new URL(made.endpoint).hostname,
              p256dh: made.getKey('p256dh').byteLength,
              auth: made.getKey('auth').byteLength,
              keys: Object.keys(json.keys),
              expiration: made.expirationTime,
              unsubscribed: await made.unsubscribe(),
              after: await registration.pushManager.getSubscription(),
            });
          })`
      )
    );
    expect(seen).toEqual({
      same: true,
      host: 'push.cenacle.invalid',
      p256dh: 65,
      auth: 16,
      keys: ['p256dh', 'auth'],
      expiration: null,
      unsubscribed: true,
      after: null,
    });
    await expect.poll(() => journaled(userDataDir, 'push-subscribe'), SAVED).not.toHaveLength(0);
    expect(journaled(userDataDir, 'push-subscribe')[0]?.detail).toMatchObject({ ok: true });
  });

  test('what the page asks of its service worker, and what it answers, is journaled', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      view as number,
      `navigator.serviceWorker.register('/probe-sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((registration) => {
          navigator.serviceWorker.startMessages();
          registration.active.postMessage({ type: 'PUSH_REGISTRATION_CALL', secret: 'secret-data' });
          return true;
        })`
    );

    await expect.poll(() => journaled(userDataDir, 'sw-post-message'), SAVED).not.toHaveLength(0);
    expect(journaled(userDataDir, 'sw-post-message')[0]?.detail).toEqual({
      kind: 'PUSH_REGISTRATION_CALL',
    });
    await expect.poll(() => journaled(userDataDir, 'sw-reply'), SAVED).not.toHaveLength(0);
    expect(journaled(userDataDir, 'sw-reply')[0]?.detail).toEqual({
      kind: 'PUSH_REGISTRATION_RESULT',
    });
    expect(fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8')).not.toContain(
      'secret-data'
    );
  });

  test('what the service worker says about a failed push registration is journaled', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app } = await launch();
    const [view] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      view as number,
      `navigator.serviceWorker.register('/probe-sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((registration) => {
          registration.active.postMessage({ type: 'PUSH_REGISTRATION_CALL' });
          return true;
        })`
    );

    await expect.poll(() => journaled(userDataDir, 'sw-console'), SAVED).not.toHaveLength(0);
    const [entry] = journaled(userDataDir, 'sw-console');
    expect(entry?.detail?.level).toBe('error');
    expect(String(entry?.detail?.text)).toContain('push registration failed');
  });
});
