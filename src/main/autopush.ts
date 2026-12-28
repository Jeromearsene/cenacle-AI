// A client of Mozilla's push service (autopush, the "webpush" flavour of its WebSocket protocol):
// it gives an address ("endpoint") that an application server can send a push message to, and
// hands over the messages sent there, which stay encrypted (see web-push-crypto.ts). Electron has
// no push service of its own, so this is what lets a page's push subscription lead somewhere.
//
// What the server and this client say to each other, as JSON texts:
//   hello        → { messageType: 'hello', use_webpush: true, uaid?, channelIDs }, and back the uaid.
//   register     → { messageType: 'register', channelID, key? } (`key`: the public key of the
//                  application server, which then alone may send), and back `pushEndpoint`.
//   unregister   → { messageType: 'unregister', channelID }.
//   notification ← { messageType: 'notification', channelID, version, data?, headers? }, answered
//                  by an ack: { messageType: 'ack', updates: [{ channelID, version, code }] }.
//   {}           → a ping, which the server answers with {}.
// Nothing here needs Electron: it can be tested against a local server.

export const AUTOPUSH_URL = 'wss://push.services.mozilla.com/';

export interface PushMessage {
  channelID: string;
  version: string;
  /** The message as the server hands it over (encrypted), if it carries one. */
  data?: Buffer;
  /** The content coding the server names, e.g. "aes128gcm". */
  encoding?: string;
  /** The headers it names (`encoding`, `encryption`, `crypto_key`), names in lower case with `_`. */
  headers: Record<string, string>;
}

