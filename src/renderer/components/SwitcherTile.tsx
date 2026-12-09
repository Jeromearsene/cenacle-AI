import type { Account, PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { ProviderLogo } from './ProviderLogo';
import { QuotaPill } from './Quota';

/** The name of a service, for what is shown of an account. */
export const providerLabel = (state: PublicState, id: string) =>
  state.providers.find((p) => p.id === id)?.label ?? id;

interface TileProps {
  state: PublicState;
  account: Account;
  selected: boolean;
  /** What the account's shortcut is called ("⌘3"), when it has one. */
  shortcut: string | null;
  now: number;
  onMove(e: MouseEvent): void;
  onChoose(): void;
}

/** An account of the switcher's panel: what stands for its page, its name, and what is to know of it. */
export function SwitcherTile({
  state,
  account,
  selected,
  shortcut,
  now,
  onMove,
  onChoose,
}: TileProps) {
  const t = useT();
  const quota = state.quotas[account.id];
  const label = providerLabel(state, account.provider);
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-current={selected}
      class="tile block w-[148px] cursor-pointer rounded-xl border-2 bg-transparent p-2 text-left transition-colors"
      style={{
        borderColor: selected ? account.color : 'transparent',
        background: selected ? 'var(--color-hover)' : 'transparent',
      }}
      onMouseMove={onMove}
      onClick={onChoose}
    >
      <Skeleton color={account.color} />
      <div class="mt-2 flex items-center gap-1.5">
        <ProviderLogo
          label={label}
          icon={state.providers.find((p) => p.id === account.provider)?.icon}
          class="size-4 text-[9px]"
        />
        <span class="name min-w-0 flex-1 truncate text-[12px] font-medium">{account.name}</span>
        {shortcut && <span class="flex-none text-[11px] text-muted">{shortcut}</span>}
      </div>
      <div class="mt-1 flex min-h-[18px] flex-wrap gap-1">
        {account.id === state.activeId && <Pill>{t('switcher.current')}</Pill>}
        {quota && <QuotaPill info={quota} now={now} t={t} locale={state.locale} />}
        {state.unread.includes(account.id) && <Pill>{t('switcher.unread')}</Pill>}
      </div>
    </button>
  );
}

function Pill({ children }: { children: string }) {
  return (
    <span class="flex-none whitespace-nowrap rounded-full bg-active px-1.5 py-px text-[11px] font-medium text-muted">
      {children}
    </span>
  );
}

/** A stand-in for the page of the account: a header bar and a few lines, in the account's color. */
function Skeleton({ color }: { color: string }) {
  return (
    <div
      aria-hidden="true"
      class="flex h-[88px] flex-col gap-1.5 overflow-hidden rounded-lg border border-line bg-bg p-2"
    >
      <div class="h-1.5 w-1/2 rounded-full" style={{ background: color }} />
      <div class="h-1.5 w-full rounded-full bg-ink/10" />
      <div class="h-1.5 w-4/5 rounded-full bg-ink/10" />
      <div class="mt-auto h-3 w-full rounded-md bg-ink/10" />
    </div>
  );
}
