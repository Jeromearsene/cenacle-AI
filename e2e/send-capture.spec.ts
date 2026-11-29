import fs from 'node:fs';
import { PROVIDERS } from '../src/main/providers';
import {
  countRecognized,
  createRequestLog,
  formatRequests,
  maskPath,
} from '../src/main/send-capture';
import { isAcceptedMessage, type SentMessageShape } from '../src/main/sent-message';
import { evalIn, expect, test, waitForServices } from './fixtures';

const origin = 'https://claude.ai';
const conversation = `${origin}/api/organizations/0d4b2c1e-7a3f-4c1a-9a55-1f2e3d4c5b6a/chat_conversations/9f8e7d6c-5b4a-4321-8abc-0123456789ab`;
const stream = { 'content-type': ['text/event-stream; charset=utf-8'] };

test.describe('send requests capture', () => {
  test('ids and query strings do not appear in the path', () => {
    expect(maskPath(`${conversation}/completion?secret=1#top`)).toBe(
      '/api/organizations/{id}/chat_conversations/{id}/completion'
    );
    expect(maskPath(`${origin}/api/bootstrap/abcdef123456789/statsig`)).toBe(
      '/api/bootstrap/{id}/statsig'
    );
    expect(maskPath(`${origin}/api/v2/event_logging`)).toBe('/api/v2/event_logging');
    expect(maskPath('not a url')).toBe('(invalid address)');
  });

  test('only POST requests are kept, the oldest are dropped, a message is marked', () => {
    const shape = PROVIDERS.claude?.sentMessage as SentMessageShape;
    const log = createRequestLog(2);
    const see = (method: string, url: string, headers: Record<string, string[]>, at: number) => {
      const request = { method, url, statusCode: 200, responseHeaders: headers };
      log.add(request, isAcceptedMessage(request, origin, shape), at);
    };
    see('GET', `${origin}/api/account`, {}, 1);
    see('POST', `${origin}/api/event_logging`, { 'Content-Type': ['application/json'] }, 2);
    see('POST', `${conversation}/title`, { 'Content-Type': ['application/json'] }, 3);
    see('POST', `${conversation}/completion`, stream, 4);
    const kept = log.list();
    expect(kept.map((r) => r.at)).toEqual([3, 4]);
    expect(kept.map((r) => r.recognized)).toEqual([false, true]);
    expect(kept[1]).toMatchObject({
      path: '/api/organizations/{id}/chat_conversations/{id}/completion',
      statusCode: 200,
      type: 'text/event-stream',
    });
    expect(countRecognized(kept)).toBe(1);
    log.clear();
    expect(log.list()).toEqual([]);
  });

  test('the report names the origin, the type of each answer and the message', () => {
    const report = formatRequests(origin, [
      {
        at: new Date(2026, 10, 29, 9, 5, 7).getTime(),
        path: '/a/{id}',
        statusCode: 200,
        type: null,
        recognized: false,
      },
      {
        at: new Date(2026, 10, 29, 9, 5, 8).getTime(),
        path: '/b',
        statusCode: 429,
        type: 'text/event-stream',
        recognized: true,
      },
    ]);
    expect(report.split('\n')).toEqual([
      'POST requests of https://claude.ai, oldest first (ids masked; no query string, no body):',
      '09:05:07  200  -  POST /a/{id}',
      '09:05:08  429  text/event-stream  POST /b  <- message',
    ]);
  });
});

test.describe('View → Development → Capture send requests', () => {
  /** Answers the dialogs for the test and clicks the menu entry. */
  const trigger = async (app: Parameters<typeof evalIn>[0]) => {
    await app.evaluate(({ dialog, clipboard, Menu }) => {
      const g = globalThis as Record<string, unknown>;
      const shown = (g.__shown as string[] | undefined) ?? [];
      g.__shown = shown;
      dialog.showMessageBox = (async (...args: unknown[]) => {
        const options = args[args.length - 1] as { detail?: string };
        shown.push(options.detail ?? '');
        return { response: 0, checkboxChecked: false };
      }) as typeof dialog.showMessageBox;
      clipboard.clear();
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
      const dev = view?.submenu?.items.find((item) => item.label === 'Development');
      dev?.submenu?.items.find((item) => item.id === 'capture-send-requests')?.click();
    });
  };
  const shown = (app: Parameters<typeof evalIn>[0]) =>
    app.evaluate(() => (globalThis as Record<string, unknown>).__shown as string[]);

  test('copies and saves what the page sent, and says whether a message was recognized', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);

    // Nothing sent yet: the tool says so.
    await trigger(app);
    await expect.poll(async () => (await shown(app)).length).toBe(1);
    expect((await shown(app))[0]).toContain('No POST request seen');

    const send = (path: string) =>
      evalIn<number>(
        app,
        id as number,
        `fetch(${JSON.stringify(path)}, { method: 'POST', body: 'secret body' }).then((r) => r.status)`
      );
    await send('/api/organizations/o1/chat_conversations/c1/title');
    await send('/api/organizations/o1/chat_conversations/c1/completion?token=secret');

    await trigger(app);
    await expect.poll(async () => (await shown(app)).length).toBe(2);
    const detail = (await shown(app))[1] as string;
    expect(detail).toContain('2 POST requests since the last capture, 1 taken for a message sent');

    const report = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(report).toContain('POST /api/organizations/o1/chat_conversations/c1/title');
    expect(report).toMatch(
      /200 {2}text\/event-stream {2}POST \/api\/organizations\/o1\/chat_conversations\/c1\/completion {2}<- message/
    );
    // never what the page carried
    expect(report).not.toContain('secret');

    const file = detail.split('\n').pop() as string;
    expect(fs.readFileSync(file, 'utf8')).toBe(report);

    // A capture only covers what happened since the previous one.
    await trigger(app);
    await expect.poll(async () => (await shown(app)).length).toBe(3);
    expect((await shown(app))[2]).toContain('No POST request seen');
  });
});
