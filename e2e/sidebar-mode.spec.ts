import type { ElectronApplication, Page } from '@playwright/test';
import { defaultState, parseShortcuts, parseState } from '../src/main/state';
import {
  acceleratorFromChord,
  acceleratorTaken,
  DEFAULT_LAYOUT_SHORTCUT,
  DEFAULT_SIDEBAR_SHORTCUT,
  defaultShortcut,
  formatAccelerator,
  formatAcceleratorRest,
  isAccelerator,
  type KeyChord,
  reservedAccelerators,
  reverseAccelerator,
  SETTINGS_SHORTCUT,
} from '../src/shared/shortcuts';
import {
  isSidebarMode,
  nextSidebarMode,
  SIDEBAR_DEFAULT_W,
  SIDEBAR_ICONS_W,
  sidebarWidthFor,
} from '../src/shared/sidebar';
import { expect, openSettings, test, visibleViewX } from './fixtures';

/** The shortcut to the next account on the machine running the tests. */
const SWITCHER = defaultShortcut('switcher', process.platform === 'darwin');

const chord = (code: string, keys: Partial<KeyChord> = {}): KeyChord => ({
  code,
  ctrl: false,
  meta: false,
  alt: false,
  shift: false,
  ...keys,
});

test.describe('sidebar modes (pure logic)', () => {
  test('the shortcut goes full → icons → hidden → full', () => {
    expect(nextSidebarMode('full')).toBe('icons');
    expect(nextSidebarMode('icons')).toBe('hidden');
    expect(nextSidebarMode('hidden')).toBe('full');
  });

  test('each mode takes its own width of the window', () => {
    expect(sidebarWidthFor('full', 300)).toBe(300);
    expect(sidebarWidthFor('icons', 300)).toBe(SIDEBAR_ICONS_W);
    expect(sidebarWidthFor('hidden', 300)).toBe(0);
    expect(isSidebarMode('icons')).toBe(true);
    expect(isSidebarMode('wide')).toBe(false);
  });

  test('a shortcut needs a key and a modifier other than Shift (or a function key)', () => {
    expect(isAccelerator(DEFAULT_SIDEBAR_SHORTCUT)).toBe(true);
    expect(isAccelerator('CmdOrCtrl+Alt+Left')).toBe(true);
    expect(isAccelerator('F6')).toBe(true);
    expect(isAccelerator('B')).toBe(false);
    expect(isAccelerator('Shift+B')).toBe(false);
    expect(isAccelerator('CmdOrCtrl+')).toBe(false);
    expect(isAccelerator('Shift+CmdOrCtrl+B')).toBe(false); // modifiers out of order
    expect(isAccelerator('CmdOrCtrl+Hyper')).toBe(false);
    expect(isAccelerator(42)).toBe(false);
  });

  test('a key press becomes an accelerator, whatever the keyboard layout', () => {
    expect(acceleratorFromChord(chord('KeyB', { meta: true, shift: true }), true)).toBe(
      'CmdOrCtrl+Shift+B'
    );
    expect(acceleratorFromChord(chord('KeyB', { ctrl: true, shift: true }), false)).toBe(
      'CmdOrCtrl+Shift+B'
    );
    // on macOS the Control key is its own modifier
    expect(acceleratorFromChord(chord('Digit1', { ctrl: true, meta: true }), true)).toBe(
      'CmdOrCtrl+Ctrl+1'
    );
    expect(acceleratorFromChord(chord('F6'), false)).toBe('F6');
    expect(acceleratorFromChord(chord('ArrowLeft', { alt: true, ctrl: true }), false)).toBe(
      'CmdOrCtrl+Alt+Left'
    );
    // not complete yet, or not usable
    expect(acceleratorFromChord(chord('ShiftLeft', { shift: true }), true)).toBeNull();
    expect(acceleratorFromChord(chord('KeyB'), true)).toBeNull();
    expect(acceleratorFromChord(chord('KeyB', { shift: true }), true)).toBeNull();
    expect(acceleratorFromChord(chord('KeyB', { meta: true }), false)).toBeNull(); // Windows key
  });

  test('the shortcuts of the application menu are reserved', () => {
    const mac = reservedAccelerators(true);
    expect(mac.has('CmdOrCtrl+1')).toBe(true);
    expect(mac.has('CmdOrCtrl+R')).toBe(true);
    expect(mac.has('CmdOrCtrl+Shift+F')).toBe(true);
    expect(mac.has(DEFAULT_SIDEBAR_SHORTCUT)).toBe(false);
    expect(mac.has(DEFAULT_LAYOUT_SHORTCUT)).toBe(false);
    // the shortcut to the next account is changeable now: it is no longer reserved
    expect(mac.has('Ctrl+Tab')).toBe(false);
    expect(reservedAccelerators(false).has('CmdOrCtrl+Tab')).toBe(false);
    expect(reservedAccelerators(false).has('F11')).toBe(true);
  });

  test('the shortcut to the next account is Control+Tab, and goes back with Shift added', () => {
    expect(defaultShortcut('switcher', true)).toBe('Ctrl+Tab');
    expect(defaultShortcut('switcher', false)).toBe('CmdOrCtrl+Tab');
    // what pressing Control+Tab gives, so "restore the default" matches a captured shortcut
    expect(acceleratorFromChord(chord('Tab', { ctrl: true }), true)).toBe('Ctrl+Tab');
    expect(acceleratorFromChord(chord('Tab', { ctrl: true }), false)).toBe('CmdOrCtrl+Tab');
    expect(reverseAccelerator('Ctrl+Tab')).toBe('Ctrl+Shift+Tab');
    expect(reverseAccelerator('CmdOrCtrl+Alt+J')).toBe('CmdOrCtrl+Alt+Shift+J');
    expect(reverseAccelerator('F6')).toBe('Shift+F6');
    // a shortcut that already uses Shift has no way back
    expect(reverseAccelerator('CmdOrCtrl+Shift+J')).toBeNull();
  });

  test('a shortcut is taken by the menu or by another shortcut, the switcher way back included', () => {
    const current = {
      sidebar: DEFAULT_SIDEBAR_SHORTCUT,
      layout: DEFAULT_LAYOUT_SHORTCUT,
      switcher: 'CmdOrCtrl+Tab',
    };
    expect(acceleratorTaken('sidebar', 'CmdOrCtrl+R', current, false)).toBe(true); // the menu's
    expect(acceleratorTaken('layout', DEFAULT_SIDEBAR_SHORTCUT, current, false)).toBe(true);
    expect(acceleratorTaken('sidebar', 'CmdOrCtrl+Tab', current, false)).toBe(true);
    // the switcher's way back is a shortcut too
    expect(acceleratorTaken('sidebar', 'CmdOrCtrl+Shift+Tab', current, false)).toBe(true);
    // and the switcher cannot take one whose way back would be another shortcut
    expect(acceleratorTaken('switcher', 'CmdOrCtrl+B', current, false)).toBe(true);
    expect(acceleratorTaken('switcher', DEFAULT_LAYOUT_SHORTCUT, current, false)).toBe(true);
    expect(acceleratorTaken('switcher', 'CmdOrCtrl+Alt+J', current, false)).toBe(false);
    // its own current value is not taken by "another" shortcut
    expect(acceleratorTaken('switcher', 'CmdOrCtrl+Tab', current, false)).toBe(false);
  });

  test('the shortcut is written for the platform', () => {
    expect(formatAccelerator('CmdOrCtrl+Shift+B', true)).toBe('⌘⇧B');
    expect(formatAccelerator('CmdOrCtrl+Shift+B', false)).toBe('Ctrl+Shift+B');
    expect(formatAccelerator('CmdOrCtrl+Alt+Up', true)).toBe('⌘⌥↑');
    expect(formatAccelerator('CmdOrCtrl+Plus', false)).toBe('Ctrl++');
  });

  test('what is left to press once ⌘ / Ctrl is held', () => {
    expect(formatAcceleratorRest('CmdOrCtrl+Shift+L', true)).toBe('⇧L');
    expect(formatAcceleratorRest('CmdOrCtrl+Shift+L', false)).toBe('Shift+L');
    expect(formatAcceleratorRest('CmdOrCtrl+K', false)).toBe('K');
    expect(formatAcceleratorRest('Alt+K', false)).toBe('Alt+K');
  });

  test('a saved state without the new fields opens as before; bad values are dropped', () => {
    const old = { ...defaultState(), version: 5 } as Record<string, unknown>;
    old.sidebarMode = undefined;
    old.sidebarShortcut = undefined;
    const parsed = parseState(old);
    expect(parsed.sidebarMode).toBe('full');
    expect(parsed.sidebarShortcut).toBe(DEFAULT_SIDEBAR_SHORTCUT);
    expect(parseState({ ...old, sidebarMode: 'icons' }).sidebarMode).toBe('icons');
    expect(parseState({ ...old, sidebarMode: 'wide' }).sidebarMode).toBe('full');
    expect(parsed.layoutShortcut).toBe(DEFAULT_LAYOUT_SHORTCUT);
    expect(parsed.switcherShortcut).toBe(SWITCHER);
    expect(parseShortcuts('CmdOrCtrl+Alt+B', null).sidebarShortcut).toBe('CmdOrCtrl+Alt+B');
    expect(parseShortcuts('B', null).sidebarShortcut).toBe(DEFAULT_SIDEBAR_SHORTCUT);
    expect(parseShortcuts('CmdOrCtrl+1', null).sidebarShortcut).toBe(DEFAULT_SIDEBAR_SHORTCUT);
    expect(parseShortcuts(null, null).sidebarShortcut).toBe(DEFAULT_SIDEBAR_SHORTCUT);
  });

  test('the layout shortcut is checked like the sidebar one, and never the same as it', () => {
    expect(parseShortcuts(null, 'CmdOrCtrl+Alt+G').layoutShortcut).toBe('CmdOrCtrl+Alt+G');
    expect(parseShortcuts(null, 'G').layoutShortcut).toBe(DEFAULT_LAYOUT_SHORTCUT);
    expect(parseShortcuts(null, 'CmdOrCtrl+2').layoutShortcut).toBe(DEFAULT_LAYOUT_SHORTCUT);
    // the same one twice: the sidebar shortcut keeps it, the layout one goes back to its default
    expect(parseShortcuts('CmdOrCtrl+Alt+G', 'CmdOrCtrl+Alt+G')).toEqual({
      sidebarShortcut: 'CmdOrCtrl+Alt+G',
      layoutShortcut: DEFAULT_LAYOUT_SHORTCUT,
      switcherShortcut: SWITCHER,
    });
    // the sidebar one set to the layout default: the layout one stays, the sidebar one resets
    expect(parseShortcuts(DEFAULT_LAYOUT_SHORTCUT, DEFAULT_LAYOUT_SHORTCUT)).toEqual({
      sidebarShortcut: DEFAULT_SIDEBAR_SHORTCUT,
      layoutShortcut: DEFAULT_LAYOUT_SHORTCUT,
      switcherShortcut: SWITCHER,
    });
    // each one set to the other's default is fine as long as the other one was changed
    expect(parseShortcuts(DEFAULT_LAYOUT_SHORTCUT, 'CmdOrCtrl+Alt+G')).toEqual({
      sidebarShortcut: DEFAULT_LAYOUT_SHORTCUT,
      layoutShortcut: 'CmdOrCtrl+Alt+G',
      switcherShortcut: SWITCHER,
    });
  });

  test('the shortcut to the next account is checked like the others, and never shared', () => {
    expect(parseShortcuts(null, null, 'CmdOrCtrl+Alt+J').switcherShortcut).toBe('CmdOrCtrl+Alt+J');
    expect(parseShortcuts(null, null, 'J').switcherShortcut).toBe(SWITCHER);
    expect(parseShortcuts(null, null, 'CmdOrCtrl+3').switcherShortcut).toBe(SWITCHER);
    expect(parseShortcuts(null, null, undefined).switcherShortcut).toBe(SWITCHER);
    // the same one as the sidebar shortcut: the first keeps it, the switcher goes back to default
    expect(parseShortcuts('CmdOrCtrl+Alt+J', null, 'CmdOrCtrl+Alt+J')).toEqual({
      sidebarShortcut: 'CmdOrCtrl+Alt+J',
      layoutShortcut: DEFAULT_LAYOUT_SHORTCUT,
      switcherShortcut: SWITCHER,
    });
    // its way back (Shift added) would be the sidebar default
    expect(parseShortcuts(null, null, 'CmdOrCtrl+B').switcherShortcut).toBe(SWITCHER);
    // the sidebar shortcut set to the switcher default is fine once the switcher has changed...
    expect(parseShortcuts(SWITCHER, null, 'CmdOrCtrl+Alt+J')).toEqual({
      sidebarShortcut: SWITCHER,
      layoutShortcut: DEFAULT_LAYOUT_SHORTCUT,
      switcherShortcut: 'CmdOrCtrl+Alt+J',
    });
    // ...and gives way when the switcher falls back to that default
    expect(parseShortcuts(SWITCHER, null, 'J')).toEqual({
      sidebarShortcut: DEFAULT_SIDEBAR_SHORTCUT,
      layoutShortcut: DEFAULT_LAYOUT_SHORTCUT,
      switcherShortcut: SWITCHER,
    });
  });
});

