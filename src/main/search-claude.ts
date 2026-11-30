// Claude's (claude.ai) extractor for the cross-account global search: reads the results panel
// its own search shows (⌘K / Ctrl+K, a query typed in) into a plain array — the DOM is read,
// never sent out as raw HTML (same principle as quota.ts and preload/service.ts: "the page is
// only observed, never modified").
//
// Built from the fixture in e2e/fixtures/search/claude-panel.html, captured with
// View → Development → Capture search DOM (search-capture.ts). If Claude changes this panel's
// markup, recapture it and adjust the selectors below to match.
//
// Highlighting the matched word (Claude bolds it in its own title, confirmed by a screenshot) is
// not read from the page at all: classes are stripped by the capture tool, and are framework
// output anyway, not something to depend on. The unified panel instead locates the query inside
// `title` itself and highlights it on its own, the same way for every service.
//
// No dependency on Electron: the logic can be tested without launching the app.

import type { SearchHit } from '../shared/search';

const RESULTS_SELECTOR = '#command-palette-results, [role="listbox"]';
const ITEM_SELECTOR = '[role="option"][data-item-type="conversation"]';
// A result's id is "command-palette-item-<uuid>"; the uuid is also the conversation's own id
// (confirmed against claude.ai/chat/<uuid>), so a hit can be reopened directly, without
// replaying a click in Claude's own search UI.
const ITEM_ID_RE = /^command-palette-item-([0-9a-f-]{36})$/i;

export interface ClaudeRawHit {
  id: string | null;
  title: string;
  date: string | null;
}

/**
 * Script run in Claude's page once its search is open and filled with a query: reads the results
 * panel into a plain `{ items: ClaudeRawHit[] }`, nothing else.
 *
 * Each result is `<button role="option" data-item-type="conversation">` with two direct
 * children: a `<div>` holding an icon then the title (several `<span>`s, split around the
 * highlighted word), and a `<span>` holding an icon then the date as free text. Both icons are
 * empty elements, so taking the *last* child of each is simpler and no less robust than naming
 * the icon away.
 */
export function claudeSearchExtractScript(): string {
  return `(() => {
    const container = document.querySelector(${JSON.stringify(RESULTS_SELECTOR)});
    if (!container) return { items: [] };
    const squash = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const items = [...container.querySelectorAll(${JSON.stringify(ITEM_SELECTOR)})].map((el) => {
      const title = squash(el.querySelector(':scope > div > :last-child')?.textContent);
      const date = squash(el.querySelector(':scope > span > :last-child')?.textContent) || null;
      return { id: el.id || null, title, date };
    });
    return { items };
  })()`;
}

/** Reads what the page sent back, whatever it is. */
export function parseClaudeSearchOutcome(raw: unknown): ClaudeRawHit[] {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(value.items) ? value.items : [];
  return items
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
    .map((it) => ({
      id: typeof it.id === 'string' ? it.id : null,
      title: typeof it.title === 'string' ? it.title : '',
      date: typeof it.date === 'string' && it.date.length > 0 ? it.date : null,
    }))
    .filter((it) => it.title.length > 0);
}

/** A hit's direct URL, bypassing Claude's own search UI — or null if its id doesn't match the
 * known pattern (nothing to fall back to yet: the hit is dropped). */
export function claudeTarget(id: string | null): string | null {
  const m = id ? ITEM_ID_RE.exec(id) : null;
  return m ? `https://claude.ai/chat/${m[1]}` : null;
}

/** Turns what the page extracted into the shared shape, dropping hits with no usable target. */
export function toSearchHits(accountId: string, raw: ClaudeRawHit[]): SearchHit[] {
  return raw.flatMap((hit) => {
    const url = claudeTarget(hit.id);
    if (!url) return [];
    // Claude's panel is title-only (confirmed by the capture): no excerpt to carry over.
    return [
      {
        accountId,
        provider: 'claude',
        title: hit.title,
        snippet: null,
        date: hit.date,
        target: { kind: 'url', url },
      },
    ];
  });
}
