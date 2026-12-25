// Which system notifications are shown: a choice for every account, that each account may depart
// from. The unread dot and the app badge do not depend on it. Shared file: it must not import
// anything from Node or Electron.

/**
 * `quota`: a limit that was reached is back. `scheduled`, `resume`, `greeting`: the message of that
 * kind went out. `failure`: one of them did not. `reply`: an answer ended in an account nobody is
 * looking at. `site`: what the service's page raises itself.
 */
export const NOTIFICATION_KINDS = [
  'quota',
  'scheduled',
  'resume',
  'greeting',
  'failure',
  'reply',
  'site',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** What a choice is about: one kind, or `all`, the switch above them. */
export type NotificationKey = NotificationKind | 'all';

export const isNotificationKey = (v: unknown): v is NotificationKey =>
  v === 'all' || (NOTIFICATION_KINDS as readonly unknown[]).includes(v);

/** The choice every account follows. */
export interface NotificationSettings {
  /** Off: no notification at all, whatever an account says. */
  enabled: boolean;
  kinds: Record<NotificationKind, boolean>;
}

/** Where an account departs from the common choice. */
export interface AccountNotifications {
  /** No notification at all for this account. */
  muted?: true;
  kinds?: Partial<Record<NotificationKind, boolean>>;
}

export const defaultNotifications = (): NotificationSettings => ({
  enabled: true,
  kinds: {
    quota: true,
    scheduled: true,
    resume: true,
    greeting: true,
    failure: true,
    reply: true,
    site: true,
  },
});

/** What a service can do, which decides the kinds that exist for its accounts. */
export interface NotifyingService {
  usageBanner?: boolean;
  autoSend?: unknown;
  /** The page tells when a reply starts and ends (see preload/service.ts). */
  sentMessageInPage?: boolean;
}

export function kindsOf({
  usageBanner,
  autoSend,
  sentMessageInPage,
}: NotifyingService): NotificationKind[] {
  return NOTIFICATION_KINDS.filter((kind) =>
    kind === 'site'
      ? true
      : kind === 'quota'
        ? Boolean(usageBanner)
        : kind === 'reply'
          ? Boolean(sentMessageInPage)
          : Boolean(autoSend)
  );
}

/** Whether a notification of this kind is shown for an account. */
export function notificationAllowed(
  common: NotificationSettings,
  own: AccountNotifications | undefined,
  kind: NotificationKind
): boolean {
  if (!common.enabled || own?.muted) return false;
  return own?.kinds?.[kind] ?? common.kinds[kind];
}

/** The common choice with one switch changed. */
export function chooseForAll(
  common: NotificationSettings,
  key: NotificationKey,
  value: boolean
): NotificationSettings {
  return key === 'all'
    ? { ...common, enabled: value }
    : { ...common, kinds: { ...common.kinds, [key]: value } };
}

/**
 * The choices of an account with one switch changed. Setting a kind as it is for every account
 * gives it back to the common choice; nothing left to say gives `undefined`.
 */
export function chooseForAccount(
  common: NotificationSettings,
  own: AccountNotifications | undefined,
  key: NotificationKey,
  value: boolean
): AccountNotifications | undefined {
  let muted = own?.muted === true;
  const kinds = { ...own?.kinds };
  if (key === 'all') muted = !value;
  else if (value === common.kinds[key]) delete kinds[key];
  else kinds[key] = value;
  const next: AccountNotifications = {
    ...(muted ? { muted: true as const } : {}),
    ...(Object.keys(kinds).length > 0 ? { kinds } : {}),
  };
  return Object.keys(next).length > 0 ? next : undefined;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** The saved common choice; whatever is missing or unreadable is on. */
export function parseNotifications(raw: unknown): NotificationSettings {
  const settings = defaultNotifications();
  if (!isRecord(raw)) return settings;
  settings.enabled = raw.enabled !== false;
  const kinds = isRecord(raw.kinds) ? raw.kinds : {};
  for (const kind of NOTIFICATION_KINDS) settings.kinds[kind] = kinds[kind] !== false;
  return settings;
}

/** The saved choices of one account, or `undefined` when it has none of its own. */
export function parseAccountNotifications(raw: unknown): AccountNotifications | undefined {
  if (!isRecord(raw)) return undefined;
  const saved = isRecord(raw.kinds) ? raw.kinds : {};
  const kinds: AccountNotifications['kinds'] = {};
  for (const kind of NOTIFICATION_KINDS) {
    const value = saved[kind];
    if (typeof value === 'boolean') kinds[kind] = value;
  }
  const own: AccountNotifications = {
    ...(raw.muted === true ? { muted: true as const } : {}),
    ...(Object.keys(kinds).length > 0 ? { kinds } : {}),
  };
  return Object.keys(own).length > 0 ? own : undefined;
}
