// The shape of a protocol buffers answer, for the session recorder (see session-recorder.ts), the
// way json-shape.ts does it for JSON: what a service page gets from its `application/proto` calls
// (Connect, gRPC-web) can be read without keeping what it carries.
//
// There is no schema here, so the bytes are read as the wire format allows: fields are known by
// their number and wire type only. A field that holds bytes is told apart by looking at them: a
// text (only ever `string`, never shown), a nested message (its shape is shown) or anything else
// (`bytes(12)`). A number is kept, and a moment (epoch seconds or milliseconds, close to now) is
// shown as how far it is from now, like in a JSON answer: `time(+4h52m)`.
//
// What is shown: `{1:string,2:varint(1),3:{1:time(+4h52m),2:varint(0)},4:[string]×3}`.
//
// No dependency on Electron: testable without launching the app.
import { gunzipSync } from 'node:zlib';
import { formatOffset, jsonShape, momentOf } from './json-shape';

const MAX_DEPTH = 6;
const MAX_FIELDS = 40;
const MAX_LENGTH = 1500;
const MAX_FRAME_LINES = 60;
/** A field number above this is not taken for one: the bytes are not a message. */
const MAX_FIELD_NUMBER = 5000;
/** What a compressed frame may grow to. */
const MAX_INFLATED = 4 * 1024 * 1024;

type Field =
  | { number: number; kind: 'varint'; value: bigint }
  | { number: number; kind: 'fixed64' | 'fixed32'; bytes: Uint8Array }
  | { number: number; kind: 'bytes'; bytes: Uint8Array };

/** Reads a varint at `at`: its value and where it ends, or null (cut short, or too long). */
function readVarint(bytes: Uint8Array, at: number): { value: bigint; next: number } | null {
  let value = 0n;
  for (let i = 0; i < 10; i++) {
    const byte = bytes[at + i];
    if (byte === undefined) return null;
    value |= BigInt(byte & 0x7f) << BigInt(7 * i);
    if ((byte & 0x80) === 0) return { value, next: at + i + 1 };
  }
  return null;
}

/** Splits bytes into fields. Null unless the bytes are, all of them, a plausible message. */
function readFields(bytes: Uint8Array): Field[] | null {
  const fields: Field[] = [];
  let at = 0;
  while (at < bytes.length) {
    const tag = readVarint(bytes, at);
    if (!tag) return null;
    at = tag.next;
    const number = Number(tag.value >> 3n);
    if (number < 1 || number > MAX_FIELD_NUMBER) return null;
    switch (Number(tag.value & 7n)) {
      case 0: {
        const varint = readVarint(bytes, at);
        if (!varint) return null;
        at = varint.next;
        fields.push({ number, kind: 'varint', value: varint.value });
        break;
      }
      case 1:
      case 5: {
        const size = (tag.value & 7n) === 1n ? 8 : 4;
        if (at + size > bytes.length) return null;
        fields.push({
          number,
          kind: size === 8 ? 'fixed64' : 'fixed32',
          bytes: bytes.subarray(at, at + size),
        });
        at += size;
        break;
      }
      case 2: {
        const length = readVarint(bytes, at);
        if (!length || length.value > BigInt(bytes.length - length.next)) return null;
        const size = Number(length.value);
        fields.push({
          number,
          kind: 'bytes',
          bytes: bytes.subarray(length.next, length.next + size),
        });
        at = length.next + size;
        break;
      }
      default:
        // Groups (3, 4) are not used any more, and 6 and 7 do not exist: not a message.
        return null;
    }
  }
  return fields;
}

const decoder = new TextDecoder('utf-8', { fatal: true });

/** Is this a text? Valid UTF-8 and no control character but a line break or a tab. */
function isText(bytes: Uint8Array): boolean {
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return false;
  }
  // biome-ignore lint/suspicious/noControlCharactersInRegex: this is what is looked for
  return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text);
}

function varintShape(value: bigint, now: number): string {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) return 'varint(huge)';
  const number = Number(value);
  const moment = momentOf(number, now);
  if (moment !== null) return `time(${formatOffset(moment - now)})`;
  return `varint(${Number(number.toPrecision(4))})`;
}

function fixed64Shape(bytes: Uint8Array, now: number): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, 8);
  // A moment as a double (seconds) or as a number (milliseconds); anything else is just 8 bytes.
  for (const candidate of [view.getFloat64(0, true), Number(view.getBigUint64(0, true))]) {
    const moment = momentOf(candidate, now);
    if (moment !== null) return `time(${formatOffset(moment - now)})`;
  }
  return 'fixed64';
}

