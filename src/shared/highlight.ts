// Highlighting the matched word(s) in a global search result, shared by the main process (which
// has nothing to do with this — see search.ts) and the interface, which renders the segments.
//
// Deliberately not read from any service's own markup: each one highlights (or doesn't) its
// matches differently — Claude's own markup doesn't mark anything, ChatGPT and Gemini wrap it in
// an unstyled <span> indistinguishable from the rest once classes are stripped, Perplexity uses a
// real <mark> but only around individual words of the query, not the whole phrase. One algorithm,
// run the same way over every provider's title/snippet, is simpler and gives a consistent result.
//
// Pure function: no Electron, no DOM — testable on its own.

export interface TextSegment {
  text: string;
  /** This segment is (part of) a match: render it emphasized. */
  match: boolean;
}

/**
 * Splits `text` into segments, alternating plain and matched ones: every case- and accent-
 * insensitive occurrence of any non-empty, whitespace-separated word of `query` becomes a matched
 * segment, so a multi-word query ("No Man's Sky") still highlights each of its words wherever they
 * appear, even when the text never contains the full phrase as one run — a hit can match on any
 * one of its words, not necessarily all of them together.
 *
 * An empty query, or text with nothing to match, is returned as a single, unmatched segment.
 */
export function highlightSegments(text: string, query: string): TextSegment[] {
  const words = [...new Set(query.split(/\s+/).filter((w) => w.length > 0))];
  if (words.length === 0 || text.length === 0) return [{ text, match: false }];

  // Longest first, so one word never gets split mid-match by a shorter word also present in it.
  const pattern = words
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  const re = new RegExp(`(${pattern})`, 'giu');

  const segments: TextSegment[] = [];
  let lastIndex = 0;
  for (const m of text.matchAll(re)) {
    const index = m.index ?? 0;
    if (index > lastIndex) segments.push({ text: text.slice(lastIndex, index), match: false });
    segments.push({ text: m[0], match: true });
    lastIndex = index + m[0].length;
  }
  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
