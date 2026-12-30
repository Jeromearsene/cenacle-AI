import type { Locator, Page } from '@playwright/test';
import {
  addAccount,
  evalIn,
  expect,
  nativeViewsVisible,
  openScheduleDialog,
  readState,
  test,
  waitForServices,
} from './fixtures';

const header = (sidebar: Page) => sidebar.locator('.cell-head').first();
const auto = (scope: Page | Locator) => scope.getByTestId('auto-button');
// The buttons that show a scheduled message, wherever they are.
const marked = (scope: Page | Locator) =>
  scope.locator('[data-testid="auto-button"][data-kind="scheduled"]');
// Opens the dialog of the first account: from the line of the menu, or, once a message is
// scheduled, from its "Edit" button. The state comes back from the main process a moment after
// the dialog closes, so `scheduled` says which one to wait for instead of guessing from the page.
const openDialog = async (sidebar: Page, { scheduled = false } = {}) => {
  if (!scheduled) return openScheduleDialog(sidebar, header(sidebar));
  await marked(header(sidebar)).click();
  await sidebar.getByRole('menuitem', { name: 'Edit message…' }).click();
  return sidebar.getByRole('dialog');
};

test('a message is scheduled from the cell header, and shown in the header and the sidebar', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await expect(marked(sidebar)).toHaveCount(0);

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
  await expect(marked(header(sidebar))).toContainText('Scheduled');
  await expect(marked(sidebar.locator('.account').first())).toBeVisible();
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
  dialog = await openDialog(second.sidebar, { scheduled: true });
  await expect(dialog.getByRole('textbox')).toHaveValue('Continue the plan');
  await expect(dialog).toContainText('new conversation');
  await dialog.getByRole('textbox').fill('Another one');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog).toBeHidden();
  dialog = await openDialog(second.sidebar, { scheduled: true });
  await expect(dialog.getByRole('textbox')).toHaveValue('Another one');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(dialog).toBeHidden();
  await expect(marked(second.sidebar)).toHaveCount(0);
});

