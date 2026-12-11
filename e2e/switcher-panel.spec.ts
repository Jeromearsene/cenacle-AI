// The account switcher's panel, with key events sent to the app: hold, Tab, release, Esc, clicks,
// and what happens around it (a deleted account, a crashed page, the focus, the idle release, the
// menu's shortcuts). The logic that needs no window is in switcher-logic.spec.ts.

import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { SIDEBAR_DEFAULT_W, SIDEBAR_ICONS_W } from '../src/shared/sidebar';
import { addAccount, evalIn, expect, test, waitForServices } from './fixtures';

// The default shortcut holds Control on every system (⌘ is never the default on macOS).
const HOLD = 'Control';

/**
 * A key press or release, sent to a page of the app the way the system does: the main process
 * hears it before the page does (a script that types in the page would not go through there).
 */
const send = (
  app: ElectronApplication,
  type: 'keyDown' | 'keyUp',
  keyCode: string,
  options: { modifiers?: string[]; to?: 'window' | 'panel' } = {}
) =>
  app.evaluate(
    ({ webContents }, { type, keyCode, modifiers, to }) => {
      const pages = webContents.getAllWebContents();
      const page =
        to === 'panel'
          ? pages.find((wc) => wc.getURL().endsWith('#switcher'))
          : pages.find(
              (wc) => wc.getURL().includes('renderer') && !wc.getURL().endsWith('#switcher')
            );
      page?.sendInputEvent({
        type,
        keyCode,
        modifiers: modifiers as ('control' | 'shift' | 'meta')[],
      });
    },
    { type, keyCode, modifiers: options.modifiers ?? [], to: options.to ?? 'window' }
  );

const hold = (app: ElectronApplication) => send(app, 'keyDown', HOLD, { modifiers: ['control'] });
const release = (app: ElectronApplication) => send(app, 'keyUp', HOLD);
const tab = async (app: ElectronApplication, shift = false) => {
  const modifiers = shift ? ['control', 'shift'] : ['control'];
  await send(app, 'keyDown', 'Tab', { modifiers });
  await send(app, 'keyUp', 'Tab', { modifiers });
};

/** The page of the panel, once the main process created it. */
const panelPage = async (app: ElectronApplication): Promise<Page> => {
  await expect
    .poll(() => app.windows().some((p) => p.url().endsWith('#switcher')), { message: 'panel page' })
    .toBe(true);
  return app.windows().find((p) => p.url().endsWith('#switcher')) as Page;
};

const selected = (dialog: Locator) => dialog.locator('[aria-current=true] .name');

test('holding the shortcut shows every account, Tab moves, letting go switches', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  await expect(active).toHaveText('Gemini 1');

  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog', { name: 'Switch account' });
  await expect(dialog).toBeVisible();
  // most recent first: the account on screen, then the one used before it
  const tiles = dialog.locator('li button');
  await expect(tiles.locator('.name')).toHaveText(['Gemini 1', 'ChatGPT 1', 'Claude 1']);
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  await expect(tiles.first()).toContainText('Current');

  await tab(app);
  await expect(selected(dialog)).toHaveText('Claude 1');
  await tab(app, true);
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  await send(app, 'keyDown', 'Right', { to: 'panel', modifiers: ['control'] });
  await expect(selected(dialog)).toHaveText('Claude 1');
  // nothing has moved yet
  await expect(active).toHaveText('Gemini 1');

  await release(app);
  await expect(active).toHaveText('Claude 1');
  await expect(dialog).toBeHidden();
});

test('a quick press goes straight to the account used before, with no panel', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const active = sidebar.locator('.account.active .name');
  await expect(active).toHaveText('ChatGPT 1');
  for (const expected of ['Claude 1', 'ChatGPT 1', 'Claude 1']) {
    await hold(app);
    await tab(app);
    await release(app);
    await expect(active).toHaveText(expected);
  }
});

test('Escape cancels the switch: letting go then goes nowhere', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const active = sidebar.locator('.account.active .name');
  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog', { name: 'Switch account' });
  await expect(dialog).toBeVisible();
  await send(app, 'keyDown', 'Escape', { to: 'panel', modifiers: ['control'] });
  await expect(dialog).toBeHidden();
  await release(app);
  await expect(active).toHaveText('ChatGPT 1');
});

