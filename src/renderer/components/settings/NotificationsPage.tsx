import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MessageKey } from '../../../shared/i18n';
import {
  kindsOf,
  NOTIFICATION_KINDS,
  type NotificationKey,
  type NotificationKind,
  notificationAllowed,
} from '../../../shared/notifications';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { SlidersIcon } from '../icons';
import { AccountPicker } from './AccountPicker';
import { BUTTON_CLASS, LINK_CLASS, SwitchTrack } from './parts';

export const KIND_TITLES: Record<NotificationKind, MessageKey> = {
  quota: 'notif.quota',
  scheduled: 'notif.scheduled',
  resume: 'notif.resume',
  greeting: 'notif.greeting',
  failure: 'notif.failure',
  site: 'notif.site',
};
const KIND_TEXTS: Record<NotificationKind, MessageKey> = {
  quota: 'notif.quotaText',
  scheduled: 'notif.scheduledText',
  resume: 'notif.resumeText',
  greeting: 'notif.greetingText',
  failure: 'notif.failureText',
  site: 'notif.siteText',
};
const GROUPS: { title: MessageKey; kinds: NotificationKind[] }[] = [
  { title: 'notif.groupQuota', kinds: ['quota'] },
  { title: 'notif.groupSends', kinds: ['scheduled', 'resume', 'greeting', 'failure'] },
  { title: 'notif.groupServices', kinds: ['site'] },
];

const ALL = 'all';

/** The kinds that exist for an account, from what its service can do. */
export function accountKinds(state: PublicState, account: Account): NotificationKind[] {
  return kindsOf(state.providers.find((p) => p.id === account.provider) ?? {});
}

/**
 * Which notifications are shown: one list, read for every account or for the one picked above it.
 * An account follows the common choice wherever it has none of its own.
 */
export function NotificationsPage({
  state,
  initial,
  onShown,
}: {
  state: PublicState;
  initial?: string;
  /** An account was brought up: the settings give way to it. */
  onShown?: () => void;
}) {
  const t = useT();
  const [picked, setPicked] = useState(initial ?? ALL);
  // The account a link sent the dialog to can come after the page is up.
  useEffect(() => {
    if (initial) setPicked(initial);
  }, [initial]);
  const [testing, setTesting] = useState(false);
  // An account removed meanwhile gives back the common list.
  const account = state.accounts.find((a) => a.id === picked);
  const scope = account?.id ?? ALL;
  const common = state.notifications;
  const own = account?.notifications;
  const kinds = account ? accountKinds(state, account) : [...NOTIFICATION_KINDS];
  const on = common.enabled && !own?.muted;

  const set = (key: NotificationKey, shown: boolean) =>
    void api.setNotification(account?.id ?? null, key, shown);

  const master = account
    ? t('settings.notifOfAccount', { name: account.name })
    : t('settings.notifOfApp');
  const masterText = !common.enabled
    ? t(account ? 'settings.notifOffForAll' : 'settings.notifNone')
    : account
      ? t(own?.muted ? 'settings.notifAccountOff' : 'settings.notifAccountFollows')
      : t('settings.notifAll');

  /** What the common list says of the accounts that do otherwise. */
  const exceptions = (kind: NotificationKind) => {
    const names = state.accounts
      .filter((a) => {
        const value = a.notifications?.kinds?.[kind];
        return value !== undefined && value !== common.kinds[kind];
      })
      .map((a) => a.name)
      .join(', ');
    if (!names) return null;
    return t(common.kinds[kind] ? 'settings.notifOffFor' : 'settings.notifOnFor', { names });
  };

  const test = async () => {
    setTesting(true);
    // It answers once the dialog that tells the result is closed.
    await api.testNotifications().catch(() => undefined);
    setTesting(false);
  };

  const narrowed = account && kinds.length < NOTIFICATION_KINDS.length;
  const capable = state.providers
    .filter((p) => p.autoSend || p.usageBanner)
    .map((p) => p.label)
    .join(', ');

  return (
    <>
      <h3 class="sr-only">{t('settings.notifications')}</h3>
      <AccountPicker
        state={state}
        picked={scope}
        onPick={setPicked}
        all={{ id: ALL, label: t('settings.notifAllAccounts') }}
        suffix={(a) =>
          a.notifications && (
            <span
              role="img"
              aria-label={t('settings.notifCustom')}
              title={t('settings.notifCustom')}
              class="grid flex-none place-items-center text-accent-ink"
            >
              <SlidersIcon />
            </span>
          )
        }
      />

      <div class="rounded-[10px] border border-line">
        <Row
          id="all"
          title={master}
          text={masterText}
          on={on}
          disabled={Boolean(account) && !common.enabled}
          onToggle={() => set(ALL, !on)}
        />
      </div>

      {GROUPS.map((group) => {
        const shown = group.kinds.filter((kind) => kinds.includes(kind));
        if (shown.length === 0) return null;
        return (
          <section key={group.title} class={on ? '' : 'opacity-50'}>
            <h4 class="m-0 mb-1.5 text-[12px] font-semibold text-ink">{t(group.title)}</h4>
            <div class="rounded-[10px] border border-line">
              {shown.map((kind) => {
                const departs = own?.kinds?.[kind] !== undefined;
                const value = own?.kinds?.[kind] ?? common.kinds[kind];
                return (
                  <Row
                    key={kind}
                    id={kind}
                    title={t(KIND_TITLES[kind])}
                    text={t(KIND_TEXTS[kind])}
                    on={account ? notificationAllowed(common, own, kind) : on && value}
                    disabled={!on}
                    onToggle={() => set(kind, !value)}
                  >
                    {departs && (
                      <>
                        <span class="text-[11px] font-semibold text-accent-ink">
                          {t('settings.notifOwn')}
                        </span>
                        <button
                          type="button"
                          class={LINK_CLASS}
                          aria-label={t('settings.notifResetOf', { name: t(KIND_TITLES[kind]) })}
                          onClick={() => set(kind, common.kinds[kind])}
                        >
                          {t('settings.notifReset')}
                        </button>
                      </>
                    )}
                    {!account && exceptions(kind) && (
                      <span class="max-w-40 truncate text-[11px] text-muted">
                        {exceptions(kind)}
                      </span>
                    )}
                  </Row>
                );
              })}
              {group.kinds.includes('site') && (
                <PushStatus state={state} account={account} onShown={onShown} />
              )}
            </div>
          </section>
        );
      })}

      {narrowed && (
        <p class="m-0 text-muted">{t('settings.notifOnlyFor', { services: capable })}</p>
      )}

      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 min-w-48 flex-1 text-[11px] text-muted">{t('settings.notifKeeps')}</p>
        <button
          type="button"
          disabled={testing}
          data-testid="notifications-test"
          title={t('settings.notificationsHint')}
          class={BUTTON_CLASS}
          onClick={() => void test()}
        >
          {t('settings.notificationsTest')}
        </button>
      </div>
    </>
  );
}

