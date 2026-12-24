import type { ElectronApplication, Page } from '@playwright/test';
import { parseState } from '../src/main/state';
import { type GridNode, gridFromIds, leaf, leaves, sameGrid } from '../src/shared/grid';
import {
  addLayout,
  duplicateLayout,
  layoutStatus,
  MAX_LAYOUT_NAME,
  MAX_LAYOUTS,
  parseLayouts,
  pruneLayouts,
  removeLayout,
  renameLayout,
  replaceLayoutGrid,
  type SavedLayout,
  setLayoutShortcut,
} from '../src/shared/layouts';
import { acceleratorTaken, type CaptureTarget, layoutTarget } from '../src/shared/shortcuts';
import type { MultiApi } from '../src/shared/types';
import {
  addAccount,
  answerDialogs,
  editState,
  expect,
  type Launched,
  type LaunchOptions,
  openSettings,
  publicState,
  readState,
  test,
} from './fixtures';

type Launch = (options?: LaunchOptions) => Promise<Launched>;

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

/** A key pressed with ⌘ (macOS) or Ctrl (elsewhere), as the main window receives it. */
const press = (app: ElectronApplication, code: string, shift = false) =>
  app.evaluate(
    ({ BrowserWindow }, { code, shift, mac }) =>
      BrowserWindow.getAllWindows()[0]?.webContents.emit(
        'before-input-event',
        { preventDefault() {} },
        { type: 'keyDown', isAutoRepeat: false, code, shift, control: !mac, meta: mac }
      ),
    { code, shift, mac: process.platform === 'darwin' }
  );

/** The entries of View → Layouts: their name and shortcut. */
const layoutMenu = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
    const menu = view?.submenu?.items.find((item) => item.id === 'layouts');
    return menu?.submenu?.items.map((i) => [i.label, i.accelerator ?? null]) ?? [];
  });

test.describe('the shortcuts of saved layouts', () => {
  const current = {
    sidebar: 'CmdOrCtrl+Shift+B',
    layout: 'CmdOrCtrl+Shift+L',
    switcher: 'CmdOrCtrl+Tab',
  };
  const layouts = [{ id: 'a', shortcut: 'CmdOrCtrl+Alt+1' }, { id: 'b' }];

  test('cannot take one that is in use, and keeps the others from taking theirs', () => {
    const taken = (target: CaptureTarget, accelerator: string) =>
      acceleratorTaken(target, accelerator, current, false, layouts);
    expect(taken(layoutTarget('b'), 'CmdOrCtrl+R')).toBe(true);
    expect(taken(layoutTarget('b'), 'CmdOrCtrl+Shift+L')).toBe(true);
    // the switcher also holds its reverse
    expect(taken(layoutTarget('b'), 'CmdOrCtrl+Shift+Tab')).toBe(true);
    expect(taken(layoutTarget('b'), 'CmdOrCtrl+Alt+1')).toBe(true);
    expect(taken('sidebar', 'CmdOrCtrl+Alt+1')).toBe(true);
    // its own, again
    expect(taken(layoutTarget('a'), 'CmdOrCtrl+Alt+1')).toBe(false);
    expect(taken(layoutTarget('b'), 'CmdOrCtrl+Alt+2')).toBe(false);
  });

  test('loaded from the file, one already given or taken is left out', () => {
    const accounts = new Set(['a']);
    const layout = (id: string, shortcut: unknown) => ({ id, name: id, grid: leaf('a'), shortcut });
    const parsed = parseLayouts(
      [
        layout('one', 'CmdOrCtrl+Alt+1'),
        layout('two', 'CmdOrCtrl+Alt+1'),
        layout('three', 'CmdOrCtrl+R'),
        layout('four', 'B'),
      ],
      accounts,
      new Set(['CmdOrCtrl+R'])
    );
    expect(parsed.map((l) => l.shortcut)).toEqual([
      'CmdOrCtrl+Alt+1',
      undefined,
      undefined,
      undefined,
    ]);
  });

  test('a copy does not take the shortcut with it', () => {
    const saved = [{ id: 'one', name: 'One', grid: leaf('a'), shortcut: 'CmdOrCtrl+Alt+1' }];
    expect(duplicateLayout(saved, 'one', 'two', 'Two')?.[1]).not.toHaveProperty('shortcut');
    expect(setLayoutShortcut(saved, 'one', null)?.[0]).not.toHaveProperty('shortcut');
  });
});

