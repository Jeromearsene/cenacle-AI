import fs from 'node:fs';
import path from 'node:path';
import {
  type PerplexityRawHit,
  parsePerplexitySearchOutcome,
  perplexitySearchExtractScript,
  toSearchHits,
} from '../src/main/search-perplexity';
import { evalIn, expect, test, waitForServices } from './fixtures';

const FIXTURE = fs.readFileSync(
  path.join(__dirname, 'fixtures/search/perplexity-panel.html'),
  'utf8'
);

// Shaping and parsing: pure functions, no app needed.
test.describe('Perplexity search: pure parsing (no app)', () => {
  test('reads a well-formed page outcome as is', () => {
    const raw = {
      items: [{ resultId: 'TH:abc', title: 'a title', snippet: 'an excerpt', date: '-3 j' }],
    };
    expect(parsePerplexitySearchOutcome(raw)).toEqual([
      { resultId: 'TH:abc', title: 'a title', snippet: 'an excerpt', date: '-3 j' },
    ]);
  });

  test('an empty snippet or date is read as null, not as an empty string', () => {
    const raw = { items: [{ resultId: 'TH:abc', title: 'a title', snippet: '', date: '' }] };
    expect(parsePerplexitySearchOutcome(raw)).toEqual([
      { resultId: 'TH:abc', title: 'a title', snippet: null, date: null },
    ]);
  });

  test('a hit with no resultId is dropped when shaping into SearchHit[] — nothing to replay against', () => {
    const raw: PerplexityRawHit[] = [
      { resultId: 'TH:abc', title: 'Kept', snippet: null, date: null },
      { resultId: null, title: 'Dropped', snippet: null, date: null },
    ];
    expect(toSearchHits('acc1', raw)).toEqual([
      {
        accountId: 'acc1',
        provider: 'perplexity',
        title: 'Kept',
        snippet: null,
        date: null,
        target: { kind: 'replay', resultId: 'TH:abc' },
      },
    ]);
  });

  test('whatever the page sends back, garbage in means an empty list, not a crash', () => {
    expect(parsePerplexitySearchOutcome(null)).toEqual([]);
    expect(parsePerplexitySearchOutcome({})).toEqual([]);
    expect(parsePerplexitySearchOutcome({ items: 'nope' })).toEqual([]);
  });
});

// The extraction script against the captured fixture: a real DOM (in the fake service page),
// deterministic, no network. If Perplexity changes this panel's markup, this is what breaks
// first — recapture (search-capture.ts) and update the fixture and the selectors together.
test.describe('Perplexity search: reading the real results list', () => {
  test('extracts the id fragment, title, excerpt and date from the captured fixture', async ({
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
    const raw = await evalIn<unknown>(app, id as number, perplexitySearchExtractScript());
    expect(parsePerplexitySearchOutcome(raw)).toEqual([
      {
        resultId: 'TH:eyJjIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIn0',
        title: "On Gear Box Assembly, how do I improve a part that isn't grade S?",
        snippet:
          '… ed by the eggs to change its class. In Gear Box Assembly, the letters S/A/B/C are progression ratings that determine …',
        date: '-218 j',
      },
    ]);
  });

  test('no results list at all extracts no hits (search not open)', async ({ launch, service }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    const raw = await evalIn<unknown>(app, id as number, perplexitySearchExtractScript());
    expect(parsePerplexitySearchOutcome(raw)).toEqual([]);
  });
});
