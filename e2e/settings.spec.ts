import fs from 'node:fs';
import path from 'node:path';
import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { parseState } from '../src/main/state';
import { accountNames, addAccount, expect, test } from './fixtures';

// The toggle button and the panel are found through the stable `#settings` id, never through
// their accessible name: these tests switch the interface language mid-run, and that name is
// exactly what changes.
async function openSettings(sidebar: Page) {
  await sidebar.locator('#settings > button').click();
  return sidebar.locator('[role="dialog"]');
}

test('System is selected by default for both language and theme', async ({ launch }) => {
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const language = panel.getByRole('radiogroup', { name: 'Language' });
  const theme = panel.getByRole('radiogroup', { name: 'Theme' });
  await expect(language.getByRole('radio', { name: 'System' })).toHaveAttribute(
    'aria-checked',
    'true'
  );
  await expect(theme.getByRole('radio', { name: 'System' })).toHaveAttribute(
    'aria-checked',
    'true'
  );
});

test('each sidebar mode has an icon, like the language and theme options', async ({ launch }) => {
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const modes = panel.getByRole('radiogroup', { name: 'Sidebar' }).getByRole('radio');
  await expect(modes).toHaveCount(3);
  for (const mode of await modes.all()) await expect(mode.locator('svg')).toHaveCount(1);
});

test('closes on Escape and on an outside click', async ({ launch }) => {
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  // Opening moves focus into the panel; also a sign the Escape listener below is now attached.
  await expect(panel.locator('[role="radio"]').first()).toBeFocused();
  await sidebar.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await openSettings(sidebar);
  // The dialog is a full-window overlay now, so "outside" means the backdrop behind it, not some
  // other part of the sidebar (which the overlay covers).
  await sidebar.locator('[data-testid="settings-backdrop"]').click({ position: { x: 5, y: 5 } });
  await expect(panel).toBeHidden();
});

test('Tab stays inside the open panel', async ({ launch }) => {
  // Only the selected radio of each group is in the Tab order (roving tabindex), so with the
  // defaults that's: Language/System, Theme/System, the name and the checked color of the one
  // account, Sidebar/Full, the Change button of each of
  // the three shortcuts (the order of the third one comes right after it), and the close button,
  // which comes first in the DOM. Opening focuses the first setting directly, not the close button.
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const languageSystem = panel.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', {
    name: 'System',
  });
  const themeSystem = panel.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', {
    name: 'System',
  });
  const sidebarFull = panel.getByRole('radiogroup', { name: 'Sidebar' }).getByRole('radio', {
    name: 'Full',
  });
  const accountName = panel.locator('input.name-field');
  const accountColor = panel.locator('.accounts-settings .swatch[aria-checked="true"]');
  const change = panel
    .getByRole('group', { name: 'Shortcut to switch the sidebar mode' })
    .getByRole('button', { name: 'Change' });
  const changeLayout = panel
    .getByRole('group', { name: 'Shortcut to switch the layout' })
    .getByRole('button', { name: 'Change' });
  const changeSwitcher = panel
    .getByRole('group', { name: 'Shortcut to switch accounts' })
    .getByRole('button', { name: 'Change' });
  const switcherRecent = panel
    .getByRole('radiogroup', { name: 'Order when switching accounts' })
    .getByRole('radio', { name: 'Most recent first' });
  const greeting = panel.getByRole('group', { name: 'Automatic relaunch' }).getByRole('switch');
  // The wake setting only exists where the Mac can be woken (macOS) and comes after the greeting,
  // followed by its "remove the permission" button when that permission is already in place.
  const wakeStops: Locator[] = [];
  for (const stop of [
    panel.getByTestId('wake-mac'),
    panel.getByRole('button', { name: 'Remove the permission' }),
  ]) {
    if ((await stop.count()) > 0) wakeStops.push(stop);
  }
  const close = panel.getByRole('button', { name: 'Close' });
  await expect(languageSystem).toBeFocused();

  await sidebar.keyboard.press('Tab');
  await expect(themeSystem).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(accountName).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(accountColor).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(sidebarFull).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(change).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(changeLayout).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(changeSwitcher).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(switcherRecent).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(greeting).toBeFocused();
  for (const stop of wakeStops) {
    await sidebar.keyboard.press('Tab');
    await expect(stop).toBeFocused();
  }
  // Wraps to the first stop in the DOM (the close button) instead of leaving the dialog.
  await sidebar.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(languageSystem).toBeFocused();

  // Same the other way around.
  await sidebar.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();
  for (const stop of [...wakeStops].reverse()) {
    await sidebar.keyboard.press('Shift+Tab');
    await expect(stop).toBeFocused();
  }
  await sidebar.keyboard.press('Shift+Tab');
  await expect(greeting).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(switcherRecent).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(changeSwitcher).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(changeLayout).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(change).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(sidebarFull).toBeFocused();
  await sidebar.keyboard.press('Shift+Tab');
  await expect(accountColor).toBeFocused();
});

