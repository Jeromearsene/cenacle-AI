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
 * The recent list read from state.json (anything can be in there): ids of accounts that exist,
 * each once, the most recent first.
 */
export function parseRecent(v: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(v)) return [];
  const recent = v.filter(
    (id, i): id is string => typeof id === 'string' && known.has(id) && v.indexOf(id) === i
  );
  return recent.slice(0, RECENT_LIMIT);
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

/** Where a tile of the panel is: its top left corner, in pixels. */
export interface TilePosition {
  x: number;
  y: number;
}

/**
 * The tile one row up (`direction` -1) or down (1) from the one at `index`, in the column nearest
 * to it, or null when there is no row that way. Tiles that are a pixel or two apart in height are
 * in the same row.
 */
export function rowNeighbor(
  tiles: readonly TilePosition[],
  index: number,
  direction: 1 | -1
): number | null {
  const from = tiles[index];
  if (!from) return null;
  const rowOf = (t: TilePosition) => Math.round(t.y / 4);
  const rows = [...new Set(tiles.map(rowOf))].sort((a, b) => a - b);
  const target = rows[rows.indexOf(rowOf(from)) + direction];
  if (target === undefined) return null;
  let best: number | null = null;
  tiles.forEach((tile, i) => {
    if (rowOf(tile) !== target) return;
    const closer =
      best === null || Math.abs(tile.x - from.x) < Math.abs((tiles[best]?.x ?? 0) - from.x);
    if (closer) best = i;
  });
  return best;
}
