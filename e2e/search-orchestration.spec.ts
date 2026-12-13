import type { ElectronApplication } from '@playwright/test';
import type { SearchResultEvent } from '../src/shared/search';
import type { MultiApi } from '../src/shared/types';
import { addAccount, expect, test, waitForServices } from './fixtures';

// `sidebar.evaluate` runs this file's callbacks in the renderer's own `window`, which really does
// carry `multi` (see preload/index.ts) — but env.d.ts's augmentation of it only applies to the
// renderer's own tsconfig (tsconfig.web.json), not to this file's (tsconfig.node.json, which
// covers e2e/), so it is repeated here, scoped to this file only.
declare global {
  interface Window {
    multi: MultiApi;
  }
}

// Same technique as settings.spec.ts: the OS-level key binding can't be exercised from here, so
// these drive the menu item directly, the way Electron itself would once the accelerator fires.
function findSearchMenuItem(app: ElectronApplication) {
  return app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+Shift+F');
      if (hit) return { parent: item.label, label: hit.label };
    }
    return null;
  });
}

function clickSearchMenuItem(app: ElectronApplication) {
  return app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+Shift+F');
      if (hit) hit.click();
    }
  });
}

// Same helper as settings.spec.ts: the service pages are separate native views, stacked above the
// window's own page, so only hiding them lets a dialog drawn in that page cover them too.
const nativeViewsVisible = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) =>
    (BrowserWindow.getAllWindows()[0]?.contentView.children ?? []).map((v) =>
      (v as unknown as { getVisible(): boolean }).getVisible()
    )
  );

test('reachable from the application menu, under ⌘⇧F / Ctrl+Shift+F', async ({ launch }) => {
  const { app } = await launch();
  const found = await findSearchMenuItem(app);
  // Under View, same menu as the other window-wide shortcuts (grid, sidebar mode…) — unlike
  // Settings, which sits in the app/File menu on every platform.
  expect(found).toEqual({ parent: 'View', label: 'Search all spaces…' });
});

test('the menu item tells the interface to open the search panel', async ({ launch }) => {
  const { app, sidebar } = await launch();
  const opened = sidebar.evaluate(
    () => new Promise<void>((resolve) => window.multi.onOpenSearch(() => resolve()))
  );
  await clickSearchMenuItem(app);
  await opened;
});

test('opening the search panel hides the service pages too, like Settings', async ({ launch }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Gemini');
  // Grid layout, so both pages are visible at once (Single only shows the active one).
  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect.poll(() => nativeViewsVisible(app)).toEqual([true, true]);

  await sidebar.evaluate(() => window.multi.setSearchOpen(true));
  await expect.poll(() => nativeViewsVisible(app)).toEqual([false, false]);

  await sidebar.evaluate(() => window.multi.setSearchOpen(false));
  await expect.poll(() => nativeViewsVisible(app)).toEqual([true, true]);
});

test('running a search drives every account live and reports back tagged with its generation', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const accountId = await sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');

  // The fake service page (see fixtures.ts) has no command palette of its own, so the account's
  // search never focuses within budget — a real, deterministic outcome of the full pipeline
  // (menu/IPC → runSearch → searchAccount → pollUntil's timeout), not a stub standing in for it.
  const { gen, results } = await sidebar.evaluate(
    (query) =>
      new Promise<{ gen: number; results: SearchResultEvent[] }>((resolve) => {
        const seen: SearchResultEvent[] = [];
        let currentGen = -1;
        const stop = window.multi.onSearchResult((r) => {
          seen.push(r);
          if (r.gen === currentGen) {
            stop();
            resolve({ gen: currentGen, results: seen });
          }
        });
        window.multi.search(query).then((g) => {
          currentGen = g;
        });
      }),
    'widget'
  );

  expect(gen).toBeGreaterThan(0);
  expect(results).toEqual([{ gen, accountId, status: 'search-unavailable', hits: [] }]);
});

test('a second search supersedes the first: only its own generation is waited for', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const accountId = await sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');

  const gens = await sidebar.evaluate(() =>
    Promise.all([window.multi.search('first'), window.multi.search('second')])
  );
  expect(gens[1]).toBeGreaterThan(gens[0]);

  // Only the second (current) generation's result is ever delivered for this account — the
  // first is superseded and dropped (see runSearch's generation guard in main/index.ts).
  const results = await sidebar.evaluate(
    () =>
      new Promise<SearchResultEvent[]>((resolve) => {
        const seen: SearchResultEvent[] = [];
        const stop = window.multi.onSearchResult((r) => {
          seen.push(r);
          stop();
          resolve(seen);
        });
      })
  );
  expect(results).toEqual([{ gen: gens[1], accountId, status: 'search-unavailable', hits: [] }]);
});