test('arrow keys move the selection within a group', async ({ launch }) => {
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const theme = panel.getByRole('radiogroup', { name: 'Theme' });
  // Opening the panel auto-focuses Language/System itself (see Settings.tsx); wait for that to
  // land before moving focus to Theme ourselves, or the two races on a slow runner and the
  // panel's own focus can land second, pulling focus back to Language right after this does.
  await expect(
    panel.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', { name: 'System' })
  ).toBeFocused();
  // Focus the Theme group directly (the Tab handoff from Language is its own test, above).
  await theme.getByRole('radio', { name: 'System' }).focus();

  // THEMES is ['system', 'light', 'dark']: System (checked, focused) -> ArrowLeft wraps to Dark.
  await sidebar.keyboard.press('ArrowLeft');
  const dark = theme.getByRole('radio', { name: 'Dark' });
  await expect(dark).toHaveAttribute('aria-checked', 'true');
  await expect(dark).toBeFocused();
  await expect
    .poll(() => sidebar.evaluate(() => document.documentElement.dataset.theme))
    .toBe('dark');

  await sidebar.keyboard.press('ArrowRight');
  const system = theme.getByRole('radio', { name: 'System' });
  await expect(system).toHaveAttribute('aria-checked', 'true');
  await expect(system).toBeFocused();
});

test('picking a language switches the interface immediately, no restart needed', async ({
  launch,
}) => {
  const { sidebar } = await launch(); // English by default
  const panel = await openSettings(sidebar);
  await panel
    .getByRole('radiogroup', { name: 'Language' })
    .getByRole('radio', { name: 'Français' })
    .click();

  await expect(sidebar.getByRole('button', { name: '+ Ajouter un compte' })).toBeVisible();
  await expect(sidebar.locator('html')).toHaveAttribute('lang', 'fr');
  // The panel (found without relying on its, now French, accessible name) stays open, with the
  // new choice marked.
  await expect(
    panel.getByRole('radiogroup', { name: 'Langue' }).getByRole('radio', { name: 'Français' })
  ).toHaveAttribute('aria-checked', 'true');
});

test('picking "System" again drops the override', async ({ launch }) => {
  const { sidebar } = await launch({ lang: 'fr-FR' });
  const panel = await openSettings(sidebar);
  await panel
    .getByRole('radiogroup', { name: 'Langue' })
    .getByRole('radio', { name: 'English' })
    .click();
  await expect(sidebar.locator('html')).toHaveAttribute('lang', 'en');

  await panel
    .getByRole('radiogroup', { name: 'Language' })
    .getByRole('radio', { name: 'System' })
    .click();
  // Back to the system language (French, per the `lang` launch option).
  await expect(sidebar.locator('html')).toHaveAttribute('lang', 'fr');
});

