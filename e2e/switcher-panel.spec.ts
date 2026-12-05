import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { createSwitcherSession, switcherKey } from '../src/main/switcher-session';
import { heldKeys } from '../src/shared/shortcuts';
import { addAccount, expect, test } from './fixtures';

test.describe('a switch with the shortcut held (pure logic)', () => {
  // Fake timer: fired by hand.
  function setup() {
    const log: string[] = [];
    const timers = new Map<number, () => void>();
    let next = 1;
    const session = createSwitcherSession({
      onPanel: (p) => log.push(`panel ${p.selectedId} [${p.ids.join('')}]`),
      onHide: () => log.push('hide'),
      onCommit: (id) => log.push(`go ${id}`),
      setTimer: (fn) => {
        timers.set(next, fn);
        return next++;
      },
      clearTimer: (t) => timers.delete(t as number),
    });
    const elapse = () => {
      for (const [id, fn] of [...timers]) {
        timers.delete(id);
        fn();
      }
    };
    return { session, log, elapse };
  }
  const ids = ['a', 'b', 'c', 'd'];

  test('a quick press goes straight on, with no panel', () => {
    const { session, log } = setup();
    session.press(ids, 'a', 1);
    expect(session.active).toBe(true);
    session.commit();
    expect(log).toEqual(['go b']);
    expect(session.active).toBe(false);
  });

  test('holding shows the panel on the selected account, each press moves it, letting go goes', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'b', 1);
    expect(log).toEqual([]);
    elapse();
    expect(log).toEqual(['panel c [abcd]']);
    session.press(ids, 'b', 1);
    session.press(ids, 'b', 1);
    // loops round to the start
    expect(log.slice(1)).toEqual(['panel d [abcd]', 'panel a [abcd]']);
    session.press(ids, 'b', -1);
    expect(log.at(-1)).toBe('panel d [abcd]');
    session.commit();
    expect(log.slice(-2)).toEqual(['hide', 'go d']);
  });

  test('presses before the panel is up count, and the first one goes the way it was pressed', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'a', -1);
    session.press(ids, 'a', -1);
    expect(log).toEqual([]);
    elapse();
    expect(log).toEqual(['panel c [abcd]']);
  });

  test('cancelling goes nowhere, and a switch that is over cannot be committed again', () => {
    const { session, log, elapse } = setup();
    session.press(ids, 'a', 1);
    elapse();
    session.cancel();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
    session.commit();
    session.cancel();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
    // cancelled before the delay: the timer is gone, the panel never shows
    session.press(ids, 'a', 1);
    session.cancel();
    elapse();
    expect(log).toEqual(['panel b [abcd]', 'hide']);
  });

  test('the mouse selects an account of the list, and nothing else', () => {
    const { session, log, elapse } = setup();
    session.select('c');
    expect(log).toEqual([]);
    session.press(ids, 'a', 1);
    elapse();
    session.select('d');
    session.select('d');
    session.select('zzz');
    expect(log).toEqual(['panel b [abcd]', 'panel d [abcd]']);
    session.commit();
    expect(log.at(-1)).toBe('go d');
  });

  test('nothing to switch to, no switch', () => {
    const { session, log } = setup();
    session.press([], 'a', 1);
    expect(session.active).toBe(false);
    expect(log).toEqual([]);
  });
});

