import type { Page } from '@playwright/test';
import {
  accountNames,
  addAccount,
  evalIn,
  expect,
  publicState,
  test,
  waitForServices,
} from './fixtures';

test('adds an account of the chosen service', async ({ launch }) => {
  const { sidebar } = await launch();
  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 1']);

  await addAccount(sidebar, 'ChatGPT');

  await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 1', 'ChatGPT 1']);
  await expect(sidebar.locator('.account.active .name')).toHaveText('ChatGPT 1');
  await expect(sidebar.locator('.cell-head .tag')).toHaveText('ChatGPT');
});

test('a sidebar row shows the service as an icon, and names it to screen readers', async ({
  launch,
}) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');

  const rows = sidebar.locator('#accounts .account');
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('.tag')).toHaveCount(0);
  await expect(rows.locator('.provider-name')).toHaveText(['Claude', 'ChatGPT']);
  await expect(rows.nth(1).locator('.provider-name')).toHaveClass(/sr-only/);
  await expect(rows.nth(1)).toHaveAccessibleName(/ChatGPT/);
});

test('the active account keeps its tint under the pointer', async ({ launch }) => {
  const { sidebar } = await launch();
  await addAccount(sidebar, 'ChatGPT');

  const rows = sidebar.locator('#accounts .account');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true');
  const bg = (n: number) => rows.nth(n).evaluate((el) => getComputedStyle(el).backgroundColor);
  await sidebar.mouse.move(0, 0);
  const [idle, active] = [await bg(0), await bg(1)];

  await rows.nth(1).hover();
  expect(await bg(1)).toBe(active);

  // another account still reacts to the pointer, without looking like the active one
  await rows.nth(0).hover();
  expect(await bg(0)).not.toBe(idle);
  expect(await bg(0)).not.toBe(active);
});

test('Tab stays inside the open "Add account" menu', async ({ launch }) => {
  const { sidebar } = await launch();
  await sidebar.getByRole('button', { name: '+ Add account' }).click();
  const items = sidebar.getByRole('menuitem');
  const first = items.first();
  const last = items.last();
  await expect(first).toBeFocused();

  await sidebar.keyboard.press('Shift+Tab');
  // Wraps to the last item instead of leaving the menu for whatever precedes it in the sidebar.
  await expect(last).toBeFocused();
  await sidebar.keyboard.press('Tab');
  await expect(first).toBeFocused();
});

test('renames an account on double click', async ({ launch }) => {
  const { sidebar } = await launch();
  await sidebar.locator('.account .name').dblclick();
  await sidebar.locator('input.rename').fill('Perso');
  await sidebar.locator('input.rename').press('Enter');
  await expect.poll(() => accountNames(sidebar)).toEqual(['Perso']);
});

// The color of the account, as its badge in the sidebar shows it.
const badgeColor = (sidebar: Page) =>
  sidebar
    .locator('.account .dot')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
const rgb = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
};

test.describe('account color', () => {
  test('is chosen next to the name, and shows on the badge and the grid header', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await sidebar.locator('.account').hover();
    await sidebar.locator('.account').getByRole('button', { name: 'Rename' }).click();
    const colors = sidebar.locator('.colors').getByRole('radio');
    await expect(colors).toHaveCount(8);
    await expect(sidebar.locator('.colors').getByRole('radio', { checked: true })).toHaveCount(1);

    const blue = await colors.nth(1).getAttribute('data-color');
    await colors.nth(1).click();
    // the badge follows at once, and the field keeps the focus
    await expect.poll(() => badgeColor(sidebar)).toBe(rgb(blue as string));
    await expect(sidebar.locator('input.rename')).toBeFocused();

    await sidebar.locator('input.rename').press('Enter');
    await expect(sidebar.locator('.editor')).toHaveCount(0);
    await expect.poll(() => badgeColor(sidebar)).toBe(rgb(blue as string));
    await sidebar.getByRole('radio', { name: 'Grid' }).click();
    await expect(sidebar.locator('.cell-head .dot')).toHaveCSS(
      'background-color',
      rgb(blue as string)
    );
  });

  test('Escape gives the name and the color back', async ({ launch }) => {
    const { sidebar } = await launch();
    const before = await badgeColor(sidebar);
    await sidebar.locator('.account .name').dblclick();
    await sidebar.locator('.colors').getByRole('radio').nth(2).click();
    await sidebar.locator('input.rename').fill('Perso');
    await sidebar.locator('input.rename').press('Escape');

    await expect(sidebar.locator('.editor')).toHaveCount(0);
    await expect.poll(() => accountNames(sidebar)).toEqual(['Claude 1']);
    expect(await badgeColor(sidebar)).toBe(before);
  });

  test('is kept when the focus leaves the row, but not when it moves between its fields', async ({
    launch,
  }) => {
    const { sidebar } = await launch();
    await sidebar.locator('.account .name').dblclick();
    await sidebar.locator('input.rename').fill('Perso');
    // Tab goes from the name to the colors: still editing
    await sidebar.keyboard.press('Tab');
    await expect(sidebar.locator('.editor')).toHaveCount(1);
    await sidebar.keyboard.press('ArrowRight');
    await sidebar.keyboard.press('ArrowRight');
    const third = await sidebar
      .locator('.colors')
      .getByRole('radio')
      .nth(2)
      .getAttribute('data-color');
    await expect(sidebar.locator('.colors').getByRole('radio', { checked: true })).toHaveAttribute(
      'data-color',
      third as string
    );

    // leaving the row for the rest of the sidebar confirms both
    await sidebar
      .locator('#sidebar-heading, .brand, nav')
      .first()
      .click({ position: { x: 2, y: 2 } });
    await expect(sidebar.locator('.editor')).toHaveCount(0);
    await expect.poll(() => accountNames(sidebar)).toEqual(['Perso']);
    await expect.poll(() => badgeColor(sidebar)).toBe(rgb(third as string));
  });

  test('Enter on a color confirms the whole edit', async ({ launch }) => {
    const { sidebar } = await launch();
    await sidebar.locator('.account .name').dblclick();
    // The editor puts the focus on the name from an effect, after it is drawn: a key pressed
    // before that goes to whatever else has the focus (it failed on a Windows runner, where the
    // edit ended with the color unchanged).
    await expect(sidebar.locator('input.rename')).toBeFocused();
    await sidebar.keyboard.press('Tab');
    await sidebar.keyboard.press('ArrowRight');
    const second = await sidebar
      .locator('.colors')
      .getByRole('radio')
      .nth(1)
      .getAttribute('data-color');
    await sidebar.keyboard.press('Enter');
    await expect(sidebar.locator('.editor')).toHaveCount(0);
    await expect.poll(() => badgeColor(sidebar)).toBe(rgb(second as string));
  });

  test('only accepts a #rrggbb color', async ({ launch }) => {
    const { sidebar } = await launch();
    const id = await sidebar.locator('.account').first().getAttribute('data-account-id');
    const set = (color: string) =>
      sidebar.evaluate(
        ([i, c]) =>
          (
            window as unknown as {
              multi: { setAccountColor(id: string, color: string): Promise<boolean> };
            }
          ).multi.setAccountColor(i as string, c as string),
        [id, color]
      );
    expect(await set('red')).toBe(false);
    expect(await set('#12345')).toBe(false);
    expect(await set('#A3B83F')).toBe(true);
    await expect.poll(() => badgeColor(sidebar)).toBe(rgb('#a3b83f'));
  });
});

