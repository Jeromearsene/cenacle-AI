// The colors a new account is given, with no Electron and no window.

import { makeAccount, parseState } from '../src/main/state';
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

test.describe('accounts saved with the former grey', () => {
  const account = (id: string, color: string) => ({ id, name: id, color, provider: 'claude' });

  test('get the color that replaced it, and the other colors are left alone', () => {
    const { accounts } = parseState({
      accounts: [
        account('aaaaaaaa', '#8d8d8d'),
        account('bbbbbbbb', '#8D8D8D'),
        account('cccccccc', '#6a9bcc'),
        account('dddddddd', '#8e8e8e'),
      ],
    });
    expect(accounts.map((a) => a.color)).toEqual(['#a3b83f', '#a3b83f', '#6a9bcc', '#8e8e8e']);
  });
});