test.describe('the keys of a switch (pure logic)', () => {
  const input = (over: Record<string, unknown>) => ({
    type: 'keyDown',
    key: 'Tab',
    code: 'Tab',
    control: true,
    meta: false,
    alt: false,
    shift: false,
    ...over,
  });
  const ctx = (
    active: boolean,
    isMac = false,
    accelerator = 'CmdOrCtrl+Tab',
    fromPanel = false
  ) => ({
    accelerator,
    reverse: accelerator.includes('Shift') ? null : accelerator.replace('Tab', 'Shift+Tab'),
    isMac,
    active,
    fromPanel,
  });

  test('the shortcut goes on, with Shift it goes back', () => {
    expect(switcherKey(input({}), ctx(false))).toEqual({ action: 'press', step: 1 });
    expect(switcherKey(input({ shift: true }), ctx(false))).toEqual({ action: 'press', step: -1 });
    // on macOS the default is Control, not ⌘
    expect(switcherKey(input({}), ctx(false, true, 'Ctrl+Tab'))).toEqual({
      action: 'press',
      step: 1,
    });
    expect(
      switcherKey(input({ control: false, meta: true }), ctx(false, true, 'Ctrl+Tab'))
    ).toBeNull();
    // another key, or Tab alone: not the shortcut
    expect(switcherKey(input({ code: 'KeyA', key: 'a' }), ctx(false))).toBeNull();
    expect(switcherKey(input({ control: false }), ctx(false))).toBeNull();
  });

  test('a shortcut with Shift already in it has no way back', () => {
    const c = ctx(false, false, 'CmdOrCtrl+Shift+Tab');
    expect(switcherKey(input({ shift: true }), c)).toEqual({ action: 'press', step: 1 });
  });

  test('letting go of the held key ends the switch, but only one that is under way', () => {
    const up = (key: string) => input({ type: 'keyUp', key });
    expect(switcherKey(up('Control'), ctx(true))).toEqual({ action: 'commit' });
    expect(switcherKey(up('Control'), ctx(false))).toBeNull();
    // Shift is not held for the switch to go on, and other keys are not the shortcut's
    expect(switcherKey(up('Shift'), ctx(true))).toBeNull();
    expect(switcherKey(up('Alt'), ctx(true))).toBeNull();
    expect(switcherKey(up('Tab'), ctx(true))).toBeNull();
    // ⌘ is the held key on macOS when the shortcut says so
    expect(switcherKey(up('Meta'), ctx(true, true, 'Ctrl+Tab'))).toBeNull();
    expect(switcherKey(up('Meta'), ctx(true, true, 'CmdOrCtrl+Tab'))).toEqual({
      action: 'commit',
    });
  });

  test('during a switch: Enter goes, Escape cancels, the arrows move once the panel has the focus', () => {
    const k = (code: string, fromPanel = false) =>
      switcherKey(
        input({ code, key: code, control: false }),
        ctx(true, false, undefined, fromPanel)
      );
    expect(k('Enter')).toEqual({ action: 'commit' });
    expect(k('Escape')).toEqual({ action: 'cancel' });
    expect(k('ArrowRight', true)).toEqual({ action: 'press', step: 1 });
    expect(k('ArrowDown', true)).toEqual({ action: 'press', step: 1 });
    expect(k('ArrowLeft', true)).toEqual({ action: 'press', step: -1 });
    expect(k('ArrowUp', true)).toEqual({ action: 'press', step: -1 });
    // in a page, the arrows move its caret: not ours
    expect(k('ArrowRight')).toBeNull();
    // any other key, the modifiers included, is none of the switcher's business
    expect(k('KeyA', true)).toBeNull();
    expect(k('ControlLeft', true)).toBeNull();
    // outside a switch none of these is the switcher's
    const idle = (code: string) =>
      switcherKey(input({ code, key: code, control: false }), ctx(false, false, undefined, true));
    expect(idle('Escape')).toBeNull();
    expect(idle('Enter')).toBeNull();
    expect(idle('ArrowRight')).toBeNull();
  });

  test('the keys held for a shortcut', () => {
    expect(heldKeys('CmdOrCtrl+Tab', false)).toEqual(['Control']);
    expect(heldKeys('CmdOrCtrl+Tab', true)).toEqual(['Meta']);
    expect(heldKeys('Ctrl+Tab', true)).toEqual(['Control']);
    expect(heldKeys('CmdOrCtrl+Alt+Q', false)).toEqual(['Control', 'Alt']);
    expect(heldKeys('CmdOrCtrl+Shift+Tab', false)).toEqual(['Control']);
    expect(heldKeys('F5', false)).toEqual([]);
  });
});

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
        modifiers: modifiers as ('control' | 'shift')[],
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
  await send(app, 'keyDown', 'Right', { to: 'panel' });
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
  await send(app, 'keyDown', 'Escape', { to: 'panel' });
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
  await send(app, 'keyDown', 'Enter', { to: 'panel' });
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
  await hold(app);
  await tab(app);
  await release(app);
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
  await addAccount(sidebar, 'ChatGPT');
  // the menu item, chosen with the mouse, goes straight to the other account
  await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.getMenuItemById('next-account')?.click()
  );
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
});
