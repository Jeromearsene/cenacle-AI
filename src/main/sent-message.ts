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
}

/**
 * Is this the request that sends a message to the service, and did the service accept it? A
 * message refused (the limit is reached, an error) does not use the quota, so it opens nothing.
 */
export function isAcceptedMessage(request: RequestInfo, origin: string, path: RegExp): boolean {
  if (request.method !== 'POST' || request.statusCode !== 200) return false;
  try {
    const url = new URL(request.url);
    return url.origin === origin && path.test(url.pathname);
  } catch {
    return false;
  }
}

/** Calls `onSent` each time the page of this session sends a message the service accepts. */
export function watchSentMessages(
  ses: Session,
  origin: string,
  path: RegExp,
  onSent: () => void
): void {
  // The answer starts (headers received) as soon as the service has accepted the message, long
  // before a long answer is over. A session has a single listener for this event: calling this
  // again for the same session replaces the previous one.
  ses.webRequest.onResponseStarted({ urls: [`${origin}/*`] }, (details) => {
    if (isAcceptedMessage(details, origin, path)) onSent();
  });
}
