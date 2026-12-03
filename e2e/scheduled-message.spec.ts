import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { parseState } from '../src/main/state';
import { addAccount, evalIn, expect, test, waitForServices } from './fixtures';

const header = (sidebar: Page) => sidebar.locator('.cell-head').first();
const openDialog = async (sidebar: Page) => {
  await header(sidebar)
    .getByRole('button', { name: /Schedule a message|Scheduled message/ })
    .click();
  return sidebar.getByRole('dialog');
};
const readState = (userDataDir: string) =>
  parseState(JSON.parse(fs.readFileSync(path.join(userDataDir, 'state.json'), 'utf8')));

test('a message is scheduled from the cell header, and shown in the header and the sidebar', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await expect(sidebar.getByTestId('scheduled-badge')).toHaveCount(0);

  const dialog = await openDialog(sidebar);
  await expect(dialog.getByRole('heading')).toContainText('Schedule a message');
  const save = dialog.getByRole('button', { name: 'Schedule', exact: true });
  // Nothing to schedule yet.
  await expect(save).toBeDisabled();
  await expect(dialog.getByRole('textbox')).toBeFocused();
  await dialog.getByRole('textbox').fill('Continue the plan');
  await save.click();
  await expect(dialog).toBeHidden();

  // One mark in the header (with its text) and one in the sidebar row.
  await expect(header(sidebar).getByTestId('scheduled-badge')).toContainText('Scheduled');
  await expect(sidebar.locator('.account').first().getByTestId('scheduled-badge')).toBeVisible();
});

test('the message is kept, shown again, changed and removed', async ({ launch, userDataDir }) => {
  const first = await launch();
  let dialog = await openDialog(first.sidebar);
  await dialog.getByRole('textbox').fill('  Continue the plan  ');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog).toBeHidden();
  await first.app.close();

  // Kept as it was written (without the spaces around), for a new conversation: the page shows none.
  const saved = readState(userDataDir);
  const [id] = saved.accounts.map((a) => a.id);
  expect(saved.scheduled[id as string]).toEqual({ text: 'Continue the plan', url: null });

  const second = await launch();
  dialog = await openDialog(second.sidebar);
  await expect(dialog.getByRole('textbox')).toHaveValue('Continue the plan');
  await expect(dialog).toContainText('new conversation');
  await dialog.getByRole('textbox').fill('Another one');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog).toBeHidden();
  dialog = await openDialog(second.sidebar);
  await expect(dialog.getByRole('textbox')).toHaveValue('Another one');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog).toBeHidden();
  await expect(second.sidebar.getByTestId('scheduled-badge')).toHaveCount(0);
});

test('Escape and Cancel leave what was scheduled as it was', async ({ launch }) => {
  const { sidebar } = await launch();
  let dialog = await openDialog(sidebar);
  await dialog.getByRole('textbox').fill('Kept');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();

  dialog = await openDialog(sidebar);
  await dialog.getByRole('textbox').fill('Not kept');
  await sidebar.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  dialog = await openDialog(sidebar);
  await expect(dialog.getByRole('textbox')).toHaveValue('Kept');
  await dialog.getByRole('textbox').fill('Not kept either');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  dialog = await openDialog(sidebar);
  await expect(dialog.getByRole('textbox')).toHaveValue('Kept');
});

test('Tab stays inside the dialog', async ({ launch }) => {
  const { sidebar } = await launch();
  const dialog = await openDialog(sidebar);
  await dialog.getByRole('textbox').fill('Kept');
  await sidebar.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Schedule', exact: true })).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(dialog.getByRole('textbox')).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Schedule', exact: true })).toBeFocused();
});

test('it is meant for the conversation the page shows', async ({
  launch,
  service,
  userDataDir,
}) => {
  const origin = new URL(service.url).origin;
  const { app, sidebar } = await launch();
  const [page] = await waitForServices(app, origin, 1);
  await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);

  const dialog = await openDialog(sidebar);
  await dialog.getByRole('textbox').fill('Continue the plan');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog).toBeHidden();
  await openDialog(sidebar).then((d) =>
    expect(d).toContainText('conversation it was scheduled from')
  );
  await sidebar.keyboard.press('Escape');
  await app.close();

  const saved = readState(userDataDir);
  expect(Object.values(saved.scheduled)).toEqual([
    { text: 'Continue the plan', url: new URL('/chat/abc', service.url).toString() },
  ]);
});

test('a service that cannot be written to by itself has no button', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await expect(
    sidebar.locator('.cell-head').first().getByRole('button', { name: 'Schedule a message' })
  ).toHaveCount(0);
});

test('the button that schedules stands out once there is a message, and is dimmed before', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const dialog = await openDialog(sidebar);
  const save = dialog.getByRole('button', { name: 'Schedule', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  const look = (button: typeof save) =>
    button.evaluate((el) => {
      const style = getComputedStyle(el);
      return { background: style.backgroundColor, color: style.color, opacity: style.opacity };
    });

  const dimmed = await look(save);
  await dialog.getByRole('textbox').fill('Continue the plan');
  const ready = await look(save);
  const other = await look(cancel);

  // Filled with the accent color (not transparent), in full color, unlike the secondary buttons.
  expect(ready.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(ready.background).not.toBe(other.background);
  expect(ready.opacity).toBe('1');
  expect(Number(dimmed.opacity)).toBeLessThan(1);
  expect(ready.color).toBe('rgb(255, 255, 255)');
});
