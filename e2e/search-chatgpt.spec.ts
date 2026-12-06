import fs from 'node:fs';
import path from 'node:path';
import {
  type ChatgptRawHit,
  chatgptSearchExtractScript,
  chatgptTarget,
  parseChatgptSearchOutcome,
  toSearchHits,
} from '../src/main/search-chatgpt';
import { evalIn, expect, test, waitForServices } from './fixtures';

const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/search/chatgpt-panel.html'), 'utf8');

// Shaping and parsing: pure functions, no app needed.
test.describe('ChatGPT search: pure parsing (no app)', () => {
  test('resolves a relative href against the account origin', () => {
    expect(chatgptTarget('https://chatgpt.com/', '/c/00000000-0000-4000-8000-000000000001')).toBe(
      'https://chatgpt.com/c/00000000-0000-4000-8000-000000000001'
    );
  });

  test('keeps the query string (it can scroll straight to the matched message)', () => {
    expect(chatgptTarget('https://chatgpt.com/', '/c/abc?src=history_search&messageId=def')).toBe(
      'https://chatgpt.com/c/abc?src=history_search&messageId=def'
    );
  });

  test('no href means no target', () => {
    expect(chatgptTarget('https://chatgpt.com/', null)).toBeNull();
  });

  test('reads a well-formed page outcome as is', () => {
    const raw = {
      items: [{ href: '/c/x', title: 'a title', snippet: 'an excerpt', date: '23 nov.' }],
    };
    expect(parseChatgptSearchOutcome(raw)).toEqual([
      { href: '/c/x', title: 'a title', snippet: 'an excerpt', date: '23 nov.' },
    ]);
  });

  test('an empty snippet or date is read as null, not as an empty string', () => {
    const raw = { items: [{ href: '/c/x', title: 'a title', snippet: '', date: '' }] };
    expect(parseChatgptSearchOutcome(raw)).toEqual([
      { href: '/c/x', title: 'a title', snippet: null, date: null },
    ]);
  });

  test('a hit with no href is dropped when shaping into SearchHit[]', () => {
    const raw: ChatgptRawHit[] = [
      { href: '/c/00000000-0000-4000-8000-000000000001', title: 'Kept', snippet: null, date: null },
      { href: null, title: 'Dropped', snippet: null, date: null },
    ];
    expect(toSearchHits('acc1', 'https://chatgpt.com/', raw)).toEqual([
      {
        accountId: 'acc1',
        provider: 'chatgpt',
        title: 'Kept',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://chatgpt.com/c/00000000-0000-4000-8000-000000000001' },
      },
    ]);
  });

  test('whatever the page sends back, garbage in means an empty list, not a crash', () => {
    expect(parseChatgptSearchOutcome(null)).toEqual([]);
    expect(parseChatgptSearchOutcome({})).toEqual([]);
    expect(parseChatgptSearchOutcome({ items: 'nope' })).toEqual([]);
  });
});

// The extraction script against the captured fixture: a real DOM (in the fake service page),
// deterministic, no network. If ChatGPT changes this panel's markup, this is what breaks first —
// recapture (search-capture.ts) and update the fixture and the selectors together.
test.describe('ChatGPT search: reading the real results panel', () => {
  test('extracts href, title, excerpt and date from the captured fixture', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      id as number,
      `document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(FIXTURE)})`
    );
    const raw = await evalIn<unknown>(app, id as number, chatgptSearchExtractScript());
    expect(parseChatgptSearchOutcome(raw)).toEqual([
      {
        href: '/c/00000000-0000-4000-8000-000000000001?src=history_search&messageId=00000000-0000-4000-8000-000000000002&historySearchQuery=widg',
        title: 'Widgets and gears overview',
        snippet:
          '…some parts, a few widgets held the assembly together, others were purely decorative.',
        date: '23 nov.',
      },
      {
        href: '/c/00000000-0000-4000-8000-000000000003?src=history_search&messageId=00000000-0000-4000-8000-000000000004&historySearchQuery=widg',
        title: 'Unrelated conversation title',
        snippet: '…mentioned a spare widget in passing, nothing more.',
        date: '28 mars 2025',
      },
    ]);
  });

  test('no results panel at all extracts no hits (search not open)', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    const raw = await evalIn<unknown>(app, id as number, chatgptSearchExtractScript());
    expect(parseChatgptSearchOutcome(raw)).toEqual([]);
  });
});