test('picking a theme sets nativeTheme.themeSource, the switch Electron uses app-wide', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const panel = await openSettings(sidebar);

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'Dark' })
    .click();
  await expect.poll(() => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark');

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'Light' })
    .click();
  await expect.poll(() => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('light');

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'System' })
    .click();
  await expect
    .poll(() => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource))
    .toBe('system');
});

test('an explicit Light/Dark choice repaints the interface on its own', async ({ launch }) => {
  // Not every platform reliably carries nativeTheme's override into this window's own
  // `prefers-color-scheme` (see styles.css); `data-theme` is what actually repaints the sidebar,
  // so this is checked directly rather than assumed from nativeTheme.themeSource alone.
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const bg = () => sidebar.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const before = await bg();

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'Dark' })
    .click();
  await expect(sidebar.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(bg).not.toBe(before);

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'Light' })
    .click();
  await expect(sidebar.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect.poll(bg).toBe(before);

  await panel
    .getByRole('radiogroup', { name: 'Theme' })
    .getByRole('radio', { name: 'System' })
    .click();
  // 'system' leaves the choice to the OS/prefers-color-scheme: no attribute override.
  await expect(sidebar.locator('html')).not.toHaveAttribute('data-theme');
});

test('language and theme survive a restart', async ({ launch }) => {
  const first = await launch();
  const firstPanel = await openSettings(first.sidebar);
  await firstPanel
    .getByRole('radiogroup', { name: 'Language' })
    .getByRole('radio', { name: 'Français' })
    .click();
  await firstPanel
    .getByRole('radiogroup', { name: 'Thème' })
    .getByRole('radio', { name: 'Sombre' })
    .click();
  await first.app.close();

  const second = await launch();
  await expect(second.sidebar.locator('html')).toHaveAttribute('lang', 'fr');
  await expect
    .poll(() => second.app.evaluate(({ nativeTheme }) => nativeTheme.themeSource))
    .toBe('dark');
  const panel = await openSettings(second.sidebar);
  await expect(
    panel.getByRole('radiogroup', { name: 'Langue' }).getByRole('radio', { name: 'Français' })
  ).toHaveAttribute('aria-checked', 'true');
  await expect(
    panel.getByRole('radiogroup', { name: 'Thème' }).getByRole('radio', { name: 'Sombre' })
  ).toHaveAttribute('aria-checked', 'true');
});

test('reachable from the application menu, under ⌘, / Ctrl,', async ({ launch }) => {
  // The OS-level key binding itself can't be exercised from here (simulating a real ⌘/Ctrl
  // keypress doesn't reach native menu accelerators in this environment, headless or not — a
  // limitation of the test environment, not of the menu), so this drives the menu item directly,
  // the way Electron itself would once the accelerator fires.
  const { app, sidebar } = await launch();
  const found = await app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+,');
      if (hit) return { parent: item.label, label: hit.label };
    }
    return null;
  });
  // macOS: the app's own menu (labeled after the app, not "File"); elsewhere: File.
  const expectedParent =
    process.platform === 'darwin' ? await app.evaluate(({ app }) => app.name) : 'File';
  expect(found).toEqual({ parent: expectedParent, label: 'Settings' });

  await app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+,');
      if (hit) hit.click();
    }
  });
  await expect(sidebar.locator('[role="dialog"]')).toBeVisible();
});

// Native side: the service pages are separate views placed by the main process (see grid.spec.ts),
// stacked above the window's own page — so the dialog, drawn in that page, can only cover them if
// main hides those views while it's open.
const nativeViewsVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) =>
    (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).map((v) =>
      (v as unknown as { getVisible(): boolean }).getVisible()
    )
  );

test('opening Settings hides the service pages, so the dialog covers them too', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Gemini');
  // Grid layout, so both pages are visible at once (Single only shows the active one).
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect.poll(() => nativeViewsVisible(app)).toEqual([true, true]);

  const panel = await openSettings(sidebar);
  await expect(panel).toBeVisible();
  await expect.poll(() => nativeViewsVisible(app)).toEqual([false, false]);

  await sidebar.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect.poll(() => nativeViewsVisible(app)).toEqual([true, true]);
});

