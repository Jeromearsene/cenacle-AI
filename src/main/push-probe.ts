// What a service page tells about notifications and web push, for the diagnostics journal. It
// answers one question: when Claude finishes a reply and no notification shows up, did the page
// ask for one, and by which way (a notification of its own, or a push message from its server)?
// Electron has no push service, so a page that relies on one cannot subscribe (see
// preload/service.ts, which observes the calls and changes nothing).
//
// A page can send anything, so nothing it says is kept as it comes: a report is a short JSON
// text, its event must be one of the known ones, only the keys listed for that event are read, and
// every value is short and plain. No dependency on Electron: the logic can be tested without
// launching the app.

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
  },
  // The page asked for the permission to notify, and what it was answered.
  'notification-permission': { result: PERMISSION, error: text(120) },
  // The page registered a service worker (the thing that receives push messages).
  'sw-register': { ok: flag, scope: oneOf('root', 'path', 'default'), error: text(120) },
  // The page tried to subscribe to push. `keyStart` is the first characters of the public key that
  // names the service's server, `keyBytes` its size.
  'push-subscribe': {
    ok: flag,
    error: text(120),
    userVisibleOnly: flag,
    keyStart: text(8),
    keyBytes: count,
  },
  // The page asked whether it is subscribed already (only the host of the push service is kept).
  'push-subscription': { ok: flag, has: flag, host: text(60), error: text(120) },
  'push-permission-state': {
    ok: flag,
    state: oneOf('granted', 'denied', 'prompt'),
    error: text(120),
  },
};

const MAX_REPORT_LENGTH = 600;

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
  perMinute = 30,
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
