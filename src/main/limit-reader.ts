// Reads what a service answers to a message it refuses because a usage limit is reached (see
// limit-answer.ts). Electron's `webRequest` never gives an answer's body, so this goes through the
// page's debugger (`webContents.debugger`), like the session recording does (see response-probe.ts).
//
// Only the refused messages are looked at: a POST to a conversation of the service's own site that
// is answered 429 with JSON. Its body is read in memory, reduced at once to the numbers of
// limit-answer.ts, and dropped. Everything else the page does is ignored, no body is asked for.
//
// If the debugger cannot be attached (DevTools is open on the page, a recording is running), the
// reader is simply not running: the banner of the page stays the source for the limit itself.

import { type LimitAnswer, parseLimitAnswer } from './limit-answer';
import type { DebuggerLike } from './response-probe';

export interface LimitReader {
  start(): { ok: true } | { ok: false; reason: string };
  stop(): void;
  isRunning(): boolean;
}

interface Pending {
  status?: number;
  mime?: string;
}

const MAX_PENDING = 100;
/** A refused message's answer is small; anything bigger is not read. */
const MAX_BYTES = 64_000;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const isJson = (mime: string) => mime === 'application/json' || mime.endsWith('+json');

export function createLimitReader(
  debuggerOf: DebuggerLike,
  origin: string,
  /** Where a conversation's requests are made (see providers.ts). */
  path: RegExp,
  onLimit: (answer: LimitAnswer) => void
): LimitReader {
  const pending = new Map<string, Pending>();
  let running = false;

  const read = async (requestId: string, size: number) => {
    const call = pending.get(requestId);
    pending.delete(requestId);
    if (!running || !call || call.status !== 429 || !call.mime || !isJson(call.mime)) return;
    if (size > MAX_BYTES) return;
    try {
      const { body, base64Encoded } = asRecord(
        await debuggerOf.sendCommand('Network.getResponseBody', { requestId })
      );
      if (typeof body !== 'string' || base64Encoded === true) return;
      const answer = parseLimitAnswer(JSON.parse(body));
      if (answer) onLimit(answer);
    } catch {
      // The body is gone, or it is not JSON: nothing to read.
    }
  };

  const onMessage = (...args: unknown[]) => {
    const method = args[1];
    const params = asRecord(args[2]);
    const requestId = params.requestId;
    if (typeof requestId !== 'string') return;
    if (method === 'Network.requestWillBeSent') {
      const request = asRecord(params.request);
      if (request.method !== 'POST' || typeof request.url !== 'string') return;
      try {
        const url = new URL(request.url);
        if (url.origin !== origin || !path.test(url.pathname)) return;
      } catch {
        return;
      }
      if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value as string);
      pending.set(requestId, {});
    } else if (method === 'Network.responseReceived') {
      const call = pending.get(requestId);
      if (!call) return;
      const response = asRecord(params.response);
      if (typeof response.status === 'number') call.status = response.status;
      if (typeof response.mimeType === 'string') call.mime = response.mimeType.toLowerCase();
    } else if (method === 'Network.loadingFinished') {
      const size = typeof params.encodedDataLength === 'number' ? params.encodedDataLength : 0;
      void read(requestId, size);
    } else if (method === 'Network.loadingFailed') {
      pending.delete(requestId);
    }
  };

  const onDetach = () => {
    // The page or DevTools took the debugger: stop quietly.
    running = false;
    pending.clear();
    debuggerOf.removeListener('message', onMessage);
    debuggerOf.removeListener('detach', onDetach);
  };

  const stop = () => {
    const wasRunning = running;
    running = false;
    debuggerOf.removeListener('message', onMessage);
    debuggerOf.removeListener('detach', onDetach);
    pending.clear();
    if (wasRunning && debuggerOf.isAttached()) {
      void debuggerOf.sendCommand('Network.disable').catch(() => {});
      try {
        debuggerOf.detach();
      } catch {
        /* already detached */
      }
    }
  };

  return {
    start() {
      if (running) return { ok: true };
      try {
        debuggerOf.attach('1.3');
      } catch (error) {
        return { ok: false, reason: (error as Error).message.slice(0, 120) };
      }
      running = true;
      debuggerOf.on('message', onMessage);
      debuggerOf.on('detach', onDetach);
      // The protocol keeps the bodies it is asked to: here only small ones, and not many, so that
      // listening all along costs the page next to nothing.
      void debuggerOf
        .sendCommand('Network.enable', {
          maxTotalBufferSize: 1_000_000,
          maxResourceBufferSize: MAX_BYTES,
        })
        .catch(() => stop());
      return { ok: true };
    },
    stop,
    isRunning: () => running,
  };
}
