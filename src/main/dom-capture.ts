// "Capture conversation DOM…" (View → Development, dev builds only — see the `!app.isPackaged`
// guard in index.ts): grabs the markup of the conversation open in the active account's page, so
// that what tells a message was sent (a new message of the user, the box that is emptied) can be
// written, and kept up to date, against the real markup instead of a guess.
//
// A maintenance tool, not a one-off: the web client's markup and requests change without notice
// (see docs/services.md, "Websites change without notice"). When the estimated reset time stops
// showing, open a short test conversation, trigger this from the menu, and paste the result: it
// shows what the page really looks like. The same path as the first capture. Kept for the life of
// the feature. (View → Development → Capture send requests is its counterpart for the network:
// there, the web client now sends a message through a request that cannot be told from others.)
//
// No dependency on Electron: the logic can be tested without launching the app.

const MAX_TEXT_CHARS = 40;
const MAX_ATTR_CHARS = 120;
const MAX_HTML_CHARS = 400_000;
const TRUNCATED = '…[truncated]';

export interface ConversationOutcome {
  status: 'ok' | 'not-found';
  html: string | null;
  length: number;
  truncated: boolean;
}

/**
 * Script run in the active account's page. It copies the conversation area (`main`, else the whole
 * body) and cleans the copy: classes and inline styles are stripped (framework noise, not a stable
 * selector to build on) while every other attribute stays (`data-testid`, `aria-*`, `role`, `id`…),
 * scripts, styles and the insides of icons are dropped, long texts and attribute values are cut so
 * that what a conversation says is not kept. The page itself is never modified.
 */
export function conversationScript(): string {
  return `(() => {
    const root = document.querySelector('main') || document.body;
    if (!root) return { html: null };
    const clone = root.cloneNode(true);
    clone.querySelectorAll('script, style, noscript').forEach((n) => n.remove());
    clone.querySelectorAll('svg').forEach((n) => n.replaceChildren());
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
    for (const n of texts) {
      const value = (n.nodeValue || '').replace(/\\s+/g, ' ');
      n.nodeValue = value.length > ${MAX_TEXT_CHARS} ? value.slice(0, ${MAX_TEXT_CHARS}) + ${JSON.stringify(TRUNCATED)} : value;
    }
    [clone, ...clone.querySelectorAll('*')].forEach((n) => {
      n.removeAttribute('class');
      n.removeAttribute('style');
      for (const attr of [...n.attributes]) {
        if (attr.value.length > ${MAX_ATTR_CHARS}) {
          n.setAttribute(attr.name, attr.value.slice(0, 40) + ${JSON.stringify(TRUNCATED)});
        }
      }
    });
    return { html: clone.outerHTML };
  })()`;
}

/** Reads what the page sent back, whatever it is. */
export function parseConversationOutcome(raw: unknown): ConversationOutcome {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const html = typeof value.html === 'string' && value.html.length > 0 ? value.html : null;
  if (!html) return { status: 'not-found', html: null, length: 0, truncated: false };
  const truncated = html.length > MAX_HTML_CHARS;
  const kept = truncated ? html.slice(0, MAX_HTML_CHARS) : html;
  return { status: 'ok', html: kept, length: kept.length, truncated };
}
