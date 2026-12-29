// A push service for tests: speaks the part of autopush's WebSocket protocol that
// src/main/autopush.ts uses, over a hand-made WebSocket (there is no server library here).

import { createHash } from 'node:crypto';
import http from 'node:http';
import type { Socket } from 'node:net';

export interface FakeAutopush {
  /** ws://127.0.0.1:port */
  url: string;
  /** What the clients said, in order. */
  received: Array<Record<string, unknown>>;
  /** Connections made so far. */
  connections: number;
  /** Says something to the last client. */
  send(message: object): void;
  /** Cuts the connection of the last client. */
  drop(): void;
  /** The next hello is answered with this identity instead of the client's own. */
  answerWith(uaid: string): void;
  /** What is left unanswered: registers are not answered when set. */
  silent: boolean;
  close(): Promise<void>;
}

const frame = (text: string): Buffer => {
  const payload = Buffer.from(text);
  const head =
    payload.length < 126
      ? Buffer.from([0x81, payload.length])
      : Buffer.from([0x81, 126, payload.length >> 8, payload.length & 0xff]);
  return Buffer.concat([head, payload]);
};

export async function startFakeAutopush(): Promise<FakeAutopush> {
  const server = http.createServer();
  const sockets = new Set<Socket>();
  let last: Socket | undefined;
  let forced: string | undefined;
  let counter = 0;
  const fake: FakeAutopush = {
    url: '',
    received: [],
    connections: 0,
    silent: false,
    send: (message) => void last?.write(frame(JSON.stringify(message))),
    drop: () => void last?.destroy(),
    answerWith: (uaid) => {
      forced = uaid;
    },
    close: () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };

  const onText = (socket: Socket, text: string) => {
    const message = JSON.parse(text) as Record<string, unknown>;
    if (Object.keys(message).length > 0) fake.received.push(message);
    const reply = (body: object) => socket.write(frame(JSON.stringify(body)));
    if (Object.keys(message).length === 0) {
      reply({});
      return;
    }
    if (message.messageType === 'hello') {
      const uaid =
        forced ?? (typeof message.uaid === 'string' ? message.uaid : `uaid-${++counter}`);
      forced = undefined;
      reply({ messageType: 'hello', uaid, status: 200, use_webpush: true });
    } else if (message.messageType === 'register' && !fake.silent) {
      reply({
        messageType: 'register',
        channelID: message.channelID,
        status: 200,
        pushEndpoint: `https://push.test/wpush/v2/${String(message.channelID)}`,
      });
    }
  };

  server.on('upgrade', (req, socket: Socket) => {
    const accept = createHash('sha1')
      .update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    sockets.add(socket);
    last = socket;
    fake.connections++;
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    let buffer = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        if (buffer.length < 2) return;
        const opcode = (buffer[0] as number) & 0x0f;
        let length = (buffer[1] as number) & 0x7f;
        let at = 2;
        if (length === 126) {
          if (buffer.length < 4) return;
          length = buffer.readUInt16BE(2);
          at = 4;
        }
        if (buffer.length < at + 4 + length) return;
        const mask = buffer.subarray(at, at + 4);
        const payload = Buffer.from(buffer.subarray(at + 4, at + 4 + length));
        for (let i = 0; i < payload.length; i++)
          payload[i] = (payload[i] as number) ^ (mask[i % 4] as number);
        buffer = buffer.subarray(at + 4 + length);
        if (opcode === 8) {
          socket.end();
          return;
        }
        if (opcode === 1) onText(socket, payload.toString('utf8'));
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  fake.url = `ws://127.0.0.1:${port}`;
  return fake;
}
