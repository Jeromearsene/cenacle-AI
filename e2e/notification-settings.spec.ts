// Which notifications are shown: for every account, and for each account that wants otherwise.
import type { ElectronApplication, Locator } from '@playwright/test';
import { parseState } from '../src/main/state';
import {
  chooseForAccount,
  chooseForAll,
  defaultNotifications,
  kindsOf,
  notificationAllowed,
} from '../src/shared/notifications';
import {
  addAccount,
  answerDialogs,
  editState,
  evalIn,
  expect,
  openSettings,
  readState,
  savedState,
  shownDialogs,
  test,
  waitForServices,
  wakeAfter,
} from './fixtures';

const HOUR = 3_600_000;

test.describe('the choices', () => {
  test('everything is shown until it is turned off', () => {
    const common = defaultNotifications();
    expect(notificationAllowed(common, undefined, 'quota')).toBe(true);
    const quiet = chooseForAll(common, 'quota', false);
    expect(notificationAllowed(quiet, undefined, 'quota')).toBe(false);
    expect(notificationAllowed(quiet, undefined, 'site')).toBe(true);
  });

  test('an account’s own choice wins over the common one, kind by kind', () => {
    const common = chooseForAll(defaultNotifications(), 'quota', false);
    const own = chooseForAccount(common, undefined, 'quota', true);
    expect(own).toEqual({ kinds: { quota: true } });
    expect(notificationAllowed(common, own, 'quota')).toBe(true);
  });

  test('the switches above everything win over every choice', () => {
    const own = { kinds: { quota: true } };
    const off = chooseForAll(defaultNotifications(), 'all', false);
    expect(notificationAllowed(off, own, 'quota')).toBe(false);
    expect(notificationAllowed(defaultNotifications(), { ...own, muted: true }, 'quota')).toBe(
      false
    );
  });

  test('an account set as the others follows them again', () => {
    const common = defaultNotifications();
    let own = chooseForAccount(common, undefined, 'site', false);
    own = chooseForAccount(common, own, 'all', false);
    expect(own).toEqual({ muted: true, kinds: { site: false } });
    own = chooseForAccount(common, own, 'site', true);
    expect(own).toEqual({ muted: true });
    expect(chooseForAccount(common, own, 'all', true)).toBeUndefined();
  });

  test('only the kinds a service can raise exist for it', () => {
    expect(kindsOf({})).toEqual(['site']);
    expect(kindsOf({ usageBanner: true, autoSend: {} })).toHaveLength(6);
  });

  test('a saved state is read back, and what is unreadable is on', () => {
    const parsed = parseState({
      accounts: [
        {
          id: 'abcd1234',
          name: 'a',
          color: '#d97757',
          provider: 'claude',
          notifications: { muted: 'yes', kinds: { site: false, quota: 1, other: false } },
        },
      ],
      notifications: { enabled: false, kinds: { resume: false, greeting: 'no' } },
    });
    expect(parsed.accounts[0]?.notifications).toEqual({ kinds: { site: false } });
    expect(parsed.notifications.enabled).toBe(false);
    expect(parsed.notifications.kinds).toMatchObject({ resume: false, greeting: true });
    expect(parseState({ accounts: parsed.accounts }).notifications).toEqual(defaultNotifications());
  });
});

