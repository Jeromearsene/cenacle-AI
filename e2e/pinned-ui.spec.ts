// End-to-end coverage of pinned conversations (see shared/pinned.ts) through the real interface:
// pinning from an open conversation's own cell header and from a live-driven search result,
// dragging a pin onto the grid as its own cell, removing it from the grid versus unpinning it
// entirely, a broken pin's own rendering, the sidebar's collapsible "Spaces"/"Pinned" sections,
// Perplexity's exclusion, and that a pin survives a restart. shared/pinned.ts's own pure functions
// are covered without the app in pinned.spec.ts; this file is the UI wiring on top of them.
import type { ElectronApplication, Page } from '@playwright/test';
import { addAccount, editState, expect, publicState, test, waitForServices } from './fixtures';

const heads = (sidebar: Page) => sidebar.locator('.cell-head');

async function dragTo(
  sidebar: Page,
  from: { x: number; y: number },
  to: { x: number; y: number }
): Promise<void> {
  await sidebar.mouse.move(from.x, from.y);
  await sidebar.mouse.down();
  await sidebar.mouse.move(to.x, to.y, { steps: 12 });
  await sidebar.mouse.up();
}

const centerOf = async (locator: ReturnType<Page['locator']>) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Navigates an account's own page straight to a url, the quickest way to give it a "conversation"
 * of its own to pin: main/index.ts's `remember` tracks it the same way whichever way the page got
 * there (a real account would get there by sending a message, as auto-send.spec.ts does). */
async function goTo(app: ElectronApplication, id: number, url: string): Promise<void> {
  await app.evaluate(
    ({ webContents }, { id, url }) => webContents.fromId(id)?.loadURL(url) ?? Promise.resolve(),
    { id, url }
  );
}

/** Pins the conversation the first account's page is on, then drags that pin from the sidebar
 * onto the grid (which must already show that one account, side by side with the new cell once
 * dropped). */
async function pinAndDropOnGrid(
  app: ElectronApplication,
  sidebar: Page,
  serviceUrl: string,
  chatPath: string
): Promise<void> {
  const [id] = await waitForServices(app, serviceUrl, 1);
  await goTo(app, id as number, `${serviceUrl}${chatPath}`);
  const head = heads(sidebar).first();
  await head.hover();
  await head.getByRole('button', { name: 'Pin this conversation' }).click();

  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  const from = await centerOf(sidebar.locator('.pin'));
  const accountBox = (await heads(sidebar).first().boundingBox()) as {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  await dragTo(sidebar, from, {
    x: accountBox.x + accountBox.width - 15,
    y: accountBox.y + accountBox.height / 2,
  });
  await expect(heads(sidebar)).toHaveCount(2);
}

/** Same technique as search-panel.spec.ts/search-orchestration.spec.ts: there is no sidebar button
 * for this, so these drive the menu item directly, the way the shortcut itself would. */
async function openSearch(app: ElectronApplication, sidebar: Page) {
  await app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+Shift+F');
      if (hit) hit.click();
    }
  });
  const panel = sidebar.locator('[role="dialog"]');
  await expect(panel.locator('#global-search-input')).toBeFocused();
  return panel;
}

test('pinning the open conversation from its cell header shows a badge, lists it under Pinned, and can be unpinned from either place', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await goTo(app, id as number, `${service.url}chat/alpha`);

  const head = heads(sidebar).first();
  await head.hover();
  await head.getByRole('button', { name: 'Pin this conversation' }).click();

  // The pointer is left wherever that click landed, and once the button it just removed stops
  // taking up room, the badge that replaces it may or may not end up under that same spot
  // (font-dependent layout, so this varies by platform) — move away so the check below doesn't
  // depend on it.
  await sidebar.mouse.move(0, 0);
  await expect(head.getByRole('button', { name: 'Pinned' })).toBeVisible();
  await expect(head.getByRole('button', { name: 'Pin this conversation' })).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Collapse Pinned' })).toBeVisible();
  const row = sidebar.locator('.pin');
  await expect(row).toHaveCount(1);

  // Unpin from the sidebar row instead of the badge.
  await row.hover();
  await row.getByRole('button', { name: 'Unpin' }).click();
  await expect(sidebar.getByRole('button', { name: 'Collapse Pinned' })).toHaveCount(0);
  await expect(head.getByRole('button', { name: 'Pin this conversation' })).toBeVisible();
});

