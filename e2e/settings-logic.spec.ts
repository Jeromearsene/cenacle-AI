import { relaunchStatus } from '../src/shared/relaunch-status';
import { fixedAccelerators, isAccelerator, splitShortcut } from '../src/shared/shortcuts';
import { expect, test } from './fixtures';

test.describe('what the settings say of the relaunch of an account', () => {
  const state = (over: Record<string, unknown> = {}) =>
    ({
      accounts: [{ id: 'a', provider: 'claude', name: 'Claude 1', color: '#000000' }],
      quotas: {},
      sessions: {},
      scheduled: {},
      resumes: {},
      wake: { supported: true, enabled: false, allowed: false, at: null },
      ...over,
    }) as unknown as Parameters<typeof relaunchStatus>[0];
  const account = { id: 'a', provider: 'claude', name: 'Claude 1', color: '#000000' };

  test('is off, with no end known, for an account that was never used', () => {
    expect(relaunchStatus(state(), 'a')).toEqual({
      on: false,
      endsAt: null,
      scheduled: false,
      resume: false,
      next: null,
      woken: false,
    });
  });

  test('follows the switch of the account and its scheduled message', () => {
    const status = relaunchStatus(
      state({
        accounts: [{ ...account, autoGreeting: true }],
        scheduled: { a: { text: 'Continue' } },
      }),
      'a'
    );
    expect(status.on).toBe(true);
    expect(status.scheduled).toBe(true);
  });

  test('sends the scheduled message first, then the greeting, and nothing otherwise', () => {
    const next = (over: Record<string, unknown>) => relaunchStatus(state(over), 'a').next;
    const greeting = [{ ...account, autoGreeting: true }];
    expect(next({})).toBe(null);
    expect(next({ accounts: greeting })).toBe('greeting');
    expect(next({ scheduled: { a: { text: 'Continue' } } })).toBe('scheduled');
    expect(next({ accounts: greeting, scheduled: { a: { text: 'Continue' } } })).toBe('scheduled');
  });

  test('puts an armed resume between the scheduled message and the greeting', () => {
    const next = (over: Record<string, unknown>) => relaunchStatus(state(over), 'a').next;
    const greeting = [{ ...account, autoGreeting: true }];
    expect(next({ resumes: { a: 'armed' } })).toBe('resume');
    expect(next({ accounts: greeting, resumes: { a: 'armed' } })).toBe('resume');
    expect(next({ resumes: { a: 'armed' }, scheduled: { a: { text: 'Continue' } } })).toBe(
      'scheduled'
    );
    // Only offered: nothing is planned yet
    expect(next({ accounts: greeting, resumes: { a: 'proposed' } })).toBe('greeting');
  });

  test('takes the end the page gives over the one that is deduced', () => {
    const sessions = { a: { startedAt: 0, resetsAt: 2000 } };
    expect(relaunchStatus(state({ sessions }), 'a').endsAt).toBe(2000);
    expect(relaunchStatus(state({ sessions, quotas: { a: { resetsAt: 3000 } } }), 'a').endsAt).toBe(
      3000
    );
  });

  test('says the Mac is woken only when it can be, is asked to and is allowed to', () => {
    const woken = (wake: Record<string, boolean>) => relaunchStatus(state({ wake }), 'a').woken;
    expect(woken({ supported: true, enabled: true, allowed: true })).toBe(true);
    expect(woken({ supported: true, enabled: true, allowed: false })).toBe(false);
    expect(woken({ supported: true, enabled: false, allowed: true })).toBe(false);
    expect(woken({ supported: false, enabled: true, allowed: true })).toBe(false);
  });
});

test.describe('the shortcuts as the settings tell them', () => {
  test('separates the keys that are held from the one that is pressed', () => {
    expect(splitShortcut('Ctrl+Tab', true)).toEqual({ held: '⌃', key: 'Tab' });
    expect(splitShortcut('CmdOrCtrl+Alt+J', false)).toEqual({ held: 'Ctrl+Alt', key: 'J' });
    expect(splitShortcut('F5', false)).toEqual({ held: '', key: 'F5' });
  });

  test('the fixed ones are all valid accelerators', () => {
    for (const isMac of [true, false]) {
      const all = Object.values(fixedAccelerators(isMac)).flat();
      expect(all.filter((a) => !isAccelerator(a))).toEqual([]);
    }
  });
});