interface Socket {
  send(data: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export interface AutopushOptions {
  url?: string;
  /** The identity the server gave this installation on an earlier run. */
  uaid?: string;
  /** The channels (one per subscription) that exist, told to the server when it says hello. */
  channels: () => string[];
  onMessage: (message: PushMessage) => void;
  /** The server gave an identity; `reset` when it is not the one this client had (its channels are lost). */
  onIdentity?: (uaid: string, reset: boolean) => void;
  onState?: (state: 'connecting' | 'connected' | 'closed') => void;
  /** What went wrong, in words with no content in them. */
  onProblem?: (what: string) => void;
  newSocket?: (url: string) => Socket;
  pingMs?: number;
  pongMs?: number;
  requestMs?: number;
  retryMs?: { first: number; last: number };
}

export interface Autopush {
  start(): void;
  /** Closes for good (until `start` again). */
  stop(): void;
  /** Drops the connection and makes a new one at once (the computer woke up, say). */
  reconnect(): void;
  /** Asks for an endpoint for a channel. */
  register(channelID: string, key?: string): Promise<string>;
  unregister(channelID: string): void;
  readonly connected: boolean;
}

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

export function createAutopush(options: AutopushOptions): Autopush {
  const {
    url = AUTOPUSH_URL,
    pingMs = 5 * 60_000,
    pongMs = 30_000,
    requestMs = 20_000,
    retryMs = { first: 1000, last: 5 * 60_000 },
  } = options;
  const open =
    options.newSocket ??
    ((target: string): Socket =>
      new (globalThis as unknown as { WebSocket: new (u: string) => Socket }).WebSocket(target));

  let socket: Socket | null = null;
  let running = false;
  let ready = false;
  let uaid = options.uaid;
  let retry = retryMs.first;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setTimeout> | undefined;
  let pongTimer: ReturnType<typeof setTimeout> | undefined;
  const waiting: Array<() => void> = [];
  const requests = new Map<
    string,
    {
      resolve: (endpoint: string) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  const send = (message: object): boolean => {
    try {
      socket?.send(JSON.stringify(message));
      return socket !== null;
    } catch {
      return false;
    }
  };

  const clearTimers = () => {
    clearTimeout(pingTimer);
    clearTimeout(pongTimer);
  };

  const schedulePing = () => {
    clearTimers();
    pingTimer = setTimeout(() => {
      send({});
      pongTimer = setTimeout(() => {
        options.onProblem?.('no answer to a ping');
        socket?.close();
      }, pongMs);
    }, pingMs);
  };

  const failRequests = (error: Error) => {
    for (const [id, request] of requests) {
      clearTimeout(request.timer);
      request.reject(error);
      requests.delete(id);
    }
  };

  const onClosed = (mine: Socket) => {
    if (socket !== mine) return;
    socket = null;
    ready = false;
    clearTimers();
    options.onState?.('closed');
    failRequests(new Error('connection lost'));
    if (!running) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, retry);
    retry = Math.min(retry * 2, retryMs.last);
  };

  function connect(): void {
    if (!running || socket) return;
    options.onState?.('connecting');
    let mine: Socket;
    try {
      mine = open(url);
    } catch {
      options.onProblem?.('connection refused');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, retry);
      retry = Math.min(retry * 2, retryMs.last);
      return;
    }
    socket = mine;
    mine.onopen = () => {
      if (socket !== mine) return;
      send({
        messageType: 'hello',
        use_webpush: true,
        ...(uaid ? { uaid } : {}),
        channelIDs: options.channels(),
      });
      schedulePing();
    };
    mine.onerror = () => options.onProblem?.('connection error');
    mine.onclose = () => onClosed(mine);
    mine.onmessage = (event) => {
      if (socket !== mine || typeof event.data !== 'string') return;
      schedulePing();
      let parsed: Record<string, unknown> | undefined;
      try {
        parsed = asObject(JSON.parse(event.data));
      } catch {
        return;
      }
      if (!parsed) return;
      switch (parsed.messageType) {
        case 'hello': {
          if (parsed.status !== undefined && parsed.status !== 200) {
            options.onProblem?.('hello refused');
            mine.close();
            return;
          }
          const given = typeof parsed.uaid === 'string' ? parsed.uaid : undefined;
          if (given) {
            const reset = uaid !== undefined && uaid !== given;
            uaid = given;
            options.onIdentity?.(given, reset);
          }
          ready = true;
          retry = retryMs.first;
          options.onState?.('connected');
          for (const go of waiting.splice(0)) go();
          return;
        }
        case 'register': {
          const id = typeof parsed.channelID === 'string' ? parsed.channelID : '';
          const request = requests.get(id);
          if (!request) return;
          requests.delete(id);
          clearTimeout(request.timer);
          if (parsed.status === 200 && typeof parsed.pushEndpoint === 'string') {
            request.resolve(parsed.pushEndpoint);
          } else {
            request.reject(new Error(`register refused (${String(parsed.status)})`));
          }
          return;
        }
        case 'notification': {
          const channelID = typeof parsed.channelID === 'string' ? parsed.channelID : '';
          const version = typeof parsed.version === 'string' ? parsed.version : '';
          if (!channelID) return;
          const headers = asObject(parsed.headers);
          const message: PushMessage = { channelID, version, headers: {} };
          if (typeof parsed.data === 'string') message.data = Buffer.from(parsed.data, 'base64url');
          for (const [name, value] of Object.entries(headers ?? {}).slice(0, 12)) {
            if (typeof value === 'string' && value.length <= 600) {
              message.headers[name.toLowerCase().replace(/-/g, '_')] = value;
            }
          }
          if (typeof headers?.encoding === 'string') message.encoding = headers.encoding;
          let code = 100;
          try {
            options.onMessage(message);
          } catch {
            code = 101;
          }
          send({ messageType: 'ack', updates: [{ channelID, version, code }] });
          return;
        }
        default:
      }
    };
  }

  return {
    start() {
      if (running) return;
      running = true;
      retry = retryMs.first;
      connect();
    },
    stop() {
      running = false;
      clearTimeout(retryTimer);
      clearTimers();
      const closing = socket;
      socket = null;
      ready = false;
      failRequests(new Error('stopped'));
      waiting.length = 0;
      try {
        closing?.close();
      } catch {}
    },
    reconnect() {
      if (!running) return;
      const closing = socket;
      socket = null;
      ready = false;
      clearTimeout(retryTimer);
      clearTimers();
      failRequests(new Error('connection lost'));
      try {
        closing?.close();
      } catch {}
      retry = retryMs.first;
      connect();
    },
    register(channelID, key) {
      return new Promise<string>((resolve, reject) => {
        const go = () => {
          const timer = setTimeout(() => {
            requests.delete(channelID);
            reject(new Error('no answer to register'));
          }, requestMs);
          requests.set(channelID, { resolve, reject, timer });
          if (!send({ messageType: 'register', channelID, ...(key ? { key } : {}) })) {
            clearTimeout(timer);
            requests.delete(channelID);
            reject(new Error('not connected'));
          }
        };
        if (ready) return go();
        const timer = setTimeout(() => {
          const at = waiting.indexOf(later);
          if (at >= 0) waiting.splice(at, 1);
          reject(new Error('not connected'));
        }, requestMs);
        const later = () => {
          clearTimeout(timer);
          go();
        };
        waiting.push(later);
        if (running) connect();
      });
    },
    unregister(channelID) {
      if (ready) send({ messageType: 'unregister', channelID });
    },
    get connected() {
      return ready;
    },
  };
}
