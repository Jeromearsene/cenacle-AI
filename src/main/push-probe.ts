// What a service page tells about notifications and web push, for the diagnostics journal. It
// answers one question: when Claude finishes a reply and no notification shows up, did the page
// ask for one, and by which way (a notification of its own, or a push message from its server)?
// Electron has no push service, so a page that relies on one cannot subscribe (see
// preload/service.ts, which observes the calls and changes nothing). The requests the page sends
// to its own server about notifications (a switch of its settings, say) are read from the session
// (`watchPushRequests`), as a method, an address without identifiers and a status.
//
// A page can send anything, so nothing it says is kept as it comes: a report is a short JSON
// text, its event must be one of the known ones, only the keys listed for that event are read, and
// every value is short and plain. The logic can be tested without launching the app (Electron is
// only imported for a type).

import type { Session } from 'electron';
import type { Detail } from './diagnostics-log';

type Check = (value: unknown) => string | number | boolean | undefined;

const text =
  (max: number): Check =>
  (value) =>
    typeof value === 'string' && value.length > 0
      ? value
          .replace(/[^\p{L}\p{N} .,:;()_/+=-]/gu, '?')
          .replace(/\s+/g, ' ')
          .slice(0, max)
      : undefined;

const flag: Check = (value) => (typeof value === 'boolean' ? value : undefined);

const count: Check = (value) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000
    ? value
    : undefined;

/** One of a few words, so that a page cannot put a sentence of its own there. */
const oneOf =
  (...words: string[]): Check =>
  (value) =>
    typeof value === 'string' && words.includes(value) ? value : undefined;

const PERMISSION = oneOf('granted', 'denied', 'default', 'none');

// What a try at subscribing tells, in a page or in a worker.
const SUBSCRIBE: Record<string, Check> = {
  ok: flag,
  error: text(120),
  userVisibleOnly: flag,
  keyStart: text(8),
  keyBytes: count,
};
// What a check for a subscription tells.
const SUBSCRIPTION: Record<string, Check> = {
  ok: flag,
  has: flag,
  host: text(60),
  error: text(120),
};

/** What each event may carry. Anything else in a report is dropped. */
const EVENTS: Record<string, Record<string, Check>> = {
  // At load: what the page could use, and what it has already set up.
  'notification-support': {
    permission: PERMISSION,
    notification: flag,
    serviceWorker: flag,
    pushManager: flag,
    registrations: count,
    subscribed: count,
    // What the browser answers to "may this page receive push messages?".
    pushPermission: oneOf('granted', 'denied', 'prompt'),
  },
  // The page asked for the permission to notify, and what it was answered.
  'notification-permission': { result: PERMISSION, error: text(120) },
  // The page registered a service worker (the thing that receives push messages).
  'sw-register': { ok: flag, scope: oneOf('root', 'path', 'default'), error: text(120) },
  // The page tried to subscribe to push. `keyStart` is the first characters of the public key that
  // names the service's server, `keyBytes` its size.
  'push-subscribe': SUBSCRIBE,
  // The page asked whether it is subscribed already (only the host of the push service is kept).
  'push-subscription': SUBSCRIPTION,
  'push-permission-state': {
    ok: flag,
    state: oneOf('granted', 'denied', 'prompt'),
    error: text(120),
  },
  // The page asked the browser about the permission to notify (or to receive push): first answer and changes only.
  'permissions-query': {
    ok: flag,
    name: oneOf('notifications', 'push'),
    state: oneOf('granted', 'denied', 'prompt'),
    error: text(120),
  },
  // A service worker the page has registered: where its script is, and in which state it is.
  'sw-registration': {
    scope: oneOf('root', 'path'),
    script: text(60),
    state: oneOf('active', 'installing', 'waiting', 'none'),
  },
  // The test that makes the page believe it has never asked for the permission is on.
  'first-run-emulation': {},
  // The names of the fields of what a page sends and is answered about notifications, with the kind
  // of each value (see preload/service.ts): "token=str(163);platform=str(3)".
  'notification-body': { what: text(30), path: text(120), status: count, shape: text(1000) },
  // What the page asks of its service worker, and what the worker answers: the kind of message
  // (its `type`), never what it holds. A service that sends push messages has its worker subscribe,
  // which a page cannot see.
  'sw-post-message': { kind: text(40) },
  'sw-reply': { kind: text(40) },
  // What the worker says about push in its console, when it is a warning or an error.
  'sw-console': { level: oneOf('warning', 'error'), text: text(160) },
};

