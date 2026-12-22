// The library of saved grid layouts: named copies of a grid tree the user can call back.
// Pure functions only (no Electron, no DOM), like grid.ts. Lists are never mutated.

import { type GridNode, parseGrid, pruneTo } from './grid';
import { isId } from './id';

export interface SavedLayout {
  id: string;
  name: string;
  grid: GridNode;
}

export const MAX_LAYOUTS = 20;
export const MAX_LAYOUT_NAME = 40;
/** Two shares closer than this are the same share: resizing by hand leaves tiny differences. */
const SIZE_TOLERANCE = 0.005;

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

/** Validates the layouts read from state.json (anything can be in there). */
export function parseLayouts(raw: unknown, accountIds: ReadonlySet<string>): SavedLayout[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const layouts: SavedLayout[] = [];
  for (const entry of raw) {
    if (layouts.length >= MAX_LAYOUTS) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, name, grid } = entry as Record<string, unknown>;
    const label = cleanName(name);
    const tree = pruneTo(parseGrid(grid), accountIds);
    if (!isId(id) || seen.has(id) || !label || !tree) continue;
    seen.add(id);
    layouts.push({ id, name: label, grid: tree });
  }
  return layouts;
}

/** Whether two grids show the same accounts, arranged and sized the same way. */
export function sameGrid(a: GridNode | null, b: GridNode | null): boolean {
  if (!a || !b) return a === b;
  if (a.type === 'leaf') return b.type === 'leaf' && a.id === b.id;
  if (b.type === 'leaf' || a.axis !== b.axis || a.children.length !== b.children.length) {
    return false;
  }
  return a.children.every(
    (child, i) =>
      Math.abs((a.sizes[i] as number) - (b.sizes[i] as number)) < SIZE_TOLERANCE &&
      sameGrid(child, b.children[i] as GridNode)
  );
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

/** A copy of the layout `id`, right after it, under another id and name. */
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
