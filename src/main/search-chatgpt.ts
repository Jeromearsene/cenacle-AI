// ChatGPT's (chatgpt.com) extractor for the cross-account global search: reads the results panel
// its own search shows, into a plain array — the DOM is read, never sent out as raw HTML (same
// principle as quota.ts and preload/service.ts: "the page is only observed, never modified").
//
// Built from the fixture in e2e/fixtures/search/chatgpt-panel.html, captured with
// View → Development → Capture search DOM (search-capture.ts). If ChatGPT changes this panel's
// markup, recapture it and adjust the selectors below to match.
//
// Unlike Claude, a result here already carries its own direct link (`href`) and its own excerpt
// around the match — both are read as is. The matched word is marked in the page's own markup
// (a nested <span>), but that structure is not relied on: title and excerpt are read as plain
// text, and the unified panel locates the query inside them itself, the same way for every
// service (see search.ts).
//
// No dependency on Electron: the logic can be tested without launching the app.

import type { SearchHit } from '../shared/search';

const RESULTS_SELECTOR = '[role="listbox"]';
const ITEM_SELECTOR = '[role="option"]';
const ICON_SELECTOR = '[data-testid="global-search-result-preview-trigger"]';

export interface ChatgptRawHit {
  href: string | null;
  title: string;
  snippet: string | null;
  date: string | null;
}

/**
 * Script run in ChatGPT's page once its search is open and filled with a query: reads the
 * results panel into a plain `{ items: ChatgptRawHit[] }`, nothing else.
 *
 * Each result is `<a role="option" href="…">` with, besides its icon (named by `ICON_SELECTOR`,
 * more stable than its position), one wrapper holding the title then the excerpt (missing
 * entirely when a result's title alone matched), and a trailing date.
 */
export function chatgptSearchExtractScript(): string {
  return `(() => {
    const container = document.querySelector(${JSON.stringify(RESULTS_SELECTOR)});
    if (!container) return { items: [] };
    const squash = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const items = [...container.querySelectorAll(${JSON.stringify(ITEM_SELECTOR)})].map((el) => {
      const nonIcon = [...el.children].filter((c) => !c.matches(${JSON.stringify(ICON_SELECTOR)}));
      const contentEl = nonIcon[0] ?? null;
      const dateEl = nonIcon.length > 1 ? nonIcon[nonIcon.length - 1] : null;
      const blocks = contentEl ? [...contentEl.children] : [];
      const title = squash(blocks[0]?.textContent);
      const snippet = blocks.length > 1 ? squash(blocks[1]?.textContent) || null : null;
      const date = squash(dateEl?.textContent) || null;
      return { href: el.getAttribute('href') || null, title, snippet, date };
    });
    return { items };
  })()`;
}

/** Reads what the page sent back, whatever it is. */
export function parseChatgptSearchOutcome(raw: unknown): ChatgptRawHit[] {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(value.items) ? value.items : [];
  return items
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
    .map((it) => ({
      href: typeof it.href === 'string' ? it.href : null,
      title: typeof it.title === 'string' ? it.title : '',
      snippet: typeof it.snippet === 'string' && it.snippet.length > 0 ? it.snippet : null,
      date: typeof it.date === 'string' && it.date.length > 0 ? it.date : null,
    }))
    .filter((it) => it.title.length > 0);
}

/** A hit's direct URL, resolved against the account's origin — or null without an `href` to
 * resolve. */
export function chatgptTarget(origin: string, href: string | null): string | null {
  if (!href) return null;
  try {
    return new URL(href, origin).toString();
  } catch {
    return null;
  }
}

/** Turns what the page extracted into the shared shape, dropping hits with no usable target. */
export function toSearchHits(accountId: string, origin: string, raw: ChatgptRawHit[]): SearchHit[] {
  return raw.flatMap((hit) => {
    const url = chatgptTarget(origin, hit.href);
    if (!url) return [];
    return [
      {
        accountId,
        provider: 'chatgpt',
        title: hit.title,
        snippet: hit.snippet,
        date: hit.date,
        target: { kind: 'url', url },
      },
    ];
  });
}
