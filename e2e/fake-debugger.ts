import { EventEmitter } from 'node:events';
import type { DebuggerLike } from '../src/main/response-probe';

/** A debugger that answers `getResponseBody` from a table and lets a test emit protocol events. */
export class FakeDebugger extends EventEmitter implements DebuggerLike {
  attached = false;
  commands: string[] = [];
  bodies = new Map<string, { body: string; base64Encoded: boolean } | Error>();
  attachError: Error | null = null;

  attach() {
    if (this.attachError) throw this.attachError;
    this.attached = true;
  }
  detach() {
    this.attached = false;
  }
  isAttached() {
    return this.attached;
  }
  async sendCommand(method: string, params?: object) {
    this.commands.push(method);
    if (method !== 'Network.getResponseBody') return {};
    const body = this.bodies.get((params as { requestId: string }).requestId);
    if (!body) throw new Error('No resource with given identifier found');
    if (body instanceof Error) throw body;
    return body;
  }
  protocol(method: string, params: object) {
    this.emit('message', {}, method, params);
  }
  /** A whole exchange: the request, the start of its answer and its end. */
  exchange(
    requestId: string,
    request: { method: string; url: string },
    mimeType: string,
    size = 100
  ) {
    this.protocol('Network.requestWillBeSent', { requestId, request });
    this.protocol('Network.responseReceived', { requestId, response: { status: 200, mimeType } });
    this.protocol('Network.loadingFinished', { requestId, encodedDataLength: size });
  }
}
