import { useRef, useState } from 'preact/hooks';
import type { ResumeMode } from '../../../shared/resume';
import type { Account, PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { AccountBadge } from '../AccountBadge';
import { ColorSwatches } from '../ColorSwatches';
import { onRadioKeyDown } from '../radio-keys';
import { accountKinds, KIND_TITLES } from './NotificationsPage';
import { LINK_CLASS, type Navigate } from './parts';
import { RelaunchSwitch, relaunchable } from './RelaunchSwitch';
import { RESUME_MODES } from './ResumeSection';

/** The accounts one at a time: picked at the top, then its name, its color and what is its own. */
export function AccountsPage({ state, navigate }: { state: PublicState; navigate: Navigate }) {
  const t = useT();
  const [picked, setPicked] = useState<string>();
  // Nothing picked yet, or an account removed meanwhile: the first one.
  const account = state.accounts.find((a) => a.id === picked) ?? state.accounts[0];
  return (
    <>
      <h3 class="sr-only">{t('settings.accounts')}</h3>
      {account ? (
        <>
          <AccountPicker state={state} picked={account.id} onPick={setPicked} />
          {/* a new element for each account: no field keeps what was typed for another one */}
          <AccountSettings key={account.id} state={state} account={account} navigate={navigate} />
        </>
      ) : (
        <p class="m-0 text-muted">{t('settings.accountsHint')}</p>
      )}
    </>
  );
}

/** One pill per account: a single Tab stop, the arrows move and pick. */
function AccountPicker({
  state,
  picked,
  onPick,
}: {
  state: PublicState;
  picked: string;
  onPick: (id: string) => void;
}) {
  const t = useT();
  const ids = state.accounts.map((a) => a.id);
  return (
    <div
      role="radiogroup"
      aria-label={t('settings.notifScope')}
      onKeyDown={(e) => onRadioKeyDown(e, ids, picked, onPick)}
      class="account-picker flex flex-wrap gap-1.5"
    >
      {state.accounts.map((account) => {
        const provider = state.providers.find((p) => p.id === account.provider);
        const checked = account.id === picked;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a plain button keeps the pill styling, as in SegmentedControl
          <button
            key={account.id}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            class="flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border border-line bg-transparent pr-3 pl-1.5 text-ink hover:bg-hover aria-checked:border-ink aria-checked:font-semibold focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => onPick(account.id)}
          >
            <AccountBadge
              label={provider?.label ?? account.provider}
              icon={provider?.icon}
              color={account.color}
            />
            <span class="truncate">{account.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Everything that belongs to one account. */
function AccountSettings({
  state,
  account,
  navigate,
}: {
  state: PublicState;
  account: Account;
  navigate: Navigate;
}) {
  const t = useT();
  const provider = state.providers.find((p) => p.id === account.provider);
  const { accounts: capable, services } = relaunchable(state);
  return (
    <div class="account-settings flex flex-col gap-4">
      <div class="rounded-[10px] border border-line px-3.5 py-3">
        <div class="flex items-center gap-2.5">
          <AccountBadge
            label={provider?.label ?? account.provider}
            icon={provider?.icon}
            color={account.color}
          />
          <NameField id={account.id} name={account.name} />
          <span class="flex-none text-[11px] text-muted">
            {provider?.label ?? account.provider}
          </span>
        </div>
        <div class="mt-3 pl-8">
          <ColorSwatches
            colors={state.palette}
            columns={state.palette.length}
            value={account.color}
            label={t('settings.accountColor', { name: account.name })}
            optionLabel={(n) => t('account.colorOption', { n })}
            onPick={(color) => void api.setAccountColor(account.id, color)}
          />
        </div>
      </div>

      <section>
        <h4 class="mt-0 mb-2 text-[12px] font-semibold text-ink">{t('settings.automation')}</h4>
        <div class="rounded-[10px] border border-line px-1">
          {capable.includes(account) ? (
            <>
              <ResumeRow state={state} account={account} />
              <div class="border-t border-line py-1">
                <RelaunchSwitch
                  state={state}
                  account={account}
                  title={t('settings.autoGreeting')}
                />
                <div class="px-2.5 pb-1">
                  <button
                    type="button"
                    class={LINK_CLASS}
                    onClick={() => navigate('automation', undefined, undefined, 'greeting')}
                  >
                    {t('settings.relaunchHow')}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p class="m-0 px-2.5 py-3 text-muted">{t('settings.relaunchOnly', { services })}</p>
          )}
        </div>
      </section>

      <NotificationSummary state={state} account={account} navigate={navigate} />
    </div>
  );
}

/** What this account does when the usage limit cuts an answer short. */
function ResumeRow({ state, account }: { state: PublicState; account: Account }) {
  const t = useT();
  const common = t(`resume.mode.${state.resume.mode}`).toLocaleLowerCase(state.locale);
  return (
    <label class="flex items-center gap-3 px-2.5 py-2.5">
      <span class="min-w-0 flex-1 font-medium text-ink">{t('settings.resumeLabel')}</span>
      <select
        class="h-7 flex-none cursor-pointer rounded-[7px] border border-line bg-bg px-2 text-[12px] text-ink focus-visible:outline-2 focus-visible:outline-accent"
        value={account.resumeMode ?? 'default'}
        onChange={(e) => {
          const mode = e.currentTarget.value;
          void api.setResumeMode(account.id, mode === 'default' ? null : (mode as ResumeMode));
        }}
      >
        <option value="default">{t('settings.resumeDefaultOption', { mode: common })}</option>
        {RESUME_MODES.map((mode) => (
          <option key={mode} value={mode}>
            {t(`resume.mode.${mode}`)}
          </option>
        ))}
      </select>
    </label>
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
    <section>
      <h4 class="mt-0 mb-2 text-[12px] font-semibold text-ink">{t('settings.notifications')}</h4>
      <div class="flex items-center gap-2.5 rounded-[10px] border border-line px-3.5 py-3">
        <span class="min-w-0 flex-1 text-muted" data-testid={`notif-summary-${account.id}`}>
          {summary}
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
    </section>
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