test('Enter goes to the selected account without waiting for the release', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const active = sidebar.locator('.account.active .name');
  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog', { name: 'Switch account' });
  await expect(dialog).toBeVisible();
  await send(app, 'keyDown', 'Enter', { to: 'panel', modifiers: ['control'] });
  await expect(active).toHaveText('Claude 1');
  await expect(dialog).toBeHidden();
  await release(app);
  await expect(active).toHaveText('Claude 1');
});

test('clicking an account of the panel goes to it, clicking beside the panel cancels', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');

  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog', { name: 'Switch account' });
  await expect(dialog).toBeVisible();
  await dialog.locator('li button', { hasText: 'Claude 1' }).click();
  await expect(active).toHaveText('Claude 1');
  await expect(dialog).toBeHidden();
  await release(app);

  await hold(app);
  await tab(app);
  await expect(dialog).toBeVisible();
  await panel.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await release(app);
  await expect(active).toHaveText('Claude 1');
});

test('in the grid, the cell that would be gone to is framed', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.account.active')).toHaveCount(1);

  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  await expect(panel.getByTestId('switcher-cell')).toBeVisible();
  await release(app);
  await expect(panel.getByTestId('switcher-cell')).toBeHidden();
});

test('the shortcut does nothing with a single account, and the menu still switches', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  // With one account the active one cannot change, so what is checked is that no page was made
  // for the panel. Listening after the app does tells when it has dealt with the Tab.
  await app.evaluate(({ BrowserWindow }) => {
    const heard = globalThis as { tabs?: number };
    heard.tabs = 0;
    BrowserWindow.getAllWindows()[0]?.webContents.on('before-input-event', (_event, input) => {
      if (input.type === 'keyDown' && input.key === 'Tab') heard.tabs = (heard.tabs ?? 0) + 1;
    });
  });
  const pageCount = () => app.evaluate(({ webContents }) => webContents.getAllWebContents().length);
  const pagesBefore = await pageCount();
  await hold(app);
  await tab(app);
  await release(app);
  await expect.poll(() => app.evaluate(() => (globalThis as { tabs?: number }).tabs)).toBe(1);
  expect(await pageCount()).toBe(pagesBefore);
  await addAccount(sidebar, 'ChatGPT');
  // the menu item, chosen with the mouse, goes straight to the other account
  await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.getMenuItemById('next-account')?.click()
  );
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
});

/**
 * Gives the keys to the interface's page. The window may not have the focus of the system yet (a
 * window that has just been shown, with no window manager to give it): the request is made again
 * until the page has it.
 */
const focusInterface = (app: ElectronApplication) =>
  expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => {
        const wc = BrowserWindow.getAllWindows()[0]?.webContents;
        wc?.focus();
        return wc?.isFocused();
      })
    )
    .toBe(true);

/** How many pages the panel has (0 before the first switch, and once it has been let go of). */
const panelPages = (app: ElectronApplication): number =>
  app.windows().filter((p) => p.url().endsWith('#switcher')).length;

/** How many views of the window are the panel's, as the main process sees them. */
const panelViews = (app: ElectronApplication): Promise<number> =>
  app.evaluate(
    ({ BrowserWindow }) =>
      (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).filter((v) =>
        (v as unknown as Electron.WebContentsView).webContents?.getURL().endsWith('#switcher')
      ).length
  );

/** Is the panel on screen? (Its page may be gone, or not made yet.) */
const panelVisible = async (app: ElectronApplication): Promise<boolean> => {
  for (const p of app.windows().filter((w) => w.url().endsWith('#switcher'))) {
    if (
      await p
        .getByRole('dialog')
        .isVisible()
        .catch(() => false)
    )
      return true;
  }
  return false;
};

/** Changes the shortcut to switch accounts, the way the settings do, with a key event. */
async function changeShortcut(
  app: ElectronApplication,
  sidebar: Page,
  key: Record<string, unknown>
) {
  await sidebar.getByRole('button', { name: 'Settings' }).click();
  const dialog = sidebar.getByRole('dialog');
  const field = dialog.getByRole('group', { name: 'Shortcut to switch accounts' });
  await field.getByRole('button', { name: 'Change' }).click();
  await app.evaluate(
    ({ BrowserWindow }, key) =>
      BrowserWindow.getAllWindows()[0]?.webContents.emit(
        'before-input-event',
        { preventDefault() {} },
        { type: 'keyDown', isAutoRepeat: false, control: false, ...key }
      ),
    key
  );
  await expect(field.getByRole('button', { name: 'Change' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  // The main process learns that the settings are closed a moment after the page does: it shows
  // the pages of the accounts again, which were hidden while the settings were open.
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) =>
        (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).some((v) =>
          (v as unknown as { getVisible(): boolean }).getVisible()
        )
      )
    )
    .toBe(true);
}

