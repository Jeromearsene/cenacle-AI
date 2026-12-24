import { formatTime } from '../../../shared/quota';
import { relaunchStatus } from '../../../shared/relaunch-status';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { AccountBadge } from '../AccountBadge';
import { SwitchTrack } from './parts';

/**
 * The automatic relaunch of one account: the switch, and what will happen to this account. The
 * same one in the card of the account and on the automation page. A button with the `switch`
 * role, not a checkbox: the dialog keeps Tab inside by looking at its buttons.
 */
export function RelaunchSwitch({
  state,
  account,
  title,
  badge,
}: {
  state: PublicState;
  account: Account;
  /** The first line: the account's name where several are listed. */
  title: string;
  /** The account's badge (service icon and color) before the title. */
  badge?: boolean;
}) {
  const t = useT();
  const { on, endsAt, scheduled, woken } = relaunchStatus(state, account.id);
  const provider = state.providers.find((p) => p.id === account.provider);
  const status = [
    !on
      ? t('settings.relaunchOff')
      : endsAt === null
        ? t('settings.relaunchWaiting')
        : t('settings.relaunchAt', { time: formatTime(endsAt, state.locale) }),
    scheduled ? t('settings.relaunchScheduled') : null,
    on && endsAt !== null
      ? t(woken ? 'settings.relaunchWoken' : 'settings.relaunchOnResume')
      : null,
  ]
    .filter(Boolean)
    .join(' ');
  const statusId = `relaunch-status-${account.id}`;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${account.name} · ${t('settings.autoGreetingLabel')}`}
      aria-describedby={statusId}
      data-testid={`auto-greeting-${account.id}`}
      class="flex w-full cursor-pointer items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 py-2 text-left text-[13px] text-ink hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
      onClick={() => void api.setAutoGreeting(account.id, !on)}
    >
      {badge && (
        <AccountBadge
          label={provider?.label ?? account.provider}
          icon={provider?.icon}
          color={account.color}
        />
      )}
      <span class="min-w-0 flex-1">
        <span class="block truncate font-medium">{title}</span>
        <span id={statusId} class="block text-[11px] text-muted">
          {status}
        </span>
      </span>
      <SwitchTrack on={on} />
    </button>
  );
}

/** The accounts whose service can be written to from a hidden page, and those services' names. */
export function relaunchable(state: PublicState) {
  const providers = state.providers.filter((p) => p.autoSend);
  const ids = new Set(providers.map((p) => p.id));
  return {
    accounts: state.accounts.filter((a) => ids.has(a.provider)),
    services: providers.map((p) => p.label).join(', '),
  };
}
