import type { ElectronApplication, Page } from '@playwright/test';
import { expect, test, waitForServices } from './fixtures';

// Same technique as search-orchestration.spec.ts: there is no sidebar button for this (the design
// is shortcut/menu-only, see SearchPanel.tsx's own comment), so these drive the menu item
// directly, the way Electron itself would once ⌘⇧F / Ctrl+Shift+F fires.
async function openSearch(app: ElectronApplication, sidebar: Page) {
  await app.evaluate(({ Menu }) => {
    for (const item of Menu.getApplicationMenu()?.items ?? []) {
      const hit = item.submenu?.items.find((i) => i.accelerator === 'CmdOrCtrl+Shift+F');
      if (hit) hit.click();
    }
  });
  const panel = sidebar.locator('[role="dialog"]');
  // The panel resets its query and takes the focus in an effect that runs after it is shown: a
  // `fill` that lands before that is wiped by the reset (the results never show). The focus is
  // the last thing the effect does, so waiting for it is waiting for the reset to be over.
  await expect(panel.locator('#global-search-input')).toBeFocused();
  return panel;
}

test('opens from the menu with the input focused, the shortcut badge, and nothing else showing', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const panel = await openSearch(app, sidebar);
  await expect(panel).toBeVisible();
  await expect(panel.locator('#global-search-input')).toBeFocused();
  await expect(panel.locator('#global-search-input')).toHaveAttribute(
    'placeholder',
    'Search all spaces…'
  );
  const badge = process.platform === 'darwin' ? '⌘⇧F' : 'Ctrl+Shift+F';
  await expect(panel.locator('kbd').first()).toHaveText(badge);
  // An empty query shows no group, no skeleton, and no "nothing found" message either — see
  // SearchPanel's `showResults` guard.
  await expect(panel.getByRole('listbox')).toHaveCount(0);
});

test("opening the panel claims back the window's own native focus, not just the input's DOM focus", async ({
  launch,
  service,
}) => {
  // `toBeFocused()` above only ever proves DOM focus inside this window's own renderer — true the
  // instant SearchPanel's effect calls `input.focus()`, whatever native OS keyboard focus is doing
  // meanwhile. The ordinary way this panel gets opened is from looking at an account a moment ago
  // (selectAccount's own `activeContents()?.focus()` in index.ts), which leaves that account's own
  // view holding the window's native focus — hiding it (setSearchOpen's own `setVisible(false)`)
  // does not give that back on its own (see the `wc.on('focus', …)` handler's own comment: hidden
  // is not the same as unfocused). A screen recording caught exactly this gap: several seconds of
  // typing into a just-opened panel going nowhere at all, nothing wrong with the input's own DOM
  // focus the whole time.
  const { app, sidebar } = await launch();
  const [wcId] = await waitForServices(app, service.url, 1);
  const interfaceFocused = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.isFocused());
  // Same technique as switcher-panel.spec.ts's own `focusInterface`: a freshly shown window has no
  // real window manager here to give it the system's focus on its own, so the request is repeated
  // until it has actually taken — establishing a known starting point before handing focus to the
  // account view below.
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.focus())
    )
    .toBeUndefined();
  await expect.poll(interfaceFocused).toBe(true);

  await app.evaluate(({ webContents }, id) => webContents.fromId(id)?.focus(), wcId);
  await expect
    .poll(() => app.evaluate(({ webContents }, id) => webContents.fromId(id)?.isFocused(), wcId))
    .toBe(true);
  await expect.poll(interfaceFocused).toBe(false);

  await openSearch(app, sidebar);

  await expect.poll(interfaceFocused).toBe(true);
});

test('closes on Escape and on an outside click', async ({ launch }) => {
  const { app, sidebar } = await launch();
  const panel = await openSearch(app, sidebar);
  // Same technique as settings.spec.ts: opening focuses the input, which is also a sign the
  // Escape listener below is now attached.
  await expect(panel.locator('#global-search-input')).toBeFocused();
  await sidebar.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  await openSearch(app, sidebar);
  await sidebar.locator('[data-testid="search-backdrop"]').click({ position: { x: 5, y: 5 } });
  await expect(panel).toBeHidden();
});

test('the close button closes it too', async ({ launch }) => {
  const { app, sidebar } = await launch();
  const panel = await openSearch(app, sidebar);
  await panel.getByRole('button', { name: 'Close search' }).click();
  await expect(panel).toBeHidden();
});

