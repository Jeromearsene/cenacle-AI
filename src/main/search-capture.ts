// "Capture search DOM…" (View → Development, dev builds only — see the `!app.isPackaged` guard
// in index.ts): grabs the HTML of whatever search-results panel is open in the active account's
// page, so we can write and keep up to date the per-service parsers and fixtures for the global
// search feature (see src/shared/search.ts).
//
// A maintenance tool, not a one-off: a service can change its search UI at any time (see
// docs/services.md, "Websites change without notice"), which breaks that service's parser. When
// that happens, open the service's own search, trigger this from the menu, and paste the result
// to rebuild its fixture — the same way it was first captured. Kept for the life of the feature.
//
// No dependency on Electron: the logic can be tested without launching the app.

/** Candidate containers for a search-results panel, most to least specific. Command-palette
 * style UIs (⌘K search) commonly use `cmdk` or a dialog wrapping a listbox; falling back to the
 * dialog itself or a bare listbox covers services that structure it differently. */
const CANDIDATE_SELECTORS = [
  '[cmdk-root]',
  '[role="dialog"] [role="listbox"]',
  '[role="listbox"]',
  '[role="dialog"]',
];

const MAX_ATTR_CHARS = 200;
const ATTR_TRUNCATED_SUFFIX = '…[truncated]';

export interface CaptureOutcome {
  status: 'ok' | 'not-found';
  html: string | null;
  length: number;
}

/**
 * Script run in the active account's page: finds the best-guess container among
 * `CANDIDATE_SELECTORS` and returns its cleaned outerHTML. Classes and inline styles are
 * stripped (framework noise, not a stable selector to build a parser on); long `src`/`href`
 * values are truncated so the result stays readable. Mirrors the console snippet offered as a
 * manual fallback when no candidate matches.
 */
export function captureScript(): string {
  return `(() => {
    const selectors = ${JSON.stringify(CANDIDATE_SELECTORS)};
    let el = null;
    for (const sel of selectors) {
      el = document.querySelector(sel);
      if (el) break;
    }
    if (!el) return { html: null };
    const clone = el.cloneNode(true);
    clone.querySelectorAll('style, script').forEach((n) => n.remove());
    // [clone, ...] — querySelectorAll('*') only reaches descendants, not clone itself.
    [clone, ...clone.querySelectorAll('*')].forEach((n) => {
      n.removeAttribute('class');
      n.removeAttribute('style');
      for (const attr of [...n.attributes]) {
        if ((attr.name === 'src' || attr.name === 'href') && attr.value.length > ${MAX_ATTR_CHARS}) {
          n.setAttribute(attr.name, attr.value.slice(0, 40) + ${JSON.stringify(ATTR_TRUNCATED_SUFFIX)});
        }
      }
    });
    return { html: clone.outerHTML };
  })()`;
}

/** Reads what the page sent back, whatever it is. */
export function parseCaptureOutcome(raw: unknown): CaptureOutcome {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const html = typeof value.html === 'string' && value.html.length > 0 ? value.html : null;
  return { status: html ? 'ok' : 'not-found', html, length: html?.length ?? 0 };
}