/** What the user does with the shortcut: the menu item that carries it. */
const switchMode = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('cycle-sidebar')?.click());

const asideWidth = async (page: Page) => (await page.locator('aside').boundingBox())?.width ?? 0;

test('the menu item (and its shortcut) goes through the three modes, and the page follows', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_DEFAULT_W);
  await expect.poll(() => visibleViewX(app)).toEqual([SIDEBAR_DEFAULT_W]);

  // 2 · icons: a narrow rail, the accounts stay reachable, the page moves left
  await switchMode(app);
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_ICONS_W);
  await expect(sidebar.locator('#accounts .account')).toHaveCount(1);
  await expect(sidebar.locator('#accounts .account')).toHaveAttribute('aria-label', /Claude/);
  await expect.poll(() => visibleViewX(app)).toEqual([SIDEBAR_ICONS_W]);

  // 3 · hidden: no sidebar at all, the page starts at the window's edge
  await switchMode(app);
  await expect(sidebar.locator('aside')).toHaveCount(0);
  await expect.poll(() => visibleViewX(app)).toEqual([0]);
  // the cell header holds the way back
  await expect(sidebar.getByRole('button', { name: 'Show the sidebar' })).toBeVisible();

  // and back to 1 · full, at the width it had
  await switchMode(app);
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_DEFAULT_W);
  await expect.poll(() => visibleViewX(app)).toEqual([SIDEBAR_DEFAULT_W]);
});