const MAX_REPORT_LENGTH = 1500;

export interface ProbeReport {
  event: string;
  detail: Detail;
}

/** The report a page sent, made safe for the journal, or undefined when it is not one. */
export function readProbeReport(raw: unknown): ProbeReport | undefined {
  if (typeof raw !== 'string' || raw.length > MAX_REPORT_LENGTH) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
  const { event, detail } = parsed as { event?: unknown; detail?: unknown };
  if (typeof event !== 'string' || !Object.hasOwn(EVENTS, event)) return undefined;
  const checks = EVENTS[event] as Record<string, Check>;
  const clean: Detail = {};
  if (typeof detail === 'object' && detail !== null && !Array.isArray(detail)) {
    for (const [key, check] of Object.entries(checks)) {
      const value = check((detail as Record<string, unknown>)[key]);
      if (value !== undefined) clean[key] = value;
    }
  }
  return { event, detail: clean };
}

export interface ProbeLimiter {
  /** Whether this account may add an entry now (and counts it if so). */
  allow(id: string): boolean;
}

/**
 * A page that loops must not fill the journal and push out what it holds: each account gets a few
 * entries a minute.
 */
export function createProbeLimiter({
  now = () => Date.now(),
  perMinute = 100,
}: {
  now?: () => number;
  perMinute?: number;
} = {}): ProbeLimiter {
  const recent = new Map<string, number[]>();
  return {
    allow(id) {
      const at = now();
      const kept = (recent.get(id) ?? []).filter((t) => at - t < 60_000);
      if (kept.length >= perMinute) {
        recent.set(id, kept);
        return false;
      }
      kept.push(at);
      recent.set(id, kept);
      return true;
    },
  };
}

/**
 * An address without what could name something: a word stays, an identifier, an address or any
 * other value becomes `:id`. The query is never kept.
 */
export function maskPath(pathname: string): string {
  const parts = pathname
    .split('/')
    .filter((part) => part.length > 0)
    .slice(0, 8)
    .map((part) => (/^[a-z][a-z_-]{0,29}$/i.test(part) || /^v\d{1,2}$/.test(part) ? part : ':id'));
  return `/${parts.join('/')}`;
}

// What a request of a notification or of push is called in an address.
const PUSH_PATH = /push|notif|subscri|vapid|webpush/i;
// A switch in the settings of the page (the one of "finished replies" for one) is a change sent to
// the server, under a name that does not say "notification": changes only, not every read.
const SETTINGS_PATH = /setting|preference|device|account|registration|channel/i;
// Pages, scripts, images and the like are not what is looked for.
const KINDS = ['xhr', 'ping', 'other'];
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];
// The servers a service's worker talks to when it registers for push (Firebase Cloud Messaging):
// any request to them is kept, with its host. The query (it holds an API key) is never kept.
const PUSH_HOSTS = [
  'fcmregistrations.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'fcm.googleapis.com',
];

/** What `webRequest` tells of a finished request. */
export interface CompletedRequest {
  url: string;
  method: string;
  statusCode: number;
  resourceType?: string;
  /** The number Electron gives the request, to tie its end to its start. */
  id?: number;
  /** Absent when the request does not come from a page (a service worker, the browser). */
  webContentsId?: number;
}

/**
 * What to keep of a request the service's page (or its service worker) made about notifications or
 * push: its method, its address without identifiers or query, the status it was answered with, and
 * whether a page sent it. Never a header or a body. Undefined for any other request.
 */