test.describe('the Layouts page of the settings', () => {
  const setup = async (launch: Launch) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    await sidebar.getByRole('radio', { name: 'Grid' }).click();
    const panel = await openSettings(sidebar, 'layouts');
    return { app, sidebar, panel };
  };

  test('saves the grid on screen, then renames, duplicates and deletes it', async ({
    launch,
    userDataDir,
  }) => {
    const { app, panel } = await setup(launch);
    await expect(panel.getByText('No layout yet')).toBeVisible();

    await panel.getByRole('button', { name: '+ Save the current grid' }).click();
    // the new layout waits for its name
    const name = panel.getByRole('textbox', { name: 'Layout name' });
    await expect(name).toHaveValue('Layout 1');
    await name.fill('Work');
    await name.press('Enter');
    const cards = panel.getByTestId('layout-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first().getByRole('heading', { name: 'Work' })).toBeVisible();
    await expect(cards.first().getByText('On screen')).toBeVisible();
    await expect(cards.first().getByRole('listitem')).toHaveCount(2);

    // Esc leaves the name as it was, and the dialog open
    await panel.getByRole('button', { name: 'Actions for Work' }).click();
    await panel.getByRole('button', { name: 'Rename' }).click();
    await name.fill('Nope');
    await name.press('Escape');
    await expect(cards.first().getByRole('heading', { name: 'Work' })).toBeVisible();

    await panel.getByRole('button', { name: 'Actions for Work' }).click();
    await panel.getByRole('button', { name: 'Duplicate' }).click();
    await expect(cards.getByRole('heading')).toHaveText(['Work', 'Work (copy)']);

    await answerDialogs(app, 0);
    await panel.getByRole('button', { name: 'Actions for Work (copy)' }).click();
    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect(cards).toHaveCount(1);
    // the state is written a moment after the change
    await expect(() => {
      expect(readState(userDataDir).layouts.map((l) => l.name)).toEqual(['Work']);
    }).toPass();
  });

  test('shows a saved layout again, and can replace what it holds', async ({
    launch,
    userDataDir,
  }) => {
    const { sidebar, panel } = await setup(launch);
    await panel.getByRole('button', { name: '+ Save the current grid' }).click();
    await panel.getByRole('textbox', { name: 'Layout name' }).press('Enter');
    await sidebar.keyboard.press('Escape');

    // one account is taken out of the grid, then the layout brings it back
    await sidebar.evaluate(async () => {
      const api = (window as unknown as { multi: MultiApi }).multi;
      const { activeId } = await api.getState();
      await api.removeFromGrid(activeId);
      await api.setLayout('single');
    });
    const again = await openSettings(sidebar, 'layouts');
    await expect(again.getByRole('button', { name: '+ Save the current grid' })).toBeDisabled();
    await again.getByRole('button', { name: 'Show Layout 1' }).click();
    await expect(again).toBeHidden();
    await expect
      .poll(async () => {
        const state = await publicState(sidebar);
        return [state.layout, state.rects.length];
      })
      .toEqual(['grid', 2]);

    await sidebar.evaluate(async () => {
      const api = (window as unknown as { multi: MultiApi }).multi;
      await api.removeFromGrid((await api.getState()).activeId);
    });
    const panel3 = await openSettings(sidebar, 'layouts');
    await expect(panel3.getByText('On screen')).toBeHidden();
    await panel3.getByRole('button', { name: 'Actions for Layout 1' }).click();
    await panel3.getByRole('button', { name: 'Replace with the current grid' }).click();
    await expect(panel3.getByText('On screen')).toBeVisible();
    await expect(() => {
      expect(leaves(readState(userDataDir).layouts[0]?.grid ?? null)).toHaveLength(1);
    }).toPass();
  });

  test('a layout too big for the window is refused, and says so', async ({
    launch,
    userDataDir,
  }) => {
    const first = await launch();
    await addAccount(first.sidebar, 'ChatGPT');
    const ids = (await publicState(first.sidebar)).accounts.map((a) => a.id);
    await first.app.close();
    // ten cells side by side need more room than any test window has
    editState(userDataDir, (state) => {
      const many = Array.from({ length: 10 }, (_, i) => ({
        id: `extra${i}`,
        name: `Extra ${i}`,
        color: '#d97757',
        provider: 'chatgpt',
      }));
      state.accounts.push(...many);
      Object.assign(state, {
        layouts: [
          {
            id: 'wide',
            name: 'Wide',
            grid: {
              type: 'split',
              axis: 'row',
              children: [...ids, ...many.map((a) => a.id)].map((id) => leaf(id)),
              sizes: Array(12).fill(1 / 12),
            },
          },
        ],
      });
    });
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'layouts');
    await panel.getByRole('button', { name: 'Show Wide' }).click();
    await expect(panel.getByRole('alert')).toContainText('too small');
    expect((await publicState(sidebar)).layout).toBe('single');
  });

  test('gives a layout a shortcut, which shows it from the menu', async ({
    launch,
    userDataDir,
  }) => {
    const { app, sidebar, panel } = await setup(launch);
    await panel.getByRole('button', { name: '+ Save the current grid' }).click();
    const field = panel.getByRole('textbox', { name: 'Layout name' });
    await field.fill('Work');
    await field.press('Enter');

    const add = panel.getByRole('button', { name: 'Add a shortcut for Work' });
    await add.click();
    await expect(panel.getByText('Press the new shortcut')).toBeVisible();
    // one the app already uses is refused, and it keeps waiting
    await press(app, 'KeyR');
    await expect(panel.getByRole('alert')).toContainText('already used');
    await press(app, 'Digit7', true);
    await expect(panel.getByTestId('layout-shortcut')).toHaveText(/7$/);
    await expect(() => {
      expect(readState(userDataDir).layouts[0]?.shortcut).toBe('CmdOrCtrl+Shift+7');
    }).toPass();
    await expect.poll(() => layoutMenu(app)).toEqual([['Work', 'CmdOrCtrl+Shift+7']]);

    // from single mode, the menu entry brings the grid back as saved
    await sidebar.keyboard.press('Escape');
    await sidebar.getByRole('radio', { name: 'Single' }).click();
    await app.evaluate(({ Menu }) => {
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      view?.submenu?.items.find((item) => item.id === 'layouts')?.submenu?.items[0]?.click();
    });
    await expect.poll(async () => (await publicState(sidebar)).layout).toBe('grid');

    const again = await openSettings(sidebar, 'layouts');
    await again.getByRole('button', { name: 'Remove the shortcut of Work' }).click();
    await expect(again.getByTestId('layout-shortcut')).toBeHidden();
    await expect.poll(() => layoutMenu(app)).toEqual([['Work', null]]);
  });
});