test('the "Pinned" badge of the cell header unpins too, the same as the sidebar row', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await goTo(app, id as number, `${service.url}chat/beta`);
  const head = heads(sidebar).first();
  await head.hover();
  await head.getByRole('button', { name: 'Pin this conversation' }).click();

  // Target the badge by its own class rather than by name: whether the pointer, left wherever
  // the click above landed, ends up resting on the badge once it replaces that button depends on
  // font-dependent layout (it reads "Pinned" or "Unpin" accordingly — see CellHeaders.tsx's
  // hover/focus text swap), and that's not what this test is about.
  await head.locator('.pinned-badge').click();
  await expect(head.getByRole('button', { name: 'Pin this conversation' })).toBeVisible();
  await expect(sidebar.locator('.pin')).toHaveCount(0);
});

test('Perplexity offers no way to pin a conversation (its own search has no stable, direct url to a result)', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Perplexity');
  await waitForServices(app, service.url, 2);
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(heads(sidebar)).toHaveCount(2);

  const perplexityHead = heads(sidebar).nth(1);
  await perplexityHead.hover();
  await expect(perplexityHead.getByRole('button', { name: 'Pin this conversation' })).toHaveCount(
    0
  );
});

test('dragging a pinned conversation onto the grid shows it as its own cell: no "Pinned" badge of its own, and never the active account', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const accountId = await sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');
  await pinAndDropOnGrid(app, sidebar, service.url, 'chat/gamma');

  // The account's own cell still carries the interactive "Pinned" badge (it is the one whose page
  // is actually on that conversation); the new cell for the pin itself never does (see
  // CellHeaders.tsx's own PinnedCellHead — it is never state.activeId, so none of that applies).
  const pinnedCell = heads(sidebar).filter({
    hasNot: sidebar.getByRole('button', { name: 'Pinned' }),
  });
  await expect(pinnedCell).toHaveCount(1);
  await expect(
    heads(sidebar).filter({ has: sidebar.getByRole('button', { name: 'Pinned' }) })
  ).toHaveCount(1);

  expect((await publicState(sidebar)).activeId).toBe(accountId);
});

test('removing a pinned cell from the grid keeps it pinned; unpinning removes it from the grid too', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await pinAndDropOnGrid(app, sidebar, service.url, 'chat/delta');

  const pinnedCell = heads(sidebar).filter({
    hasNot: sidebar.getByRole('button', { name: 'Pinned' }),
  });
  await pinnedCell.getByRole('button', { name: 'Remove from the grid' }).click();
  await expect(heads(sidebar)).toHaveCount(1);
  await expect(sidebar.locator('.pin')).toHaveCount(1);

  await sidebar.locator('.pin').hover();
  await sidebar.locator('.pin').getByRole('button', { name: 'Unpin' }).click();
  await expect(sidebar.locator('.pin')).toHaveCount(0);
});

test('the Spaces and Pinned sections of the sidebar collapse and expand independently', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await goTo(app, id as number, `${service.url}chat/epsilon`);
  const head = heads(sidebar).first();
  await head.hover();
  await head.getByRole('button', { name: 'Pin this conversation' }).click();
  await expect(sidebar.locator('#accounts .account')).toHaveCount(1);
  await expect(sidebar.locator('.pin')).toHaveCount(1);

  await sidebar.getByRole('button', { name: 'Collapse Spaces' }).click();
  await expect(sidebar.locator('#accounts .account')).toHaveCount(0);
  await expect(sidebar.locator('.pin')).toHaveCount(1);
  await expect(sidebar.getByRole('button', { name: 'Expand Spaces' })).toBeVisible();

  await sidebar.getByRole('button', { name: 'Collapse Pinned' }).click();
  await expect(sidebar.locator('.pin')).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Expand Pinned' })).toBeVisible();

  await sidebar.getByRole('button', { name: 'Expand Spaces' }).click();
  await sidebar.getByRole('button', { name: 'Expand Pinned' }).click();
  await expect(sidebar.locator('#accounts .account')).toHaveCount(1);
  await expect(sidebar.locator('.pin')).toHaveCount(1);
});

