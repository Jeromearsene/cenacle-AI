import { gzipSync } from 'node:zlib';
import { framedProtoShape, isFramedProto, isUnaryProto, protoShape } from '../src/main/proto-shape';
import { expect, test } from './fixtures';

const now = Date.parse('2026-12-13T10:00:00Z');
const HOUR = 3600e3;

// A small encoder of the wire format, to build the answers of the tests.
const varint = (value: number | bigint): number[] => {
  let rest = BigInt(value);
  const out: number[] = [];
  do {
    const low = Number(rest & 0x7fn);
    rest >>= 7n;
    out.push(rest > 0n ? low | 0x80 : low);
  } while (rest > 0n);
  return out;
};
const tag = (field: number, wire: number) => varint((field << 3) | wire);
const num = (field: number, value: number | bigint) => [...tag(field, 0), ...varint(value)];
const raw = (field: number, bytes: number[]) => [
  ...tag(field, 2),
  ...varint(bytes.length),
  ...bytes,
];
const text = (field: number, value: string) => raw(field, [...Buffer.from(value, 'utf8')]);
const fixed64 = (field: number, value: number) => {
  const buffer = Buffer.alloc(8);
  buffer.writeDoubleLE(value);
  return [...tag(field, 1), ...buffer];
};
const fixed32 = (field: number) => [...tag(field, 5), 1, 2, 3, 4];
const frame = (flags: number, payload: number[] | Uint8Array) => {
  const header = Buffer.alloc(5);
  header[0] = flags;
  header.writeUInt32BE(payload.length, 1);
  return [...header, ...payload];
};
const bytesOf = (values: number[]) => Uint8Array.from(values);

test.describe('shape of a protobuf answer', () => {
  test('field numbers and kinds, never a text', () => {
    const shape = protoShape(
      bytesOf([...text(1, 'my secret plan'), ...num(2, 3), ...fixed32(3), ...raw(4, [])]),
      now
    );
    expect(shape).toBe('{1:string,2:varint(3),3:fixed32,4:empty}');
    expect(shape).not.toContain('secret');
  });

  test('a moment shows as its distance from now, as a number or as a double', () => {
    const at = Math.floor((now + 4 * HOUR + 52 * 60e3) / 1000);
    expect(protoShape(bytesOf(num(1, at)), now)).toBe('{1:time(+4h52m)}');
    expect(protoShape(bytesOf(num(1, at * 1000)), now)).toBe('{1:time(+4h52m)}');
    expect(protoShape(bytesOf(fixed64(1, at)), now)).toBe('{1:time(+4h52m)}');
    expect(protoShape(bytesOf(fixed64(1, 0.5)), now)).toBe('{1:fixed64}');
    // Far from now: a number, not a moment.
    expect(protoShape(bytesOf(num(1, 1_500_000_000)), now)).toBe('{1:varint(1500000000)}');
  });

  test('a nested message is shown, a Timestamp included', () => {
    const at = Math.floor((now + 2 * HOUR) / 1000);
    const nested = [...num(1, at), ...num(2, 0)];
    const shape = protoShape(bytesOf([...raw(3, nested), ...text(1, 'hello')]), now);
    expect(shape).toBe('{3:{1:time(+2h00m),2:varint(0)},1:string}');
  });

  test('repeated fields are told once, with how many there are', () => {
    const shape = protoShape(
      bytesOf([...text(1, 'a b'), ...text(1, 'c d'), ...text(1, 'e f'), ...num(2, 1)]),
      now
    );
    expect(shape).toBe('{1:[string]×3,2:varint(1)}');
  });

  test('bytes that are neither a text nor a message are only counted', () => {
    expect(protoShape(bytesOf(raw(1, [0xff, 0xfe, 0x00, 0x80, 0x81])), now)).toBe('{1:bytes(5)}');
  });

  test('a huge number is not shown', () => {
    expect(protoShape(bytesOf(num(1, 2n ** 60n)), now)).toBe('{1:varint(huge)}');
  });

  test('an empty body is an empty message', () => {
    expect(protoShape(new Uint8Array(), now)).toBe('{}');
  });

  test('what is not protobuf is told so, and nothing of it is shown', () => {
    const html = Buffer.from('<html>secret</html>');
    expect(protoShape(html, now)).toBe('(not valid protobuf)');
    // Cut short in a length, in a varint, in a fixed field; a group; field number 0.
    expect(protoShape(bytesOf([0x0a, 0x05, 0x61]), now)).toBe('(not valid protobuf)');
    expect(protoShape(bytesOf([0x08, 0x80]), now)).toBe('(not valid protobuf)');
    expect(protoShape(bytesOf([0x0d, 1, 2]), now)).toBe('(not valid protobuf)');
    expect(protoShape(bytesOf([0x0b, 0x0c]), now)).toBe('(not valid protobuf)');
    expect(protoShape(bytesOf([0x00, 0x01]), now)).toBe('(not valid protobuf)');
  });

  test('deep messages and many fields are cut', () => {
    let deep: number[] = num(1, 1);
    for (let i = 0; i < 10; i++) deep = raw(1, deep);
    expect(protoShape(bytesOf(deep), now)).toContain('{…}');

    const many = Array.from({ length: 50 }, (_, i) => num(i + 1, 1)).flat();
    const shape = protoShape(bytesOf(many), now);
    expect(shape).toContain('…+10');
    expect(shape.length).toBeLessThanOrEqual(1501);
  });
});