test('the buttons of the three modes do the same cycle with the mouse', async ({ launch }) => {
  const { sidebar } = await launch();
  await sidebar.getByRole('button', { name: 'Collapse the sidebar to icons' }).click();
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_ICONS_W);
  await sidebar.getByRole('button', { name: 'Hide the sidebar' }).click();
  await expect(sidebar.locator('aside')).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Show the sidebar' }).click();
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_DEFAULT_W);
});

test('the icon rail selects, adds accounts and shows the numbers while ⌘ / Ctrl is held', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await switchMode(app);
  await expect(sidebar.locator('aside')).toHaveCount(1);

  await sidebar.getByRole('button', { name: 'Add an account' }).click();
  await sidebar.getByRole('menuitem', { name: 'ChatGPT' }).click();
  await expect(sidebar.locator('#accounts .account')).toHaveCount(2);
  // the new account is the active one; the first icon selects the other one back
  await sidebar.locator('#accounts .account').first().click();
  await expect(sidebar.locator('#accounts .account').first()).toHaveAttribute(
    'aria-current',
    'true'
  );

  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  const press = (type: string) =>
    app.evaluate(
      ({ BrowserWindow }, { type, modifier }) =>
        BrowserWindow.getAllWindows()[0]?.webContents.emit(
          'before-input-event',
          { preventDefault() {} },
          { type, key: modifier }
        ),
      { type, modifier }
    );
  await expect(sidebar.locator('#accounts .shortcut')).toHaveCount(0);
  // Selecting an account moves the focus to its page, and that blur cancels a hold in progress:
  // press again until the numbers show, instead of racing it.
  await expect(async () => {
    await press('keyUp');
    await press('keyDown');
    await expect(sidebar.locator('#accounts .shortcut')).toHaveText(['1', '2'], { timeout: 1500 });
  }).toPass({ timeout: 15_000 });
  await press('keyUp');
  await expect(sidebar.locator('#accounts .shortcut')).toHaveCount(0);
});

