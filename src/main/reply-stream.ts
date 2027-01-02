// Learns whether the end of a long reply can be told from the network alone, for a service that
// pushes nothing (ChatGPT): a reply is streamed, and the request that carries it ends when the reply
// does. Nothing here reads a page or an answer: only the method and the address of a request (without
// identifiers or query), the type of its answer, how long it lasted and how it ended. For the
// diagnostics journal only; nothing changes for the page.
import type { Session } from 'electron';
import type { Detail } from './diagnostics-log';
import { maskPath } from './push-probe';
import { responseType } from './sent-message';

/** The services whose replies are journaled this way. */
export const REPLY_STREAM_PROVIDERS = new Set(['chatgpt']);

// A stream shorter than this is not a reply that takes time: it is left out of the journal.
const LONG_MS = 3000;
// A page that loops must not grow what is kept.
const MAX_OPEN = 50;

/** What Electron tells of a request whose answer started. */
export interface StartedRequest {
  id: number;
  method: string;
  url: string;
  statusCode: number;
  responseHeaders?: Record<string, string[]>;
}

/** Is this the answer to a message, streamed while it is written (a POST answered with a stream)? */
export function isReplyStream(request: StartedRequest, origin: string): boolean {
  if (request.method !== 'POST' || request.statusCode !== 200) return false;
  if (responseType(request.responseHeaders) !== 'text/event-stream') return false;
  try {
    return new URL(request.url).origin === origin;
  } catch {
    return false;
  }
}

export type TitleKind = 'empty' | 'plain' | 'named';

/**
 * What the title of the page is, not what it says: nothing, the name of the service alone, or
 * something else (the name of the conversation, as a tab shows it).
 */
export function titleKind(title: string, service: string): TitleKind {
  const text = title.trim();
  if (!text) return 'empty';
  return text.toLowerCase() === service.toLowerCase() ? 'plain' : 'named';
}

// A network error as Chromium names it (`net::ERR_ABORTED`), nothing else.
const errorName = (error: string): string =>
  /^net::ERR_[A-Z_]{1,40}$/.test(error) ? error : 'other';

export interface ReplyTracker {
  started(request: StartedRequest, origin: string): void;
  /** The request ended well. Gives what to journal, or nothing for a stream that was short or unknown. */
  completed(id: number): Detail | undefined;
  /** The request ended on an error (a page that reloads, a reply that is stopped). */
  failed(id: number, error: string): Detail | undefined;
}

export function createReplyTracker(now: () => number = Date.now): ReplyTracker {
  const open = new Map<number, { at: number; path: string }>();
  const end = (id: number, how: Detail): Detail | undefined => {
    const stream = open.get(id);
    if (!stream) return undefined;
    open.delete(id);
    const ms = now() - stream.at;
    return ms < LONG_MS ? undefined : { path: stream.path, ms, ...how };
  };
  return {
    started(request, origin) {
      if (!isReplyStream(request, origin)) return;
      if (open.size >= MAX_OPEN) open.clear();
      open.set(request.id, { at: now(), path: maskPath(new URL(request.url).pathname) });
    },
    completed: (id) => end(id, { ended: 'done' }),
    failed: (id, error) => end(id, { ended: 'error', error: errorName(error) }),
  };
}

/**
 * Tells `onEnd` each time a long reply of this session's service ends. Its start and its errors are
 * listened to here; its normal end is what `watchPushRequests` hands to `completed` (a session has a
 * single listener for that event).
 */
export function watchReplyStreams(
  ses: Session,
  origin: string,
  onEnd: (detail: Detail) => void,
  tracker: ReplyTracker = createReplyTracker()
): ReplyTracker {
  ses.webRequest.onResponseStarted({ urls: [`${origin}/*`] }, (details) =>
    tracker.started(details, origin)
  );
  ses.webRequest.onErrorOccurred({ urls: [`${origin}/*`] }, (details) => {
    const detail = tracker.failed(details.id, details.error);
    if (detail) onEnd(detail);
  });
  return tracker;
}