test('a pin survives a restart, account and all', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await goTo(app, id as number, `${service.url}chat/zeta`);
  const head = heads(sidebar).first();
  await head.hover();
  await head.getByRole('button', { name: 'Pin this conversation' }).click();
  await expect(sidebar.locator('.pin')).toHaveCount(1);
  await app.close();

  const again = await launch();
  await expect(again.sidebar.locator('.pin')).toHaveCount(1);
  await expect(heads(again.sidebar).first().getByRole('button', { name: 'Pinned' })).toBeVisible();
});

test('a pin whose page can no longer be reached is shown broken, with a way to remove it', async ({
  launch,
  userDataDir,
}) => {
  const first = await launch();
  const accountId = await first.sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');
  await first.app.close();

  editState(userDataDir, (state) => {
    Object.assign(state, {
      layout: 'grid',
      pinned: [
        {
          id: 'deadpin',
          accountId,
          provider: 'claude',
          title: 'Unreachable chat',
          // Port 1 refuses the connection almost instantly — a real, fast did-fail-load, not a
          // stand-in for one.
          target: { kind: 'url', url: 'http://127.0.0.1:1/dead' },
          pinnedAt: Date.now(),
        },
      ],
      grid: {
        type: 'split',
        axis: 'row',
        children: [
          { type: 'leaf', id: accountId },
          { type: 'leaf', id: 'deadpin' },
        ],
        sizes: [0.5, 0.5],
      },
    });
  });

  const { sidebar } = await launch();
  await expect(heads(sidebar)).toHaveCount(2);
  const broken = heads(sidebar).filter({ hasText: 'Unreachable chat' });
  await expect(broken).toHaveCount(1);
  await expect(broken.locator('.name')).toHaveClass(/italic/, { timeout: 15000 });
  await expect(sidebar.getByText('This conversation is no longer reachable')).toBeVisible();

  await broken.getByRole('button', { name: 'Remove' }).click();
  await expect(heads(sidebar)).toHaveCount(1);
  await expect(sidebar.locator('.pin')).toHaveCount(0);
});

test('pinning a result found by the global search shows it as already pinned, and lists it under Pinned', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');
  const ids = await waitForServices(app, service.url, 2);
  const chatgptId = ids[1] as number;

  // A minimal stand-in for ChatGPT's own command palette (see search-drive.ts's OPEN_ACCELERATOR
  // and search-chatgpt.ts's own extractor): opens on Ctrl/Cmd+K sent as real input, the same as
  // the genuine app, and shows one result shaped exactly as chatgptSearchExtractScript expects —
  // so the real search pipeline runs end to end against it, not a stand-in for the pipeline too.
  await app.evaluate(({ webContents }, id) => {
    webContents.fromId(id)?.executeJavaScript(`(() => {
      const input = document.createElement('input');
      input.id = 'cmdk-input';
      document.body.appendChild(input);
      const results = document.createElement('div');
      results.setAttribute('role', 'listbox');
      results.innerHTML =
        '<a role="option" href="/chat/cherry">' +
        '<span data-testid="global-search-result-preview-trigger"></span>' +
        '<span><span>Cherry pie recipe</span><span>a flaky crust</span></span>' +
        '<span>yesterday</span>' +
        '</a>';
      document.body.appendChild(results);
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') input.focus();
      });
    })()`);
  }, chatgptId);

  const panel = await openSearch(app, sidebar);
  await panel.locator('#global-search-input').fill('cherry');

  const hit = panel.getByRole('option', { name: /Cherry pie recipe/ });
  await expect(hit).toBeVisible({ timeout: 20000 });

  await hit.hover();
  await hit.getByRole('button', { name: 'Pin this conversation' }).click();
  await expect(hit.getByRole('button', { name: 'Unpin' })).toBeVisible();

  await panel.getByRole('button', { name: 'Close search' }).click();
  await expect(sidebar.locator('.pin')).toHaveCount(1);
});
