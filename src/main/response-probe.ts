// Reads the SHAPE of the JSON, event-stream and protobuf answers a service page receives, for the session
// recorder (see session-recorder.ts). Electron's `webRequest` never gives an answer's body, so this
// goes through the page's debugger (`webContents.debugger`, the same protocol as the DevTools'
// Network tab): it is only attached while a recording runs, in a dev build.
//
// The body is read here, in memory, and reduced at once to field names and kinds (json-shape.ts):
// nothing of it, no text, leaves this function (a protobuf answer, which the debugger gives in
// base64, is decoded here and reduced the same way: proto-shape.ts). If the debugger cannot be attached (DevTools is
// open on the page, say) the recorder carries on with its request list alone.
//
// The Electron debugger is taken through a small interface, so that this can be tested without
// launching the app.
import { eventStreamShape, jsonShape } from './json-shape';
import { framedProtoShape, isFramedProto, isUnaryProto, protoShape } from './proto-shape';

export interface DebuggerLike {
  attach(protocolVersion?: string): void;
  detach(): void;
  isAttached(): boolean;
  sendCommand(method: string, params?: object): Promise<unknown>;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  removeListener(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface ProbedAnswer {
  /** When the answer was complete (epoch milliseconds). */
  at: number;
  method: string;
  url: string;
  /**
   * The shape of the answer, as lines (one for JSON or a protobuf message, one per run of events
   * or frames for a stream).
   */
  lines: string[];
  /** Was it a sequence of events or frames? */
  stream: boolean;
}

export type ProbeStart = { ok: true } | { ok: false; reason: string };

export interface ResponseProbe {
  start(): Promise<ProbeStart>;
  stop(): void;
}

export interface ResponseProbeOptions {
  now?: () => number;
  /** A ceiling on the number of answers read, so that a long recording stays light. */
  maxAnswers?: number;
  /** An answer longer than this is not read. */
  maxBytes?: number;
}

interface Pending {
  method: string;
  url: string;
  status?: number;
  mime?: string;
}

const MAX_PENDING = 500;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const isJson = (mime: string) => mime === 'application/json' || mime.endsWith('+json');

export function createResponseProbe(
  debuggerOf: DebuggerLike,
  origin: string,
  onAnswer: (answer: ProbedAnswer) => void,
  { now = () => Date.now(), maxAnswers = 150, maxBytes = 512_000 }: ResponseProbeOptions = {}
): ResponseProbe {
  const pending = new Map<string, Pending>();
  let read = 0;
  let running = false;

  const readAnswer = async (requestId: string, size: number) => {
    const call = pending.get(requestId);
    pending.delete(requestId);
    const mime = call?.mime;
    if (!call || !mime) return;
    const unaryProto = isUnaryProto(mime);
    const framedProto = isFramedProto(mime);
    const json = isJson(mime);
    if (!json && mime !== 'text/event-stream' && !unaryProto && !framedProto) return;
    if (!running || read >= maxAnswers) return;
    read++;
    const stream = mime === 'text/event-stream' || framedProto;
    const answer = (lines: string[]) =>
      onAnswer({ at: now(), method: call.method, url: call.url, lines, stream });
    if (size > maxBytes) {
      answer([`(${mime}, ${size} bytes: too large to read)`]);
      return;
    }
    try {
      const { body, base64Encoded } = asRecord(
        await debuggerOf.sendCommand('Network.getResponseBody', { requestId })
      );
      if (typeof body !== 'string') {
        answer(['(no body)']);
        return;
      }
      if (unaryProto || framedProto) {
        // A binary body comes in base64; a protobuf one is never anything else.
        const bytes =
          base64Encoded === true ? Buffer.from(body, 'base64') : Buffer.from(body, 'latin1');
        if (framedProto) {
          const lines = framedProtoShape(bytes, now());
          answer(lines.length > 0 ? lines : ['(empty answer)']);
        } else {
          answer([protoShape(bytes, now())]);
        }
        return;
      }
      if (base64Encoded === true) {
        answer([`(${mime}, binary body: not read)`]);
        return;
      }
      if (stream) {
        const lines = eventStreamShape(body, now());
        answer(lines.length > 0 ? lines : ['(empty event stream)']);
        return;
      }
      try {
        answer([jsonShape(JSON.parse(body), now())]);
      } catch {
        answer(['(not valid JSON)']);
      }
    } catch (error) {
      // The body is gone (the page was left, the answer was evicted, a stream the page read as it
      // came): said, with what the protocol answered, so that a recording shows what it could not read.
      const reason = error instanceof Error ? error.message : '';
      answer([`(body not available${/^[\w .,:'()-]{1,100}$/.test(reason) ? `: ${reason}` : ''})`]);
    }
  };

  const onMessage = (...args: unknown[]) => {
    const method = args[1];
    const params = asRecord(args[2]);
    const requestId = params.requestId;
    if (typeof requestId !== 'string') return;
    if (method === 'Network.requestWillBeSent') {
      const request = asRecord(params.request);
      const url = request.url;
      if (typeof url !== 'string' || typeof request.method !== 'string') return;
      try {
        if (new URL(url).origin !== origin) return;
      } catch {
        return;
      }
      if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value as string);
      pending.set(requestId, { method: request.method, url });
    } else if (method === 'Network.responseReceived') {
      const call = pending.get(requestId);
      const response = asRecord(params.response);
      if (!call) return;
      if (typeof response.status === 'number') call.status = response.status;
      if (typeof response.mimeType === 'string') call.mime = response.mimeType.toLowerCase();
    } else if (method === 'Network.loadingFinished') {
      const size = typeof params.encodedDataLength === 'number' ? params.encodedDataLength : 0;
      void readAnswer(requestId, size);
    } else if (method === 'Network.loadingFailed') {
      pending.delete(requestId);
    }
  };

  const onDetach = () => {
    running = false;
  };

  const stop = () => {
    running = false;
    debuggerOf.removeListener('message', onMessage);
    debuggerOf.removeListener('detach', onDetach);
    pending.clear();
    if (debuggerOf.isAttached()) {
      void debuggerOf.sendCommand('Network.disable').catch(() => {});
      try {
        debuggerOf.detach();
      } catch {
        /* already detached */
      }
    }
  };

  return {
    async start() {
      try {
        debuggerOf.attach('1.3');
      } catch (error) {
        return { ok: false, reason: (error as Error).message.slice(0, 120) };
      }
      running = true;
      debuggerOf.on('message', onMessage);
      debuggerOf.on('detach', onDetach);
      try {
        await debuggerOf.sendCommand('Network.enable');
      } catch (error) {
        stop();
        return { ok: false, reason: (error as Error).message.slice(0, 120) };
      }
      return { ok: true };
    },
    stop,
  };
}