test('Escape and Cancel leave what was scheduled as it was', async ({ launch }) => {
  const { sidebar } = await launch();
  let dialog = await openDialog(sidebar);
  await dialog.getByRole('textbox').fill('Kept');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();

  dialog = await openDialog(sidebar, { scheduled: true });
  await dialog.getByRole('textbox').fill('Not kept');
  await sidebar.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  dialog = await openDialog(sidebar, { scheduled: true });
  await expect(dialog.getByRole('textbox')).toHaveValue('Kept');
  await dialog.getByRole('textbox').fill('Not kept either');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  dialog = await openDialog(sidebar, { scheduled: true });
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
  // Filled with the accent color, so its ring has to stand outside of it to be seen.
  await expect(dialog.getByRole('button', { name: 'Schedule', exact: true })).toHaveCSS(
    'outline-offset',
    '2px'
  );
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
  await openDialog(sidebar, { scheduled: true }).then((d) =>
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
  await expect(auto(header(sidebar))).toHaveCount(0);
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

test.describe('the menu of a scheduled message', () => {
  const schedule = async (sidebar: Page, text: string) => {
    const dialog = await openDialog(sidebar);
    await dialog.getByRole('textbox').fill(text);
    await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(marked(header(sidebar))).toBeVisible();
  };
  const openMenu = async (sidebar: Page) => {
    await marked(header(sidebar)).click();
    const menu = sidebar.getByRole('menu');
    // The focus is on the first entry once it is open: keys pressed before would be lost.
    await expect(menu.getByRole('menuitem', { name: 'Edit message…' })).toBeFocused();
    return menu;
  };
  // The file only exists once something was saved: until then, undefined (and a poll goes on).
  const scheduledOnDisk = (userDataDir: string) => {
    try {
      return Object.values(readState(userDataDir).scheduled);
    } catch {
      return undefined;
    }
  };

  test('the button shows the message, and its menu the three messages in their order', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    // One button for all of them.
    await expect(auto(header(sidebar))).toHaveCount(1);
    await expect(auto(header(sidebar))).toHaveAccessibleName(
      'Automatic messages: the scheduled message goes out next'
    );

    const menu = await openMenu(sidebar);
    await expect(menu).toContainText('When the next usage window ends');
    await expect(menu.getByTestId('scheduled-menu-text')).toHaveText('Continue the plan');
    await expect(menu).toContainText('new conversation');
    await expect(menu.getByRole('menuitem', { name: 'Edit message…' })).toBeFocused();
    await expect(menu.getByRole('menuitem', { name: 'Cancel scheduling' })).toBeVisible();
    // The order the window end is answered in: the message goes out, the greeting is off.
    await expect(menu.getByTestId('send-order-scheduled')).toHaveAttribute('data-chosen', 'true');
    await expect(menu.getByTestId('send-order-scheduled')).toContainText('Goes out');
    await expect(menu.getByTestId('send-order-resume')).toContainText(
      'No conversation was cut off'
    );
    await expect(menu.getByTestId('send-order-greeting')).toHaveAttribute('data-chosen', 'false');
    await expect(menu.getByTestId('send-order-greeting')).toContainText('Off');
  });

  test('the menu shows the automatic greeting waiting behind the message', async ({ launch }) => {
    const { sidebar } = await launch();
    await auto(header(sidebar)).click();
    await sidebar.getByRole('menu').getByTestId('send-order-greeting').click();
    await sidebar.keyboard.press('Escape');
    await schedule(sidebar, 'Continue the plan');
    const menu = await openMenu(sidebar);
    await expect(menu.getByTestId('send-order-scheduled')).toHaveAttribute('data-chosen', 'true');
    await expect(menu.getByTestId('send-order-greeting')).toHaveAttribute('data-chosen', 'false');
    await expect(menu.getByTestId('send-order-greeting')).toContainText('Waits');
  });

  test('arrow keys move in it, Escape closes it and gives the focus back to the button', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    const menu = await openMenu(sidebar);
    await sidebar.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Cancel scheduling' })).toBeFocused();
    await sidebar.keyboard.press('ArrowDown');
    await expect(menu.getByTestId('send-order-greeting')).toBeFocused();
    await sidebar.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Edit message…' })).toBeFocused();
    await sidebar.keyboard.press('ArrowUp');
    await expect(menu.getByTestId('send-order-greeting')).toBeFocused();

    await sidebar.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(marked(header(sidebar))).toBeFocused();
    await expect(marked(header(sidebar))).toBeVisible();
  });

  test('a click outside closes it, and nothing changes', async ({ launch }) => {
    const { sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    const menu = await openMenu(sidebar);
    await sidebar.getByTestId('auto-menu-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(menu).toBeHidden();
    await expect(marked(header(sidebar))).toBeVisible();
  });

  test('the service pages step aside while it is open, and come back after', async ({ launch }) => {
    const { app, sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    await expect.poll(() => nativeViewsVisible(app)).toEqual([true]);
    const menu = await openMenu(sidebar);
    await expect.poll(() => nativeViewsVisible(app)).toEqual([false]);
    await sidebar.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect.poll(() => nativeViewsVisible(app)).toEqual([true]);
  });

  test('"Edit message" opens the dialog on the message, and the pages stay aside', async ({
    launch,
  }) => {
    const { app, sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    const menu = await openMenu(sidebar);
    await menu.getByRole('menuitem', { name: 'Edit message…' }).click();
    const dialog = sidebar.getByRole('dialog');
    await expect(menu).toBeHidden();
    await expect(dialog.getByRole('textbox')).toHaveValue('Continue the plan');
    // Not a flash of the pages in between the menu and the dialog.
    await expect.poll(() => nativeViewsVisible(app)).toEqual([false]);
    await dialog.getByRole('textbox').fill('Another one');
    await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => nativeViewsVisible(app)).toEqual([true]);
    const reopened = await openMenu(sidebar);
    await expect(reopened.getByTestId('scheduled-menu-text')).toHaveText('Another one');
  });

  test('"Cancel scheduling" cancels at once, and the button says so', async ({
    launch,
    userDataDir,
  }) => {
    const { app, sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    const menu = await openMenu(sidebar);
    await menu.getByRole('menuitem', { name: 'Cancel scheduling' }).click();
    // No confirmation: it is gone, with a way to take it back.
    await expect(menu).toBeHidden();
    await expect(sidebar.getByRole('dialog')).toHaveCount(0);
    await expect(marked(sidebar)).toHaveCount(0);
    await expect(header(sidebar).getByTestId('scheduled-undo')).toContainText('Undo');
    await expect(sidebar.locator('.account').first().getByTestId('scheduled-undo')).toBeVisible();
    await expect(auto(header(sidebar))).toHaveAttribute('data-kind', 'none');
    await expect.poll(() => nativeViewsVisible(app)).toEqual([true]);
    await expect.poll(() => scheduledOnDisk(userDataDir)).toEqual([]);
  });

  test('"Undo" gives the message back as it was, for the conversation it was written for', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const origin = new URL(service.url).origin;
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, origin, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await schedule(sidebar, 'Continue the plan');
    const target = new URL('/chat/abc', service.url).toString();
    await expect
      .poll(() => scheduledOnDisk(userDataDir))
      .toEqual([{ text: 'Continue the plan', url: target }]);

    const menu = await openMenu(sidebar);
    await menu.getByRole('menuitem', { name: 'Cancel scheduling' }).click();
    await expect(marked(sidebar)).toHaveCount(0);
    // The page moved on to another conversation in the meantime.
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/other')`);

    await header(sidebar).getByTestId('scheduled-undo').click();
    await expect(marked(header(sidebar))).toBeVisible();
    await expect(sidebar.getByTestId('scheduled-undo')).toHaveCount(0);
    await expect
      .poll(() => scheduledOnDisk(userDataDir))
      .toEqual([{ text: 'Continue the plan', url: target }]);
  });

  test('"Undo" gives way to a message scheduled since', async ({ launch }) => {
    const { sidebar } = await launch();
    await schedule(sidebar, 'First');
    const menu = await openMenu(sidebar);
    await menu.getByRole('menuitem', { name: 'Cancel scheduling' }).click();
    await expect(header(sidebar).getByTestId('scheduled-undo')).toBeVisible();
    await schedule(sidebar, 'Second');
    // Scheduled again: nothing left to take back.
    await expect(sidebar.getByTestId('scheduled-undo')).toHaveCount(0);
    const reopened = await openMenu(sidebar);
    await expect(reopened.getByTestId('scheduled-menu-text')).toHaveText('Second');
  });

  test('the button of the sidebar opens the same menu, without switching account', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await schedule(sidebar, 'Continue the plan');
    // A second account takes the focus: the button of the first one is in the sidebar only.
    await addAccount(sidebar, 'Claude');
    const second = sidebar.locator('.account').nth(1);
    await expect(second).toHaveAttribute('aria-current', 'true');

    await marked(sidebar.locator('.account').first()).click();
    await expect(sidebar.getByRole('menu')).toBeVisible();
    await expect(second).toHaveAttribute('aria-current', 'true');
  });
});
