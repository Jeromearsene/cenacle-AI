// The order in which the shortcut to the next account goes through the accounts: the most recently
// used first (like switching between windows), or the order of the list and of the grid.

export type SwitcherOrder = 'recent' | 'list';

export const DEFAULT_SWITCHER_ORDER: SwitcherOrder = 'recent';

export const isSwitcherOrder = (v: unknown): v is SwitcherOrder => v === 'recent' || v === 'list';

/** How many accounts the recent list keeps: more than anyone has, so it never matters. */
const RECENT_LIMIT = 100;

/** The recent list once `id` has just been used: it goes first, wherever it was. */
export function touchRecent(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((r) => r !== id)].slice(0, RECENT_LIMIT);
}

/**
 * The accounts one can switch to, in the order the shortcut goes through them: the active account
 * first, then the others from the most to the least recently used. Accounts never used since the
 * launch come last, in the order of `ids`. Accounts that are gone from `ids` are ignored.
 */
export function recentOrder(
  ids: readonly string[],
  recent: readonly string[],
  activeId: string
): string[] {
  const known = new Set(ids);
  const used = [activeId, ...recent].filter((id, i, all) => known.has(id) && all.indexOf(id) === i);
  return [...used, ...ids.filter((id) => !used.includes(id))];
}

/** The account `step` places on from the active one (`step` -1: the one before it), looping. */
export function stepAccount(
  order: readonly string[],
  activeId: string,
  step: number
): string | null {
  const n = order.length;
  if (n === 0) return null;
  return order[(order.indexOf(activeId) + step + n) % n] ?? null;
}

/** What the switcher panel shows: the accounts in the order they are gone through, and the selected one. */
export interface SwitcherPanel {
  ids: string[];
  selectedId: string;
}