test('the icon rail draws the settings gear as large as the layout icon', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await switchMode(app);
  const size = async (button: string) => {
    const box = await sidebar.locator(`aside ${button} svg`).boundingBox();
    return box && [box.width, box.height];
  };
  await expect.poll(() => size('.layout-toggle')).toEqual([20, 20]);
  await expect.poll(() => size('#settings-button')).toEqual([20, 20]);
});

test('the icon rail tints its active account with the color of that account', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await switchMode(app);
  await sidebar.getByRole('button', { name: 'Add an account' }).click();
  await sidebar.getByRole('menuitem', { name: 'ChatGPT' }).click();

  const items = sidebar.locator('#accounts .account');
  await expect(items).toHaveCount(2);
  const bg = (n: number) => items.nth(n).evaluate((el) => getComputedStyle(el).backgroundColor);
  // Out of the pointer's way: the hover tint would mix with the one under test.
  const settled = async (active: number) => {
    await expect(items.nth(active)).toHaveAttribute('aria-current', 'true');
    await sidebar.mouse.move(0, 0);
    return [await bg(active), await bg(1 - active)];
  };

  const [second, firstIdle] = await settled(1);
  expect(second).not.toBe(firstIdle);

  await items.nth(0).click();
  const [first, secondIdle] = await settled(0);
  expect(first).not.toBe(secondIdle);
  // The two accounts have different colors, so their active tints differ too: a single grey for
  // every account (what was there before, too faint to see) fails here.
  expect(first).not.toBe(second);
});

