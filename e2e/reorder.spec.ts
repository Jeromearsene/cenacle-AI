import type { ElectronApplication, Page } from '@playwright/test';
import { shortcutModifierFor } from '../src/main/shortcut-hint';
import { moveAccount, reorderSlot, stepSlot } from '../src/shared/account-order';
import { displayOrder, moveGroup } from '../src/shared/provider-view';
import { accountShortcutLabel } from '../src/shared/shortcuts';
import type { Account, ProviderInfo } from '../src/shared/types';
import { accountNames, addAccount, expect, test, waitForServices } from './fixtures';

const acc = (id: string, provider = 'claude'): Account => ({
  id,
  name: id,
  color: '#d97757',
  provider,
});
const ids = (list: Account[] | null) => list?.map((a) => a.id);

test.describe('account order (without launching the app)', () => {
  const list = [acc('a'), acc('b'), acc('c')];

  test('moves an account before or after another one', () => {
    expect(ids(moveAccount(list, 'a', 'c', false))).toEqual(['b', 'a', 'c']);
    expect(ids(moveAccount(list, 'a', 'c', true))).toEqual(['b', 'c', 'a']);
    expect(ids(moveAccount(list, 'c', 'a', false))).toEqual(['c', 'a', 'b']);
  });

  test('does not change the list for a no-op or an unknown account', () => {
    expect(moveAccount(list, 'a', 'a', true)).toBeNull();
    expect(moveAccount(list, 'a', 'b', false)).toBeNull(); // already just before b
    expect(moveAccount(list, 'b', 'a', true)).toBeNull(); // already just after a
    expect(moveAccount(list, 'x', 'a', true)).toBeNull();
    expect(moveAccount(list, 'a', 'x', true)).toBeNull();
    expect(ids(list)).toEqual(['a', 'b', 'c']); // the input is left alone
  });

  test('a filtered list moves relative to what is shown', () => {
    const all = [acc('a'), acc('g1', 'gemini'), acc('b'), acc('g2', 'gemini')];
    const shown = all.filter((a) => a.provider === 'claude');
    const slot = stepSlot(all, shown, 'manual', 'a', 1);
    expect(slot).toEqual({ targetId: 'b', after: true });
    expect(ids(moveAccount(all, 'a', 'b', true))).toEqual(['g1', 'b', 'a', 'g2']);
  });

  test('grouped by service: an account stays inside its group', () => {
    const all = [acc('a'), acc('b'), acc('g1', 'gemini')];
    expect(reorderSlot(all, all, 'provider', 'a', 'g1', true)).toBeNull();
    expect(reorderSlot(all, all, 'provider', 'a', 'b', true)).toEqual({
      targetId: 'b',
      after: true,
    });
    expect(stepSlot(all, all, 'provider', 'b', 1)).toBeNull(); // the next row is another group
  });

  test('stepping past either end does nothing', () => {
    expect(stepSlot(list, list, 'manual', 'a', -1)).toBeNull();
    expect(stepSlot(list, list, 'manual', 'c', 1)).toBeNull();
  });
});

test.describe('order of the groups (without launching the app)', () => {
  const providers: ProviderInfo[] = [
    { id: 'claude', label: 'Claude' },
    { id: 'chatgpt', label: 'ChatGPT' },
    { id: 'gemini', label: 'Gemini' },
  ];
  const list = [acc('c1'), acc('g1', 'chatgpt'), acc('c2')];
  const grouped = { filter: null, sort: 'provider' as const };

  test('the numbers follow the view, and a filter does not change them', () => {
    expect(ids(displayOrder(list, providers, { filter: null, sort: 'manual' }))).toEqual([
      'c1',
      'g1',
      'c2',
    ]);
    expect(ids(displayOrder(list, providers, grouped))).toEqual(['c1', 'c2', 'g1']);
    expect(ids(displayOrder(list, providers, { ...grouped, filter: 'chatgpt' }))).toEqual([
      'c1',
      'c2',
      'g1',
    ]);
  });

  test('a moved group keeps its place, whatever happens inside it', () => {
    const groups = moveGroup(list, providers, grouped, 'chatgpt', 'claude', false);
    expect(groups).toEqual(['chatgpt', 'claude', 'gemini']);
    const view = { ...grouped, groups: groups ?? [] };
    expect(ids(displayOrder(list, providers, view))).toEqual(['g1', 'c1', 'c2']);
    const moved = moveAccount(list, 'c2', 'c1', false) ?? [];
    expect(ids(displayOrder(moved, providers, view))).toEqual(['g1', 'c2', 'c1']);
  });

  test('a move that shows no difference is not one', () => {
    expect(moveGroup(list, providers, grouped, 'claude', 'claude', true)).toBeNull();
    expect(moveGroup(list, providers, grouped, 'claude', 'chatgpt', false)).toBeNull();
    // Gemini has no account
    expect(moveGroup(list, providers, grouped, 'gemini', 'claude', false)).toBeNull();
  });
});

/** Press on a row, move in small steps to the lower half of another row, release. */
async function dragRow(sidebar: Page, from: number, to: number, half: 'upper' | 'lower') {
  const rows = sidebar.locator('#accounts .account');
  const a = await rows.nth(from).boundingBox();
  const b = await rows.nth(to).boundingBox();
  if (!a || !b) throw new Error('account rows not visible');
  const y = half === 'upper' ? b.y + b.height * 0.2 : b.y + b.height * 0.8;
  await sidebar.mouse.move(a.x + 40, a.y + a.height / 2);
  await sidebar.mouse.down();
  await sidebar.mouse.move(a.x + 40, y, { steps: 12 });
  return { drop: () => sidebar.mouse.up(), y };
}

