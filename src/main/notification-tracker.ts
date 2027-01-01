// Which system notifications are still open for each account, so they can be closed again once
// the user has come back to what they were about: no need to leave a stale banner in the
// notification center for a reply already read in the app.
// No dependency on Electron: the logic can be tested without launching the app.

/** The part of Electron's `Notification` this tracker needs. */
export interface Closable {
  close(): void;
}

interface Entry {
  /** The conversation it is about (a path such as `/chat/<uuid>`). With none, it is about the
   *  account itself (a quota, a scheduled message…) and closes as soon as the account is seen. */
  chat: string | undefined;
  notification: Closable;
}

export interface NotificationTracker {
  /**
   * A system notification was shown for this account, about `chat` when there is one. Returns a
   * function to call back when the notification closes by itself (clicked, dismissed by the
   * system or the user), so it is not kept past its own life.
   */
  track(id: string, chat: string | undefined, notification: Closable): () => void;
  /**
   * The account `id` is now on screen, showing `chat` (its current conversation), or no
   * conversation in particular (`undefined`, e.g. between two pages). Closes every notification of
   * that account that this makes moot: one with no conversation of its own, or one about this very
   * conversation.
   */
  seen(id: string, chat: string | undefined): void;
  /** The account itself is gone (deleted): its notifications now point nowhere, so close them and
   *  stop tracking it. */
  forget(id: string): void;
}

export function createNotificationTracker(): NotificationTracker {
  const pending = new Map<string, Set<Entry>>();

  const drop = (id: string, entry: Entry, set: Set<Entry>) => {
    set.delete(entry);
    if (set.size === 0) pending.delete(id);
  };

  return {
    track(id, chat, notification) {
      const entry: Entry = { chat, notification };
      const set = pending.get(id) ?? new Set();
      set.add(entry);
      pending.set(id, set);
      return () => drop(id, entry, set);
    },
    seen(id, chat) {
      const set = pending.get(id);
      if (!set) return;
      for (const entry of [...set]) {
        if (entry.chat !== undefined && entry.chat !== chat) continue;
        entry.notification.close();
        drop(id, entry, set);
      }
    },
    forget(id) {
      const set = pending.get(id);
      if (!set) return;
      for (const entry of [...set]) entry.notification.close();
      pending.delete(id);
    },
  };
}
