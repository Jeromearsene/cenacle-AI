// How the global-search panel (SearchPanel.tsx) keeps one account's worth of results: pure state
// shaping, with no Electron or DOM in it, kept here (like highlight.ts) so it can be tested the
// same way the rest of this project's logic is, without launching the app.

import type { SearchHit, SearchResultEvent, SearchStatus } from './search';

export interface SearchGroup {
  status: 'loading' | SearchStatus;
  hits: SearchHit[];
  /** The query that was actually searched to produce these hits — not necessarily the panel's
   * current input: the person may have kept typing while this account's own search was still
   * running. Opening one of its hits later must replay this query, not whatever is on screen now. */
  query: string;
}

export type SearchGroups = Record<string, SearchGroup>;

/** Same account ids, in the same order — a plain value comparison, not a reference one. Every
 * state push from main gives the renderer a brand-new `accounts` array (Electron's IPC clones it,
 * so reference equality never survives the trip) even when the account list itself hasn't changed
 * at all — a title update, an unread badge, a quota tick, anything that calls `notify()`. Used to
 * keep SearchPanel.tsx's own `accountIds` reference stable across those, so it only actually
 * changes identity when the account list really does. */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** The groups right after firing a new search: every account named starts out loading, tagged
 * with the query just submitted for it. */
export function startSearchGroups(accountIds: readonly string[], query: string): SearchGroups {
  const groups: SearchGroups = {};
  for (const id of accountIds) groups[id] = { status: 'loading', hits: [], query };
  return groups;
}

/** Folds one account's settled result into the groups, replacing only that account's own entry
 * and keeping its `query` (the generation guard is the caller's concern — a stale event should
 * never reach here at all; see App.tsx). A result for an account that was never started (the
 * person added it mid-search) is still accepted, tagged with its own status's hits and an empty
 * query — it has nothing to replay anyway, since replaying needs a query and none was ever run. */
export function applySearchResult(
  groups: SearchGroups,
  event: Pick<SearchResultEvent, 'accountId' | 'status' | 'hits'>
): SearchGroups {
  const prev = groups[event.accountId];
  return {
    ...groups,
    [event.accountId]: { status: event.status, hits: event.hits, query: prev?.query ?? '' },
  };
}

/** True once every account in `accountIds` has either settled (any status but 'loading') or was
 * never part of this search at all (missing from `groups` — nothing was ever asked of it, so
 * there is nothing left to wait for). */
export function searchSettled(groups: SearchGroups, accountIds: readonly string[]): boolean {
  return accountIds.every((id) => groups[id] === undefined || groups[id].status !== 'loading');
}

/** Sorts events buffered while a search's own generation number wasn't known yet (see
 * SearchPanel.tsx): `matched` is this generation's own results, ready to fold in now; `remaining`
 * is whatever is left to keep buffering — a generation not reached yet is kept, one older than
 * `gen` (a stale search that only resolved this late) is dropped. Nothing here assumes events
 * arrive in any particular order relative to `gen` becoming known; that's the whole point of
 * buffering them in the first place, rather than comparing `gen` the moment each one arrives. */
export function splitBufferedResults(
  buffered: readonly SearchResultEvent[],
  gen: number
): { matched: SearchResultEvent[]; remaining: SearchResultEvent[] } {
  const matched: SearchResultEvent[] = [];
  const remaining: SearchResultEvent[] = [];
  for (const event of buffered) {
    if (event.gen === gen) matched.push(event);
    else if (event.gen > gen) remaining.push(event);
  }
  return { matched, remaining };
}

export interface FlatHit {
  accountId: string;
  hit: SearchHit;
  /** The query that found this hit — see SearchGroup.query. */
  query: string;
}

/**
 * Every hit worth showing, in `order` (the accounts' own display order), each account's hits kept
 * in the order its own extractor returned them. A still-loading or empty group contributes
 * nothing — there is no "0 results" row for a service that simply has none, only for the panel
 * as a whole (see SearchPanel: this list empty, and nothing still loading, is what shows it).
 */
export function flattenHits(groups: SearchGroups, order: readonly string[]): FlatHit[] {
  const flat: FlatHit[] = [];
  for (const accountId of order) {
    const group = groups[accountId];
    if (!group || group.hits.length === 0) continue;
    for (const hit of group.hits) flat.push({ accountId, hit, query: group.query });
  }
  return flat;
}
