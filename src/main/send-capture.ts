// "Capture send requests…" (View → Development, dev builds only — see the `!app.isPackaged`
// guard in index.ts): lists the POST requests the active account's page made, and tells which of
// them were recognized as a message sent (see sent-message.ts).
//
// A maintenance tool, not a one-off: the way a service takes a message is not documented and can
// change at any time (see docs/services.md, "Websites change without notice"). When the estimated
// reset time stops showing, send a message from the account, trigger this from the menu, and paste
// the result: it shows what the page really calls, and so what `sentMessage` in providers.ts must
// match. Kept for the life of the feature.
//
// Only what the detection already looks at is kept (method, path, status, type of the answer):
// never a body, a header value other than the type of the answer, or a query string. The ids in
// the path are masked. No dependency on Electron: testable without launching the app.
import { type RequestInfo, responseType } from './sent-message';

export interface LoggedRequest {
  /** When the answer started (epoch milliseconds). */
  at: number;
  path: string;
  statusCode: number;
  /** The type of the answer, without its parameters. */
  type: string | null;
  /** Was it taken for a message sent? */
  recognized: boolean;
}

export interface RequestLog {
  add(request: RequestInfo, recognized: boolean, at: number): void;
  list(): LoggedRequest[];
  /** Forgets what was seen: the next capture only covers what happens from now on. */
  clear(): void;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A segment that looks like an identifier (a UUID, or a long token with a digit in it). */
function isIdentifier(segment: string): boolean {
  return UUID_RE.test(segment) || (segment.length >= 12 && /\d/.test(segment));
}

/** The path of an address, without its query string, ids replaced by `{id}`. */
export function maskPath(url: string): string {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return '(invalid address)';
  }
  return pathname
    .split('/')
    .map((segment) => (isIdentifier(segment) ? '{id}' : segment))
    .join('/');
}

/** The last POST requests of a page since the log was last cleared, oldest dropped first. */
export function createRequestLog(limit = 40): RequestLog {
  const requests: LoggedRequest[] = [];
  return {
    add(request, recognized, at) {
      if (request.method !== 'POST') return;
      requests.push({
        at,
        path: maskPath(request.url),
        statusCode: request.statusCode,
        type: responseType(request.responseHeaders),
        recognized,
      });
      if (requests.length > limit) requests.shift();
    },
    list: () => [...requests],
    clear: () => {
      requests.length = 0;
    },
  };
}

const two = (n: number) => String(n).padStart(2, '0');

/** The report that is copied, saved and pasted in a conversation. */
export function formatRequests(origin: string, requests: LoggedRequest[]): string {
  const lines = requests.map(({ at, path, statusCode, type, recognized }) => {
    const d = new Date(at);
    const time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
    return `${time}  ${statusCode}  ${type ?? '-'}  POST ${path}${recognized ? '  <- message' : ''}`;
  });
  return [
    `POST requests of ${origin}, oldest first (ids masked; no query string, no body):`,
    ...lines,
  ].join('\n');
}

/** How many of the requests were taken for a message sent. */
export function countRecognized(requests: LoggedRequest[]): number {
  return requests.filter((r) => r.recognized).length;
}
