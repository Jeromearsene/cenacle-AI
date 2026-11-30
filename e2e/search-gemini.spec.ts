import fs from 'node:fs';
import path from 'node:path';
import {
  type GeminiRawHit,
  geminiSearchExtractScript,
  geminiTarget,
  parseGeminiSearchOutcome,
  toSearchHits,
} from '../src/main/search-gemini';
import { evalIn, expect, test, waitForServices } from './fixtures';

const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/search/gemini-panel.html'), 'utf8');

// Shaping and parsing: pure functions, no app needed.
test.describe('Gemini search: pure parsing (no app)', () => {
  test('resolves a relative href against the account origin', () => {
    expect(geminiTarget('https://gemini.google.com/app', '/app/0000000000000001')).toBe(
      'https://gemini.google.com/app/0000000000000001'
    );
  });

  test('keeps the fragment (it scrolls straight to the matched message)', () => {
    expect(geminiTarget('https://gemini.google.com/app', '/app/abc#def')).toBe(
      'https://gemini.google.com/app/abc#def'
    );
  });

  test('no href means no target', () => {
    expect(geminiTarget('https://gemini.google.com/app', null)).toBeNull();
  });

  test('reads a well-formed page outcome as is', () => {
    const raw = {
      items: [{ href: '/app/x', title: 'a title', snippet: 'an excerpt', date: '3j' }],
    };
    expect(parseGeminiSearchOutcome(raw)).toEqual([
      { href: '/app/x', title: 'a title', snippet: 'an excerpt', date: '3j' },
    ]);
  });

  test('an empty snippet or date is read as null, not as an empty string', () => {
    const raw = { items: [{ href: '/app/x', title: 'a title', snippet: '', date: '' }] };
    expect(parseGeminiSearchOutcome(raw)).toEqual([
      { href: '/app/x', title: 'a title', snippet: null, date: null },
    ]);
  });

  test('a hit with no href is dropped when shaping into SearchHit[]', () => {
    const raw: GeminiRawHit[] = [
      { href: '/app/0000000000000001', title: 'Kept', snippet: null, date: null },
      { href: null, title: 'Dropped', snippet: null, date: null },
    ];
    expect(toSearchHits('acc1', 'https://gemini.google.com/app', raw)).toEqual([
      {
        accountId: 'acc1',
        provider: 'gemini',
        title: 'Kept',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://gemini.google.com/app/0000000000000001' },
      },
    ]);
  });

  test('whatever the page sends back, garbage in means an empty list, not a crash', () => {
    expect(parseGeminiSearchOutcome(null)).toEqual([]);
    expect(parseGeminiSearchOutcome({})).toEqual([]);
    expect(parseGeminiSearchOutcome({ items: 'nope' })).toEqual([]);
  });
});

// The extraction script against the captured fixture: a real DOM (in the fake service page),
// deterministic, no network. If Gemini changes this dialog's markup, this is what breaks first —
// recapture (search-capture.ts) and update the fixture and the selectors together.
test.describe('Gemini search: reading the real results list', () => {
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
    const raw = await evalIn<unknown>(app, id as number, geminiSearchExtractScript());
    expect(parseGeminiSearchOutcome(raw)).toEqual([
      {
        href: '/app/0000000000000001#0000000000000002',
        title: 'Overview of a gearbox-cog-spring assembly',
        snippet: '"What if the gearbox needs an extra cog to mesh properly?"',
        date: '3j',
      },
    ]);
  });

  test('no results list at all extracts no hits (search not open)', async ({ launch, service }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    const raw = await evalIn<unknown>(app, id as number, geminiSearchExtractScript());
    expect(parseGeminiSearchOutcome(raw)).toEqual([]);
  });
});
