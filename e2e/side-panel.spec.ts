import type { ElectronApplication, Page } from '@playwright/test';
import { parseState } from '../src/main/state';
import { evalIn, expect, savedState, test, waitForServices } from './fixtures';

/** The page of the only account, to click in it like a user (and to run code in it). */
async function servicePage(app: ElectronApplication, origin: string) {
  const [id] = await waitForServices(app, origin, 1);
  let page: Page | undefined;
  await expect
    .poll(() => {
      page = app.windows().find((p) => p.url().startsWith(origin));
      return Boolean(page);
    })
    .toBe(true);
  return { id: id as number, page: page as Page };
}

test('state.json keeps only a panel that was closed', () => {
  const parse = (sidePanelClosed: unknown) =>
    parseState({
      accounts: [{ id: 'abcd1234', name: 'Claude 1', color: '#d97757', sidePanelClosed }],
    }).accounts[0]?.sidePanelClosed;
  expect(parse(true)).toBe(true);
  expect(parse(false)).toBeUndefined();
  expect(parse('yes')).toBeUndefined();
});

test('a side panel closed by the user stays closed after a restart', async ({
  launch,
  service,
  userDataDir,
}) => {
  const origin = new URL(service.url).origin;
  const closed = () => savedState(userDataDir).accounts[0]?.sidePanelClosed;

  const first = await launch();
  const before = await servicePage(first.app, origin);
  await evalIn(first.app, before.id, `location.assign('/chat/panel')`);
  await before.page.locator('#close').click();
  await expect.poll(closed).toBe(true);
  await first.app.close();

  // The service opens it again by itself: closed at once, and still remembered as closed.
  const second = await launch();
  const after = await servicePage(second.app, origin);
  await expect.poll(() => after.page.evaluate('window.opened')).toBe(1);
  await expect(after.page.locator('#close')).toHaveCount(0);
  expect(closed()).toBe(true);
  // So does a reload.
  await after.page.reload();
  await expect.poll(() => after.page.evaluate('window.opened')).toBe(1);
  await expect(after.page.locator('#close')).toHaveCount(0);

  // Opened again by the user, it stays open, this time and the next one.
  await after.page.locator('#open').click();
  await expect(after.page.locator('#close')).toBeVisible();
  await expect.poll(closed).toBeUndefined();
  await second.app.close();

  const third = await launch();
  const last = await servicePage(third.app, origin);
  await expect(last.page.locator('#close')).toBeVisible();
  expect(closed()).toBeUndefined();
});

test('a panel the service closes by itself is not remembered as closed', async ({
  launch,
  service,
  userDataDir,
}) => {
  const origin = new URL(service.url).origin;
  const first = await launch();
  const { id, page } = await servicePage(first.app, origin);
  await evalIn(first.app, id, `location.assign('/chat/panel')`);
  await expect(page.locator('#close')).toBeVisible();
  await evalIn(first.app, id, 'window.showPanel(false)');
  // Longer than the page is given to report a change.
  await page.waitForTimeout(1500);
  await first.app.close();
  expect(savedState(userDataDir).accounts[0]?.sidePanelClosed).toBeUndefined();
});