test('settings: the mode can be picked, and Settings still opens with the sidebar hidden', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const dialog = await openSettings(sidebar, 'display');
  await dialog.getByRole('radio', { name: 'Icons' }).click();
  await expect.poll(() => asideWidth(sidebar).then(Math.round)).toBe(SIDEBAR_ICONS_W);
  await dialog.getByRole('radio', { name: 'Hidden' }).click();
  await expect(sidebar.locator('aside')).toHaveCount(0);
  await expect(dialog).toBeVisible(); // the dialog is not part of the sidebar
  await expect(dialog.getByTestId('sidebar-shortcut-shown')).toHaveText(
    formatAccelerator(DEFAULT_SIDEBAR_SHORTCUT, process.platform === 'darwin')
  );
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);

  // ⌘, / Ctrl+, goes through the menu: it must work with no Settings button on screen
  await app.evaluate(({ Menu }) => {
    const find = (items: Electron.MenuItem[]): Electron.MenuItem | undefined => {
      for (const item of items) {
        if (item.accelerator === 'CmdOrCtrl+,') return item;
        const inner = item.submenu ? find(item.submenu.items) : undefined;
        if (inner) return inner;
      }
      return undefined;
    };
    find(Menu.getApplicationMenu()?.items ?? [])?.click();
  });
  await expect(sidebar.getByRole('dialog')).toBeVisible();
});

