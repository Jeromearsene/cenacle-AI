// Tells when a message was sent from a service page, to know when a usage window opens.
//
// Only the request is looked at (method, address, whether the service accepted it): its body and
// the answer are never read. The functions that decide are pure, so they can be tested without
// launching the app.
import type { Session } from 'electron';

export interface RequestInfo {
  method: string;
  url: string;
  statusCode: number;
  /** Headers of the answer, as Electron gives them (names in any case, several values). */
  responseHeaders?: Record<string, string[]>;
  /** What the page asked for, as Electron tells it: `xhr` (fetch included), `script`, `image`... */
  resourceType?: string;
}

/** What a service's message request looks like: where it is made, and how the answer comes. */
export interface SentMessageShape {
  /** Where the page makes its requests for one conversation. */
  path: RegExp;
  /** The type of the answer to a message: it is streamed while it is written. */
  type: string;
}

/** The type of the answer (`text/event-stream`, without its parameters), or null. */
export function responseType(headers: RequestInfo['responseHeaders']): string | null {
  for (const [name, values] of Object.entries(headers ?? {})) {
    if (name.toLowerCase() !== 'content-type') continue;
    const type = values[0]?.split(';')[0]?.trim().toLowerCase();
    return type || null;
  }
  return null;
}

/**
 * Is this the request that sends a message to the service, and did the service accept it? A
 * message refused (the limit is reached, an error) does not use the quota, so it opens nothing.
 *
 * A message is recognized by how it is answered (a stream) more than by the name of its route:
 * the service can rename a route, it cannot easily stop streaming what it writes. The route still
 * has to be one of a conversation, so that another stream of the page does not count.
 */
export function isAcceptedMessage(
  request: RequestInfo,
  origin: string,
  shape: SentMessageShape
): boolean {
  if (request.method !== 'POST' || request.statusCode !== 200) return false;
  if (responseType(request.responseHeaders) !== shape.type) return false;
  try {
    const url = new URL(request.url);
    return url.origin === origin && shape.path.test(url.pathname);
  } catch {
    return false;
  }
}

/** Calls `onSent` each time the page of this session sends a message the service accepts. */
export function watchSentMessages(
  ses: Session,
  origin: string,
  shape: SentMessageShape,
  onSent: () => void,
  /** Told of every POST request, and whether it was taken for a message (dev tool). */
  onRequest?: (request: RequestInfo, recognized: boolean) => void
): void {
  // The answer starts (headers received) as soon as the service has accepted the message, long
  // before a long answer is over. A session has a single listener for this event: calling this
  // again for the same session replaces the previous one.
  ses.webRequest.onResponseStarted({ urls: [`${origin}/*`] }, (details) => {
    const recognized = isAcceptedMessage(details, origin, shape);
    onRequest?.(details, recognized);
    if (recognized) onSent();
  });
}
