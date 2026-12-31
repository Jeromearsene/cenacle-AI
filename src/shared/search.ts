// Shared types for the cross-account global search (in progress).
//
// Cénacle never stores or indexes conversation content (see docs/privacy.md): global search
// works by driving each service's own search UI live, per account, and reading its
// already-rendered results — the same principle the usage-limit banner follows in quota.ts and
// preload/service.ts ("the page is only observed, never modified", "only that short block, and
// only when it looks like this"). Each provider needs its own extractor, since the markup of a
// results panel is the service's own to design and to change without notice (see
// docs/services.md); src/main/search-capture.ts is the tool that gathers the fixtures an
// extractor is built and kept up to date against.

/** Where to navigate to reopen a result's conversation.
 *
 * Most services expose (or let us resolve) a real URL straight to the conversation, bypassing
 * their own search UI entirely — that is `url`. Perplexity's quick-search results are plain
 * `role="option"` elements with no href and no id that maps to the conversation's own URL (the
 * id only encodes an internal identifier, confirmed not to match the page the service itself
 * navigates to on click): for those, `replay` is the fallback this type was designed to leave
 * room for — reopen that account's search, re-run the same query, and click through to the
 * result that still carries this `resultId`. */
export type SearchTarget = { kind: 'url'; url: string } | { kind: 'replay'; resultId: string };

/** Validates a target read from state.json or an IPC call (anything can be in there). */
export function isSearchTarget(value: unknown): value is SearchTarget {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (v.kind === 'url') return typeof v.url === 'string';
  if (v.kind === 'replay') return typeof v.resultId === 'string';
  return false;
}

export interface SearchHit {
  /** Which account this result belongs to (for grouping and the per-account color in the
   * unified panel). */
  accountId: string;
  /** The service's own provider id ('claude', 'chatgpt', 'gemini', 'perplexity' — see
   * providers.ts). */
  provider: string;
  /** Result title, as the service shows it. */
  title: string;
  /** An excerpt around the matched text, as the service's own search already shows it (which may
   * include its own ellipsis marking a cut), or null when that service's panel has no excerpt at
   * all (a title-only result, e.g. Claude's). Never built by Cénacle itself from a full
   * conversation — only what the service already renders. */
  snippet: string | null;
  /** Date or time as the service's own search UI displays it. Free text: the format is whatever
   * that service uses (a relative phrase, an absolute date, or none at all) and is shown as is,
   * not reparsed into a common format. */
  date: string | null;
  /** How to reopen this result's conversation (see SearchTarget). */
  target: SearchTarget;
}

/** Whether a per-account search attempt actually ran against that service ('ok', whether or not
 * it found anything there) or could not be driven at all this time — its dialog never opened or
 * focused within budget (see search-drive.ts). 'ok' with an empty `hits` array still means
 * "looked, found nothing"; 'search-unavailable' means "didn't get to look". */
export type SearchStatus = 'ok' | 'search-unavailable';

/** One account's contribution to a running global search (see search-drive.ts and
 * main/index.ts): pushed to the interface as each account's own search settles. Tagged with the
 * generation `MultiApi.search()` returned, so a result from an older, already-superseded query
 * (the user retyped before this one finished) is dropped by whichever side reads it late, rather
 * than overwriting a newer query's results. */
export interface SearchResultEvent {
  gen: number;
  accountId: string;
  status: SearchStatus;
  hits: SearchHit[];
}
