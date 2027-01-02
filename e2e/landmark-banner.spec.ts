import type { ElectronApplication, Page } from '@playwright/test';
import { createLandmarkAlerts, landmarkReport } from '../src/main/landmark-alert';
import {
  addAccount,
  evalIn,
  expect,
  openSettings,
  publicState,
  serviceIds,
  test,
  waitForServices,
} from './fixtures';

const claude = { provider: 'claude', site: 'claude.ai', since: Date.UTC(2027, 0, 2, 9, 42) };

test.describe('landmark alerts', () => {
  test('one warning per lost account, ignored for the whole service', () => {
    const alerts = createLandmarkAlerts();
    expect(alerts.lose('a', claude)).toBe(true);
    expect(alerts.lose('a', claude)).toBe(false);
    alerts.lose('b', claude);
    alerts.lose('c', { ...claude, provider: 'other' });
    expect(alerts.dismiss('a')).toBe(true);
    expect([alerts.warns('a'), alerts.warns('b'), alerts.warns('c')]).toEqual([false, false, true]);
    expect(alerts.all().b?.dismissed).toBe(true);
  });

  test('an ignored warning comes back once the box was there again, then gone', () => {
    const alerts = createLandmarkAlerts();
    alerts.lose('a', claude);
    alerts.lose('b', claude);
    alerts.dismiss('a');
    alerts.remove('a');
    // Another account of the service is still lost: it stays ignored.
    expect(alerts.warns('b')).toBe(false);
    alerts.remove('b');
    alerts.lose('a', claude);
    expect(alerts.warns('a')).toBe(true);
    expect(alerts.remove('unknown')).toBe(false);
  });

  test('the report says what is missing, not who or how many accounts', () => {
    const report = landmarkReport({
      app: 'Cénacle 1.2.3',
      system: 'linux x64',
      alerts: {
        'account-one': { site: 'claude.ai', since: claude.since + 60_000, dismissed: false },
        'account-two': { site: 'claude.ai', since: claude.since, dismissed: true },
      },
    });
    expect(report.split('\n')).toEqual([
      'Cénacle 1.2.3',
      'System: linux x64',
      'claude.ai: message box not found since 2027-01-02T09:42:00.000Z',
    ]);
  });
});

/** Opens two pages without their message box, which is what makes it taken as gone. */
async function loseBox(app: ElectronApplication, sidebar: Page, id: number, expected = 2) {
  await evalIn(app, id, "location.href = '/new'");
  await expect.poll(() => lines(sidebar)).toHaveLength(expected - 1);
  await evalIn(app, id, "history.pushState({}, '', '/chat/abc')");
  await expect.poll(() => lines(sidebar)).toHaveLength(expected);
}

const lines = (sidebar: Page) =>
  sidebar.evaluate(async () => {
    const { multi } = window as unknown as {
      multi: { getDiagnostics(): Promise<{ event: string }[]> };
    };
    return (await multi.getDiagnostics()).filter((line) => line.event.startsWith('landmark-'));
  });

const stripHeights = async (sidebar: Page) =>
  (await publicState(sidebar)).rects.map((r) => r.stripH);

/** Keeps what the app copies and opens, without touching the system's clipboard or browser. */
const watchOutside = (app: ElectronApplication) =>
  app.evaluate(({ clipboard, shell }) => {
    const g = globalThis as Record<string, unknown>;
    clipboard.writeText = async (text: string) => {
      g.__copied = text;
    };
    shell.openExternal = async (url: string) => {
      g.__opened = url;
    };
  });

const outside = (app: ElectronApplication, key: '__copied' | '__opened') =>
  app.evaluate((_electron, key) => (globalThis as Record<string, unknown>)[key], key);

const env = { CENACLE_TEST_LANDMARK_MS: '300' };