test('holding shows the panel, a quick press never does', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  // make the panel's page, and count how many times a dialog appears in it
  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  await expect(panel.getByRole('dialog')).toBeVisible();
  await send(app, 'keyDown', 'Escape', { to: 'panel', modifiers: ['control'] });
  await release(app);
  await expect(panel.getByRole('dialog')).toBeHidden();
  await panel.evaluate(() => {
    const w = window as unknown as { shown: number };
    w.shown = 0;
    new MutationObserver(() => {
      if (document.querySelector('[role=dialog]')) w.shown++;
    }).observe(document.body, { childList: true, subtree: true });
  });
  const shown = () => panel.evaluate(() => (window as unknown as { shown: number }).shown);

  const active = sidebar.locator('.account.active .name');
  for (const expected of ['Claude 1', 'ChatGPT 1', 'Claude 1']) {
    await hold(app);
    await tab(app);
    await release(app);
    await expect(active).toHaveText(expected);
  }
  // longer than the delay before the panel shows: it would be there by now
  await sidebar.waitForTimeout(500);
  expect(await shown()).toBe(0);

  // held for a moment, it does show
  await hold(app);
  await tab(app);
  await expect(panel.getByRole('dialog')).toBeVisible();
  expect(await shown()).toBeGreaterThan(0);
  await release(app);
});

test('a shortcut that holds no key goes straight to the account, and keeps the key from the page', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await changeShortcut(app, sidebar, { code: 'F5' });
  const active = sidebar.locator('.account.active .name');
  await expect(active).toHaveText('ChatGPT 1');
  await send(app, 'keyDown', 'F5');
  await expect(active).toHaveText('Claude 1');
  await send(app, 'keyDown', 'F5');
  await expect(active).toHaveText('ChatGPT 1');
  expect(await panelVisible(app)).toBe(false);
});

test('a key that shows Control is up ends the switch: the release got lost', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const active = sidebar.locator('.account.active .name');
  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog');
  await expect(dialog).toBeVisible();
  // no release was heard; the next key says Control is no longer down
  await send(app, 'keyDown', 'A');
  await expect(active).toHaveText('Claude 1');
  await expect(dialog).toBeHidden();
});

test('Tab and Space in the panel move nothing but the selection', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  await addAccount(sidebar, 'Claude');
  const active = sidebar.locator('.account.active .name');
  await expect(active).toHaveText('Claude 2');
  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // most recent first: Claude 2, Gemini 1, ChatGPT 1, Claude 1
  await expect(selected(dialog)).toHaveText('Gemini 1');
  // the keys go to the panel itself, as they do once it has the focus
  await send(app, 'keyDown', 'Tab', { to: 'panel', modifiers: ['control'] });
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  await expect(panel.locator('li button:focus')).toHaveCount(0);
  await send(app, 'keyDown', 'Space', { to: 'panel', modifiers: ['control'] });
  await send(app, 'keyUp', 'Space', { to: 'panel', modifiers: ['control'] });
  // The keys are heard in order: once the next one has been, Space has been too. Had it gone to
  // the tile that is selected, the switch would be over and this Tab would start another one,
  // from ChatGPT 1, whose next account is not Claude 1.
  await send(app, 'keyDown', 'Tab', { to: 'panel', modifiers: ['control'] });
  await expect(selected(dialog)).toHaveText('Claude 1');
  await expect(dialog).toBeVisible();
  await expect(active).toHaveText('Claude 2');
  await release(app);
  await expect(active).toHaveText('Claude 1');
});

