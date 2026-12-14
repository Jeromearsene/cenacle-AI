import type { ElectronApplication, Page } from '@playwright/test';
import { expect, test } from './fixtures';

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
