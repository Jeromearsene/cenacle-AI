import type { JournalEntry } from '../src/main/diagnostics-log';
import {
  cleanDomEvents,
  cleanSelector,
  createSessionRecorder,
  formatRecording,
  isShownRequest,
  MAX_ENTRIES,
  parseLandmarks,
  queryNames,
} from '../src/main/session-recorder';
import { expect, test } from './fixtures';

const origin = 'https://claude.ai';
const conversation = `${origin}/api/organizations/0d4b2c1e-7a3f-4c1a-9a55-1f2e3d4c5b6a/chat_conversations/9f8e7d6c-5b4a-4321-8abc-0123456789ab`;
const stream = { 'content-type': ['text/event-stream; charset=utf-8'] };
const json = { 'Content-Type': ['application/json'] };
const start = new Date(2026, 11, 13, 3, 30, 0).getTime();

const request = (method: string, url: string, statusCode = 200, extra = {}) => ({
  method,
  url,
  statusCode,
  ...extra,
});

test.describe('requests of a recording', () => {
  test('every method is kept, ids are masked, query parameters show by name only', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    recorder.request(
      request('GET', `${origin}/api/account/usage?token=abc123secret&include=windows`, 200, {
        responseHeaders: json,
      }),
      false,
      start + 100
    );
    recorder.request(
      request('POST', `${conversation}/completion`, 200, { responseHeaders: stream }),
      true,
      start + 200
    );
    const done = recorder.finish(start + 1000);
    expect(done?.entries.map((e) => e.text)).toEqual([
      'GET /api/account/usage?token&include  200  application/json',
      'POST /api/organizations/{id}/chat_conversations/{id}/completion  200  text/event-stream  <- message',
    ]);
    expect(JSON.stringify(done)).not.toContain('abc123secret');
  });

  test('scripts, styles and images of the page are left out', () => {
    expect(isShownRequest(request('GET', `${origin}/a.js`, 200, { resourceType: 'script' }))).toBe(
      false
    );
    expect(isShownRequest(request('GET', `${origin}/a.png`, 200, { resourceType: 'image' }))).toBe(
      false
    );
    expect(isShownRequest(request('GET', `${origin}/api`, 200, { resourceType: 'xhr' }))).toBe(
      true
    );
    expect(isShownRequest(request('GET', `${origin}/api`))).toBe(true);
  });

  test('query parameter names: unique, bounded, ids masked, never a value', () => {
    expect(queryNames(`${origin}/a?x=1&x=2&y=secret`)).toBe('?x&y');
    expect(queryNames(`${origin}/a`)).toBe('');
    expect(queryNames(`${origin}/a?abcdef123456789=1`)).toBe('?{id}');
    expect(queryNames('not a url')).toBe('');
    const many = Array.from({ length: 12 }, (_, i) => `p${i}=1`).join('&');
    expect(queryNames(`${origin}/a?${many}`).split('&')).toHaveLength(8);
  });

  test('the same thing twice within a second is one line with a count', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    for (const at of [0, 300, 900]) {
      recorder.request(request('GET', `${origin}/api/ping`), false, start + at);
    }
    recorder.request(request('GET', `${origin}/api/ping`), false, start + 5000);
    expect(recorder.finish(start + 6000)?.entries.map((e) => e.count)).toEqual([3, 1]);
  });

  test('nothing is kept before it starts or after it stops, and it tells whether it runs', () => {
    const recorder = createSessionRecorder();
    expect(recorder.active).toBe(false);
    recorder.request(request('GET', `${origin}/api/early`), false, start);
    expect(recorder.finish(start)).toBeNull();
    recorder.start('claude', origin, start);
    expect(recorder.active).toBe(true);
    expect(recorder.finish(start + 1)?.entries).toEqual([]);
    expect(recorder.active).toBe(false);
    recorder.request(request('GET', `${origin}/api/late`), false, start + 2);
    recorder.start('claude', origin, start + 10);
    expect(recorder.finish(start + 11)?.entries).toEqual([]);
  });

  test('the recording is bounded, and says how many lines were left out', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    for (let i = 0; i < MAX_ENTRIES + 5; i++) {
      recorder.dom([{ at: start + i, kind: 'added', selector: `div[data-testid=n${i}]` }], start);
    }
    const done = recorder.finish(start + 10_000);
    expect(done?.entries).toHaveLength(MAX_ENTRIES);
    expect(done?.dropped).toBe(5);
  });
});