test.describe('framed protobuf answers', () => {
  test('which types are read', () => {
    expect(isUnaryProto('application/proto')).toBe(true);
    expect(isUnaryProto('application/x-protobuf')).toBe(true);
    expect(isUnaryProto('application/json')).toBe(false);
    expect(isFramedProto('application/connect+proto')).toBe(true);
    expect(isFramedProto('application/grpc-web+proto')).toBe(true);
    expect(isFramedProto('application/grpc')).toBe(true);
    expect(isFramedProto('application/grpc-web-text')).toBe(false);
    expect(isFramedProto('application/proto')).toBe(false);
  });

  test('messages, runs of the same shape, and the end of a Connect stream', () => {
    const message = [...text(1, 'a b'), ...num(2, 1)];
    const end = [...Buffer.from(JSON.stringify({ metadata: { 'x-a': ['b'] } }))];
    const body = bytesOf([
      ...frame(0, message),
      ...frame(0, message),
      ...frame(0, num(5, 7)),
      ...frame(2, end),
    ]);
    expect(framedProtoShape(body, now)).toEqual([
      'message ×2 {1:string,2:varint(1)}',
      'message {5:varint(7)}',
      'end {metadata:{x-a:[string]×1}}',
    ]);
  });

  test('a compressed message is read when it can be, told when it cannot', () => {
    const message = Buffer.from([...text(1, 'a b')]);
    const body = bytesOf([...frame(1, gzipSync(message)), ...frame(1, [1, 2, 3])]);
    expect(framedProtoShape(body, now)).toEqual(['message {1:string}', 'message (compressed)']);
  });

  test('gRPC-web trailers show the names of the headers only', () => {
    const trailers = [...Buffer.from('grpc-status: 0\r\ngrpc-message: something private\r\n')];
    const lines = framedProtoShape(bytesOf([...frame(0x80, trailers)]), now);
    expect(lines).toEqual(['trailers grpc-status,grpc-message']);
    expect(lines.join()).not.toContain('private');
  });

  test('a frame that is cut short, or an end that is not JSON, is told', () => {
    expect(framedProtoShape(bytesOf([0, 0, 0]), now)).toEqual(['(cut short)']);
    expect(framedProtoShape(bytesOf([0, 0, 0, 0, 9, 1]), now)).toEqual(['(cut short)']);
    expect(framedProtoShape(bytesOf(frame(2, [0x7b, 0x7b])), now)).toEqual([
      'end (not valid JSON)',
    ]);
    expect(framedProtoShape(new Uint8Array(), now)).toEqual([]);
  });

  test('a long answer is cut in lines', () => {
    const body = bytesOf(Array.from({ length: 80 }, (_, i) => frame(0, num(i + 1, 1))).flat());
    const lines = framedProtoShape(body, now);
    expect(lines).toHaveLength(61);
    expect(lines[60]).toBe('…+20 more runs');
  });
});
