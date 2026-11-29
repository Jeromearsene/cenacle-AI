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
  /** Where to navigate to reopen the matching conversation. A direct URL when the service
   * exposes one (bypassing its own search UI entirely); otherwise a fallback is still open
   * (clicking through that service's own result, replayed on demand). */
  target: string;
}