test.describe('landmark banner (app)', () => {
  test('warns on the cell, gives the details and a diagnostic to copy', async ({
    launch,
    service,
  }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({ env });
    const [id] = await waitForServices(app, service.url, 1);
    await watchOutside(app);
    const strip = sidebar.getByTestId('landmark-strip');
    await expect(strip).toHaveCount(0);

    await loseBox(app, sidebar, id as number);
    await expect(strip).toContainText('claude.ai seems to have changed');
    await expect(strip.getByTestId('landmark-update')).toHaveCount(0);
    await expect.poll(() => stripHeights(sidebar)).toEqual([36]);

    await strip.getByTestId('landmark-detail').click();
    const section = sidebar.getByTestId('landmark-section');
    await expect(section).toContainText('message box not found on claude.ai since');
    await section.getByTestId('landmark-copy').click();
    await expect.poll(() => outside(app, '__copied')).toContain('claude.ai: message box not found');
    const name = (await publicState(sidebar)).accounts[0]?.name as string;
    expect(await outside(app, '__copied')).not.toContain(name);
  });

  test('ignored, it leaves every account of the service; the details remain', async ({
    launch,
    service,
  }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({ env });
    const [first] = await waitForServices(app, service.url, 1);
    await loseBox(app, sidebar, first as number);
    await addAccount(sidebar, 'Claude');
    await waitForServices(app, service.url, 2);
    const second = (await serviceIds(app, service.url)).find((id) => id !== first) as number;
    await loseBox(app, sidebar, second, 4);
    const strip = sidebar.getByTestId('landmark-strip');
    await expect(strip).toHaveCount(1);

    await strip.getByTestId('landmark-dismiss').click();
    await expect(strip).toHaveCount(0);
    await expect.poll(() => stripHeights(sidebar)).toEqual([0]);
    // The other account of the service is not warned about either.
    await sidebar.locator('.account').first().click();
    await expect
      .poll(async () => (await publicState(sidebar)).activeId)
      .toBe((await publicState(sidebar)).accounts[0]?.id);
    await expect(strip).toHaveCount(0);
    const panel = await openSettings(sidebar, 'diagnostics');
    await expect(panel.getByTestId('landmark-section').locator('li')).toHaveCount(2);
  });

  test('goes once the box is found again', async ({ launch, service }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({ env });
    const [id] = await waitForServices(app, service.url, 1);
    await loseBox(app, sidebar, id as number);
    const strip = sidebar.getByTestId('landmark-strip');
    await expect(strip).toBeVisible();
    service.mode = 'ok';
    await evalIn(app, id as number, "location.href = '/chat/ghi'");
    await expect(strip).toHaveCount(0);
    await expect.poll(() => stripHeights(sidebar)).toEqual([0]);
  });

  test('a narrow cell keeps the words short, and they lead to the details', async ({
    launch,
    service,
  }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({ env });
    const [id] = await waitForServices(app, service.url, 1);
    await loseBox(app, sidebar, id as number);
    // Two cells side by side in the smallest window the app allows.
    await addAccount(sidebar, 'Claude');
    await sidebar.evaluate(async () => {
      const { multi } = window as unknown as {
        multi: { setLayout(mode: string): Promise<unknown> };
      };
      await multi.setLayout('grid');
    });
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0];
      window?.unmaximize();
      window?.setSize(900, 600);
    });
    const summary = sidebar.getByTestId('landmark-summary');
    await expect(summary).toHaveText('claude.ai has changed');
    await summary.click();
    await expect(sidebar.getByTestId('landmark-section')).toBeVisible();
  });

  test('offers the newer version when there is one', async ({ launch, service }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({
      env: { ...env, CENACLE_TEST_UPDATE_VERSION: '99.0.0' },
    });
    const [id] = await waitForServices(app, service.url, 1);
    await watchOutside(app);
    await loseBox(app, sidebar, id as number);
    await sidebar.getByTestId('landmark-update').click();
    await expect
      .poll(() => outside(app, '__opened'))
      .toBe('https://github.com/Jeromearsene/cenacle-AI/releases/latest');
    const panel = await openSettings(sidebar, 'diagnostics');
    await expect(panel.getByTestId('landmark-section')).toContainText('Cénacle 99.0.0');
  });
});