test('the shortcut can be changed in the settings: it is captured, used by the menu, and kept', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const dialog = await openSettings(sidebar, 'shortcuts');
  const field = dialog.getByRole('group', { name: 'Shortcut to switch the sidebar mode' });
  await field.getByRole('button', { name: 'Change' }).click();
  await expect(field.getByRole('button', { name: /Press the new shortcut/ })).toBeVisible();

  // The capture is made in the main process (the menu would take the key first): send it there.
  const sendKey = (key: Partial<Electron.Input>) =>
    app.evaluate(
      ({ BrowserWindow }, key) =>
        BrowserWindow.getAllWindows()[0]?.webContents.emit(
          'before-input-event',
          { preventDefault() {} },
          { type: 'keyDown', isAutoRepeat: false, control: false, ...key }
        ),
      key
    );
  const mac = process.platform === 'darwin';
  // a combination the menu already uses is refused, and the capture goes on
  await sendKey({ code: 'KeyR', ...(mac ? { meta: true } : { control: true }) });
  await expect(dialog.getByRole('alert')).toContainText('already used');
  // the layout shortcut is taken too
  await sendKey({ code: 'KeyL', shift: true, ...(mac ? { meta: true } : { control: true }) });
  await expect(dialog.getByRole('alert')).toContainText('already used');
  // a letter alone is not a shortcut
  await sendKey({ code: 'KeyJ' });
  await expect(dialog.getByRole('alert')).toContainText('modifier');
  // a good one is taken
  await sendKey({ code: 'KeyJ', alt: true, ...(mac ? { meta: true } : { control: true }) });
  await expect(field.getByRole('button', { name: 'Change' })).toBeVisible();
  const label = formatAccelerator('CmdOrCtrl+Alt+J', mac);
  await expect(dialog.getByTestId('sidebar-shortcut')).toHaveText(label);

  const accelerator = () =>
    app.evaluate(
      ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('cycle-sidebar')?.accelerator
    );
  await expect.poll(accelerator).toBe('CmdOrCtrl+Alt+J');

  // it survives a restart
  await app.close();
  const again = await launch();
  await expect
    .poll(() =>
      again.app.evaluate(
        ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('cycle-sidebar')?.accelerator
      )
    )
    .toBe('CmdOrCtrl+Alt+J');

  // and can be restored
  await openSettings(again.sidebar, 'shortcuts');
  await again.sidebar.getByRole('button', { name: 'Restore the default shortcut' }).click();
  await expect
    .poll(() =>
      again.app.evaluate(
        ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('cycle-sidebar')?.accelerator
      )
    )
    .toBe(DEFAULT_SIDEBAR_SHORTCUT);
});

test('the mode survives a restart', async ({ launch }) => {
  const { app } = await launch();
  await switchMode(app);
  await app.close();

  const again = await launch();
  await expect.poll(() => asideWidth(again.sidebar).then(Math.round)).toBe(SIDEBAR_ICONS_W);
  await expect.poll(() => visibleViewX(again.app)).toEqual([SIDEBAR_ICONS_W]);
});

test('the layout shortcut can be changed in the settings, and is used by the menu', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const dialog = await openSettings(sidebar, 'shortcuts');
  const field = dialog.getByRole('group', { name: 'Shortcut to switch the layout' });
  const mac = process.platform === 'darwin';
  await expect(field.getByTestId('layout-shortcut')).toHaveText(
    formatAccelerator(DEFAULT_LAYOUT_SHORTCUT, mac)
  );
  await field.getByRole('button', { name: 'Change' }).click();

  const sendKey = (key: Partial<Electron.Input>) =>
    app.evaluate(
      ({ BrowserWindow }, key) =>
        BrowserWindow.getAllWindows()[0]?.webContents.emit(
          'before-input-event',
          { preventDefault() {} },
          { type: 'keyDown', isAutoRepeat: false, control: false, ...key }
        ),
      key
    );
  const cmd = mac ? { meta: true } : { control: true };
  // the sidebar shortcut is taken
  await sendKey({ code: 'KeyB', shift: true, ...cmd });
  await expect(field.getByRole('alert')).toContainText('already used');
  await sendKey({ code: 'KeyG', alt: true, ...cmd });
  await expect(field.getByTestId('layout-shortcut')).toHaveText(
    formatAccelerator('CmdOrCtrl+Alt+G', mac)
  );

  const accelerator = () =>
    app.evaluate(
      ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('toggle-layout')?.accelerator
    );
  await expect.poll(accelerator).toBe('CmdOrCtrl+Alt+G');

  // and can be restored
  await field.getByRole('button', { name: 'Restore the default shortcut' }).click();
  await expect.poll(accelerator).toBe(DEFAULT_LAYOUT_SHORTCUT);
});