export function readPushRequest(request: CompletedRequest, origin: string): Detail | undefined {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return undefined;
  }
  const pushHost = url.protocol === 'https:' && PUSH_HOSTS.includes(url.hostname);
  if (url.origin !== origin && !pushHost) return undefined;
  if (request.resourceType !== undefined && !KINDS.includes(request.resourceType)) return undefined;
  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') return undefined;
  const changes = method !== 'GET' && method !== 'HEAD';
  if (
    !pushHost &&
    !PUSH_PATH.test(url.pathname) &&
    !(changes && SETTINGS_PATH.test(url.pathname))
  ) {
    return undefined;
  }
  return {
    method: METHODS.includes(method) ? method : 'other',
    path: maskPath(url.pathname),
    status: request.statusCode,
    from: request.webContentsId === undefined ? 'other' : 'page',
    ...(pushHost ? { host: url.hostname } : {}),
  };
}

// The same request again (a page that asks every few seconds) is told once in a while.
const REPEAT_AFTER = 10_000;

/**
 * Calls `onRequest` for each request of this session's service that is about notifications, and
 * for each request to the servers of its push service.
 */
export function watchPushRequests(
  ses: Session,
  origin: string,
  onRequest: (detail: Detail) => void,
  /** Told of every request of the service that ended, whatever it was about. */
  onEnded?: (request: CompletedRequest) => void
): void {
  const told = new Map<string, number>();
  // A session has a single listener for this event: calling this again for the same session
  // replaces the previous one. (The one that spots a sent message listens to another event.)
  const urls = [`${origin}/*`, ...PUSH_HOSTS.map((host) => `https://${host}/*`)];
  ses.webRequest.onCompleted({ urls }, (details) => {
    onEnded?.(details);
    const detail = readPushRequest(details, origin);
    if (!detail) return;
    const key = `${detail.method} ${detail.host ?? ''}${detail.path} ${detail.status}`;
    const at = Date.now();
    if (at - (told.get(key) ?? 0) < REPEAT_AFTER) return;
    if (told.size >= 200) told.clear();
    told.set(key, at);
    onRequest(detail);
  });
}

const observed = new WeakSet<Session>();

/** The channel a page reports on. */
export const PROBE_CHANNEL = 'account:web-push-probe';

// What a worker may say that is worth keeping: a line about push, a subscription, a registration
// or a notification. Any other line of its console is left out.
const PUSH_LINE = /push|subscri|registrat|notif|fcm|firebase|messaging|installation|token|abort/i;
const LEVELS = ['verbose', 'info', 'warning', 'error'];
// A worker that loops must not fill the journal.
const CONSOLE_REPEAT_AFTER = 60_000;

/**
 * The warnings and errors that the service workers of `origin` write in their console, when they
 * are about push. A worker that subscribes to push in the page's place (the page only asks it to)
 * is out of the page's sight: when that fails, its console is where it says so. Each line goes to
 * `onReport` as a report, still to be checked.
 */
export function watchServiceWorkerConsole(
  ses: Session,
  origin: string,
  onReport: (raw: unknown) => void
): void {
  if (observed.has(ses)) return;
  observed.add(ses);
  const told = new Map<string, number>();
  ses.serviceWorkers.on('console-message', (_event, details) => {
    const level = LEVELS[details.level];
    if (level !== 'warning' && level !== 'error') return;
    if (!PUSH_LINE.test(details.message)) return;
    try {
      const scope = ses.serviceWorkers.getWorkerFromVersionID(details.versionId)?.scope;
      if (!scope || new URL(scope).origin !== origin) return;
    } catch {
      return;
    }
    const key = `${level} ${details.message.slice(0, 80)}`;
    const at = Date.now();
    if (at - (told.get(key) ?? 0) < CONSOLE_REPEAT_AFTER) return;
    if (told.size >= 100) told.clear();
    told.set(key, at);
    onReport(JSON.stringify({ event: 'sw-console', detail: { level, text: details.message } }));
  });
}