test.describe('answers of a recording', () => {
  test('a JSON answer is one line, a stream is a block of lines', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    recorder.body(
      { method: 'GET', url: `${origin}/api/usage` },
      ['{resets_at:time(+4h52m)}'],
      start
    );
    recorder.body(
      { method: 'POST', url: `${conversation}/completion` },
      ['message_start {type:string}', 'message_limit {resets_at:time(+4h52m)}'],
      start + 5
    );
    recorder.body({ method: 'GET', url: `${origin}/api/none` }, [], start + 6);
    // A stream of a single event is still a stream, when the probe says so.
    recorder.body(
      { method: 'POST', url: `${conversation}/retry_completion` },
      ['message_stop {}'],
      start + 7,
      true
    );
    expect(recorder.finish(start + 10)?.entries.map((e) => e.text)).toEqual([
      'GET /api/usage  {resets_at:time(+4h52m)}',
      'POST /api/organizations/{id}/chat_conversations/{id}/completion  stream:',
      '    message_start {type:string}',
      '    message_limit {resets_at:time(+4h52m)}',
      'POST /api/organizations/{id}/chat_conversations/{id}/retry_completion  stream:',
      '    message_stop {}',
    ]);
  });
});

test.describe('what the page reports', () => {
  const received = start + 1000;

  test('elements and state changes are kept, with their moment', () => {
    expect(
      cleanDomEvents(
        [
          { at: start, kind: 'added', selector: 'div[data-testid=assistant-message]' },
          { at: start + 1, kind: 'removed', selector: 'div[role=alert]' },
          {
            at: start + 2,
            kind: 'attr',
            selector: 'div[data-testid=assistant-message]',
            attr: 'data-is-streaming',
            value: 'true',
          },
          { at: start + 3, kind: 'composer', value: 'empty' },
        ],
        received
      )
    ).toEqual([
      { at: start, kind: 'added', selector: 'div[data-testid=assistant-message]' },
      { at: start + 1, kind: 'removed', selector: 'div[role=alert]' },
      {
        at: start + 2,
        kind: 'attr',
        selector: 'div[data-testid=assistant-message]',
        attr: 'data-is-streaming',
        value: 'true',
      },
      { at: start + 3, kind: 'composer', selector: 'composer', value: 'empty' },
    ]);
  });

  test('the page is not trusted: anything unusual is dropped or replaced', () => {
    const events = cleanDomEvents(
      [
        'not an object',
        null,
        { at: start, kind: 'rewritten', selector: 'div' },
        { at: start, kind: 'added', selector: 'div[data-testid=a very private sentence]' },
        { at: start, kind: 'added', selector: { toString: () => 'x' } },
        {
          at: start,
          kind: 'added',
          selector: 'div[data-testid=chat_9f8e7d6c-5b4a-4321-8abc-0123456789ab]',
        },
        { at: start, kind: 'attr', selector: 'div[role=alert]', attr: 'onclick', value: 'x' },
        {
          at: start,
          kind: 'attr',
          selector: 'div[role=alert]',
          attr: 'disabled',
          value: 'a long sentence with spaces',
        },
        { at: start, kind: 'composer', value: 'my password' },
        { at: Number.NaN, kind: 'added', selector: 'div[role=status]' },
        { at: received + 60_000, kind: 'added', selector: 'div[role=status]' },
      ],
      received
    );
    expect(events).toEqual([
      { at: start, kind: 'added', selector: '{selector}' },
      { at: start, kind: 'added', selector: '{selector}' },
      { at: start, kind: 'added', selector: 'div[data-testid=chat_{id}]' },
      { at: start, kind: 'attr', selector: 'div[role=alert]', attr: 'disabled', value: '…' },
      { at: received, kind: 'added', selector: 'div[role=status]' },
      { at: received, kind: 'added', selector: 'div[role=status]' },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/private|password|9f8e7d6c/);
  });

  test('a batch is bounded, and anything but a list is ignored', () => {
    expect(cleanDomEvents('nope', received)).toEqual([]);
    expect(cleanDomEvents({ kind: 'added' }, received)).toEqual([]);
    const batch = Array.from({ length: 500 }, () => ({
      at: start,
      kind: 'added',
      selector: 'div[role=alert]',
    }));
    expect(cleanDomEvents(batch, received)).toHaveLength(200);
  });

  test('each kind of change reads as one short line', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    recorder.dom(
      cleanDomEvents(
        [
          { at: start, kind: 'added', selector: 'div[data-testid=assistant-message]' },
          { at: start + 10, kind: 'removed', selector: 'div[role=alert]' },
          {
            at: start + 20,
            kind: 'attr',
            selector: 'div[role=alert]',
            attr: 'aria-busy',
            value: 'true',
          },
          { at: start + 30, kind: 'composer', value: 'filled' },
        ],
        received
      ),
      received
    );
    expect(recorder.finish(received)?.entries.map((e) => e.text)).toEqual([
      '+ div[data-testid=assistant-message]',
      '- div[role=alert]',
      '~ div[role=alert] aria-busy=true',
      'composer filled',
    ]);
  });

  test('the elements listed at the end are cleaned the same way', () => {
    expect(
      parseLandmarks([
        ['div[data-testid=assistant-message]', 3],
        ['div[role=alert]', 1],
        ['div[data-testid=a very private sentence]', 2],
        ['broken'],
        'broken',
      ])
    ).toEqual(['div[data-testid=assistant-message] ×3', 'div[role=alert]', '{selector} ×2']);
    expect(parseLandmarks(null)).toEqual([]);
    expect(cleanSelector(42)).toBe('{selector}');
  });
});

