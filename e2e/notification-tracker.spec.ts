import { createNotificationTracker } from '../src/main/notification-tracker';
import { expect, test } from './fixtures';

test.describe('notification tracker (no app launched)', () => {
  function closable() {
    const closes: number[] = [];
    let n = 0;
    return {
      close: () => closes.push(++n),
      closes,
    };
  }

  test('closes a notification about a conversation once that conversation is seen', () => {
    const tracker = createNotificationTracker();
    const notif = closable();
    tracker.track('a', '/chat/1', notif);
    tracker.seen('a', '/chat/2'); // another conversation of the same account: stays open
    expect(notif.closes).toEqual([]);
    tracker.seen('a', '/chat/1');
    expect(notif.closes).toEqual([1]);
  });

  test('a notification with no conversation of its own closes as soon as the account is seen', () => {
    const tracker = createNotificationTracker();
    const notif = closable();
    tracker.track('a', undefined, notif);
    tracker.seen('a', '/chat/1');
    expect(notif.closes).toEqual([1]);
  });

  test('seeing another account changes nothing', () => {
    const tracker = createNotificationTracker();
    const notif = closable();
    tracker.track('a', '/chat/1', notif);
    tracker.seen('b', '/chat/1');
    expect(notif.closes).toEqual([]);
  });

  test('closes every matching notification of the account, keeps the others', () => {
    const tracker = createNotificationTracker();
    const [first, second, third] = [closable(), closable(), closable()];
    tracker.track('a', '/chat/1', first);
    tracker.track('a', undefined, second);
    tracker.track('a', '/chat/2', third);
    tracker.seen('a', '/chat/1');
    expect(first.closes).toEqual([1]);
    expect(second.closes).toEqual([1]);
    expect(third.closes).toEqual([]);
    tracker.seen('a', '/chat/2');
    expect(third.closes).toEqual([1]);
  });

  test('seeing an account with nothing pending does nothing', () => {
    const tracker = createNotificationTracker();
    expect(() => tracker.seen('a', '/chat/1')).not.toThrow();
  });

  test('a notification that closes by itself (clicked, dismissed) is forgotten, not closed again', () => {
    const tracker = createNotificationTracker();
    const notif = closable();
    const forget = tracker.track('a', '/chat/1', notif);
    forget();
    tracker.seen('a', '/chat/1');
    expect(notif.closes).toEqual([]);
  });

  test('calling seen twice for the same conversation closes each notification only once', () => {
    const tracker = createNotificationTracker();
    const notif = closable();
    tracker.track('a', '/chat/1', notif);
    tracker.seen('a', '/chat/1');
    tracker.seen('a', '/chat/1');
    expect(notif.closes).toEqual([1]);
  });

  test('forgetting a deleted account closes everything still pending for it', () => {
    const tracker = createNotificationTracker();
    const [first, second, other] = [closable(), closable(), closable()];
    tracker.track('a', '/chat/1', first);
    tracker.track('a', undefined, second);
    tracker.track('b', '/chat/1', other);
    tracker.forget('a');
    expect(first.closes).toEqual([1]);
    expect(second.closes).toEqual([1]);
    expect(other.closes).toEqual([]); // another account: untouched
    tracker.seen('a', '/chat/1'); // nothing left to close, and it must not throw
    expect(first.closes).toEqual([1]);
  });

  test('forgetting an account with nothing pending does nothing', () => {
    const tracker = createNotificationTracker();
    expect(() => tracker.forget('a')).not.toThrow();
  });
});
