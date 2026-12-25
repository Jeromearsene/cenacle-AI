import type { ComponentChildren } from 'preact';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { AccountBadge } from '../AccountBadge';
import { onRadioKeyDown } from '../radio-keys';

/**
 * One pill per account, to say which one a page is about: a single Tab stop, the arrows move and
 * pick.
 */
export function AccountPicker({
  state,
  picked,
  onPick,
  all,
  suffix,
}: {
  state: PublicState;
  picked: string;
  onPick: (id: string) => void;
  /** A first pill that stands for no account in particular. */
  all?: { id: string; label: string };
  /** What follows the name of an account in its pill. */
  suffix?: (account: Account) => ComponentChildren;
}) {
  const t = useT();
  const accounts = state.accounts.map((a) => a.id);
  const ids = all ? [all.id, ...accounts] : accounts;
  return (
    <div
      role="radiogroup"
      aria-label={t('settings.accountPicker')}
      onKeyDown={(e) => onRadioKeyDown(e, ids, picked, onPick)}
      class="flex flex-wrap gap-1.5"
    >
      {ids.map((id) => {
        const account = state.accounts.find((a) => a.id === id);
        const provider = state.providers.find((p) => p.id === account?.provider);
        return (
          // biome-ignore lint/a11y/useSemanticElements: a plain button keeps the pill styling, as in SegmentedControl
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={picked === id}
            tabIndex={picked === id ? 0 : -1}
            class={`flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border border-line bg-transparent pr-3 ${account ? 'pl-1.5' : 'pl-3'} text-ink hover:bg-hover aria-checked:border-ink aria-checked:font-semibold focus-visible:outline-2 focus-visible:outline-accent`}
            onClick={() => onPick(id)}
          >
            {account && (
              <AccountBadge
                label={provider?.label ?? account.provider}
                icon={provider?.icon}
                color={account.color}
              />
            )}
            <span class="truncate">{account ? account.name : all?.label}</span>
            {account && suffix?.(account)}
          </button>
        );
      })}
    </div>
  );
}
