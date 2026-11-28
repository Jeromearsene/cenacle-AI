// Reordering the accounts of the sidebar. The order of `state.accounts` is the one the shortcuts
// (⌘1…⌘9 / Ctrl+1…9) and the "Accounts" menu follow.
// Pure functions, so they can be tested without launching the app.
// Shared file: it must not import anything from Node or Electron.
import type { Account, AccountSort } from './types';

/** Where a dragged account would land: just before or just after another one. */
export interface ReorderSlot {
  targetId: string;
  after: boolean;
}

/**
 * The accounts with `id` moved just before (or just after) `targetId`. Null when nothing would
 * change: an unknown account, a move onto itself, or an account that already sits there.
 */
export function moveAccount(
  accounts: Account[],
  id: string,
  targetId: string,
  after: boolean
): Account[] | null {
  if (id === targetId) return null;
  const moved = accounts.find((a) => a.id === id);
  if (!moved || !accounts.some((a) => a.id === targetId)) return null;
  const rest = accounts.filter((a) => a.id !== id);
  const at = rest.findIndex((a) => a.id === targetId) + (after ? 1 : 0);
  const next = [...rest.slice(0, at), moved, ...rest.slice(at)];
  return next.every((a, i) => a === accounts[i]) ? null : next;
}

/**
 * The slot a drop on `targetId` stands for, or null if it would do nothing. `listed` is what the
 * sidebar shows (filtered, maybe grouped). When it is grouped by service, an account only moves
 * inside its own group: the groups themselves keep their place.
 */
export function reorderSlot(
  accounts: Account[],
  listed: Account[],
  sort: AccountSort,
  id: string,
  targetId: string,
  after: boolean
): ReorderSlot | null {
  const dragged = listed.find((a) => a.id === id);
  const target = listed.find((a) => a.id === targetId);
  if (!dragged || !target) return null;
  if (sort === 'provider' && dragged.provider !== target.provider) return null;
  return moveAccount(accounts, id, targetId, after) ? { targetId, after } : null;
}

/** The slot for moving `id` one place up (-1) or down (1) in what the sidebar shows. */
export function stepSlot(
  accounts: Account[],
  listed: Account[],
  sort: AccountSort,
  id: string,
  step: -1 | 1
): ReorderSlot | null {
  const neighbour = listed[listed.findIndex((a) => a.id === id) + step];
  return neighbour ? reorderSlot(accounts, listed, sort, id, neighbour.id, step === 1) : null;
}
