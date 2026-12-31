import { type AutoMessageTrace, createAutoMessage } from '../src/main/auto-message';
import type { SendResult } from '../src/main/auto-send';
import {
  bannerStart,
  createDiagnosticsLog,
  formatEntry,
  formatMoment,
  KEEP_MS,
  momentDetail,
} from '../src/main/diagnostics-log';
import { expect, test } from './fixtures';

const DAY = 24 * 3600e3;

function clocked(start = new Date(2026, 11, 2, 14, 0, 0).getTime(), options = {}) {
  const clock = { now: start };
  const log = createDiagnosticsLog({ now: () => clock.now, ...options });
  return { clock, log };
}

test.describe('journal', () => {
  test('entries come back in order, with what was recorded', () => {
    const { clock, log } = clocked();
    log.record('banner-read', 'Claude 1 (claude) #ab12', { level: 'reached', resetsAt: null });
    clock.now += 1000;
    log.record('app-quit');
    const entries = log.entries();
    expect(entries.map((e) => e.event)).toEqual(['banner-read', 'app-quit']);
    expect(entries[0]?.account).toBe('Claude 1 (claude) #ab12');
    expect(entries[0]?.detail).toEqual({ level: 'reached', resetsAt: null });
    expect(entries[1]?.account).toBeUndefined();
  });

  test('what is older than a week is dropped, what is not is kept', () => {
    const { clock, log } = clocked();
    log.record('old');
    clock.now += KEEP_MS - 1000;
    log.record('recent');
    expect(log.entries().map((e) => e.event)).toEqual(['old', 'recent']);
    clock.now += 2000;
    expect(log.entries().map((e) => e.event)).toEqual(['recent']);
  });

  test('the number of entries is bounded: the oldest go first', () => {
    const { clock, log } = clocked(undefined, { maxEntries: 3 });
    for (const name of ['a', 'b', 'c', 'd']) {
      log.record(name);
      clock.now += 1;
    }
    expect(log.entries().map((e) => e.event)).toEqual(['b', 'c', 'd']);
  });

  test('a clock that steps back does not put an entry before the previous one', () => {
    const { clock, log } = clocked();
    log.record('first');
    clock.now -= 60_000;
    log.record('second');
    const [first, second] = log.entries();
    expect(second?.at).toBe(first?.at);
  });

  test('each line shown keeps its id when older entries are dropped', () => {
    const { clock, log } = clocked(undefined, { maxEntries: 2 });
    log.record('a');
    log.record('b', 'Claude 1', { ok: true });
    const [, second] = log.lines();
    clock.now += 1;
    log.record('c');
    const after = log.lines();
    expect(after[0]).toEqual(second);
    expect(second).toMatchObject({ who: '[Claude 1]', event: 'b', detail: 'ok=true' });
    expect(after[1]?.id).not.toBe(second?.id);
  });

  test('the journal survives a restart, and an unreadable file is ignored', () => {
    const { clock, log } = clocked();
    log.record('window-ended', 'A', { lateMs: 12, exact: true });
    clock.now += DAY;
    const raw = log.serialize();

    const again = createDiagnosticsLog({ now: () => clock.now });
    again.record('app-start');
    again.restore(raw);
    expect(again.entries().map((e) => e.event)).toEqual(['window-ended', 'app-start']);

    for (const bad of ['', 'nope', '{}', '{"entries":3}', '{"entries":[1,"x",{"at":"1"}]}']) {
      const other = createDiagnosticsLog({ now: () => clock.now });
      other.restore(bad);
      expect(other.entries()).toEqual([]);
    }
  });

  test('a restored entry keeps only plain values and loses what is too old', () => {
    const { clock, log } = clocked();
    const raw = JSON.stringify({
      entries: [
        { at: clock.now - 8 * DAY, event: 'too-old' },
        { at: clock.now - 1000, event: 'ok', detail: { a: 1, b: { nested: true }, c: [1] } },
      ],
    });
    log.restore(raw);
    expect(log.entries()).toEqual([{ at: clock.now - 1000, event: 'ok', detail: { a: 1 } }]);
  });
});

test.describe('text', () => {
  test('a line has the moment, the account, the event and its details', () => {
    const at = new Date(2026, 11, 2, 14, 5, 9, 7).getTime();
    const line = formatEntry({
      at,
      event: 'send-result',
      account: 'Claude 1',
      detail: { ok: false, reason: 'no-composer', ms: 30, note: 'two words', gone: null },
    });
    expect(line).toBe(
      `${formatMoment(at)} [Claude 1] send-result ok=false reason=no-composer ms=30 note="two words" gone=none`
    );
    expect(formatMoment(at)).toMatch(/^2026-12-02 14:05:09\.007 [+-]\d\d:\d\d$/);
  });

  test('an entry about the app has no account, a long value is cut', () => {
    const line = formatEntry({ at: 0, event: 'x', detail: { v: 'a'.repeat(500) } });
    expect(line).toContain('[app] x');
    expect(line.length).toBeLessThan(300);
  });

  test('a moment given as a value is written for a person, nothing when unknown', () => {
    const at = new Date(2026, 11, 2, 15, 0, 0).getTime();
    expect(momentDetail(at)).toBe(formatMoment(at));
    expect(momentDetail(undefined)).toBeNull();
    expect(momentDetail(Number.NaN)).toBeNull();
  });

  test('the export starts with what it is, then the entries; an empty one says so', () => {
    const { log } = clocked();
    expect(log.format()).toContain('(no entry)');
    log.record('app-start', undefined, { version: '1.0.0' });
    const text = log.format({ app: 'Cénacle 1.0.0' });
    const lines = text.split('\n');
    expect(lines[0]).toBe('Cénacle diagnostics journal');
    expect(text).toContain('It never holds message text');
    expect(text).toContain('app: Cénacle 1.0.0');
    expect(text).toContain('[app] app-start version=1.0.0');
    expect(text.endsWith('\n')).toBe(true);
  });
});