test('Up and Down go from row to row, and a long list scrolls', async ({ launch }) => {
  const { app, sidebar } = await launch();
  for (const service of ['ChatGPT', 'Gemini', 'Claude', 'ChatGPT', 'Gemini', 'Claude']) {
    await addAccount(sidebar, service);
  }
  // a window too short for two rows: the list scrolls
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win?.unmaximize();
    win?.setFullScreen(false);
    win?.setContentSize(1100, 420);
  });
  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const tiles = dialog.locator('li button');
  await expect(tiles).toHaveCount(7);
  const tops = await tiles.evaluateAll((els) =>
    els.map((e) => Math.round(e.getBoundingClientRect().top))
  );
  expect(new Set(tops).size).toBe(2);
  const names = await tiles.locator('.name').allTextContents();
  const where = () =>
    tiles.evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return {
          x: Math.round(r.left),
          y: Math.round(r.top),
          current: e.getAttribute('aria-current') === 'true',
        };
      })
    );
  const at = async () => (await where()).findIndex((t) => t.current);

  // the second tile is selected: Down goes to the next row, in the nearest column
  await expect(selected(dialog)).toHaveText(names[1] as string);
  const before = await where();
  const from = before[1] as { x: number; y: number };
  await send(app, 'keyDown', 'Down', { to: 'panel', modifiers: ['control'] });
  await expect.poll(at).not.toBe(1);
  const down = await at();
  const nearest = Math.min(
    ...before.filter((t) => t.y > from.y).map((t) => Math.abs(t.x - from.x))
  );
  expect(before[down]?.y).toBeGreaterThan(from.y);
  expect(Math.abs((before[down]?.x ?? 0) - from.x)).toBe(nearest);
  // and it stays in view in a window too short for the whole list
  await expect(tiles.nth(down)).toBeInViewport();
  await send(app, 'keyDown', 'Up', { to: 'panel', modifiers: ['control'] });
  await expect.poll(at).toBeLessThan(down);
  expect(before[await at()]?.y).toBe(from.y);
  // no row below the last one
  await send(app, 'keyDown', 'Down', { to: 'panel', modifiers: ['control'] });
  await send(app, 'keyDown', 'Down', { to: 'panel', modifiers: ['control'] });
  const last = await at();
  await send(app, 'keyDown', 'Down', { to: 'panel', modifiers: ['control'] });
  // The keys are heard in order: once Left has moved the selection back by one, Down has been
  // heard, and it moved nothing.
  await send(app, 'keyDown', 'Left', { to: 'panel', modifiers: ['control'] });
  await expect.poll(at).toBe(last - 1);
  await send(app, 'keyDown', 'Right', { to: 'panel', modifiers: ['control'] });
  await expect.poll(at).toBe(last);
  await expect(tiles.nth(last)).toBeInViewport();
  await release(app);
  await expect(dialog).toBeHidden();
});

test('an account that is deleted during the switch leaves the panel', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  // deleting asks for a confirmation in a native dialog: answered "Delete"
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as never;
  });
  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog');
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  const id = await sidebar.evaluate(async () => {
    const api = (
      window as unknown as {
        multi: { getState(): Promise<{ accounts: { id: string; name: string }[] }> };
      }
    ).multi;
    return (await api.getState()).accounts.find((a) => a.name === 'ChatGPT 1')?.id;
  });
  await sidebar.evaluate(
    (id) =>
      (window as unknown as { multi: { removeAccount(id: string): void } }).multi.removeAccount(
        id as string
      ),
    id
  );
  await expect(dialog.locator('li button .name')).toHaveText(['Gemini 1', 'Claude 1']);
  // the one that took its place in the list is selected
  await expect(selected(dialog)).toHaveText('Claude 1');
  await release(app);
  await expect(active).toHaveText('Claude 1');
});

test('a panel whose page crashed ends the switch, and the next one works', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const active = sidebar.locator('.account.active .name');
  await hold(app);
  await tab(app);
  await expect.poll(() => panelVisible(app)).toBe(true);
  await app.evaluate(({ webContents }) => {
    webContents
      .getAllWebContents()
      .find((wc) => wc.getURL().endsWith('#switcher'))
      ?.forcefullyCrashRenderer();
  });
  // The switch ends with the panel: letting go afterwards goes nowhere. The page being gone
  // does not say that the main process knows it (it learns it from the page's process): wait
  // for the view to be taken off the window, which it does once it has ended the switch.
  await expect.poll(() => panelViews(app)).toBe(0);
  await expect.poll(() => panelVisible(app)).toBe(false);
  // ...and the crashed page is let go, not kept for nothing
  await expect
    .poll(() =>
      app.evaluate(
        ({ webContents }) =>
          webContents.getAllWebContents().filter((wc) => wc.getURL().endsWith('#switcher')).length
      )
    )
    .toBe(0);
  await release(app);
  await expect(active).toHaveText('ChatGPT 1');

  await hold(app);
  await tab(app);
  await expect.poll(() => panelVisible(app), { timeout: 15_000 }).toBe(true);
  await release(app);
  await expect(active).toHaveText('Claude 1');
});

