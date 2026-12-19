// Perplexity's (perplexity.ai) extractor for the cross-account global search: reads the results
// its own search shows into a plain array — the DOM is read, never sent out as raw HTML (same
// principle as quota.ts and preload/service.ts: "the page is only observed, never modified").
//
// Built from the fixture in e2e/fixtures/search/perplexity-panel.html, captured with
// View → Development → Capture search DOM (search-capture.ts). If Perplexity changes this
// panel's markup, recapture it and adjust the selectors below to match.
//
// Unlike the other three services, a result here is a plain `[role="option"]` with no href at
// all. Its `id` does carry an identifier (`…-TH:<base64 JSON, e.g. {"c":"<uuid>"}>`), but that
// uuid was checked against the URL Perplexity itself navigates to on click and the two do not
// match — so there is no direct link to build. `toSearchHits` below returns a `replay` target
// instead (see SearchTarget in search.ts): reopening this result means reopening Perplexity's own
// search for this account, re-running the same query, and clicking through to the option that
// still carries this same id fragment.
//
// Highlighting the matched word (Perplexity marks it with a real <mark>, unlike the others) is
// still not read from the page: the unified panel locates the query inside `title`/`snippet`
// itself and highlights it on its own, the same way for every service.
//
// No dependency on Electron: the logic can be tested without launching the app.

import type { SearchHit } from '../shared/search';

const RESULTS_SELECTOR = '[role="listbox"]';
const ITEM_SELECTOR = '[role="option"]';
// The React-generated prefix before it (e.g. "_r_64_-2-") changes on every render; this suffix,
// derived from the result's own data, is what stays stable enough to match again on replay.
const ITEM_ID_RE = /(TH:[A-Za-z0-9+/=_-]+)$/;

export interface PerplexityRawHit {
  resultId: string | null;
  title: string;
  snippet: string | null;
  date: string | null;
}

/**
 * Script run in Perplexity's page once its search is open and filled with a query: reads the
 * results list into a plain `{ items: PerplexityRawHit[] }`, nothing else.
 *
 * Each result is `<div role="option">` with a content `<div>` holding, in order, the title, the
 * excerpt (missing entirely when a result's title alone matched) and the date — followed by a
 * trailing result-type label (e.g. "Recherche") that is not read here.
 */
export function perplexitySearchExtractScript(): string {
  return `(() => {
    const container = document.querySelector(${JSON.stringify(RESULTS_SELECTOR)});
    if (!container) return { items: [] };
    const squash = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const idRe = ${ITEM_ID_RE};
    const items = [...container.querySelectorAll(${JSON.stringify(ITEM_SELECTOR)})].map((el) => {
      const m = idRe.exec(el.id || '');
      const blocks = [...(el.querySelector(':scope > div')?.children ?? [])];
      const title = squash(blocks[0]?.textContent);
      const snippet = blocks.length > 2 ? squash(blocks[1]?.textContent) || null : null;
      const date = blocks.length > 1 ? squash(blocks[blocks.length - 1]?.textContent) || null : null;
      return { resultId: m ? m[1] : null, title, snippet, date };
    });
    return { items };
  })()`;
}

/** Reads what the page sent back, whatever it is. */
export function parsePerplexitySearchOutcome(raw: unknown): PerplexityRawHit[] {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(value.items) ? value.items : [];
  return items
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
    .map((it) => ({
      resultId: typeof it.resultId === 'string' ? it.resultId : null,
      title: typeof it.title === 'string' ? it.title : '',
      snippet: typeof it.snippet === 'string' && it.snippet.length > 0 ? it.snippet : null,
      date: typeof it.date === 'string' && it.date.length > 0 ? it.date : null,
    }))
    .filter((it) => it.title.length > 0);
}

/** Script run once this account's search is reopened and re-filled with the same query that
 * found `resultId` the first time: clicks through to the one option that still carries this same
 * id fragment — the same action a person takes themselves, just not by hand (see SearchTarget's
 * `replay` and search-drive.ts's openReplay). True if that option was there and was clicked. */
export function perplexityReplayClickScript(resultId: string): string {
  return `(() => {
    const idRe = ${ITEM_ID_RE};
    const match = [...document.querySelectorAll(${JSON.stringify(ITEM_SELECTOR)})].find((el) => {
      const m = idRe.exec(el.id || '');
      return !!m && m[1] === ${JSON.stringify(resultId)};
    });
    if (!match) return false;
    match.click();
    return true;
  })()`;
}

/** Turns what the page extracted into the shared shape, dropping hits with no usable id to
 * replay a click against later. */
export function toSearchHits(accountId: string, raw: PerplexityRawHit[]): SearchHit[] {
  return raw.flatMap((hit) => {
    if (!hit.resultId) return [];
    return [
      {
        accountId,
        provider: 'perplexity',
        title: hit.title,
        snippet: hit.snippet,
        date: hit.date,
        target: { kind: 'replay', resultId: hit.resultId },
      },
    ];
  });
}
