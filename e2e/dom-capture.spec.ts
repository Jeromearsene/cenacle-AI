import fs from 'node:fs';
import { conversationScript, parseConversationOutcome } from '../src/main/dom-capture';
import { evalIn, expect, test, waitForServices } from './fixtures';

const long = 'x'.repeat(200);
const page = `
  <main class="thread" style="color:red">
    <div data-testid="user-message" class="bubble"><p class="p">Bonjour</p></div>
    <div data-testid="assistant-message"><p>${long}</p></div>
    <button aria-label="Send message" type="submit" title="${long}"><svg><path d="M0 0L10 10"></path></svg></button>
    <script>window.secret = 1</script><style>.a{}</style>
  </main>`;

test.describe('conversation DOM capture', () => {
  test('parseConversationOutcome reads whatever the page answers', () => {
    expect(parseConversationOutcome(null).status).toBe('not-found');
    expect(parseConversationOutcome({ html: '' }).status).toBe('not-found');
    expect(parseConversationOutcome({ html: 42 }).status).toBe('not-found');
    expect(parseConversationOutcome({ html: '<main></main>' })).toEqual({
      status: 'ok',
      html: '<main></main>',
      length: 13,
      truncated: false,
    });
    const big = parseConversationOutcome({ html: 'a'.repeat(500_000) });
    expect(big.truncated).toBe(true);
    expect(big.length).toBe(400_000);
  });

  test('the script keeps the structure, drops the noise and cuts the texts', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    await evalIn(app, id as number, `document.body.innerHTML = ${JSON.stringify(page)}`);
    const raw = await evalIn<{ html: string }>(app, id as number, conversationScript());
    const html = parseConversationOutcome(raw).html as string;

    expect(html).toContain('data-testid="user-message"');
    expect(html).toContain('data-testid="assistant-message"');
    expect(html).toContain('aria-label="Send message"');
    expect(html).toContain('Bonjour');
    // noise
    expect(html).not.toMatch(/class=|style=|<script|<style|<path/);
    // texts and long values are cut
    expect(html).not.toContain(long);
    expect(html).toContain('…[truncated]');
    // the page itself is untouched
    expect(await evalIn<boolean>(app, id as number, `!!document.querySelector('.bubble')`)).toBe(
      true
    );
  });

  test('View → Development → Capture conversation DOM copies and saves the capture', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    await evalIn(app, id as number, `document.body.innerHTML = ${JSON.stringify(page)}`);
    await app.evaluate(({ dialog, clipboard, Menu }) => {
      const shown: string[] = [];
      (globalThis as Record<string, unknown>).__domShown = shown;
      dialog.showMessageBox = (async (...args: unknown[]) => {
        shown.push((args[args.length - 1] as { detail?: string }).detail ?? '');
        return { response: 0, checkboxChecked: false };
      }) as typeof dialog.showMessageBox;
      clipboard.clear();
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      const dev = view?.submenu?.items.find((item) => item.label === 'Development');
      dev?.submenu?.items.find((item) => item.id === 'capture-conversation-dom')?.click();
    });
    const shown = () =>
      app.evaluate(() => (globalThis as Record<string, unknown>).__domShown as string[]);
    await expect.poll(async () => (await shown()).length).toBe(1);
    const detail = (await shown())[0] as string;
    expect(detail).toContain('characters copied to the clipboard');

    const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(copied).toContain('data-testid="user-message"');
    const file = detail.split('\n').find((line) => line.endsWith('.html')) as string;
    expect(fs.readFileSync(file, 'utf8')).toBe(copied);
  });
});
