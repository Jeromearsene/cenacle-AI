import { createShortcutHint, shortcutModifierFor } from '../src/main/shortcut-hint';
import { accountShortcutLabel, MAX_ACCOUNT_SHORTCUTS } from '../src/shared/shortcuts';
import { addAccount, expect, test, waitForServices } from './fixtures';

const key = (type: 'keyDown' | 'keyUp', k: string, isAutoRepeat = false) => ({
  type,
  key: k,
  isAutoRepeat,
});

test.describe('shortcut numbers (⌘ / Ctrl held)', () => {
  test('labels: ⌘n on macOS, Ctrl+n elsewhere, nothing beyond 9', () => {
    expect(accountShortcutLabel(0, true)).toBe('⌘1');
    expect(accountShortcutLabel(8, false)).toBe('Ctrl+9');
    expect(accountShortcutLabel(MAX_ACCOUNT_SHORTCUTS, true)).toBeNull();
    expect(accountShortcutLabel(-1, true)).toBeNull();
    expect(shortcutModifierFor('darwin')).toBe('Meta');
    expect(shortcutModifierFor('win32')).toBe('Control');
    expect(shortcutModifierFor('linux')).toBe('Control');
  });

  test.describe('detecting that the key is held', () => {
    function setup() {
      const changes: boolean[] = [];
      const hint = createShortcutHint({ modifier: 'Control', onChange: (v) => changes.push(v) });
      return { hint, changes };
    }

    test('shows as soon as the key goes down, hides on release', () => {
      const { hint, changes } = setup();
      hint.handleInput(key('keyDown', 'Control'));
      expect(changes).toEqual([true]);
      hint.handleInput(key('keyUp', 'Control'));
      expect(changes).toEqual([true, false]);
    });

    test('ignores other keys and auto-repeat', () => {
      const { hint, changes } = setup();
      hint.handleInput(key('keyDown', 'a'));
      hint.handleInput(key('keyDown', 'Shift'));
      hint.handleInput(key('keyDown', 'Control', true));
      expect(changes).toEqual([]);
      hint.handleInput(key('keyDown', 'Control'));
      hint.handleInput(key('keyDown', 'Control', true));
      expect(changes).toEqual([true]);
    });

    test('reset (window loses focus) hides', () => {
      const { hint, changes } = setup();
      hint.handleInput(key('keyDown', 'Control'));
      hint.reset();
      expect(changes).toEqual([true, false]);
      hint.reset(); // no effect: already hidden
      expect(changes).toEqual([true, false]);
    });
  });

  test('the interface shows the numbers while the key is held inside a page', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    await expect(sidebar.locator('#accounts .account')).toHaveCount(2);

    const modifier = shortcutModifierFor(process.platform);
    const ids = await waitForServices(app, new URL(service.url).origin, 2);
    const send = (type: string) =>
      app.evaluate(
        ({ webContents }, { id, type, modifier }) =>
          webContents
            .fromId(id)
            ?.emit('before-input-event', { preventDefault() {} }, { type, key: modifier }),
        { id: ids[0], type, modifier }
      );

    const label = (n: number) => accountShortcutLabel(n - 1, process.platform === 'darwin');
    await expect(sidebar.locator('#accounts .shortcut')).toHaveCount(0);

    await send('keyDown');
    await expect(sidebar.locator('#accounts .shortcut')).toHaveText([
      label(1) as string,
      label(2) as string,
    ]);
    // also in grid mode, above each page
    await sidebar.getByRole('radio', { name: 'Grid' }).click();
    await expect(sidebar.locator('.cell-head .shortcut')).toHaveText([
      label(1) as string,
      label(2) as string,
    ]);

    await send('keyUp');
    await expect(sidebar.locator('.shortcut')).toHaveCount(0);
  });
});
