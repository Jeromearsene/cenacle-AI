import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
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
import { AccountBadge } from '../AccountBadge';
import { SlidersIcon } from '../icons';
import { onRadioKeyDown } from '../radio-keys';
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
export function NotificationsPage({ state, initial }: { state: PublicState; initial?: string }) {
  const t = useT();
  const [picked, setPicked] = useState(initial ?? ALL);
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

  const scopes = [ALL, ...state.accounts.map((a) => a.id)];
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
      <div
        role="radiogroup"
        aria-label={t('settings.notifScope')}
        onKeyDown={(e) => onRadioKeyDown(e, scopes, scope, setPicked)}
        class="flex flex-wrap gap-1.5"
      >
        {scopes.map((id) => {
          const acc = state.accounts.find((a) => a.id === id);
          const provider = state.providers.find((p) => p.id === acc?.provider);
          return (
            // biome-ignore lint/a11y/useSemanticElements: a plain button keeps the pill styling, as in SegmentedControl
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={scope === id}
              tabIndex={scope === id ? 0 : -1}
              data-testid={`notif-scope-${id}`}
              class={`flex h-[30px] max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-line bg-transparent pr-3 ${acc ? 'pl-1.5' : 'pl-3'} text-ink hover:bg-hover aria-checked:border-ink aria-checked:font-semibold focus-visible:outline-2 focus-visible:outline-accent`}
              onClick={() => setPicked(id)}
            >
              {acc && (
                <AccountBadge
                  label={provider?.label ?? acc.provider}
                  icon={provider?.icon}
                  color={acc.color}
                />
              )}
              <span class="truncate">{acc ? acc.name : t('settings.notifAllAccounts')}</span>
              {acc?.notifications && (
                <span
                  role="img"
                  aria-label={t('settings.notifCustom')}
                  title={t('settings.notifCustom')}
                  class="grid flex-none place-items-center text-accent-ink"
                >
                  <SlidersIcon />
                </span>
              )}
            </button>
          );
        })}
      </div>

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
