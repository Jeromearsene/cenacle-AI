// The library of saved grid layouts: named copies of a grid tree the user can call back.
// Pure functions only (no Electron, no DOM), like grid.ts. Lists are never mutated.

import { type GridNode, parseGrid, pruneTo, sameGrid } from './grid';
import { isId } from './id';
import { isAccelerator } from './shortcuts';

export interface SavedLayout {
  id: string;
  name: string;
  grid: GridNode;
  /** Electron accelerator that shows the layout, when the user gave it one. */
  shortcut?: string;
}

export const MAX_LAYOUTS = 20;
export const MAX_LAYOUT_NAME = 40;

const cleanName = (name: unknown): string =>
  typeof name === 'string' ? name.trim().slice(0, MAX_LAYOUT_NAME).trim() : '';

/** Keeps in each layout the accounts that exist; a layout left with none is dropped. */
export function pruneLayouts(
  layouts: SavedLayout[],
  accountIds: ReadonlySet<string>
): SavedLayout[] {
  return layouts.flatMap((layout) => {
    const grid = pruneTo(layout.grid, accountIds);
    return grid ? [{ ...layout, grid }] : [];
  });
}

/**
 * Validates the layouts read from state.json (anything can be in there). A shortcut already in
 * `taken` (the app's own ones), or given to an earlier layout, is left out.
 */
export function parseLayouts(
  raw: unknown,
  accountIds: ReadonlySet<string>,
  taken: ReadonlySet<string> = new Set()
): SavedLayout[] {
  const used = new Set(taken);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const layouts: SavedLayout[] = [];
  for (const entry of raw) {
    if (layouts.length >= MAX_LAYOUTS) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, name, grid, shortcut } = entry as Record<string, unknown>;
    const label = cleanName(name);
    const tree = pruneTo(parseGrid(grid), accountIds);
    if (!isId(id) || seen.has(id) || !label || !tree) continue;
    seen.add(id);
    const layout: SavedLayout = { id, name: label, grid: tree };
    if (isAccelerator(shortcut) && !used.has(shortcut)) {
      layout.shortcut = shortcut;
      used.add(shortcut);
    }
    layouts.push(layout);
  }
  return layouts;
}

/** The library with a new layout at its end; null when the name is empty or the library full. */
export function addLayout(
  layouts: SavedLayout[],
  id: string,
  name: unknown,
  grid: GridNode | null
): SavedLayout[] | null {
  const label = cleanName(name);
  if (!label || !grid || layouts.length >= MAX_LAYOUTS || layouts.some((l) => l.id === id)) {
    return null;
  }
  return [...layouts, { id, name: label, grid }];
}

/** The library with the layout `id` changed by `change`; null when there is no such layout. */
function update(
  layouts: SavedLayout[],
  id: string,
  change: (layout: SavedLayout) => SavedLayout
): SavedLayout[] | null {
  return layouts.some((l) => l.id === id)
    ? layouts.map((l) => (l.id === id ? change(l) : l))
    : null;
}

export function renameLayout(
  layouts: SavedLayout[],
  id: string,
  name: unknown
): SavedLayout[] | null {
  const label = cleanName(name);
  return label ? update(layouts, id, (l) => ({ ...l, name: label })) : null;
}

/** Saves another grid under the same name. */
export function replaceLayoutGrid(
  layouts: SavedLayout[],
  id: string,
  grid: GridNode | null
): SavedLayout[] | null {
  return grid ? update(layouts, id, (l) => ({ ...l, grid })) : null;
}

/** Gives the layout `id` a shortcut, or takes it away (null). */
export function setLayoutShortcut(
  layouts: SavedLayout[],
  id: string,
  shortcut: string | null
): SavedLayout[] | null {
  return update(layouts, id, ({ shortcut: _, ...layout }) =>
    shortcut ? { ...layout, shortcut } : layout
  );
}

/** A copy of the layout `id`, right after it, under another id and name, without a shortcut. */
export function duplicateLayout(
  layouts: SavedLayout[],
  id: string,
  copyId: string,
  name: unknown
): SavedLayout[] | null {
  const at = layouts.findIndex((l) => l.id === id);
  const added = addLayout(layouts, copyId, name, layouts[at]?.grid ?? null);
  if (!added) return null;
  const copy = added.pop() as SavedLayout;
  added.splice(at + 1, 0, copy);
  return added;
}

export function removeLayout(layouts: SavedLayout[], id: string): SavedLayout[] | null {
  return layouts.some((l) => l.id === id) ? layouts.filter((l) => l.id !== id) : null;
}

/** The first "Layout n" no layout is called; `format` writes it in the user's language. */
export function freeLayoutName(layouts: SavedLayout[], format: (n: number) => string): string {
  const names = new Set(layouts.map((l) => l.name));
  let n = 1;
  while (names.has(format(n))) n += 1;
  return format(n);
}

/**
 * Which layout the grid on screen is, if any: the one used last when it still matches, else one
 * that does, else the one used last, `modified`. `grid` is null when no grid is on screen.
 */
export function layoutStatus(
  layouts: SavedLayout[],
  currentId: string | null,
  grid: GridNode | null
): { layout: SavedLayout; modified: boolean } | null {
  if (!grid) return null;
  const current = layouts.find((l) => l.id === currentId);
  const match =
    current && sameGrid(grid, current.grid) ? current : layouts.find((l) => sameGrid(grid, l.grid));
  if (match) return { layout: match, modified: false };
  return current ? { layout: current, modified: true } : null;
}
