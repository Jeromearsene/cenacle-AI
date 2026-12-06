import type { ElectronApplication } from '@playwright/test';
import { defaultState, parseState } from '../src/main/state';
import {
  isSwitcherOrder,
  parseRecent,
  recentOrder,
  stepAccount,
  touchRecent,
} from '../src/shared/switcher';
import { addAccount, expect, test } from './fixtures';

test.describe('the order of the shortcut to the next account (pure logic)', () => {
  test('an account that was just used goes first, wherever it was, once', () => {
    expect(touchRecent([], 'a')).toEqual(['a']);
    expect(touchRecent(['b', 'a', 'c'], 'a')).toEqual(['a', 'b', 'c']);
    expect(touchRecent(['b', 'c'], 'a')).toEqual(['a', 'b', 'c']);
    // it never grows without limit
    const many = Array.from({ length: 300 }, (_, i) => `id${i}`);
    expect(touchRecent(many, 'new')).toHaveLength(100);
    expect(touchRecent(many, 'new')[0]).toBe('new');
  });

  test('the active account first, then the most recently used, then the ones never used', () => {
    const ids = ['a', 'b', 'c', 'd'];
    // never used: the order of the list, the active account first
    expect(recentOrder(ids, [], 'c')).toEqual(['c', 'a', 'b', 'd']);
    expect(recentOrder(ids, ['c', 'd', 'a'], 'c')).toEqual(['c', 'd', 'a', 'b']);
    // the active account leads even when the list does not start with it yet
    expect(recentOrder(ids, ['d', 'c'], 'c')).toEqual(['c', 'd', 'a', 'b']);
    // an account that is gone, or that one cannot switch to (not in the grid), is ignored
    expect(recentOrder(['a', 'c'], ['b', 'c', 'a'], 'c')).toEqual(['c', 'a']);
    // no account twice
    expect(recentOrder(ids, ['a', 'a', 'b'], 'a')).toEqual(['a', 'b', 'c', 'd']);
  });

  test('one step on goes to the account used just before, one back to the oldest', () => {
    const order = recentOrder(['a', 'b', 'c'], ['b', 'c', 'a'], 'b');
    expect(order).toEqual(['b', 'c', 'a']);
    expect(stepAccount(order, 'b', 1)).toBe('c');
    expect(stepAccount(order, 'b', -1)).toBe('a');
    // it loops
    expect(stepAccount(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(stepAccount(['a', 'b', 'c'], 'a', -1)).toBe('c');
    // an active account that is not in the list (a grid without it): from the start
    expect(stepAccount(['a', 'b'], 'z', 1)).toBe('a');
    expect(stepAccount([], 'a', 1)).toBeNull();
  });

  test('the order is "recent" unless the saved state says "list"', () => {
    expect(isSwitcherOrder('recent')).toBe(true);
    expect(isSwitcherOrder('list')).toBe(true);
    expect(isSwitcherOrder('grid')).toBe(false);
    expect(isSwitcherOrder(null)).toBe(false);
    const old = { ...defaultState(), version: 6 } as Record<string, unknown>;
    old.switcherOrder = undefined;
    expect(parseState(old).switcherOrder).toBe('recent');
    expect(parseState({ ...old, switcherOrder: 'list' }).switcherOrder).toBe('list');
    expect(parseState({ ...old, switcherOrder: 'random' }).switcherOrder).toBe('recent');
  });

  test('the saved recent list keeps the accounts that exist, once each, in order', () => {
    const known = new Set(['a', 'b', 'c']);
    expect(parseRecent(['c', 'a', 'b'], known)).toEqual(['c', 'a', 'b']);
    // an account that is gone, an id twice, and what is no id at all
    expect(parseRecent(['c', 'gone', 'a', 'c', 7, null, 'b'], known)).toEqual(['c', 'a', 'b']);
    // not a list at all
    expect(parseRecent('abc', known)).toEqual([]);
    expect(parseRecent({ 0: 'a' }, known)).toEqual([]);
    expect(parseRecent(undefined, known)).toEqual([]);
    // it never grows without limit, as the list in memory does not
    const ids = Array.from({ length: 300 }, (_, i) => `id${i}`);
    expect(parseRecent(ids, new Set(ids))).toEqual(ids.slice(0, 100));
  });

  test('a state saved before the list was kept has none, one that has it gives it back', () => {
    const state = defaultState();
    const [first] = state.accounts;
    const old = { ...state, version: 6 } as Record<string, unknown>;
    old.recent = undefined;
    expect(parseState(old).recent).toEqual([]);
    const saved = { ...state, recent: ['gone', first?.id, first?.id] };
    expect(parseState(saved).recent).toEqual([first?.id]);
    expect(parseState(JSON.parse(JSON.stringify(saved))).recent).toEqual([first?.id]);
  });
});

/** What the menu items of the shortcut do, without going through the keyboard. */
const press = (app: ElectronApplication, id: 'next-account' | 'previous-account') =>
  app.evaluate(({ Menu }, id) => Menu.getApplicationMenu()?.getMenuItemById(id)?.click(), id);

const menuLabels = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    const menu = Menu.getApplicationMenu();
    return [
      menu?.getMenuItemById('next-account')?.label,
      menu?.getMenuItemById('previous-account')?.label,
    ];
  });