test.describe('the layout switcher of the sidebar', () => {
  const setup = async (launch: Launch) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    await sidebar.getByRole('radio', { name: 'Grid' }).click();
    return { app, sidebar };
  };
  const menu = (sidebar: Page) => sidebar.getByTestId('layout-menu');
  /** Saves the grid on screen from the sidebar, under `name`. */
  const saveAs = async (sidebar: Page, name: string) => {
    await sidebar.locator('.layout-switcher').click();
    await menu(sidebar).getByRole('button', { name: '+ Save the grid…' }).click();
    const dialog = sidebar.getByRole('dialog', { name: 'Save the layout' });
    await dialog.getByRole('textbox', { name: 'Layout name' }).fill(name);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toBeHidden();
  };

  test('is not there while there is nothing to offer', async ({ launch }) => {
    const { sidebar } = await launch();
    await expect(sidebar.locator('.layout-switcher')).toBeHidden();
  });

  test('saves the grid with a suggested shortcut, which can be turned down', async ({
    launch,
    userDataDir,
  }) => {
    const { app, sidebar } = await setup(launch);
    await sidebar.locator('.layout-switcher').click();
    await menu(sidebar).getByRole('button', { name: '+ Save the grid…' }).click();
    const dialog = sidebar.getByRole('dialog', { name: 'Save the layout' });
    await expect(dialog.getByRole('textbox', { name: 'Layout name' })).toHaveValue('Layout 1');
    const shortcut = dialog.getByTestId('draft-shortcut');
    await expect(shortcut).toHaveText(process.platform === 'darwin' ? '⌘⌥1' : 'Ctrl+Shift+1');

    // another combination, then none
    await dialog.getByRole('button', { name: 'Change' }).click();
    await expect(dialog.getByRole('button', { name: /Press the new shortcut/ })).toBeVisible();
    await press(app, 'Digit8', true);
    await expect(shortcut).toHaveText(/8$/);
    await dialog.getByRole('button', { name: 'None' }).click();
    await expect(shortcut).toBeHidden();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(sidebar.locator('.layout-switcher')).toHaveAccessibleName(
      'Saved layout: Layout 1'
    );
    await expect(() => {
      expect(readState(userDataDir).layouts).toHaveLength(1);
      expect(readState(userDataDir).layouts[0]).not.toHaveProperty('shortcut');
    }).toPass();

    // Esc leaves the dialog without saving
    await sidebar.locator('.layout-switcher').click();
    await menu(sidebar).getByRole('button', { name: '+ Save the grid…' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Layout name' })).toBeFocused();
    await expect(shortcut).toHaveText(process.platform === 'darwin' ? '⌘⌥1' : 'Ctrl+Shift+1');
    await sidebar.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(sidebar.locator('.layout-switcher')).toBeFocused();
    expect((await publicState(sidebar)).layouts).toHaveLength(1);
  });

  test('says when the layout was changed, and writes it back or goes back to it', async ({
    launch,
  }) => {
    const { sidebar } = await setup(launch);
    await saveAs(sidebar, 'Work');
    const button = sidebar.locator('.layout-switcher');
    await expect(button).toHaveAccessibleName('Saved layout: Work');

    const takeOneOut = () =>
      sidebar.evaluate(async () => {
        const api = (window as unknown as { multi: MultiApi }).multi;
        await api.removeFromGrid((await api.getState()).activeId);
      });
    await takeOneOut();
    await expect(button).toHaveAccessibleName('Saved layout: Work · modified');

    // back to it, as saved
    await button.click();
    await menu(sidebar)
      .getByRole('button', { name: /^Work.*revert$/ })
      .click();
    await expect(menu(sidebar)).toBeHidden();
    await expect(button).toHaveAccessibleName('Saved layout: Work');
    expect((await publicState(sidebar)).rects).toHaveLength(2);

    // or keep the change
    await takeOneOut();
    await button.click();
    await menu(sidebar).getByRole('button', { name: '↻ Update “Work”' }).click();
    await expect(button).toHaveAccessibleName('Saved layout: Work');
    expect(leaves((await publicState(sidebar)).layouts[0]?.grid ?? null)).toHaveLength(1);
  });

  test('leads to the Layouts page of the settings, from the rail too', async ({ launch }) => {
    const { sidebar } = await setup(launch);
    await saveAs(sidebar, 'Work');
    await sidebar.getByRole('radio', { name: 'Single' }).click();
    const button = sidebar.locator('.layout-switcher');
    await expect(button).toHaveAccessibleName('Layouts');

    await sidebar.getByRole('button', { name: 'Collapse the sidebar to icons' }).click();
    await button.click();
    await menu(sidebar).getByRole('button', { name: 'Work' }).click();
    await expect.poll(async () => (await publicState(sidebar)).layout).toBe('grid');

    await button.click();
    await menu(sidebar).getByRole('button', { name: 'Manage layouts…' }).click();
    await expect(sidebar.getByRole('tab', { name: 'Layouts' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});

test.describe('which layout the grid on screen is', () => {
  const two = gridFromIds(['a', 'b']) as GridNode;
  const layouts = [
    { id: 'one', name: 'One', grid: leaf('a') },
    { id: 'two', name: 'Two', grid: two },
  ];

  test('the one used last, another that matches, or that one modified', () => {
    expect(layoutStatus(layouts, 'two', two)).toEqual({ layout: layouts[1], modified: false });
    expect(layoutStatus(layouts, 'two', leaf('a'))).toEqual({
      layout: layouts[0],
      modified: false,
    });
    expect(layoutStatus(layouts, 'two', leaf('b'))).toEqual({
      layout: layouts[1],
      modified: true,
    });
    expect(layoutStatus(layouts, null, leaf('b'))).toBeNull();
    expect(layoutStatus(layouts, 'two', null)).toBeNull();
  });
});
