import type { ElectronApplication, Page } from '@playwright/test';
import { addAccount, expect, test } from './fixtures';

const heads = (sidebar: Page) => sidebar.locator('.cell-head');

async function gridOfTwo(launch: () => Promise<{ app: ElectronApplication; sidebar: Page }>) {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(heads(sidebar)).toHaveCount(2);
  return { app, sidebar };
}

// The same menu item as the shortcut (see search-panel.spec.ts).
const openSearch = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+Shift+F');
      if (hit) hit.click();
    }
  });

/** The veil's opacity and the outline of each cell on it, for the open overlay. */
async function veil(sidebar: Page, testId: string) {
  const backdrop = sidebar.getByTestId(testId);
  await expect(backdrop).toBeVisible();
  // The browser writes the color in the notation it likes (rgba, oklab…): only its alpha matters.
  const background = await backdrop.evaluate((el) => getComputedStyle(el).backgroundColor);
  const alpha = Number(/([\d.]+)\)$/.exec(background)?.[1]);
  const cells = backdrop.getByTestId('backdrop-cell');
  return { backdrop, alpha, cells };
}

test.describe('every overlay dims the whole window and outlines each cell', () => {
  test('the search panel', async ({ launch }) => {
    const { app, sidebar } = await gridOfTwo(launch);
    await openSearch(app);
    const { cells, alpha } = await veil(sidebar, 'search-backdrop');
    await expect(cells).toHaveCount(2);
    expect(alpha).toBeCloseTo(0.45);
  });

  // Settings is no longer a dialog floating over a dimmed app: it is its own full window page (see
  // Settings.tsx), so it has no veil to dim the app or outline cells over — there is nothing of the
  // app left showing behind it to dim. Its own coverage of the window is checked in settings.spec.ts.

  test('the scheduling dialog', async ({ launch }) => {
    const { sidebar } = await gridOfTwo(launch);
    await heads(sidebar).first().getByRole('button', { name: 'Schedule a message' }).click();
    const { cells, alpha } = await veil(sidebar, 'schedule-backdrop');
    await expect(cells).toHaveCount(2);
    expect(alpha).toBeCloseTo(0.45);
  });

  test('the menu of a scheduled message, which had no veil at all', async ({ launch }) => {
    const { sidebar } = await gridOfTwo(launch);
    await heads(sidebar).first().getByRole('button', { name: 'Schedule a message' }).click();
    const dialog = sidebar.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Continue the plan');
    await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
    await expect(dialog).toBeHidden();
    await heads(sidebar).first().getByTestId('scheduled-badge').click();
    const { cells, alpha } = await veil(sidebar, 'scheduled-menu-backdrop');
    await expect(cells).toHaveCount(2);
    expect(alpha).toBeCloseTo(0.45);
  });
});

test('the veil sits above the headers and the focus frame, so nothing looks active under it', async ({
  launch,
}) => {
  const { app, sidebar } = await gridOfTwo(launch);
  await openSearch(app);
  await veil(sidebar, 'search-backdrop');
  const above = await sidebar.evaluate(() => {
    const backdrop = document.querySelector('[data-testid="search-backdrop"]');
    const head = document.querySelector('.cell-head');
    const frame = document.querySelector('.focus-frame');
    const topAt = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + 3);
    };
    return {
      head: backdrop?.contains(topAt(head)) ?? false,
      frame: backdrop?.contains(topAt(frame)) ?? false,
    };
  });
  expect(above).toEqual({ head: true, frame: true });
});

test('a single cell has no outline: there is no neighbour to tell it from', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await openSearch(app);
  const { cells } = await veil(sidebar, 'search-backdrop');
  await expect(cells).toHaveCount(0);
});

/**
 * How many points of the cell outlines that cross the open dialog are painted on top of it.
 * The outlines ignore the pointer, so they are made hit-testable for the time of the check:
 * `elementFromPoint` then answers with what is painted there.
 */
const outlinesOverDialog = (sidebar: Page) =>
  sidebar.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const box = dialog.getBoundingClientRect();
    const outlines = [...document.querySelectorAll<HTMLElement>('[data-testid="backdrop-cell"]')];
    let crossing = 0;
    let over = 0;
    for (const outline of outlines) {
      outline.style.pointerEvents = 'auto';
      const r = outline.getBoundingClientRect();
      // The middle of the 1px left and right borders, at the height of the dialog's center.
      const y = box.top + box.height / 2;
      for (const x of [r.left + 0.5, r.right - 0.5]) {
        if (x <= box.left + 1 || x >= box.right - 1) continue;
        crossing += 1;
        if (!dialog.contains(document.elementFromPoint(x, y))) over += 1;
      }
      outline.style.pointerEvents = '';
    }
    return { crossing, over };
  });

test.describe('the outlines of the cells stay under the dialogs', () => {
  const expectUnder = async (sidebar: Page) => {
    await expect(sidebar.getByRole('dialog')).toBeVisible();
    const { crossing, over } = await outlinesOverDialog(sidebar);
    // At least the two borders on each side of the gutter run through a centered dialog. In a
    // narrow window (the Windows runner) the dialog also reaches an outer border of the grid.
    expect(crossing).toBeGreaterThanOrEqual(2);
    expect(over).toBe(0);
  };

  test('the search panel', async ({ launch }) => {
    const { app, sidebar } = await gridOfTwo(launch);
    await openSearch(app);
    await expectUnder(sidebar);
  });

  test('the scheduling dialog', async ({ launch }) => {
    const { sidebar } = await gridOfTwo(launch);
    await heads(sidebar).first().getByRole('button', { name: 'Schedule a message' }).click();
    await expectUnder(sidebar);
  });

  test('the dialog that saves a layout', async ({ launch }) => {
    const { sidebar } = await gridOfTwo(launch);
    await sidebar.locator('.layout-switcher').click();
    await sidebar
      .getByTestId('layout-menu')
      .getByRole('button', { name: '+ Save the grid…' })
      .click();
    await expectUnder(sidebar);
  });
});