function fieldShape(field: Field, now: number, depth: number): string {
  switch (field.kind) {
    case 'varint':
      return varintShape(field.value, now);
    case 'fixed64':
      return fixed64Shape(field.bytes, now);
    case 'fixed32':
      return 'fixed32';
    default: {
      const { bytes } = field;
      if (bytes.length === 0) return 'empty';
      if (isText(bytes)) return 'string';
      const inner = readFields(bytes);
      if (inner && inner.length > 0) return messageShape(inner, now, depth + 1);
      return `bytes(${bytes.length})`;
    }
  }
}

function messageShape(fields: Field[], now: number, depth: number): string {
  if (depth >= MAX_DEPTH) return '{…}';
  // The fields with the same number are one (a repeated field), told with how many there are.
  const groups = new Map<number, { first: Field; count: number }>();
  for (const field of fields) {
    const group = groups.get(field.number);
    if (group) group.count++;
    else groups.set(field.number, { first: field, count: 1 });
  }
  const parts: string[] = [];
  let hidden = 0;
  for (const [number, { first, count }] of groups) {
    if (parts.length >= MAX_FIELDS) {
      hidden++;
      continue;
    }
    const shape = fieldShape(first, now, depth);
    parts.push(count > 1 ? `${number}:[${shape}]×${count}` : `${number}:${shape}`);
  }
  if (hidden > 0) parts.push(`…+${hidden}`);
  return `{${parts.join(',')}}`;
}

const limit = (shape: string) =>
  shape.length > MAX_LENGTH ? `${shape.slice(0, MAX_LENGTH)}…` : shape;

/** The shape of one protobuf message, on one line. */
export function protoShape(bytes: Uint8Array, now: number): string {
  const fields = readFields(bytes);
  if (!fields) return '(not valid protobuf)';
  return limit(messageShape(fields, now, 0));
}

/** Is this the type of a message alone (`application/proto`)? */
export function isUnaryProto(mime: string): boolean {
  return (
    mime === 'application/proto' ||
    mime === 'application/protobuf' ||
    mime === 'application/x-protobuf'
  );
}

/**
 * Is this the type of a sequence of framed messages? Connect streams (`application/connect+proto`)
 * and gRPC-web (`application/grpc-web`, `application/grpc-web+proto`) put a 5 bytes header before
 * each message. The text variant of gRPC-web (base64) is not read.
 */
export function isFramedProto(mime: string): boolean {
  return (
    mime === 'application/connect+proto' ||
    (mime.startsWith('application/grpc') && !mime.startsWith('application/grpc-web-text'))
  );
}

/** The shape of each frame of a framed answer, one line per run of frames of the same shape. */
export function framedProtoShape(bytes: Uint8Array, now: number): string[] {
  const runs: { shape: string; count: number }[] = [];
  const add = (shape: string) => {
    const last = runs[runs.length - 1];
    if (last && last.shape === shape) last.count++;
    else runs.push({ shape, count: 1 });
  };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  while (at < bytes.length) {
    if (at + 5 > bytes.length) {
      add('(cut short)');
      break;
    }
    const flags = bytes[at] ?? 0;
    const size = view.getUint32(at + 1, false);
    const start = at + 5;
    if (start + size > bytes.length) {
      add('(cut short)');
      break;
    }
    let payload = bytes.subarray(start, start + size);
    at = start + size;

    if ((flags & 0x80) !== 0) {
      // gRPC-web trailers: header lines. Only the names of the headers are kept.
      const names = new TextDecoder()
        .decode(payload)
        .split(/\r?\n/)
        .map((line) => line.split(':')[0]?.trim() ?? '')
        .filter((name) => /^[A-Za-z][A-Za-z0-9-]{0,39}$/.test(name));
      add(`trailers ${names.join(',') || '(none)'}`);
      continue;
    }
    if ((flags & 0x01) !== 0) {
      try {
        payload = gunzipSync(payload, { maxOutputLength: MAX_INFLATED });
      } catch {
        add(`${(flags & 0x02) !== 0 ? 'end' : 'message'} (compressed)`);
        continue;
      }
    }
    if ((flags & 0x02) !== 0) {
      // The end of a Connect stream: a JSON object (the error, if any, and the metadata).
      try {
        add(`end ${limit(jsonShape(JSON.parse(new TextDecoder().decode(payload)), now))}`);
      } catch {
        add('end (not valid JSON)');
      }
      continue;
    }
    add(`message ${protoShape(payload, now)}`);
  }
  const lines = runs.slice(0, MAX_FRAME_LINES).map(({ shape, count }) => {
    const space = shape.indexOf(' ');
    if (count === 1) return shape;
    return space < 0
      ? `${shape} ×${count}`
      : `${shape.slice(0, space)} ×${count}${shape.slice(space)}`;
  });
  if (runs.length > MAX_FRAME_LINES) lines.push(`…+${runs.length - MAX_FRAME_LINES} more runs`);
  return lines;
}