test('the page sets the choices for every account, then for one', async ({
  launch,
  userDataDir,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await answerDialogs(app);
  const panel = await openSettings(sidebar, 'notifications');
  const toggle = (id: string) => panel.getByTestId(`notif-${id}`);
  const scope = (name: string) =>
    panel.getByRole('radiogroup', { name: 'Account being set' }).getByRole('radio', { name });

  await toggle('greeting').click();
  await expect(toggle('greeting')).toHaveAttribute('aria-checked', 'false');

  // Each account is told apart by its service; the common choice belongs to none.
  for (const name of ['Claude 1', 'ChatGPT 1']) {
    await expect(scope(name).locator('.provider-logo img')).toHaveAttribute('src', /^data:image\//);
  }
  await expect(scope('All accounts').locator('.provider-logo')).toHaveCount(0);

  await scope('Claude 1').click();
  await expect(toggle('greeting')).toHaveAttribute('aria-checked', 'false');
  await toggle('greeting').click();
  await expect(panel.getByText('This account only')).toBeVisible();
  await panel.getByRole('button', { name: 'Reset: Greeting sent' }).click();
  await expect(panel.getByText('This account only')).toBeHidden();
  await toggle('site').click();

  // Another service has only its own notifications.
  await scope('ChatGPT 1').click();
  await expect(panel.getByRole('switch')).toHaveCount(2);

  await scope('All accounts').click();
  await expect(panel.getByText('Off for Claude 1')).toBeVisible();

  // Turned off above everything: nothing under it can be set.
  await toggle('all').click();
  await expect(toggle('site')).toBeDisabled();
  await toggle('all').click();

  await panel.getByTestId('notifications-test').click();
  await expect.poll(async () => (await shownDialogs(app)).length).toBe(1);

  // The state is written a moment after a change: until then the file may not even be there.
  await expect(() => {
    const saved = readState(userDataDir);
    expect(saved.accounts[0]?.notifications).toEqual({ kinds: { site: false } });
    expect(saved.notifications.kinds.greeting).toBe(false);
  }).toPass();

  // The card of the account says it, and leads back to it.
  await panel.getByRole('tab', { name: 'Accounts' }).click();
  const id = savedState(userDataDir).accounts[0].id;
  await expect(panel.getByTestId(`notif-summary-${id}`)).toHaveText(
    'Its own choice for: Notifications from the services'
  );
  await panel.getByRole('button', { name: 'Notifications of Claude 1: change' }).click();
  await expect(scope('Claude 1')).toHaveAttribute('aria-checked', 'true');
});

test('a muted service page shows nothing, but its account is still marked', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const ids = await waitForServices(app, new URL(service.url).origin, 2);
  const first = ids[0] as number;
  // The second account is the one on screen: the first one is not being looked at.
  const real = () => evalIn<boolean>(app, first, 'new Notification("x") instanceof Notification');
  await expect.poll(real).toBe(true);

  const set = async (shown: boolean) => {
    const panel = await openSettings(sidebar, 'notifications');
    await panel.getByRole('radio', { name: 'Claude 1' }).click();
    const site: Locator = panel.getByTestId('notif-site');
    await site.click();
    await expect(site).toHaveAttribute('aria-checked', String(shown));
    await sidebar.keyboard.press('Escape');
  };
  await set(false);
  await expect.poll(real).toBe(false);
  await expect(
    sidebar.locator('.account').first().getByRole('img', { name: 'New notification' })
  ).toBeVisible();

  // a page that loads again is told again
  await evalIn(app, first, 'location.reload()');
  await expect.poll(real).toBe(false);

  await set(true);
  await expect.poll(real).toBe(true);
});

/** The titles of the system notifications the app raises from now on, and whether silent. */
const recordNotifications = (app: ElectronApplication) =>
  app.evaluate(({ Notification }) => {
    // A test machine may have no notification service: what matters is what the app raises.
    Notification.isSupported = () => true;
    const titles: string[] = [];
    const silent: boolean[] = [];
    Object.assign(globalThis, { raisedTitles: titles, raisedSilent: silent });
    Notification.prototype.show = function (this: Electron.Notification) {
      titles.push(this.title);
      silent.push(this.silent);
    };
  });
const raised = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { raisedTitles: string[] }).raisedTitles);
const raisedSilent = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { raisedSilent: boolean[] }).raisedSilent);

test('an account that turned a kind off gets no notification of it', async ({
  launch,
  service,
  userDataDir,
}) => {
  const first = await launch();
  await addAccount(first.sidebar, 'Claude');
  await first.app.close();
  editState(userDataDir, (saved) => {
    const [muted, other] = saved.accounts;
    muted.autoGreeting = true;
    muted.notifications = { kinds: { greeting: false } };
    other.autoGreeting = true;
    const limit = { limitEndsAt: Date.now() + HOUR };
    saved.usage = { [muted.id]: limit, [other.id]: limit };
  });

  const { app } = await launch();
  await recordNotifications(app);
  await wakeAfter(app, 2);
  await expect.poll(() => service.messages.length, { timeout: 30_000 }).toBe(2);
  await expect
    .poll(async () => (await raised(app)).filter((title) => title.includes('Greeting sent')), {
      timeout: 30_000,
    })
    .toEqual(['Claude 2 · Greeting sent']);
  // On macOS the app plays the sound itself (see notification-sounds.ts).
  expect(new Set(await raisedSilent(app))).toEqual(new Set([process.platform === 'darwin']));
});