/** One switch of the list, with what it says and what there is to know about it. */
function Row({
  id,
  title,
  text,
  on,
  disabled,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  text: string;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
  /** What sits before the switch. */
  children?: ComponentChildren;
}) {
  const textId = `notif-${id}-text`;
  return (
    <div class="flex items-center gap-3 border-t border-line px-3.5 py-1.5 first:border-t-0">
      <span class="min-w-0 flex-1">
        <span class="block font-medium text-ink">{title}</span>
        <span id={textId} class="block text-[11px] text-muted">
          {text}
        </span>
      </span>
      {children}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        aria-describedby={textId}
        disabled={disabled}
        data-testid={`notif-${id}`}
        class="flex cursor-pointer rounded-full border-0 bg-transparent p-1 disabled:cursor-default focus-visible:outline-2 focus-visible:outline-accent"
        onClick={onToggle}
      >
        <SwitchTrack on={on} />
      </button>
    </div>
  );
}

/** The accounts whose service sends its own notifications through a push the app subscribes to. */
const pushAccounts = (state: PublicState): Account[] =>
  state.accounts.filter((a) => state.providers.find((p) => p.id === a.provider)?.webPush);

/** The moment, with the day when it is not today. */
function when(ms: number, locale: string): string {
  const day = new Date(ms).toDateString() === new Date().toDateString();
  return new Date(ms).toLocaleString(
    locale,
    day ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' }
  );
}

/**
 * Whether the service's own notifications reach the app: for the account picked, or for the ones
 * that can (a summary naming those still to set up).
 */
function PushStatus({
  state,
  account,
  onShown,
}: {
  state: PublicState;
  account?: Account;
  onShown?: () => void;
}) {
  const t = useT();
  const capable = pushAccounts(state);
  if (account ? !capable.includes(account) : capable.length === 0) return null;
  const todo = capable.filter((a) => !state.push[a.id]);

  let text: string;
  let action = false;
  if (account) {
    const known = state.push[account.id];
    action = !known;
    text = !known
      ? t(account.provider === 'claude' ? 'settings.pushOff' : 'settings.pushOffOther')
      : known.lastAt === null
        ? t('settings.pushOnNone')
        : t('settings.pushOn', { when: when(known.lastAt, state.locale) });
  } else {
    text =
      todo.length === 0
        ? t('settings.pushSummaryAll', { total: capable.length })
        : t('settings.pushSummary', {
            done: capable.length - todo.length,
            total: capable.length,
            names: todo.map((a) => a.name).join(', '),
          });
  }
  return (
    <div
      data-testid="push-status"
      data-state={account ? (state.push[account.id] ? 'on' : 'off') : todo.length ? 'todo' : 'done'}
      class="flex items-center gap-3 border-t border-line px-3.5 py-1.5"
    >
      <span class="min-w-0 flex-1">
        <span class="block font-medium text-ink">{t('settings.pushTitle')}</span>
        <span class="block text-[11px] text-muted">{text}</span>
      </span>
      {action && account && (
        <button
          type="button"
          data-testid="push-open"
          class={BUTTON_CLASS}
          onClick={() => {
            void api.revealAccount(account.id);
            onShown?.();
          }}
        >
          {t('settings.pushOpen')}
        </button>
      )}
    </div>
  );
}
