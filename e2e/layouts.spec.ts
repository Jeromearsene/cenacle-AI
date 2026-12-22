import { parseState } from '../src/main/state';
import { type GridNode, leaf, leaves } from '../src/shared/grid';
import {
  addLayout,
  duplicateLayout,
  MAX_LAYOUT_NAME,
  MAX_LAYOUTS,
  parseLayouts,
  pruneLayouts,
  removeLayout,
  renameLayout,
  replaceLayoutGrid,
  type SavedLayout,
  sameGrid,
} from '../src/shared/layouts';
import { addAccount, editState, expect, publicState, readState, test } from './fixtures';

/** One account on the left half, two stacked on the right. */
const work: GridNode = {
  type: 'split',
  axis: 'row',
  children: [
    leaf('a'),
    { type: 'split', axis: 'column', children: [leaf('b'), leaf('c')], sizes: [0.5, 0.5] },
  ],
  sizes: [0.5, 0.5],
};
const saved: SavedLayout = { id: 'w', name: 'Work', grid: work };

test.describe('saved layouts (without launching the app)', () => {
  test('what state.json holds is checked', () => {
    const ids = new Set(['a', 'b', 'c']);
    expect(parseLayouts([saved], ids)).toEqual([saved]);
    expect(parseLayouts('nope', ids)).toEqual([]);
    expect(
      parseLayouts(
        [
          null,
          { ...saved, id: '../x' },
          { ...saved, name: '   ' },
          { ...saved, grid: { type: 'split' } },
          saved,
          { ...saved, name: 'Same id' },
        ],
        ids
      )
    ).toEqual([saved]);
    const many = Array.from({ length: MAX_LAYOUTS + 3 }, (_, i) => ({ ...saved, id: `l${i}` }));
    expect(parseLayouts(many, ids)).toHaveLength(MAX_LAYOUTS);
  });

  test('a deleted account leaves the layouts, and an emptied layout goes away', () => {
    const alone: SavedLayout = { id: 'x', name: 'Alone', grid: leaf('c') };
    const [kept, ...rest] = pruneLayouts([saved, alone], new Set(['a', 'b']));
    expect(leaves(kept?.grid ?? null)).toEqual(['a', 'b']);
    expect(rest).toEqual([]);
  });

  test('two grids are the same when accounts, arrangement and shares match', () => {
    const nudged: GridNode = { ...(work as GridNode & { type: 'split' }), sizes: [0.501, 0.499] };
    const resized: GridNode = { ...(work as GridNode & { type: 'split' }), sizes: [0.6, 0.4] };
    expect(sameGrid(work, structuredClone(work))).toBe(true);
    expect(sameGrid(work, nudged)).toBe(true);
    expect(sameGrid(work, resized)).toBe(false);
    expect(sameGrid(work, leaf('a'))).toBe(false);
    expect(sameGrid(leaf('a'), leaf('b'))).toBe(false);
    expect(sameGrid(null, null)).toBe(true);
    expect(sameGrid(work, null)).toBe(false);
  });

  test('adding, renaming, replacing, duplicating and removing', () => {
    const one = addLayout([], 'w', `  Work ${'x'.repeat(60)}`, work);
    expect(one?.[0]?.name).toHaveLength(MAX_LAYOUT_NAME);
    expect(addLayout([], 'w', ' ', work)).toBeNull();
    expect(addLayout([], 'w', 'Work', null)).toBeNull();
    expect(addLayout([saved], 'w', 'Again', work)).toBeNull();

    expect(renameLayout([saved], 'w', 'Office')?.[0]?.name).toBe('Office');
    expect(renameLayout([saved], 'w', '')).toBeNull();
    expect(renameLayout([saved], 'nope', 'Office')).toBeNull();
    expect(replaceLayoutGrid([saved], 'w', leaf('a'))?.[0]?.grid).toEqual(leaf('a'));

    const other: SavedLayout = { id: 'o', name: 'Other', grid: leaf('a') };
    const copied = duplicateLayout([saved, other], 'w', 'w2', 'Work (copy)');
    expect(copied?.map((l) => l.id)).toEqual(['w', 'w2', 'o']);
    expect(duplicateLayout([saved], 'nope', 'n', 'Name')).toBeNull();

    expect(removeLayout([saved, other], 'w')).toEqual([other]);
    expect(removeLayout([saved], 'nope')).toBeNull();
  });

  test('a state saved without layouts has an empty library', () => {
    const state = parseState({ accounts: [{ id: 'a', name: 'A', color: '#000000' }] });
    expect(state.layouts).toEqual([]);
  });
});

test('deleting an account takes it out of the saved layouts', async ({ launch, userDataDir }) => {
  const first = await launch();
  await addAccount(first.sidebar, 'ChatGPT');
  const ids = (await publicState(first.sidebar)).accounts.map((a) => a.id);
  await first.app.close();

  const [a, b] = ids as [string, string];
  editState(userDataDir, (state) => {
    Object.assign(state, {
      layouts: [
        {
          id: 'both',
          name: 'Both',
          grid: { type: 'split', axis: 'row', children: [leaf(a), leaf(b)], sizes: [0.5, 0.5] },
        },
        { id: 'second', name: 'Second only', grid: leaf(b) },
      ],
    });
  });

  const { app, sidebar } = await launch();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  });
  await sidebar.evaluate(
    (id) =>
      (
        window as unknown as { multi: { removeAccount(id: string): Promise<boolean> } }
      ).multi.removeAccount(id),
    b
  );
  await expect
    .poll(() => readState(userDataDir).layouts)
    .toEqual([{ id: 'both', name: 'Both', grid: leaf(a) }]);
});