test.describe('the report', () => {
  const journal: JournalEntry[] = [
    { at: start - 5000, event: 'window-ended', account: 'Perso (claude) #a1' },
    {
      at: start + 1500,
      event: 'message-sent',
      account: 'Perso (claude) #a1',
      detail: { from: 'page', windowOpened: true },
    },
    { at: start + 60_000, event: 'too-late' },
  ];

  const recorded = () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    recorder.request(
      request('POST', `${conversation}/completion`, 200, { responseHeaders: stream }),
      true,
      start + 1000
    );
    recorder.dom([{ at: start + 1500, kind: 'added', selector: 'div[role=status]' }], start);
    recorder.dom([{ at: start + 1500, kind: 'removed', selector: 'div[role=alert]' }], start);
    return recorder.finish(start + 4000) as NonNullable<ReturnType<typeof recorder.finish>>;
  };

  test('puts requests, page changes and journal entries on one timeline', () => {
    const report = formatRecording({
      recording: recorded(),
      journal,
      landmarks: ['div[role=status]'],
      answers: 'shapes read',
    });
    const lines = report.split('\n');
    const timeline = lines.slice(
      lines.indexOf('Timeline, oldest first (time of day, seconds since the start):') + 1
    );
    expect(timeline.slice(0, 4)).toEqual([
      '03:30:01.000 +  1.000s  net      POST /api/organizations/{id}/chat_conversations/{id}/completion  200  text/event-stream  <- message',
      '03:30:01.500 +  1.500s  dom      + div[role=status]',
      '03:30:01.500 +  1.500s  dom      - div[role=alert]',
      '03:30:01.500 +  1.500s  journal  [Perso (claude) #a1] message-sent from=page windowOpened=true',
    ]);
  });

  test('says what it is, and keeps out the journal outside the recording', () => {
    const report = formatRecording({
      recording: recorded(),
      journal,
      landmarks: ['div[role=status]', 'div[data-testid=assistant-message] ×3'],
      answers: 'not read, the page debugger could not be attached (busy)',
    });
    expect(report).toContain('Service: claude (https://claude.ai)');
    expect(report).toContain('(4.0 s)');
    expect(report).toContain('Answers: not read, the page debugger could not be attached (busy)');
    expect(report).toContain('nothing a person wrote or read is kept');
    expect(report).not.toContain('window-ended');
    expect(report).not.toContain('too-late');
    expect(report).toContain('  div[data-testid=assistant-message] ×3');
  });

  test('names the account that was recorded, and keeps the journal of the others out', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start, 'Perso (claude) #a1');
    const done = recorder.finish(start + 4000) as NonNullable<ReturnType<typeof recorder.finish>>;
    const report = formatRecording({
      recording: done,
      journal: [
        { at: start + 1000, event: 'message-sent', account: 'Perso (claude) #a1' },
        { at: start + 1100, event: 'message-sent', account: 'Etik (claude) #b2' },
        { at: start + 1200, event: 'wake-scheduled' },
      ],
      landmarks: [],
      answers: '-',
    });
    expect(report).toContain('Account: Perso (claude) #a1');
    expect(report).toContain('[Perso (claude) #a1] message-sent');
    expect(report).not.toContain('Etik');
    // The app's own entries (no account) stay: they may explain the page.
    expect(report).toContain('[app] wake-scheduled');
  });

  test('an empty recording and an overlong one say so', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    const empty = recorder.finish(start + 1000) as NonNullable<ReturnType<typeof recorder.finish>>;
    const report = formatRecording({ recording: empty, journal: [], landmarks: [], answers: '-' });
    expect(report).toContain('(nothing was seen)');
    expect(report).toContain('  (none)');
    expect(
      formatRecording({
        recording: { ...empty, dropped: 7 },
        journal: [],
        landmarks: [],
        answers: '-',
      })
    ).toContain('(7 more lines were left out: the recording was too long)');
  });

  test('a line that repeated shows its count', () => {
    const recorder = createSessionRecorder();
    recorder.start('claude', origin, start);
    for (const at of [0, 100, 200]) {
      recorder.dom([{ at: start + at, kind: 'added', selector: 'div[role=status]' }], start);
    }
    const done = recorder.finish(start + 1000) as NonNullable<ReturnType<typeof recorder.finish>>;
    expect(
      formatRecording({ recording: done, journal: [], landmarks: [], answers: '-' })
    ).toContain('dom      + div[role=status]  ×3');
  });
});