test('typing debounces then searches live, settling on "no results" once nothing focuses', async ({
  launch,
}) => {
  const { app, sidebar } = await launch();
  const panel = await openSearch(app, sidebar);
  await panel.locator('#global-search-input').fill('widget');

  // Debounced (see DEBOUNCE_MS), then the fake service page — no command palette of its own — never
  // focuses a search field, so this genuinely runs the full pipeline (menu → IPC → search-drive's
  // own focus budget, ~700ms) through to its real "nothing found" outcome, not a stand-in for it.
  // That settling is a one-way trip once a query is set (it only ever goes from nothing shown to
  // the empty state, never back), so a generous timeout here is just headroom for a loaded machine,
  // not a race against the result disappearing again. The in-between loading state (a group header
  // + skeleton while a search is in flight) is real too, but far too brief to assert on reliably
  // here — its own shape is covered without any timing risk in search-groups.spec.ts.
  await expect(panel.getByText('No results in your spaces for “widget”')).toBeVisible({
    timeout: 20000,
  });
  await expect(panel.getByText('Claude · Claude 1')).toBeHidden();
});

test('typing a second query cancels the first rather than waiting for it to finish on its own', async ({
  launch,
  service,
}) => {
  // A query typed while one is still in flight is fired right away now, not queued behind it (see
  // SearchPanel's own comment on DEBOUNCE_MS) — and the one it supersedes is actually cancelled,
  // not just outlived (see runSearch's own comment in main/index.ts, and DriveOptions.signal in
  // search-drive.ts): its own per-account sequence stops at its very next checkpoint rather than
  // running out its full schedule. A screen recording once caught the opposite: the whole list
  // flashing back to "loading" several seconds after the input had stopped changing — the queued
  // query firing, at last, long after the person had moved on.
  //
  // This is the one thing a UI-only indicator (dimming, say) could never prove: "widgetb" is only
  // allowed to start its own sequence on this account once "widgeta"'s own has actually wound down
  // (see searchAccountChains in index.ts, which still sequences the two even with cancellation —
  // see its own comment on why). So "widgetb" settling quickly here is only possible if "widgeta"
  // was genuinely cut short, not merely ignored: left to run its course, "widgeta" alone would
  // need its full COLD_FOCUS_SCHEDULE (3200ms, since the fake service page has no command palette
  // of its own and so never focuses) before "widgetb" could even begin.
  //
  // Forcing the account cold (closing its page, the same technique as
  // search-orchestration.spec.ts's "an account whose page is gone...") is what gives "widgeta" that
  // long a schedule to be cut short out of in the first place — a warm account's own schedule is
  // under a second, nowhere near enough room to tell "cancelled" apart from "just finished".
  const { app, sidebar } = await launch();
  const [wcId] = await waitForServices(app, service.url, 1);
  await app.evaluate(({ webContents }, id) => webContents.fromId(id)?.close(), wcId);

  const panel = await openSearch(app, sidebar);
  await panel.locator('#global-search-input').fill('widgeta');
  // Loading, not yet settled: the group header shows up the moment the search is actually fired,
  // well before the cold reload it is waiting on could possibly have finished.
  await expect(panel.getByText('Claude · Claude 1')).toBeVisible();

  await panel.locator('#global-search-input').fill('widgetb');
  // Well under COLD_FOCUS_SCHEDULE's own 3200ms total — only reachable if "widgeta" was actually
  // stopped early, not merely waited out.
  await expect(panel.getByText('No results in your spaces for “widgetb”')).toBeVisible({
    timeout: 3000,
  });
});

test('clearing the query back to empty hides the results view again', async ({ launch }) => {
  const { app, sidebar } = await launch();
  const panel = await openSearch(app, sidebar);
  await panel.locator('#global-search-input').fill('widget');
  // Showing the listbox itself is a purely local render (see showResults in SearchPanel.tsx — it
  // only asks whether the query is non-empty, no pipeline to wait on), but this still goes through
  // a real Electron window update, same headroom reasoning as the generous timeout above.
  await expect(panel.getByRole('listbox')).toBeVisible({ timeout: 20000 });

  await panel.locator('#global-search-input').fill('');
  await expect(panel.getByRole('listbox')).toHaveCount(0);
});

test('reopening resets the previous query and results', async ({ launch }) => {
  const { app, sidebar } = await launch();
  let panel = await openSearch(app, sidebar);
  await panel.locator('#global-search-input').fill('widget');
  await expect(panel.getByRole('listbox')).toBeVisible({ timeout: 20000 });
  await sidebar.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  panel = await openSearch(app, sidebar);
  await expect(panel.locator('#global-search-input')).toHaveValue('');
  await expect(panel.getByRole('listbox')).toHaveCount(0);
});