test('cancelling gives the focus back to where it was', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const interfaceFocused = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.isFocused());
  await focusInterface(app);
  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(interfaceFocused).toBe(false);
  await send(app, 'keyDown', 'Escape', { to: 'panel', modifiers: ['control'] });
  await expect(dialog).toBeHidden();
  await expect.poll(interfaceFocused).toBe(true);
  await release(app);
});

test('the panel marks the current account, a limit that is reached and an unread one', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const [claude] = await waitForServices(app, service.url, 2);
  const clock = new Date(Date.now() + 2 * 3600e3);
  const at = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`;
  await evalIn(
    app,
    claude as number,
    `(() => { const el = document.createElement('div');
      el.setAttribute('data-testid', 'message-warning');
      el.textContent = 'You are out of free messages until ${at}.';
      document.body.append(el); })()`
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Full');
  // a notification from an account nobody is looking at
  await evalIn(app, claude as number, 'new Notification("hello").title');
  await expect(sidebar.locator('.account .unread-dot')).not.toHaveCount(0);

  await hold(app);
  await tab(app);
  const dialog = (await panelPage(app)).getByRole('dialog');
  await expect(dialog).toBeVisible();
  const tile = (name: string) => dialog.locator('li button', { hasText: name });
  await expect(tile('ChatGPT 1')).toContainText('Current');
  await expect(tile('ChatGPT 1')).not.toContainText('Full');
  await expect(tile('Claude 1')).toContainText('Full');
  await expect(tile('Claude 1')).toContainText('Unread');
  await expect(tile('Claude 1')).not.toContainText('Current');
  await release(app);
});

test('in the grid, the frame is where the cell is, whatever the sidebar', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.cell-head')).toHaveCount(2);

  for (const mode of ['full', 'icons', 'hidden']) {
    await sidebar.evaluate(
      (mode) =>
        (window as unknown as { multi: { setSidebarMode(m: string): void } }).multi.setSidebarMode(
          mode
        ),
      mode
    );
    // the interface has taken the mode into account
    if (mode === 'hidden') await expect(sidebar.locator('aside')).toHaveCount(0);
    else {
      await expect
        .poll(() =>
          sidebar
            .locator('aside')
            .boundingBox()
            .then((b) => Math.round(b?.width ?? 0))
        )
        .toBe(mode === 'full' ? SIDEBAR_DEFAULT_W : SIDEBAR_ICONS_W);
    }
    await hold(app);
    await tab(app);
    const panel = await panelPage(app);
    const frame = panel.getByTestId('switcher-cell');
    await expect(frame).toBeVisible();
    // the account the switch goes to: its header, in the interface, sits at the top of the frame
    const target = await panel.locator('[aria-current=true] .name').textContent();
    const head = sidebar.locator('.cell-head').filter({
      has: sidebar.locator('.name', { hasText: target as string }),
    });
    const box = (await frame.boundingBox()) as { x: number; y: number; width: number };
    const headBox = (await head.first().boundingBox()) as { x: number; y: number; width: number };
    expect(Math.abs(box.x - headBox.x)).toBeLessThan(3);
    expect(Math.abs(box.y - headBox.y)).toBeLessThan(3);
    expect(Math.abs(box.width - headBox.width)).toBeLessThan(5);
    await send(app, 'keyDown', 'Escape', { to: 'panel', modifiers: ['control'] });
    await release(app);
    await expect(frame).toBeHidden();
  }
});

test('the panel keeps its page for a while, then lets it go, and the next switch makes it again', async ({
  launch,
}) => {
  const { app, sidebar } = await launch({ env: { CENACLE_TEST_SWITCHER_IDLE_MS: '600' } });
  await addAccount(sidebar, 'ChatGPT');
  const pages = () => panelPages(app);
  expect(pages()).toBe(0);

  await hold(app);
  await tab(app);
  await expect.poll(() => panelVisible(app)).toBe(true);
  await send(app, 'keyDown', 'Escape', { to: 'panel', modifiers: ['control'] });
  await release(app);
  await expect.poll(pages, { timeout: 10_000 }).toBe(0);

  // the next switch is as good as the first
  await hold(app);
  await tab(app);
  await expect.poll(() => panelVisible(app)).toBe(true);
  // A page that is in use is not let go of. (That nothing happens can only be shown by waiting
  // longer than the delay of the page's release, 600 ms here.)
  await sidebar.waitForTimeout(1500);
  expect(await panelVisible(app)).toBe(true);
  await release(app);
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
});

test('a quick press lets go of the panel page too, though it never showed the panel', async ({
  launch,
}) => {
  const { app, sidebar } = await launch({ env: { CENACLE_TEST_SWITCHER_IDLE_MS: '1500' } });
  await addAccount(sidebar, 'ChatGPT');
  expect(panelPages(app)).toBe(0);

  await hold(app);
  await tab(app);
  await release(app);
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
  // the press made the page, so that the panel would be there in time had it been held
  await expect.poll(() => panelPages(app)).toBe(1);
  expect(await panelVisible(app)).toBe(false);
  await expect.poll(() => panelPages(app), { timeout: 10_000 }).toBe(0);

  // and the next one makes it again
  await hold(app);
  await tab(app);
  await expect.poll(() => panelVisible(app)).toBe(true);
  await release(app);
  await expect(sidebar.locator('.account.active .name')).toHaveText('ChatGPT 1');
});

test('a click on a tile whose account just left goes nowhere', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog');
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  const activeId = () =>
    sidebar.evaluate(
      async () =>
        (
          await (
            window as unknown as { multi: { getState(): Promise<{ activeId: string }> } }
          ).multi.getState()
        ).activeId
    );
  const before = await activeId();
  // the call is answered once the main process has dealt with it: if the selected account had
  // been gone to, the state would say so by now
  await panel.evaluate(() =>
    (
      window as unknown as { multi: { commitSwitcher(id: string): Promise<void> } }
    ).multi.commitSwitcher('an-account-that-is-gone')
  );
  expect(await activeId()).toBe(before);
  await expect(dialog).toBeVisible();
  await expect(active).toHaveText('Gemini 1');
  // the switch goes on as it was
  await release(app);
  await expect(active).toHaveText('ChatGPT 1');
});

test('the shortcuts of the menu do nothing during a switch, and work again once it is over', async ({
  launch,
}) => {
  // macOS handles the shortcuts of the menu in the system's own menu, which key events made up by
  // `sendInputEvent` do not go through: the guard is tested on its own (above) there.
  test.skip(process.platform === 'darwin', "the system's menu cannot be reached by made-up keys");
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  const activeId = () =>
    sidebar.evaluate(
      async () =>
        (
          await (
            window as unknown as { multi: { getState(): Promise<{ activeId: string }> } }
          ).multi.getState()
        ).activeId
    );
  // The menu's shortcuts are CmdOrCtrl+key: ⌘ on macOS, where Control is what is held to switch.
  const menuModifier = process.platform === 'darwin' ? 'meta' : 'control';
  const typed = async (to: 'window' | 'panel', key: string, switching = false) => {
    const modifiers = [...new Set([...(switching ? ['control'] : []), menuModifier])];
    await send(app, 'keyDown', key, { to, modifiers });
    await send(app, 'keyUp', key, { to, modifiers });
  };

  // Out of a switch, Ctrl+1 goes to the first account: these keys do trigger the menu.
  await typed('window', '1');
  await expect(active).toHaveText('Claude 1');

  // In a switch, the same keys do nothing, whether they go to the panel (which has the keys once
  // it is shown) or to a page.
  await hold(app);
  await tab(app);
  const panel = await panelPage(app);
  const dialog = panel.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(selected(dialog)).toHaveText('Gemini 1');
  const before = await activeId();
  await typed('panel', '1', true);
  await typed('window', '1', true);
  await typed('panel', ',', true);
  await typed('window', ',', true);
  // The keys are heard in order: once this Tab has moved the selection, the ones before it have
  // been dealt with.
  await tab(app);
  await expect(selected(dialog)).toHaveText('ChatGPT 1');
  expect(await activeId()).toBe(before);
  await expect(sidebar.getByRole('dialog')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  // the switch goes on, and ends as usual
  await release(app);
  await expect(active).toHaveText('ChatGPT 1');

  // Over, the shortcuts work again, and the menu chosen with the mouse always did.
  await typed('window', '3');
  await expect(active).toHaveText('Gemini 1');
  await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()
      ?.items.flatMap((i) => i.submenu?.items ?? [])
      .find((i) => i.accelerator === 'CmdOrCtrl+1')
      ?.click()
  );
  await expect(active).toHaveText('Claude 1');
});
