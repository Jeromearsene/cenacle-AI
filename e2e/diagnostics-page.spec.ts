import fs from 'node:fs';
import path from 'node:path';
import { expect, openSettings, test } from './fixtures';

/** A journal of an earlier launch, long enough to scroll. */
function seedJournal(userDataDir: string, count: number): void {
  const start = Date.now() - count * 1000 - 60_000;
  const entries = Array.from({ length: count }, (_, i) => ({
    at: start + i * 1000,
    event: 'seeded',
    detail: { n: i },
  }));
  fs.writeFileSync(
    path.join(userDataDir, 'diagnostics.json'),
    JSON.stringify({ version: 1, entries })
  );
}

test.describe('the lines of the journal in the settings', () => {
  test('they are shown, the newest at the bottom, and the box scrolls', async ({
    launch,
    userDataDir,
  }) => {
    seedJournal(userDataDir, 300);
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'diagnostics');
    const box = panel.getByTestId('diagnostics-lines');
    const lines = panel.getByTestId('diagnostics-line');
    await expect(lines.first()).toContainText('[app] seeded n=0');
    expect(await lines.count()).toBeGreaterThanOrEqual(300);
    await expect(lines.last()).toBeInViewport();
    await expect(lines.first()).not.toBeInViewport();

    await box.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(lines.first()).toBeInViewport();
  });

  test('new entries come in while the page is open, without moving what is being read', async ({
    launch,
    userDataDir,
  }) => {
    seedJournal(userDataDir, 300);
    const { app, sidebar } = await launch();
    const panel = await openSettings(sidebar, 'diagnostics');
    const box = panel.getByTestId('diagnostics-lines');
    const lines = panel.getByTestId('diagnostics-line');
    await expect(lines.last()).toBeInViewport();

    await app.evaluate(({ powerMonitor }) => powerMonitor.emit('suspend'));
    // The service page may journal something after it: the entry is not necessarily the last one.
    await expect(lines.filter({ hasText: 'power-suspend' })).toBeInViewport();
    await expect(lines.last()).toBeInViewport();

    await box.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(lines.first()).toBeInViewport();
    await app.evaluate(({ powerMonitor }) => powerMonitor.emit('resume'));
    await expect(panel.getByTestId('diagnostics-lines')).toContainText('power-resume');
    await expect(lines.first()).toBeInViewport();
  });

  test('copy puts the whole journal in the clipboard, export leaves it alone', async ({
    launch,
    userDataDir,
  }) => {
    seedJournal(userDataDir, 3);
    const { app, sidebar } = await launch();
    // The exported file goes to the test's own folder, not to the machine's Downloads.
    await app.evaluate(({ app: electron }, dir) => electron.setPath('downloads', dir), userDataDir);
    const panel = await openSettings(sidebar, 'diagnostics');
    await app.evaluate(({ clipboard }) => clipboard.writeText('untouched'));

    await panel.getByTestId('diagnostics-export').click();
    await expect(panel.getByTestId('diagnostics-status')).toContainText('cenacle-diagnostics-');
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe('untouched');
    const file = fs.readdirSync(userDataDir).find((f) => f.startsWith('cenacle-diagnostics-'));
    expect(fs.readFileSync(path.join(userDataDir, file ?? ''), 'utf8')).toContain('seeded n=2');

    const copy = panel.getByTestId('diagnostics-copy');
    await copy.click();
    await expect(copy).toHaveText('Copied');
    const text = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(text).toContain('Cénacle diagnostics journal');
    expect(text).toContain('seeded n=0');
    expect(text).toContain('seeded n=2');
    await expect(copy).toHaveText('Copy');
  });
});
