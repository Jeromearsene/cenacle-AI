import fs from 'node:fs';
import type { ElectronApplication } from '@playwright/test';
import {
  addAccount,
  answerDialogs,
  chooseDevelopmentEntry,
  evalIn,
  expect,
  shownDialogs,
  test,
  waitForServices,
} from './fixtures';

/** The label of an entry of View → Development, by its id. */
const developmentLabel = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, id) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View');
    const development = view?.submenu?.items.find((item) => item.label === 'Development');
    return development?.submenu?.items.find((item) => item.id === id)?.label;
  }, id);

test.describe('View → Development → Record session', () => {
  test('writes the requests, the answers and the page on one timeline, never a text', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    await answerDialogs(app);
    await app.evaluate(({ clipboard }) => clipboard.clear());
    const send = (path: string, body: string) =>
      evalIn<number>(
        app,
        id as number,
        `fetch(${JSON.stringify(path)}, { method: 'POST', body: ${JSON.stringify(body)} }).then((r) => r.status)`
      );

    // Before the recording: not in it.
    await send('/api/organizations/o1/chat_conversations/c1/before', 'x');

    expect(await developmentLabel(app, 'record-session')).toBe('Record session (dev)…');
    await chooseDevelopmentEntry(app, 'record-session');
    await expect.poll(async () => (await shownDialogs(app)).length).toBe(1);
    expect((await shownDialogs(app))[0]).toContain('Recording started');
    expect(await developmentLabel(app, 'record-session')).toBe('Stop session recording (dev)…');

    // What a conversation page does when a message is sent: calls, a reply that streams, a box
    // that empties.
    await send('/api/organizations/o1/chat_conversations/c1/title?token=abc123', 'secret body');
    await send('/claudeai-rpc/anthropic.Usage/Get', 'secret call');
    await send('/api/organizations/o1/chat_conversations/c1/completion', 'secret prompt');
    await evalIn(
      app,
      id as number,
      `new Promise((resolve) => {
        const box = document.createElement('div');
        box.setAttribute('data-testid', 'chat-input');
        box.setAttribute('contenteditable', 'true');
        box.setAttribute('role', 'textbox');
        document.body.appendChild(box);
        box.textContent = 'a very private sentence';
        setTimeout(() => {
          box.textContent = '';
          const reply = document.createElement('div');
          reply.setAttribute('data-testid', 'assistant-message');
          reply.setAttribute('data-is-streaming', 'true');
          reply.textContent = 'the private reply';
          document.body.appendChild(reply);
          setTimeout(() => {
            reply.setAttribute('data-is-streaming', 'false');
            setTimeout(resolve, 600);
          }, 900);
        }, 500);
      })`
    );

    await chooseDevelopmentEntry(app, 'record-session');
    await expect.poll(async () => (await shownDialogs(app)).length).toBe(2);
    expect(await developmentLabel(app, 'record-session')).toBe('Record session (dev)…');

    const detail = (await shownDialogs(app))[1] as string;
    expect(detail).toContain('copied to the clipboard');
    const report = await app.evaluate(({ clipboard }) => clipboard.readText());
    const file = /saved to:\n(.+)\n/.exec(detail)?.[1] as string;
    expect(fs.readFileSync(file, 'utf8')).toBe(report);

    expect(report).toContain(`Service: claude (${new URL(service.url).origin})`);
    expect(report).toMatch(/\nAccount: Claude 1 \(claude\) #\w+\n/);
    expect(report).toContain(
      'Answers: shapes of JSON, event-stream and protobuf answers read through the page debugger'
    );
    // The calls: every verb is kept, the query by its names, the message marked.
    expect(report).toMatch(
      /net +POST \/api\/organizations\/o1\/chat_conversations\/c1\/title\?token {2}200 {2}application\/json/
    );
    expect(report).toMatch(
      /net +POST \/api\/organizations\/o1\/chat_conversations\/c1\/completion {2}200 {2}text\/event-stream {2}<- message/
    );
    // The answers, by shape.
    expect(report).toMatch(
      /body +POST \/api\/organizations\/o1\/chat_conversations\/c1\/title\?token {2}\{\}/
    );
    expect(report).toMatch(
      /body +POST \/api\/organizations\/o1\/chat_conversations\/c1\/completion {2}stream:/
    );
    expect(report).toContain('    message_stop {}');
    // A protobuf answer: by field numbers, the moment as its distance from now.
    expect(report).toMatch(
      /body +POST \/claudeai-rpc\/anthropic\.Usage\/Get {2}\{1:string,2:varint\(7\),3:\{1:time\(\+2h5\dm\)\}\}/
    );
    // The page: the box, the reply and its streaming mark.
    expect(report).toMatch(/dom +\+ div\[data-testid=chat-input\]\[role=textbox\]/);
    expect(report).toMatch(/dom +composer empty/);
    expect(report).toMatch(/dom +\+ div\[data-testid=assistant-message\]/);
    expect(report).toMatch(/dom +~ div\[data-testid=assistant-message\] data-is-streaming=false/);
    // The app's own decision, on the same clock.
    expect(report).toMatch(/journal +\[.*\] message-sent from=page/);
    // The elements left at the end.
    expect(report).toMatch(/\n {2}div\[data-testid=assistant-message\]\n/);

    // Before the start is not in it, and nothing that was written or read is.
    expect(report).not.toContain('/before');
    expect(report).not.toMatch(/abc123|secret|private/);
  });

  test('a service whose way of taking a message is unknown is refused, and nothing records', async ({
    launch,
  }) => {
    const { app, sidebar } = await launch();
    await answerDialogs(app);
    await addAccount(sidebar, 'ChatGPT');
    await expect(sidebar.locator('.account.active .name')).toHaveText('ChatGPT 1');
    await chooseDevelopmentEntry(app, 'record-session');
    await expect.poll(async () => (await shownDialogs(app)).length).toBe(1);
    expect((await shownDialogs(app))[0]).toBe('Recording a session is not set up for chatgpt.');
    expect(await developmentLabel(app, 'record-session')).toBe('Record session (dev)…');
  });
});