test.describe('automatic relaunch', () => {
  test('is off by default, and each account of a service that can has its own switch', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await addAccount(sidebar, 'Claude');
    const panel = await openSettings(sidebar);
    const switches = panel.getByRole('group', { name: 'Automatic relaunch' }).getByRole('switch');
    await expect(switches).toHaveCount(2);
    await expect(switches.first()).toHaveAttribute('aria-checked', 'false');
    await expect(switches.last()).toHaveAttribute('aria-checked', 'false');
  });

  test('a service that cannot be written to by itself has no switch', async ({ launch }) => {
    const { sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    const panel = await openSettings(sidebar);
    // Only the Claude account of the first launch.
    await expect(
      panel.getByRole('group', { name: 'Automatic relaunch' }).getByRole('switch')
    ).toHaveCount(1);
  });

  test('is ticked and unticked from the keyboard, and kept for the next launch', async ({
    launch,
    userDataDir,
  }) => {
    const first = await launch();
    const panel = await openSettings(first.sidebar);
    const greeting = panel.getByRole('group', { name: 'Automatic relaunch' }).getByRole('switch');
    await greeting.focus();
    await first.sidebar.keyboard.press('Space');
    await expect(greeting).toHaveAttribute('aria-checked', 'true');
    await first.app.close();

    const saved = parseState(
      JSON.parse(fs.readFileSync(path.join(userDataDir, 'state.json'), 'utf8'))
    );
    expect(saved.accounts.map((a) => a.autoGreeting)).toEqual([true]);

    const second = await launch();
    const again = (await openSettings(second.sidebar))
      .getByRole('group', { name: 'Automatic relaunch' })
      .getByRole('switch');
    await expect(again).toHaveAttribute('aria-checked', 'true');
    await again.click();
    await expect(again).toHaveAttribute('aria-checked', 'false');
  });
});

test.describe('accounts', () => {
  const sidebarColor = (sidebar: Page) =>
    sidebar
      .locator('.account .dot')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const rgb = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
  };

  test('lists every account with its name and its colors', async ({ launch }) => {
    const { sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    const panel = await openSettings(sidebar);
    const rows = panel.locator('.accounts-settings > li');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('input.name-field')).toHaveValue('Claude 1');
    await expect(rows.nth(1).locator('input.name-field')).toHaveValue('ChatGPT 1');
    await expect(rows.nth(0).getByRole('radio')).toHaveCount(8);
    await expect(rows.nth(0).getByRole('radio', { checked: true })).toHaveCount(1);
  });

  test('a color picked here is the account color at once', async ({ launch }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar);
    const swatch = panel.locator('.accounts-settings li').first().locator('.swatch').nth(5);
    const color = (await swatch.getAttribute('data-color')) as string;
    await swatch.click();
    await expect(swatch).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => sidebarColor(sidebar)).toBe(rgb(color));
    // the dialog stays open: nothing here needs a button to confirm
    await expect(panel).toBeVisible();
  });

  test('Enter or leaving the field renames; an empty name and Escape give the name back', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar);
    const field = panel.locator('input.name-field').first();

    await field.fill('Perso');
    await field.press('Enter');
    await expect.poll(() => accountNames(sidebar)).toEqual(['Perso']);

    await field.fill('Work');
    await panel.getByRole('heading', { name: 'Settings' }).click();
    await expect.poll(() => accountNames(sidebar)).toEqual(['Work']);

    await field.fill('   ');
    await field.press('Enter');
    await expect(field).toHaveValue('Work');
    await expect.poll(() => accountNames(sidebar)).toEqual(['Work']);

    await field.fill('Nope');
    await field.press('Escape');
    await expect(field).toHaveValue('Work');
    // Escape here does not close the dialog
    await expect(panel).toBeVisible();
    expect(await accountNames(sidebar)).toEqual(['Work']);
  });
});