test('isolates the cookies and storage of each account', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Claude');
  const [a, b] = await waitForServices(app, service.url, 2);
  if (a === undefined || b === undefined) throw new Error('missing views');

  await evalIn(app, a, `document.cookie = 'who=A; path=/'; localStorage.setItem('who', 'A')`);

  // Same address, same domain: without isolation, account B would see A's cookie.
  expect(await evalIn<string>(app, b, 'document.cookie')).toBe('');
  expect(await evalIn<string | null>(app, b, `localStorage.getItem('who')`)).toBeNull();

  await evalIn(app, b, `document.cookie = 'who=B; path=/'; localStorage.setItem('who', 'B')`);
  expect(await evalIn<string>(app, a, 'document.cookie')).toBe('who=A');
  expect(await evalIn<string | null>(app, a, `localStorage.getItem('who')`)).toBe('A');
});

test('sends the intended browser identifier for each service', async ({ launch, service }) => {
  const { sidebar } = await launch(); // Claude: "cleaned" identifier
  await expect.poll(() => service.pageUserAgents).toHaveLength(1);
  await addAccount(sidebar, 'Gemini'); // Gemini: Electron's native identifier
  await expect.poll(() => service.pageUserAgents).toHaveLength(2);

  const [claude, gemini] = service.pageUserAgents;
  expect(claude).toContain('Chrome/');
  expect(claude).not.toMatch(/Electron\//);
  expect(claude).not.toMatch(/c(é|e|%c3%a9)nacle/i); // nor the app name
  expect(gemini).toMatch(/Electron\//);
  expect(gemini).toMatch(/^[\x20-\x7e]+$/); // ASCII only: the accents of the app name are mis-encoded
});

test('restores accounts, names and sessions after a restart', async ({ launch, service }) => {
  const first = await launch();
  await first.sidebar.locator('.account .name').dblclick();
  await first.sidebar.locator('input.rename').fill('Perso');
  await first.sidebar.locator('input.rename').press('Enter');
  await addAccount(first.sidebar, 'Gemini');
  await expect.poll(() => accountNames(first.sidebar)).toEqual(['Perso', 'Gemini 1']);

  const [claudeView] = await waitForServices(first.app, service.url, 1);
  if (claudeView === undefined) throw new Error('missing view');
  await evalIn(first.app, claudeView, `localStorage.setItem('who', 'perso')`);
  await first.app.close();

  const second = await launch();
  await expect.poll(() => accountNames(second.sidebar)).toEqual(['Perso', 'Gemini 1']);
  await expect(second.sidebar.locator('.account.active .name')).toHaveText('Gemini 1');

  // The "Perso" account must get its own session back.
  await second.sidebar.locator('.account', { hasText: 'Perso' }).click();
  // After a restart, the Gemini view (active account) is created first: the "Perso" one,
  // opened afterwards, is the most recent.
  const persoView = (await waitForServices(second.app, service.url, 2)).at(-1);
  if (persoView === undefined) throw new Error('missing view');
  await expect
    .poll(() => evalIn<string | null>(second.app, persoView, `localStorage.getItem('who')`))
    .toBe('perso');
});

test('a hidden page regaining focus does not change the active account', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  await addAccount(sidebar, 'Gemini');
  await expect(sidebar.locator('.account.active .name')).toHaveText('Gemini 1');
  const [claudeView] = await waitForServices(app, service.url, 2);

  // Until its first load is over, a page's focus is turned down for another reason.
  await expect
    .poll(() =>
      app.evaluate(({ webContents }, id) => webContents.fromId(id)?.isLoading(), claudeView)
    )
    .toBe(false);
  // Chromium may give the focus back to a hidden page (for example while closing).
  await app.evaluate(({ webContents }, id) => webContents.fromId(id)?.emit('focus'), claudeView);

  // Asked of the main process, which has handled the focus by now: the interface could still show
  // the former account for a moment after a change.
  const { activeId, accounts } = await publicState(sidebar);
  expect(accounts.find((a) => a.id === activeId)?.name).toBe('Gemini 1');
});