test('the shortcut to the next account can be changed in the settings, and the menu follows', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const dialog = await openSettings(sidebar, 'shortcuts');
  const field = dialog.getByRole('group', { name: 'Shortcut to switch accounts' });
  const mac = process.platform === 'darwin';
  await expect(field.getByTestId('switcher-shortcut')).toHaveText(formatAccelerator(SWITCHER, mac));
  await field.getByRole('button', { name: 'Change' }).click();

  const sendKey = (key: Partial<Electron.Input>) =>
    app.evaluate(
      ({ BrowserWindow }, key) =>
        BrowserWindow.getAllWindows()[0]?.webContents.emit(
          'before-input-event',
          { preventDefault() {} },
          { type: 'keyDown', isAutoRepeat: false, control: false, ...key }
        ),
      key
    );
  const cmd = mac ? { meta: true } : { control: true };
  // ⌘ / Ctrl+B would go back with Shift added, and that is the sidebar shortcut
  await sendKey({ code: 'KeyB', ...cmd });
  await expect(field.getByRole('alert')).toContainText('already used');
  await sendKey({ code: 'KeyJ', alt: true, ...cmd });
  await expect(field.getByTestId('switcher-shortcut')).toHaveText(
    formatAccelerator('CmdOrCtrl+Alt+J', mac)
  );

  const accelerators = () =>
    app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu();
      return [
        menu?.getMenuItemById('next-account')?.accelerator,
        menu?.getMenuItemById('previous-account')?.accelerator,
      ];
    });
  await expect.poll(accelerators).toEqual(['CmdOrCtrl+Alt+J', 'CmdOrCtrl+Alt+Shift+J']);

  // and can be restored
  await field.getByRole('button', { name: 'Restore the default shortcut' }).click();
  await expect.poll(accelerators).toEqual([SWITCHER, reverseAccelerator(SWITCHER)]);
});

test('⌘ / Ctrl held: the layout shortcut shows next to the layout switch', async ({ launch }) => {
  const { app, sidebar } = await launch();
  const send = (hint: boolean) =>
    app.evaluate(({ BrowserWindow }, hint) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send('shortcut-hint', hint);
    }, hint);
  const label = formatAccelerator(DEFAULT_LAYOUT_SHORTCUT, process.platform === 'darwin');
  await expect(async () => {
    await send(true);
    await expect(sidebar.locator('aside .shortcut', { hasText: /L$/ })).toHaveText(label, {
      timeout: 1500,
    });
  }).toPass({ timeout: 15_000 });
  await send(false);
  await expect(sidebar.locator('aside .shortcut')).toHaveCount(0);
});

test('⌘ / Ctrl held: the settings button shows its shortcut, in the sidebar and in the rail', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const mac = process.platform === 'darwin';
  const badge = sidebar.locator('#settings-button .shortcut');
  const shows = async (label: string) => {
    const send = (hint: boolean) =>
      app.evaluate(({ BrowserWindow }, hint) => {
        BrowserWindow.getAllWindows()[0]?.webContents.send('shortcut-hint', hint);
      }, hint);
    await expect(async () => {
      await send(true);
      await expect(badge).toHaveText(label, { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await send(false);
    await expect(badge).toHaveCount(0);
  };
  await shows(formatAccelerator(SETTINGS_SHORTCUT, mac));
  await switchMode(app);
  // on the rail, without the key already held
  await shows(formatAcceleratorRest(SETTINGS_SHORTCUT, mac));
});