test('an account whose page is gone when the search starts gets a fresh one loaded for it, and still reports in correctly, whichever of its own two replies gets there first', async ({
  launch,
  service,
}) => {
  // Confirmed live: an account not currently shown has no page at all yet (views are created
  // lazily — see placeViews in main/index.ts), which runSearch treats the same way as a page that
  // was destroyed out from under it — the branch this test destroys the page to reach. Both used
  // to be dead ends, reported back as search-unavailable without even trying: an account that had
  // not been opened in a while (excluded from the grid, or just not visited this session) was
  // silently left out of "search every account", the opposite of what the feature promises.
  // runSearch now loads a page for it instead — hidden, purely to search it — the same one this
  // test proves came up by waiting for a fresh service page to appear at this account's origin.
  //
  // Separately: that branch used to reply synchronously, inside runSearch itself, so its
  // 'search:result' could reach the renderer before window.multi.search(query)'s own promise had —
  // guaranteed to, every time. runSearch now defers every reply past its own return (see its own
  // comment in main/index.ts), which makes that far less likely, but 'search:result' and the
  // search() call's own reply are still two separate messages from main with nothing promising
  // their relative order, so this doesn't assert one happens before the other — under load, either
  // can still win (and this test did, once, before the fix below). What actually fixed the symptom
  // (that account's group stuck on "loading" forever) is on the renderer side: SearchPanel.tsx
  // buffers a 'search:result' that arrives before its own generation is known, rather than
  // dropping it (see splitBufferedResults in shared/search-groups.ts, unit-tested there) — so this
  // only checks that the result itself is correct and really does arrive, once both legs are in,
  // in whichever order. The final status is still search-unavailable either way: the fixture page
  // has no real command palette of its own for searchAccount to ever focus (see fixtures.ts) — the
  // point of this test is that it gets there by actually trying the freshly reloaded page, not by
  // giving up on the spot.
  const { app, sidebar } = await launch();
  const accountId = await sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');
  const [wcId] = await waitForServices(app, service.url, 1);
  await app.evaluate(({ webContents }, id) => webContents.fromId(id)?.close(), wcId);

  const resultPromise = sidebar.evaluate(
    (query) =>
      new Promise<{ gen: number; result: SearchResultEvent }>((resolve) => {
        let gen: number | null = null;
        let result: SearchResultEvent | null = null;
        const maybeResolve = () => {
          if (gen !== null && result !== null) resolve({ gen, result });
        };
        const stop = window.multi.onSearchResult((r) => {
          stop();
          result = r;
          maybeResolve();
        });
        window.multi.search(query).then((g) => {
          gen = g;
          maybeResolve();
        });
      }),
    'widget'
  );

  const [newWcId] = await waitForServices(app, service.url, 1);
  expect(newWcId).not.toBe(wcId);

  const { gen, result } = await resultPromise;
  expect(result).toEqual({ gen, accountId, status: 'search-unavailable', hits: [] });
});

test('opening a url hit navigates that account’s page and brings it back to the front', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Gemini');
  // Select the second account, so opening a hit on the first one must actively bring it back —
  // not just happen to already be the one shown.
  await sidebar.locator('#accounts .account').nth(1).click();
  await expect(sidebar.locator('#accounts .account').nth(1)).toHaveAttribute(
    'aria-current',
    'true'
  );

  const firstId = await sidebar
    .locator('#accounts .account')
    .first()
    .getAttribute('data-account-id');
  const targetUrl = `${service.url}conversations/abc123`;
  const ok = await sidebar.evaluate(
    ({ id, url }) => window.multi.openSearchHit(id as string, { kind: 'url', url }, 'widget'),
    { id: firstId, url: targetUrl }
  );
  expect(ok).toBe(true);

  await expect(sidebar.locator('#accounts .account').first()).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => {
        const view = BrowserWindow.getAllWindows()[0]?.contentView.children[0];
        return (
          view as unknown as { webContents: { getURL(): string } } | undefined
        )?.webContents.getURL();
      })
    )
    .toBe(targetUrl);
});

test('opening a replay hit on a fake page (no command palette) fails cleanly, false', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  const id = await sidebar.locator('#accounts .account').first().getAttribute('data-account-id');
  const ok = await sidebar.evaluate(
    (accountId) =>
      window.multi.openSearchHit(
        accountId as string,
        { kind: 'replay', resultId: 'TH:abc' },
        'widget'
      ),
    id
  );
  expect(ok).toBe(false);
});
