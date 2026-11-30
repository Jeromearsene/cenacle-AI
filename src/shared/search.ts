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
