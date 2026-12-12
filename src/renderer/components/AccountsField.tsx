import { useRef } from 'preact/hooks';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { AccountBadge } from './AccountBadge';
import { ColorSwatches } from './ColorSwatches';
import { LABEL_CLASS } from './SegmentedControl';

/** The name and the color of every account, one row each, changed as soon as they are. */
export function AccountsField({ state }: { state: PublicState }) {
  const t = useT();
  if (state.accounts.length === 0) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> cannot be laid out like the other fields
    <div role="group" aria-labelledby="settings-accounts-label">
      <div id="settings-accounts-label" class={LABEL_CLASS}>
        {t('settings.accounts')}
      </div>
      <ul class="accounts-settings m-0 flex list-none flex-col gap-2.5 p-0">
        {state.accounts.map((acc) => {
          const provider = state.providers.find((p) => p.id === acc.provider);
          return (
            <li key={acc.id} class="flex items-center gap-2.5">
              <AccountBadge
                label={provider?.label ?? acc.provider}
                icon={provider?.icon}
                color={acc.color}
              />
              <NameField id={acc.id} name={acc.name} />
              <ColorSwatches
                colors={state.palette}
                columns={state.palette.length}
                value={acc.color}
                label={t('settings.accountColor', { name: acc.name })}
                optionLabel={(n) => t('account.colorOption', { n })}
                onPick={(color) => void api.setAccountColor(acc.id, color)}
              />
            </li>
          );
        })}
      </ul>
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
