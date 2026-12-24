import { useRef } from 'preact/hooks';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { AccountBadge } from '../AccountBadge';
import { ColorSwatches } from '../ColorSwatches';
import { accountKinds, KIND_TITLES } from './NotificationsPage';
import { LINK_CLASS, type Navigate } from './parts';
import { RelaunchSwitch, relaunchable } from './RelaunchSwitch';

/** One card per account: its name, its color, and what belongs to it alone. */
export function AccountsPage({ state, navigate }: { state: PublicState; navigate: Navigate }) {
  const t = useT();
  const { accounts: capable, services } = relaunchable(state);
  return (
    <section>
      <h3 class="m-0 text-[14px] font-semibold text-ink">{t('settings.accounts')}</h3>
      <p class="mt-0.5 mb-2.5 text-muted">{t('settings.accountsHint')}</p>
      <ul class="accounts-settings m-0 flex list-none flex-col gap-3 p-0">
        {state.accounts.map((acc) => {
          const provider = state.providers.find((p) => p.id === acc.provider);
          return (
            <li key={acc.id} class="rounded-[10px] border border-line px-3.5 py-3">
              <div class="flex items-center gap-2.5">
                <AccountBadge
                  label={provider?.label ?? acc.provider}
                  icon={provider?.icon}
                  color={acc.color}
                />
                <NameField id={acc.id} name={acc.name} />
                <span class="flex-none text-[11px] text-muted">
                  {provider?.label ?? acc.provider}
                </span>
              </div>
              <div class="mt-3 pl-8">
                <ColorSwatches
                  colors={state.palette}
                  columns={state.palette.length}
                  value={acc.color}
                  label={t('settings.accountColor', { name: acc.name })}
                  optionLabel={(n) => t('account.colorOption', { n })}
                  onPick={(color) => void api.setAccountColor(acc.id, color)}
                />
                <div class="mt-2.5 border-t border-line pt-1.5">
                  {capable.includes(acc) ? (
                    <>
                      <div class="-mx-2.5">
                        <RelaunchSwitch
                          state={state}
                          account={acc}
                          title={t('settings.autoGreeting')}
                        />
                      </div>
                      <button
                        type="button"
                        class={LINK_CLASS}
                        onClick={() => navigate('automation', undefined, undefined, 'greeting')}
                      >
                        {t('settings.relaunchHow')}
                      </button>
                    </>
                  ) : (
                    <p class="m-0 text-[11px] text-muted">
                      {t('settings.relaunchOnly', { services })}
                    </p>
                  )}
                </div>
                <NotificationSummary state={state} account={acc} navigate={navigate} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What this account's notifications do, and the way to where it is chosen. */
function NotificationSummary({
  state,
  account,
  navigate,
}: {
  state: PublicState;
  account: Account;
  navigate: Navigate;
}) {
  const t = useT();
  const own = account.notifications;
  const list = accountKinds(state, account)
    .filter((kind) => own?.kinds?.[kind] !== undefined)
    .map((kind) => t(KIND_TITLES[kind]))
    .join(', ');
  const summary = !own
    ? t('settings.notifLikeOthers')
    : own.muted
      ? t('settings.notifAccountOff')
      : t('settings.notifOwnList', { list });
  return (
    <div class="mt-2.5 flex items-center gap-2.5 border-t border-line pt-2">
      <span class="min-w-0 flex-1">
        <span class="block font-medium text-ink">{t('settings.notifications')}</span>
        <span class="block text-[11px] text-muted" data-testid={`notif-summary-${account.id}`}>
          {summary}
        </span>
      </span>
      <button
        type="button"
        class={LINK_CLASS}
        aria-label={t('settings.notifEditOf', { name: account.name })}
        onClick={() => navigate('notifications', undefined, account.id)}
      >
        {t(own ? 'settings.notifChange' : 'settings.notifCustomize')}
      </button>
    </div>
  );
}

/** The name of an account: Enter or leaving the field saves it, Escape gives it back. */
function NameField({ id, name }: { id: string; name: string }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const save = () => {
    const field = input.current;
    if (!field) return;
    const clean = field.value.trim();
    // An empty name is not a name: the field gets the account's back.
    if (!clean) field.value = name;
    else if (clean !== name) void api.renameAccount(id, clean);
  };
  return (
    <input
      // a new key when the name changes from elsewhere (the sidebar): the field shows it
      key={name}
      ref={input}
      type="text"
      maxLength={40}
      spellcheck={false}
      aria-label={t('account.nameLabel')}
      value={name}
      class="name-field h-[26px] min-w-0 flex-1 select-text rounded-md border border-line bg-bg px-2 text-ink [font:inherit] focus-visible:border-accent focus-visible:outline-none"
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          // keeps the dialog open: Escape here only gives the name back
          e.stopPropagation();
          e.currentTarget.value = name;
          e.currentTarget.blur();
        }
      }}
    />
  );
}
