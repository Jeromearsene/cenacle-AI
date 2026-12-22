import fs from 'node:fs';
import path from 'node:path';
import { createProbeLimiter, readProbeReport } from '../src/main/push-probe';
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
      report('push-subscribe', {}).padEnd(601, ' '),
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
});
