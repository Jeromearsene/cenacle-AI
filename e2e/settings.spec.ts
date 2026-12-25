import type { Locator, Page } from '@playwright/test';
import { DEFAULT_SIDEBAR_SHORTCUT, formatAccelerator } from '../src/shared/shortcuts';
import {
  accountNames,
  addAccount,
  expect,
  nativeViewsVisible,
  openSettings,
  readState,
  showAutomationTab,
  showSettingsPage,
  test,
} from './fixtures';

// What only looks at the panel, or leaves it as it found it, shares one app: each step opens it and
// closes it again, so that the next one starts from the same place.
test('the panel: defaults, icons, closing, categories, keyboard and the menu item', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  // Escape only works once the focus has moved into the panel (the listener is attached then), and
  // a runner can be slow to do it: it is waited for.
  const closePanel = async (panel: Locator) => {
    await expect(panel.locator(':focus')).toHaveCount(1);
    await sidebar.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  };
  const CATEGORIES = [
    'General',
    'Display',
    'Layouts',
    'Accounts',
    'Automation',
    'Notifications',
    'Shortcuts',
    'Diagnostics',
  ] as const;
  // The panel opens on the category it was left on: each step says which one it needs.
  await test.step('General is shown first, and each category has its own page', async () => {
    const panel = await openSettings(sidebar);
    const tabs = panel.getByRole('tablist').getByRole('tab');
    await expect(tabs).toHaveText([...CATEGORIES]);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    for (const name of CATEGORIES) {
      await panel.getByRole('tab', { name }).click();
      await expect(panel.getByRole('tabpanel', { name })).toBeVisible();
    }
    await closePanel(panel);
  });
  await test.step('the arrows move through the categories and wrap around', async () => {
    const panel = await openSettings(sidebar, 'general');
    const tab = (name: string) => panel.getByRole('tab', { name });
    await tab('General').focus();

    await sidebar.keyboard.press('ArrowDown');
    await expect(tab('Display')).toBeFocused();
    await expect(tab('Display')).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('radiogroup', { name: 'Sidebar' })).toBeVisible();

    await sidebar.keyboard.press('ArrowUp');
    await sidebar.keyboard.press('ArrowUp');
    await expect(tab('Diagnostics')).toBeFocused();
    await expect(panel.getByTestId('diagnostics-export')).toBeVisible();
    await sidebar.keyboard.press('ArrowDown');
    await expect(tab('General')).toBeFocused();
    await closePanel(panel);
  });
  await test.step('the dialog opens again on the category it was left on', async () => {
    await closePanel(await openSettings(sidebar, 'accounts'));
    const panel = await openSettings(sidebar);
    await expect(panel.getByRole('tab', { name: 'Accounts' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await showSettingsPage(panel, 'general');
    await closePanel(panel);
  });
  await test.step('System is selected by default for both language and theme', async () => {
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
    await closePanel(panel);
  });
  await test.step('each theme, sidebar mode and order is drawn', async () => {
    const panel = await openSettings(sidebar, 'general');
    const drawings = (name: string) =>
      panel.getByRole('radiogroup', { name }).locator('[data-drawing]');
    await expect(drawings('Theme')).toHaveCount(3);
    await showSettingsPage(panel, 'display');
    await expect(drawings('Sidebar')).toHaveCount(3);
    await expect(drawings('Order when switching accounts')).toHaveCount(2);
    await closePanel(panel);
  });
  await test.step('closes on Escape', async () => {
    // Opening moves focus into the panel (openSettings waits for it); also a sign the Escape
    // listener below is now attached. The panel is a full window page now, with no backdrop left
    // outside it to click: the back arrow and Escape are the only ways out.
    const panel = await openSettings(sidebar);
    await sidebar.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });
  await test.step('arrow keys move the selection within a group', async () => {
    // openSettings waits for the panel's own focus to land, which would otherwise race with the
    // one below on a slow runner.
    const panel = await openSettings(sidebar, 'general');
    const theme = panel.getByRole('radiogroup', { name: 'Theme' });
    // Focus the Theme group directly (the Tab handoff to it is its own step, below).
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
    await closePanel(panel);
  });
  await test.step('Tab stays inside the open panel', async () => {
    // One Tab stop for the categories (the selected one) and one for each radio group (roving
    // tabindex). The close button comes first in the DOM.
    const panel = await openSettings(sidebar, 'general');
    const general = panel.getByRole('tab', { name: 'General' });
    const languageSystem = panel.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', {
      name: 'System',
    });
    const themeSystem = panel.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', {
      name: 'System',
    });
    const close = panel.getByRole('button', { name: 'Close' });
    await general.focus();

    for (const stop of [languageSystem, themeSystem, close, general]) {
      await sidebar.keyboard.press('Tab');
      await expect(stop).toBeFocused();
    }
    // Same the other way around.
    for (const stop of [close, themeSystem, languageSystem, general]) {
      await sidebar.keyboard.press('Shift+Tab');
      await expect(stop).toBeFocused();
    }
    await closePanel(panel);
  });
  await test.step('Tab reaches the fields and links of a page', async () => {
    const panel = await openSettings(sidebar, 'accounts');
    const tab = panel.getByRole('tab', { name: 'Accounts' });
    const stops = [
      panel.getByRole('radio', { name: 'Claude 1' }),
      panel.locator('input.name-field'),
      panel.locator('.account-settings .swatch[aria-checked="true"]'),
      panel.getByRole('combobox', { name: 'Resume after an interruption' }),
      panel.locator('.account-settings').getByRole('switch'),
      panel.getByRole('button', { name: 'See how it works' }),
      panel.getByRole('button', { name: 'Notifications of Claude 1: change' }),
      panel.getByRole('button', { name: 'Close' }),
      tab,
    ];
    await tab.focus();
    for (const stop of stops) {
      await sidebar.keyboard.press('Tab');
      await expect(stop).toBeFocused();
    }
    await showSettingsPage(panel, 'general');
    await closePanel(panel);
  });
  await test.step('reachable from the application menu, under ⌘, / Ctrl,', async () => {
    // The OS-level key binding itself can't be exercised from here (simulating a real ⌘/Ctrl
    // keypress doesn't reach native menu accelerators in this environment, headless or not — a
    // limitation of the test environment, not of the menu), so this drives the menu item directly,
    // the way Electron itself would once the accelerator fires.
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
    const dialog = sidebar.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();
    // The Escape listener is attached once the focus has moved into the panel (as in the steps
    // above).
    await expect(dialog.getByRole('tab', { selected: true })).toBeFocused();
    await sidebar.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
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

// The service pages are stacked above the window's own page, so the dialog, drawn in that page, can
// only cover them if main hides their views while it's open.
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

test.describe('shortcuts shown on other pages', () => {
  const mac = process.platform === 'darwin';
  const shown = (accelerator: string) => formatAccelerator(accelerator, mac);

  test('a link leads to the field that changes the shortcut, which then shows everywhere', async ({
    launch,
  }) => {
    const { app, sidebar } = await launch();
    const panel = await openSettings(sidebar, 'display');
    await expect(panel.getByTestId('sidebar-shortcut-shown')).toHaveText(
      shown(DEFAULT_SIDEBAR_SHORTCUT)
    );

    await panel
      .getByRole('button', { name: 'Change the shortcut: Shortcut to switch the sidebar mode' })
      .click();
    await expect(panel.getByRole('tab', { name: 'Shortcuts' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    const field = panel.getByRole('group', { name: 'Shortcut to switch the sidebar mode' });
    const change = field.getByRole('button', { name: 'Change' });
    await expect(change).toBeFocused();
    await change.click();
    await expect(field.getByRole('button', { name: /Press the new shortcut/ })).toBeVisible();
    await app.evaluate(
      ({ BrowserWindow }, mac) =>
        BrowserWindow.getAllWindows()[0]?.webContents.emit(
          'before-input-event',
          { preventDefault() {} },
          {
            type: 'keyDown',
            isAutoRepeat: false,
            code: 'KeyJ',
            alt: true,
            control: !mac,
            meta: mac,
          }
        ),
      mac
    );
    await expect(field.getByTestId('sidebar-shortcut')).toHaveText(shown('CmdOrCtrl+Alt+J'));

    await showSettingsPage(panel, 'display');
    await expect(panel.getByTestId('sidebar-shortcut-shown')).toHaveText(shown('CmdOrCtrl+Alt+J'));
  });

  test('the shortcuts page lists the fixed ones too', async ({ launch }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'shortcuts');
    for (const accelerator of ['CmdOrCtrl+R', 'CmdOrCtrl+Alt+I']) {
      await expect(panel.locator('kbd', { hasText: shown(accelerator) })).not.toHaveCount(0);
    }
  });
});

test('the drawings move when hovered, unless less motion is asked for', async ({ launch }) => {
  const { sidebar } = await launch();
  await sidebar.emulateMedia({ reducedMotion: 'no-preference' });
  const panel = await openSettings(sidebar, 'display');
  const icons = panel.getByRole('radio', { name: 'Icons' });
  const moving = () =>
    icons.locator('.diagram-to-icons').evaluate((el) => getComputedStyle(el).animationName);

  // at rest the drawing is a still picture
  await panel.getByRole('tab', { name: 'Display' }).hover();
  await expect.poll(moving).toBe('none');
  await icons.hover();
  await expect.poll(moving).toBe('diagram-to-icons');

  await sidebar.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(moving).toBe('none');

  // the keys drawn are those of the shortcut in use
  const keys = panel.getByTestId('switcher-drawing').locator('kbd');
  await expect(keys).toHaveCount(2);
  await expect(keys.last()).toHaveText('Tab');
});

test.describe('automatic greeting', () => {
  // One app for the three: the accounts are added one after the other, and the panel is opened again
  // after each to look at what it shows.
  test('the switches and the list follow the accounts', async ({ launch }) => {
    const { sidebar } = await launch();
    const switches = (panel: Locator) =>
      panel.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch');
    const closePanel = async (panel: Locator) => {
      // Escape only works once the focus has moved into the panel
      await expect(panel.locator(':focus')).toHaveCount(1);
      await sidebar.keyboard.press('Escape');
      await expect(panel).toBeHidden();
    };

    await test.step('is off by default, for the Claude account of the first launch', async () => {
      const panel = await openSettings(sidebar, 'automation');
      await showAutomationTab(panel, 'greeting');
      await expect(switches(panel)).toHaveCount(1);
      await expect(switches(panel).first()).toHaveAttribute('aria-checked', 'false');
      await closePanel(panel);
    });

    await test.step('a service that cannot be written to by itself has no switch', async () => {
      await addAccount(sidebar, 'ChatGPT');
      const panel = await openSettings(sidebar, 'automation');
      await showAutomationTab(panel, 'greeting');
      await expect(switches(panel)).toHaveCount(1);

      // the accounts one at a time, with their name and their color
      await showSettingsPage(panel, 'accounts');
      const picker = panel.getByRole('radiogroup', { name: 'Account being set' });
      await expect(picker.getByRole('radio')).toHaveText(['Claude 1', 'ChatGPT 1']);
      await expect(picker.locator('.provider-logo img')).toHaveCount(2);
      const card = panel.locator('.account-settings');
      await expect(card.locator('input.name-field')).toHaveValue('Claude 1');
      await expect(card.locator('.swatch')).toHaveCount(8);
      await expect(card.locator('.swatch[aria-checked="true"]')).toHaveCount(1);
      await expect(card.getByRole('switch')).toHaveCount(1);
      await expect(card.getByRole('combobox')).toHaveCount(1);
      // the arrows pick the next account; a service that cannot says why
      await picker.getByRole('radio', { name: 'Claude 1' }).focus();
      await sidebar.keyboard.press('ArrowRight');
      await expect(picker.getByRole('radio', { name: 'ChatGPT 1' })).toBeFocused();
      await expect(card.locator('input.name-field')).toHaveValue('ChatGPT 1');
      await expect(card.getByRole('switch')).toHaveCount(0);
      await expect(card.getByRole('combobox')).toHaveCount(0);
      await expect(card).toContainText('Only Claude accounts can resume or greet by themselves.');
      await closePanel(panel);
    });

    await test.step('each account of a service that can has its own switch', async () => {
      await addAccount(sidebar, 'Claude');
      const panel = await openSettings(sidebar, 'automation');
      await showAutomationTab(panel, 'greeting');
      await expect(switches(panel)).toHaveCount(2);
      await expect(switches(panel).first()).toHaveAttribute('aria-checked', 'false');
      await expect(switches(panel).last()).toHaveAttribute('aria-checked', 'false');
      // the lists of both tabs show the service of each account
      await expect(switches(panel).locator('.provider-logo img')).toHaveCount(2);
      await showAutomationTab(panel, 'resume');
      await expect(panel.locator('div:has(> [data-effective]) .provider-logo img')).toHaveCount(2);
    });
  });

  test('the page explains what goes out when the quota comes back, in order', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'automation');
    await panel.getByRole('button', { name: /What goes out when the quota comes back/ }).click();
    const how = panel.getByTestId(/^send-how-/);
    await expect(how).toHaveCount(3);
    await expect(how.nth(0)).toContainText('Scheduled message');
    await expect(how.nth(0)).toContainText('managed from that header');
    await expect(how.nth(1)).toContainText('Resume');
    await expect(how.nth(2)).toContainText('Greeting');
  });

  test('is ticked and unticked from the keyboard, and kept for the next launch', async ({
    launch,
    userDataDir,
  }) => {
    const first = await launch();
    const panel = await openSettings(first.sidebar, 'automation');
    await showAutomationTab(panel, 'greeting');
    const greeting = panel.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch');
    await greeting.focus();
    await first.sidebar.keyboard.press('Space');
    await expect(greeting).toHaveAttribute('aria-checked', 'true');
    await first.app.close();

    const saved = readState(userDataDir);
    expect(saved.accounts.map((a) => a.autoGreeting)).toEqual([true]);

    const second = await launch();
    const reopened = await openSettings(second.sidebar, 'automation');
    await showAutomationTab(reopened, 'greeting');
    const again = reopened.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch');
    await expect(again).toHaveAttribute('aria-checked', 'true');
    await again.click();
    await expect(again).toHaveAttribute('aria-checked', 'false');
  });

  test('the card of an account has the same switch, and leads to the explanations', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'accounts');
    const onCard = panel.getByRole('switch', { name: 'Claude 1 · Greet when the quota resets' });
    await onCard.click();
    await expect(onCard).toHaveAttribute('aria-checked', 'true');

    await panel.getByRole('button', { name: 'See how it works' }).click();
    const automation = panel.getByRole('tab', { name: 'Automation' });
    await expect(automation).toBeFocused();
    await expect(automation).toHaveAttribute('aria-selected', 'true');
    await expect(
      panel.getByRole('group', { name: 'Automatic greeting' }).getByRole('switch')
    ).toHaveAttribute('aria-checked', 'true');
    // the link came for the explanations: they are open
    await expect(
      panel.getByRole('button', { name: 'How it works, and good to know' })
    ).toHaveAttribute('aria-expanded', 'true');
  });

  test('the card of an account chooses its resume too', async ({ launch }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'accounts');
    const resume = panel.getByRole('combobox', { name: 'Resume after an interruption' });
    await expect(resume).toHaveValue('default');
    await expect(resume.locator('option').first()).toHaveText('Default (ask me)');
    await resume.selectOption('auto');

    // the same choice as on the Automation page
    await showSettingsPage(panel, 'automation');
    const choices = panel.getByRole('radiogroup', { name: 'Claude 1 · resume' });
    await expect(choices.getByRole('radio', { name: 'Automatic' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await choices.getByRole('radio', { name: 'Default' }).click();
    await showSettingsPage(panel, 'accounts');
    await expect(resume).toHaveValue('default');
  });

  test('the Automation page has a tab per subject, moved through with the arrows', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'automation');
    const tabs = panel.getByRole('tablist', { name: 'Automation' }).getByRole('tab');
    // the wake is only there on a Mac
    await expect(tabs).toHaveText(
      process.platform === 'darwin'
        ? ['Resume', 'Greeting', 'Wake the Mac']
        : ['Resume', 'Greeting']
    );
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await tabs.first().focus();
    await sidebar.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('tabpanel', { name: 'Greeting' })).toBeVisible();
    await sidebar.keyboard.press('ArrowLeft');
    await expect(tabs.first()).toBeFocused();
    await expect(panel.getByRole('radiogroup', { name: 'By default' })).toBeVisible();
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

  // One app for both: the color is picked, then the name is edited, in the same open panel.
  test('a color picked here is the account color at once, and the name is edited like in the sidebar', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'accounts');
    const swatch = panel.locator('.account-settings .swatch').nth(5);
    const color = (await swatch.getAttribute('data-color')) as string;
    await swatch.click();
    await expect(swatch).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => sidebarColor(sidebar)).toBe(rgb(color));
    // the dialog stays open: nothing here needs a button to confirm
    await expect(panel).toBeVisible();

    // the name, in the same panel
    const field = panel.locator('input.name-field').first();

    await field.fill('Perso');
    await field.press('Enter');
    await expect.poll(() => accountNames(sidebar)).toEqual(['Perso']);

    // Tab leaves the field like a click elsewhere would, without depending on where the pointer
    // lands (the click on the heading failed once on the macOS runner)
    await field.fill('Work');
    await field.press('Tab');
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

test('the header of Settings leaves room for the window buttons of macOS', async ({ launch }) => {
  test.skip(process.platform !== 'darwin', 'only macOS draws its window buttons over the page');
  const { sidebar } = await launch();
  const panel = await openSettings(sidebar);
  const back = await panel.getByRole('button', { name: 'Close' }).boundingBox();
  // the three buttons start at x = 14 and end before x = 70
  expect(back?.x).toBeGreaterThan(70);
});