test('the shortcut goes back and forth between the last two accounts, Shift to the oldest', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  // used last to first: Gemini 1, ChatGPT 1, Claude 1
  await expect(active).toHaveText('Gemini 1');
  await expect
    .poll(() => menuLabels(app))
    .toEqual(['Last used account', 'Least recently used account']);

  await press(app, 'next-account');
  await expect(active).toHaveText('ChatGPT 1');
  // a second press comes back, whatever the order of the list
  await press(app, 'next-account');
  await expect(active).toHaveText('Gemini 1');
  await press(app, 'next-account');
  await expect(active).toHaveText('ChatGPT 1');

  // the way back goes to the account used the longest ago: Claude 1
  await press(app, 'previous-account');
  await expect(active).toHaveText('Claude 1');
  await press(app, 'next-account');
  await expect(active).toHaveText('ChatGPT 1');
});

test('clicking an account counts as using it', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  await sidebar.locator('#accounts .account', { hasText: 'Claude 1' }).click();
  await expect(active).toHaveText('Claude 1');
  // the account used just before the click is Gemini 1, not ChatGPT 1
  await press(app, 'next-account');
  await expect(active).toHaveText('Gemini 1');
});

test('the order of use is still there after a restart', async ({ launch }) => {
  const first = await launch();
  await addAccount(first.sidebar, 'ChatGPT');
  await addAccount(first.sidebar, 'Gemini');
  await first.sidebar.locator('#accounts .account', { hasText: 'Claude 1' }).click();
  await expect(first.sidebar.locator('.account.active .name')).toHaveText('Claude 1');
  // used last to first: Claude 1, Gemini 1, ChatGPT 1 (the list reads Claude, ChatGPT, Gemini)
  await first.app.close();

  const second = await launch();
  const active = second.sidebar.locator('.account.active .name');
  await expect(active).toHaveText('Claude 1');
  // the account used just before, and not the next one of the list
  await press(second.app, 'next-account');
  await expect(active).toHaveText('Gemini 1');
  await press(second.app, 'previous-account');
  await expect(active).toHaveText('ChatGPT 1');
});

test('in list order, the shortcut goes round the sidebar', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await addAccount(sidebar, 'Gemini');
  const active = sidebar.locator('.account.active .name');
  await expect(active).toHaveText('Gemini 1');

  await sidebar.getByRole('button', { name: 'Settings' }).click();
  const dialog = sidebar.getByRole('dialog');
  const order = dialog.getByRole('radiogroup', { name: 'Order when switching accounts' });
  await expect(order.getByRole('radio', { name: 'Most recent first' })).toBeChecked();
  await order.getByRole('radio', { name: 'List and grid order' }).click();
  await expect(order.getByRole('radio', { name: 'List and grid order' })).toBeChecked();
  await expect.poll(() => menuLabels(app)).toEqual(['Next account', 'Previous account']);

  // Gemini 1 is the last of the list: the next one is the first
  await press(app, 'next-account');
  await expect(active).toHaveText('Claude 1');
  await press(app, 'next-account');
  await expect(active).toHaveText('ChatGPT 1');
  await press(app, 'previous-account');
  await expect(active).toHaveText('Claude 1');
});
