import type { Page } from '@playwright/test';
import { addAccount, expect, openSettings, readState, showAutomationTab, test } from './fixtures';

// The first account is a Claude one, the only service the app can write to by itself so far.
const header = (sidebar: Page) => sidebar.locator('.cell-head').first();
const row = (sidebar: Page, n = 0) => sidebar.locator('.account').nth(n);
const savedRelaunch = (userDataDir: string) => {
  try {
    return readState(userDataDir).accounts.map((a) => a.autoGreeting === true);
  } catch {
    return [];
  }
};

test('off by default: a quiet icon in the header, nothing in the sidebar until it is on', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const toggle = header(sidebar).getByTestId('relaunch-toggle');
  await expect(toggle).toHaveAccessibleName('Turn on automatic greeting');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(row(sidebar).getByTestId('relaunch-mark')).toHaveCount(0);
});

test('the header button turns it on and off, and says so in the sidebar', async ({
  launch,
  userDataDir,
}) => {
  const { sidebar } = await launch();
  const toggle = header(sidebar).getByTestId('relaunch-toggle');
  await toggle.click();

  // On: the pressed state (a ring, no word), and the mark that is always there in the sidebar.
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveText('');
  await expect(toggle).toHaveAccessibleName(/Automatic greeting is on/);
  await expect(row(sidebar).getByTestId('relaunch-mark')).toBeVisible();
  await expect.poll(() => savedRelaunch(userDataDir)).toEqual([true]);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(row(sidebar).getByTestId('relaunch-mark')).toHaveCount(0);
  await expect.poll(() => savedRelaunch(userDataDir)).toEqual([false]);
});

test('the sidebar row has the same button on hover, and from the keyboard', async ({
  launch,
  userDataDir,
}) => {
  const { sidebar } = await launch();
  const item = row(sidebar);
  await item.hover();
  const toggle = item.getByRole('button', { name: 'Turn on automatic greeting' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(header(sidebar).getByTestId('relaunch-toggle')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect.poll(() => savedRelaunch(userDataDir)).toEqual([true]);
  // Under the pointer the button (now pressed) stands for the mark: never both icons at once.
  await expect(item.getByRole('button', { name: /Automatic greeting is on/ })).toBeVisible();
  await expect(item.getByTestId('relaunch-mark')).toBeHidden();

  // The mark is back once the pointer and the focus (left on the button by the click) leave;
  // the actions come with the pointer or the focus: Tab reaches the button.
  await sidebar.mouse.move(0, 0);
  await sidebar.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(item.getByTestId('relaunch-mark')).toBeVisible();
  await item.focus();
  await sidebar.keyboard.press('Tab');
  const off = item.getByRole('button', { name: /Automatic greeting is on/ });
  await expect(off).toBeFocused();
  await sidebar.keyboard.press('Enter');
  await expect(item.getByTestId('relaunch-mark')).toHaveCount(0);
  await expect.poll(() => savedRelaunch(userDataDir)).toEqual([false]);
});

test('it is the same switch as in Settings', async ({ launch }) => {
  const { sidebar } = await launch();
  await header(sidebar).getByTestId('relaunch-toggle').click();
  const panel = await openSettings(sidebar, 'automation');
  await showAutomationTab(panel, 'greeting');
  const setting = panel.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch');
  await expect(setting).toHaveAttribute('aria-checked', 'true');
  // From there too, the header and the sidebar follow.
  await setting.click();
  await sidebar.keyboard.press('Escape');
  await expect(header(sidebar).getByTestId('relaunch-toggle')).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await expect(row(sidebar).getByTestId('relaunch-mark')).toHaveCount(0);
});

test('with a scheduled message the greeting stays a ring in the header and leaves the sidebar mark', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const toggle = header(sidebar).getByTestId('relaunch-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(row(sidebar).getByTestId('relaunch-mark')).toBeVisible();

  await header(sidebar).getByRole('button', { name: 'Schedule a message' }).click();
  const dialog = sidebar.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Continue the plan');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(sidebar.getByTestId('scheduled-badge').first()).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // One mark in the sidebar: the scheduled message goes first, the greeting gives way to it.
  await expect(row(sidebar).getByTestId('relaunch-mark')).toHaveCount(0);
});

test('a service that cannot be written to by itself has no button, nowhere', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  // The new account is the one shown: its header and its row, side by side with the Claude ones.
  await expect(row(sidebar, 1)).toHaveAttribute('aria-current', 'true');
  await expect(header(sidebar).getByTestId('relaunch-toggle')).toHaveCount(0);
  await row(sidebar, 1).hover();
  await expect(row(sidebar, 1).getByRole('button', { name: /automatic greeting/i })).toHaveCount(0);
});