test('dragging an account in the list reorders it, and the order is kept', async ({ launch }) => {
  const first = await launch();
  await addAccount(first.sidebar, 'Claude');
  await addAccount(first.sidebar, 'ChatGPT');
  await expect
    .poll(() => accountNames(first.sidebar))
    .toEqual(['Claude 1', 'Claude 2', 'ChatGPT 1']);

  // a line shows where the account would land, and nothing moves until the drop
  const { drop } = await dragRow(first.sidebar, 0, 2, 'lower');
  await expect(first.sidebar.locator('.drop-line[data-edge="after"]')).toHaveCount(1);
  expect(await accountNames(first.sidebar)).toEqual(['Claude 1', 'Claude 2', 'ChatGPT 1']);
  await drop();

  await expect
    .poll(() => accountNames(first.sidebar))
    .toEqual(['Claude 2', 'ChatGPT 1', 'Claude 1']);
  await expect(first.sidebar.locator('.drop-line')).toHaveCount(0);

  await first.app.close();
  const second = await launch();
  await expect
    .poll(() => accountNames(second.sidebar))
    .toEqual(['Claude 2', 'ChatGPT 1', 'Claude 1']);
});

test('Escape cancels a drag; a drop on the upper half goes before the row', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  await addAccount(sidebar, 'Claude');
  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 1', 'Claude 2', 'Claude 3']);

  await dragRow(sidebar, 2, 0, 'upper');
  await expect(sidebar.locator('.drop-line[data-edge="before"]')).toHaveCount(1);
  await sidebar.keyboard.press('Escape');
  await sidebar.mouse.up();
  expect(await accountNames(sidebar)).toEqual(['Claude 1', 'Claude 2', 'Claude 3']);

  const { drop } = await dragRow(sidebar, 2, 0, 'upper');
  await drop();
  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 3', 'Claude 1', 'Claude 2']);
});

test('a plain click still selects an account', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  await sidebar.locator('#accounts .account').first().click();
  await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
  expect(await accountNames(sidebar)).toEqual(['Claude 1', 'Claude 2']);
});

test('Alt+Arrow moves the focused account one place and keeps its focus', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  await addAccount(sidebar, 'Claude');
  const row = sidebar.locator('#accounts .account', { hasText: 'Claude 3' });
  await row.focus();

  await sidebar.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 1', 'Claude 3', 'Claude 2']);
  await expect(row).toBeFocused();

  await sidebar.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 3', 'Claude 1', 'Claude 2']);
  await sidebar.keyboard.press('Alt+ArrowUp'); // already first: nothing happens
  expect(await accountNames(sidebar)).toEqual(['Claude 3', 'Claude 1', 'Claude 2']);
});

/** The account names in the order of their ⌘1…⌘9 entries in the "Accounts" menu. */
const menuNames = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) =>
    (Menu.getApplicationMenu()?.items ?? [])
      .flatMap((item) => item.submenu?.items ?? [])
      .filter((item) => /^CmdOrCtrl\+[1-9]$/.test(item.accelerator ?? ''))
      .map((item) => item.label)
  );

test('grouped view: the numbers follow the order shown, and groups can be moved', async ({
  launch,
}) => {
  const first = await launch();
  const { sidebar, app } = first;
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Claude');
  await expect.poll(() => menuNames(app)).toEqual(['Claude 1', 'ChatGPT 1', 'Claude 2']);

  await sidebar.getByRole('radio', { name: 'Grouped' }).click();
  await expect.poll(() => menuNames(app)).toEqual(['Claude 1', 'Claude 2', 'ChatGPT 1']);

  // drag the ChatGPT header onto the first Claude account
  const head = sidebar.locator('#accounts .group-head', { hasText: 'ChatGPT' });
  const from = await head.boundingBox();
  const to = await sidebar.locator('#accounts .account').first().boundingBox();
  if (!from || !to) throw new Error('rows not visible');
  await sidebar.mouse.move(from.x + 30, from.y + from.height / 2);
  await sidebar.mouse.down();
  await sidebar.mouse.move(to.x + 30, to.y + to.height / 2, { steps: 12 });
  await expect(sidebar.locator('.drop-line[data-edge="before"]')).toHaveCount(1);
  await sidebar.mouse.up();

  const moved = ['ChatGPT 1', 'Claude 1', 'Claude 2'];
  await expect.poll(() => accountNames(sidebar)).toEqual(moved);
  await expect.poll(() => menuNames(app)).toEqual(moved);

  await app.close();
  const second = await launch();
  await expect.poll(() => accountNames(second.sidebar)).toEqual(moved);

  // the keyboard moves it back, and the header keeps the focus
  const again = second.sidebar.locator('#accounts .group-head', { hasText: 'ChatGPT' });
  await again.focus();
  await second.sidebar.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => menuNames(second.app)).toEqual(['Claude 1', 'Claude 2', 'ChatGPT 1']);
  await expect(again).toBeFocused();
});

test('grouped view: the numbers shown while ⌘ / Ctrl is held go down the list in order', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Claude');
  await sidebar.getByRole('radio', { name: 'Grouped' }).click();

  const [id] = await waitForServices(app, new URL(service.url).origin, 3);
  const send = (type: 'keyDown' | 'keyUp') =>
    app.evaluate(
      ({ webContents }, { id, type, key }) =>
        webContents.fromId(id)?.emit('before-input-event', { preventDefault() {} }, { type, key }),
      { id: id as number, type, key: shortcutModifierFor(process.platform) }
    );
  await send('keyDown');
  const isMac = process.platform === 'darwin';
  await expect(sidebar.locator('#accounts .shortcut')).toHaveText(
    [0, 1, 2].map((i) => accountShortcutLabel(i, isMac) as string)
  );
  await send('keyUp');
  await expect(sidebar.locator('#accounts .shortcut')).toHaveCount(0);
});