test.describe('trace of the automatic messages', () => {
  const job = {
    kind: 'scheduled' as const,
    text: 'SECRET TEXT',
    url: 'https://x.test/c/1',
    replaceable: false,
  };
  const ok: SendResult = {
    ok: true,
    conversationUrl: 'https://x.test/c/1',
    replyStartedMs: 1,
    replyFinished: true,
  };

  function run(options: { open?: () => boolean; hasJob?: () => boolean; answers: SendResult[] }) {
    const events: AutoMessageTrace[] = [];
    const auto = createAutoMessage({
      job: () => (options.hasJob?.() === false ? null : job),
      isWindowOpen: options.open ?? (() => false),
      send: async () => options.answers.shift() ?? { ok: false, reason: 'not-sent' },
      onSent: () => {},
      onGaveUp: () => {},
      retryDelays: [1, 1],
      sleep: async () => {},
      trace: (e) => events.push(e),
    });
    return { auto, events };
  }

  test('an attempt, its result and the end are told in order', async () => {
    const { auto, events } = run({ answers: [{ ok: false, reason: 'no-composer' }, ok] });
    await auto.windowEnded('a');
    expect(events.map((e) => e.type)).toEqual(['attempt', 'result', 'attempt', 'result', 'sent']);
    expect(events[1]).toMatchObject({ ok: false, reason: 'no-composer' });
    expect(events[3]).toMatchObject({ ok: true });
  });

  test('giving up is told with the reason of the last attempt', async () => {
    const { auto, events } = run({ answers: [] });
    await auto.windowEnded('a');
    expect(events.filter((e) => e.type === 'attempt')).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ type: 'gave-up', kind: 'scheduled', reason: 'not-sent' });
  });

  test('a window judged open, a missing job and a second call are told, not silent', async () => {
    const open = run({ open: () => true, answers: [ok] });
    await open.auto.windowEnded('a');
    expect(open.events).toEqual([
      { type: 'ignored', id: 'a', reason: 'window-open', atLaunch: false },
    ]);

    const none = run({ hasJob: () => false, answers: [ok] });
    await none.auto.windowEnded('a', { atLaunch: true });
    expect(none.events).toEqual([{ type: 'ignored', id: 'a', reason: 'no-job', atLaunch: true }]);

    const twice = run({ answers: [{ ok: false, reason: 'not-typed' }, ok] });
    const first = twice.auto.windowEnded('a');
    await twice.auto.windowEnded('a');
    await first;
    expect(twice.events.find((e) => e.type === 'ignored')).toEqual({
      type: 'ignored',
      id: 'a',
      reason: 'already-running',
      atLaunch: false,
    });
  });

  test('a window that opens between two attempts stops the retries and says why', async () => {
    let open = false;
    const { auto, events } = run({
      open: () => open,
      answers: [{ ok: false, reason: 'not-sent' }],
    });
    const events2 = events;
    // The user opens a window while the first attempt fails.
    const original = events2.push.bind(events2);
    events2.push = (...e) => {
      if (e[0]?.type === 'result') open = true;
      return original(...e);
    };
    await auto.windowEnded('a');
    expect(events.at(-1)).toMatchObject({ type: 'stopped', reason: 'window-open' });
  });

  test('no event carries the message or a conversation address', async () => {
    const { auto, events } = run({ answers: [ok] });
    await auto.windowEnded('a');
    const all = JSON.stringify(events);
    expect(all).not.toContain('SECRET TEXT');
    expect(all).not.toContain('x.test');
  });

  test('a trace that throws changes nothing', async () => {
    const sent: string[] = [];
    const auto = createAutoMessage({
      job: () => job,
      isWindowOpen: () => false,
      send: async () => ok,
      onSent: (id) => sent.push(id),
      onGaveUp: () => {},
      trace: () => {
        throw new Error('journal broken');
      },
    });
    await auto.windowEnded('a');
    expect(sent).toEqual(['a']);
  });
});

test.describe('start of a banner that was not understood', () => {
  const notice = 'Arrêté en raison d’une limite d’utilisation. '.repeat(8);

  test('a banner found by its marker keeps more, the others stay short', () => {
    expect(bannerStart(notice, 'marked')).toBe(notice.slice(0, 160));
    expect(bannerStart(notice, 'scan')).toBe(notice.slice(0, 80));
    expect(bannerStart(notice, 'unknown')).toBe(notice.slice(0, 80));
  });

  test('a short banner is kept whole', () => {
    expect(bannerStart('En pause.', 'marked')).toBe('En pause.');
  });
});
