import { eventStreamShape, formatOffset, jsonShape, maskIdentifiers } from '../src/main/json-shape';
import { expect, test } from './fixtures';

const now = Date.parse('2026-12-13T10:00:00Z');
const HOUR = 3600e3;

test.describe('shape of a JSON answer', () => {
  test('names and kinds, never a text', () => {
    const shape = jsonShape(
      { title: 'my secret plan', count: 3, ok: true, parent: null, empty: '' },
      now
    );
    expect(shape).toBe(
      '{title:string,count:number(3),ok:bool(true),parent:null,empty:string(empty)}'
    );
    expect(shape).not.toContain('secret');
  });

  test('a moment shows as its distance from now, in seconds, milliseconds or ISO', () => {
    const inSeconds = Math.floor((now + 4 * HOUR + 52 * 60e3) / 1000);
    expect(jsonShape({ resets_at: inSeconds }, now)).toBe('{resets_at:time(+4h52m)}');
    expect(jsonShape({ resets_at: inSeconds * 1000 }, now)).toBe('{resets_at:time(+4h52m)}');
    expect(jsonShape({ resets_at: new Date(now + 4 * HOUR + 52 * 60e3).toISOString() }, now)).toBe(
      '{resets_at:time(+4h52m)}'
    );
    expect(jsonShape({ created_at: new Date(now - 90e3).toISOString() }, now)).toBe(
      '{created_at:time(-1m)}'
    );
  });

  test('a date long ago, or a plain number, is not taken for a moment', () => {
    expect(jsonShape({ at: '2020-01-02T03:04:05Z', n: 1_600_000_000 }, now)).toBe(
      '{at:string,n:number(1600000000)}'
    );
    expect(jsonShape({ tokens: 120_000 }, now)).toBe('{tokens:number(120000)}');
  });

  test('an array shows its first element and its length', () => {
    expect(jsonShape([{ a: 1 }, { a: 2 }, { a: 3 }], now)).toBe('[{a:number(1)}]×3');
    expect(jsonShape([], now)).toBe('[]');
  });

  test('keys that are identifiers are told once, with a count', () => {
    const shape = jsonShape(
      {
        '9f8e7d6c-5b4a-4321-8abc-0123456789ab': { n: 1 },
        '11111111-2222-4333-8444-555555555555': { n: 2 },
        total: 2,
      },
      now
    );
    expect(shape).toBe('{total:number(2),{id}×2:{n:number(1)}}');
    expect(shape).not.toContain('9f8e7d6c');
  });

  test('a key that does not look like a field name is hidden', () => {
    expect(jsonShape({ 'my private note': 1, ok: 2 }, now)).toBe('{{key}:number(1),ok:number(2)}');
    // A short count with a unit is a name (a usage window); a number alone, or anything longer, is not.
    expect(jsonShape({ '5h': 1, '7d': 2, '24h_total': 3, '2026': 4, '12345h': 5 }, now)).toBe(
      '{{key}:number(4),5h:number(1),7d:number(2),24h_total:number(3),{key}:number(5)}'
    );
  });

  test('a uuid value is told as one, any other string as a string', () => {
    expect(jsonShape({ id: '9f8e7d6c-5b4a-4321-8abc-0123456789ab', name: 'Ada' }, now)).toBe(
      '{id:uuid,name:string}'
    );
  });

  test('depth, number of keys and length are bounded', () => {
    let deep: unknown = 1;
    for (let i = 0; i < 12; i++) deep = { next: deep };
    expect(jsonShape(deep, now)).toContain('{…}');

    const wide = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`field${i}`, i]));
    expect(jsonShape(wide, now)).toContain('…+20');

    const long = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`field_${i}`, { name: 'x', items: [1, 2, 3] }])
    );
    const shape = jsonShape(long, now);
    expect(shape.length).toBeLessThanOrEqual(1501);
    expect(shape.endsWith('…')).toBe(true);
  });

  test('identifiers in a text are masked', () => {
    expect(maskIdentifiers('chat_9f8e7d6c-5b4a-4321-8abc-0123456789ab')).toBe('chat_{id}');
    expect(maskIdentifiers('abcdef123456789')).toBe('{id}');
    expect(maskIdentifiers('assistant-message')).toBe('assistant-message');
  });

  test('a distance from now is written in the largest units', () => {
    expect(formatOffset(45_000)).toBe('+45s');
    expect(formatOffset(5 * 60e3 + 10e3)).toBe('+5m');
    expect(formatOffset(4 * HOUR + 52 * 60e3)).toBe('+4h52m');
    expect(formatOffset(-(3 * 24 * HOUR + 2 * HOUR))).toBe('-3d2h');
  });
});

test.describe('shape of an event stream', () => {
  const body = [
    'event: message_start',
    'data: {"type":"message_start","message":{"id":"9f8e7d6c-5b4a-4321-8abc-0123456789ab"}}',
    '',
    'event: content_block_delta',
    'data: {"delta":{"text":"hello there"}}',
    '',
    'event: content_block_delta',
    'data: {"delta":{"text":"more text"}}',
    '',
    'event: message_limit',
    `data: {"type":"message_limit","resets_at":${Math.floor((now + 4 * HOUR) / 1000)}}`,
    '',
    '',
  ].join('\n');

  test('one line per run of events of the same name, with the shape of the first', () => {
    expect(eventStreamShape(body, now)).toEqual([
      'message_start {type:string,message:{id:uuid}}',
      'content_block_delta ×2 {delta:{text:string}}',
      'message_limit {type:string,resets_at:time(+4h00m)}',
    ]);
  });

  test('no text of the stream is kept', () => {
    expect(eventStreamShape(body, now).join('\n')).not.toMatch(/hello|more text/);
  });

  test('data that is not JSON is told as text, an odd event name is hidden', () => {
    expect(eventStreamShape('data: just words\n\nevent: a b c\ndata: {"x":1}\n\n', now)).toEqual([
      'message text',
      '{name} {x:number(1)}',
    ]);
  });

  test('a long stream is cut to a number of lines', () => {
    const many = Array.from({ length: 100 }, (_, i) => `event: e${i}\ndata: {}\n\n`).join('');
    const lines = eventStreamShape(many, now);
    expect(lines).toHaveLength(61);
    expect(lines[60]).toBe('…+40 more runs');
  });
});
