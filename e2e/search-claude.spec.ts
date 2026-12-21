import fs from 'node:fs';
import path from 'node:path';
import {
  type ClaudeRawHit,
  claudeSearchExtractScript,
  claudeTarget,
  parseClaudeSearchOutcome,
  toSearchHits,
} from '../src/main/search-claude';
import { evalIn, expect, test, waitForServices } from './fixtures';

const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/search/claude-panel.html'), 'utf8');

// Shaping and parsing: pure functions, no app needed.
test.describe('Claude search: pure parsing (no app)', () => {
  test('builds a direct chat URL from a result id', () => {
    expect(claudeTarget('command-palette-item-00000000-0000-4000-8000-000000000001')).toBe(
      'https://claude.ai/chat/00000000-0000-4000-8000-000000000001'
    );
  });

  test('an id that does not match the known pattern has no target', () => {
    expect(claudeTarget('command-palette-item-not-a-uuid')).toBeNull();
    expect(claudeTarget(null)).toBeNull();
  });

  test('reads a well-formed page outcome as is — whitespace is already squashed in the page', () => {
    const raw = {
      items: [{ id: 'command-palette-item-x', title: 'a title', date: 'Mois dernier' }],
    };
    expect(parseClaudeSearchOutcome(raw)).toEqual([
      { id: 'command-palette-item-x', title: 'a title', date: 'Mois dernier' },
    ]);
  });

  test('a hit without a date, or without a usable id, is handled (null date; dropped hit)', () => {
    const raw: ClaudeRawHit[] = [
      {
        id: 'command-palette-item-00000000-0000-4000-8000-000000000001',
        title: 'Kept',
        date: null,
      },
      { id: 'command-palette-item-not-a-uuid', title: 'Dropped', date: 'Hier' },
    ];
    expect(toSearchHits('acc1', raw)).toEqual([
      {
        accountId: 'acc1',
        provider: 'claude',
        title: 'Kept',
        snippet: null,
        date: null,
        target: { kind: 'url', url: 'https://claude.ai/chat/00000000-0000-4000-8000-000000000001' },
      },
    ]);
  });

  test('whatever the page sends back, garbage in means an empty list, not a crash', () => {
    expect(parseClaudeSearchOutcome(null)).toEqual([]);
    expect(parseClaudeSearchOutcome({})).toEqual([]);
    expect(parseClaudeSearchOutcome({ items: 'nope' })).toEqual([]);
    expect(parseClaudeSearchOutcome({ items: [{ id: 1, title: 2 }] })).toEqual([]);
  });
});

// The extraction script against the captured fixture: a real DOM (in the fake service page),
// deterministic, no network. If Claude changes this panel's markup, this is what breaks first —
// recapture (search-capture.ts) and update the fixture and the selectors together.
test.describe('Claude search: reading the real results panel', () => {
  test('extracts title, date and id from the captured fixture', async ({ launch, service }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      id as number,
      `document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(FIXTURE)})`
    );
    const raw = await evalIn<unknown>(app, id as number, claudeSearchExtractScript());
    // The first (selected) result's date span has its own icon before the date text; the second
    // (not selected) is bare text with no icon — both must extract to a plain date string, and
    // neither result's title should pick up the trailing " Conversation" item-type label that
    // follows the title in both results' markup.
    expect(parseClaudeSearchOutcome(raw)).toEqual([
      {
        id: 'command-palette-item-00000000-0000-4000-8000-000000000001',
        title: 'Example conversation about widgets and gears',
        date: 'Mois dernier',
      },
      {
        id: 'command-palette-item-00000000-0000-4000-8000-000000000002',
        title: 'A second, unrelated conversation',
        date: 'Année écoulée',
      },
    ]);
  });

  test('an empty panel (no results) extracts no hits', async ({ launch, service }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    await evalIn(
      app,
      id as number,
      `document.body.insertAdjacentHTML('beforeend', '<div id="command-palette-results" role="listbox"></div>')`
    );
    const raw = await evalIn<unknown>(app, id as number, claudeSearchExtractScript());
    expect(parseClaudeSearchOutcome(raw)).toEqual([]);
  });

  test('no results panel at all extracts no hits (search not open)', async ({
    launch,
    service,
  }) => {
    const { app } = await launch();
    const [id] = await waitForServices(app, new URL(service.url).origin, 1);
    const raw = await evalIn<unknown>(app, id as number, claudeSearchExtractScript());
    expect(parseClaudeSearchOutcome(raw)).toEqual([]);
  });
});
