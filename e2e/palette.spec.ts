// The colors a new account is given, with no Electron and no window.

import { makeAccount } from '../src/main/state';
import type { Account } from '../src/shared/types';
import { expect, test } from './fixtures';

test('every default account color is a real color, and no two are alike', () => {
  const accounts: Account[] = [];
  for (let i = 0; i < 8; i++) accounts.push(makeAccount(accounts));
  const colors = accounts.map((a) => a.color);
  expect(new Set(colors).size).toBe(8);
  for (const color of colors) {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as number[];
    // a grey (equal channels) reads as "inactive" next to the others
    expect(Math.max(r, g, b) - Math.min(r, g, b), color).toBeGreaterThanOrEqual(30);
  }
});

test('the colors start over after the eighth account', () => {
  const accounts: Account[] = [];
  for (let i = 0; i < 9; i++) accounts.push(makeAccount(accounts));
  expect(accounts[8]?.color).toBe(accounts[0]?.color);
});
