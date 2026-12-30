import type { Page } from '@playwright/test';
import {
  addAccount,
  expect,
  openScheduleDialog,
  openSettings,
  readState,
  showAutomationTab,
  test,
} from './fixtures';

// The first account is a Claude one, the only service the app can write to by itself so far.
const header = (sidebar: Page) => sidebar.locator('.cell-head').first();
const row = (sidebar: Page, n = 0) => sidebar.locator('.account').nth(n);
const inHeader = (sidebar: Page) => header(sidebar).getByTestId('auto-button');
const inRow = (sidebar: Page, n = 0) => row(sidebar, n).getByTestId('auto-button');
const greeting = (sidebar: Page) => sidebar.getByRole('menu').getByTestId('send-order-greeting');
const savedGreeting = (userDataDir: string) => {
  try {
    return readState(userDataDir).accounts.map((a) => a.autoGreeting === true);
  } catch {
    return [];
  }
};
// Lets go of the row: no pointer on it, and no focus left inside.
const leave = async (sidebar: Page) => {
  await sidebar.mouse.move(600, 500);
  await sidebar.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
};

test('nothing planned: a quiet button in the header, none in the sidebar until the row is hovered', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await expect(inHeader(sidebar)).toHaveAttribute('data-kind', 'none');
  await expect(inHeader(sidebar)).toHaveAccessibleName('Automatic messages: nothing planned');
  await leave(sidebar);
  await expect(inRow(sidebar)).toBeHidden();
  await row(sidebar).hover();
  await expect(inRow(sidebar)).toBeVisible();
});

test('the menu turns the greeting on and off, and the button says so in both places', async ({
  launch,
  userDataDir,
}) => {
  const { sidebar } = await launch();
  await inHeader(sidebar).click();
  const menu = sidebar.getByRole('menu');
  await expect(menu).toContainText('Nothing will be sent.');
  await expect(greeting(sidebar)).toHaveAttribute('aria-checked', 'false');
  await greeting(sidebar).click();

  // The menu stays: the three messages are set from it, one after the other.
  await expect(greeting(sidebar)).toHaveAttribute('aria-checked', 'true');
  await expect(greeting(sidebar)).toHaveAttribute('data-chosen', 'true');
  await expect(menu).toContainText('Only the highlighted one is sent.');
  await expect(inHeader(sidebar)).toHaveAttribute('data-kind', 'greeting');
  await expect(inHeader(sidebar)).toContainText('Greeting');
  await expect(inRow(sidebar)).toHaveAttribute('data-kind', 'greeting');
  await expect.poll(() => savedGreeting(userDataDir)).toEqual([true]);

  await greeting(sidebar).click();
  await expect(inHeader(sidebar)).toHaveAttribute('data-kind', 'none');
  await expect.poll(() => savedGreeting(userDataDir)).toEqual([false]);
});

test('the button of the sidebar stays while its menu is open, and is reached from the keyboard', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await row(sidebar).hover();
  await inRow(sidebar).click();
  // The pointer goes to the menu, out of the row: the button the menu hangs from stays.
  await sidebar.getByRole('menu').hover();
  await expect(inRow(sidebar)).toBeVisible();
  await sidebar.keyboard.press('Escape');
  await expect(inRow(sidebar)).toBeFocused();

  await leave(sidebar);
  await row(sidebar).focus();
  // After the other buttons of the row.
  for (let press = 0; press < 3; press++) {
    if (await inRow(sidebar).evaluate((el) => el === document.activeElement)) break;
    await sidebar.keyboard.press('Tab');
  }
  await expect(inRow(sidebar)).toBeFocused();
  await sidebar.keyboard.press('Enter');
  await expect(sidebar.getByRole('menu')).toBeVisible();
});

test('the button never moves, and keeps the spacing of the buttons beside it', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  const box = async (name: 'Rename' | 'Delete' | null) => {
    const target = name ? row(sidebar).getByRole('button', { name, exact: true }) : inRow(sidebar);
    const found = await target.boundingBox();
    if (!found) throw new Error(`${name ?? 'the button'} is not shown`);
    return found;
  };

  // Nothing planned: it comes with the other buttons, as close to them as they are to each other.
  await row(sidebar).hover();
  const [rename, remove, quiet] = [await box('Rename'), await box('Delete'), await box(null)];
  const between = remove.x - (rename.x + rename.width);
  expect(quiet.x - (remove.x + remove.width)).toBeCloseTo(between, 0);

  // Something planned: it is in the same place at rest and under the pointer.
  await inRow(sidebar).click();
  await greeting(sidebar).click();
  await sidebar.keyboard.press('Escape');
  await leave(sidebar);
  const rest = await box(null);
  await row(sidebar).hover();
  expect(await box(null)).toEqual(rest);
  expect(rest.x + rest.width).toBeCloseTo(quiet.x + quiet.width, 0);
});

test('a menu that would leave the window goes above its button', async ({ launch }) => {
  const { app, sidebar } = await launch();
  // The last row of a long list, in a short window: no room left under it.
  for (let n = 0; n < 8; n++) await addAccount(sidebar, 'Claude');
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.setContentSize(900, 560)
  );
  await expect.poll(() => sidebar.evaluate(() => innerHeight)).toBeLessThan(600);
  await row(sidebar, 8).hover();
  await inRow(sidebar, 8).click();
  const menu = sidebar.getByRole('menu');
  await expect
    .poll(async () => {
      const [box, button] = [await menu.boundingBox(), await inRow(sidebar, 8).boundingBox()];
      return box !== null && button !== null && box.y >= 0 && box.y + box.height <= button.y;
    })
    .toBe(true);
});

test('it is the same switch as in Settings', async ({ launch }) => {
  const { sidebar } = await launch();
  await inHeader(sidebar).click();
  await greeting(sidebar).click();
  await sidebar.keyboard.press('Escape');
  const panel = await openSettings(sidebar, 'automation');
  await showAutomationTab(panel, 'greeting');
  const setting = panel.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch');
  await expect(setting).toHaveAttribute('aria-checked', 'true');
  // From there too, the header and the sidebar follow.
  await setting.click();
  await sidebar.keyboard.press('Escape');
  await expect(inHeader(sidebar)).toHaveAttribute('data-kind', 'none');
});

test('with a scheduled message the button shows it, and the greeting waits behind', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await inHeader(sidebar).click();
  await greeting(sidebar).click();
  await sidebar.keyboard.press('Escape');

  const dialog = await openScheduleDialog(sidebar, header(sidebar));
  await dialog.getByRole('textbox').fill('Continue the plan');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(inHeader(sidebar)).toHaveAttribute('data-kind', 'scheduled');
  await expect(inRow(sidebar)).toHaveAttribute('data-kind', 'scheduled');
  await inHeader(sidebar).click();
  await expect(greeting(sidebar)).toHaveAttribute('aria-checked', 'true');
  await expect(greeting(sidebar)).toHaveAttribute('data-chosen', 'false');
  await expect(greeting(sidebar)).toContainText('Waits');
});

test('a service that cannot be written to by itself has no button, nowhere', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  // The new account is the one shown: its header and its row, side by side with the Claude ones.
  await expect(row(sidebar, 1)).toHaveAttribute('aria-current', 'true');
  await expect(header(sidebar).getByTestId('auto-button')).toHaveCount(0);
  await row(sidebar, 1).hover();
  await expect(inRow(sidebar, 1)).toHaveCount(0);
});
