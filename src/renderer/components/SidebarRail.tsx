import { stepSlot } from '../../shared/account-order';
import type { PinnedConversation } from '../../shared/pinned';
import { visibleAccounts } from '../../shared/provider-view';
import type { Account, PublicState } from '../../shared/types';
import { useT } from '../i18n';
import type { DragState } from '../use-grid-drag';
import { api } from '../use-multi';
import { useNow } from '../use-now';
import { AccountBadge } from './AccountBadge';
import { AddAccount } from './AddAccount';
import { CloseIcon, GridLayoutIcon, SidebarIcon, SingleLayoutIcon, WarningIcon } from './icons';
import { LayoutSwitcher } from './LayoutSwitcher';
import { ProviderLogo } from './ProviderLogo';
import { quotaTooltip, sessionTooltip, toneClasses } from './Quota';
import { SettingsButton } from './Settings';

interface Props {
  state: PublicState;
  providerLabel: (id: string) => string;
  shortcutOf: (id: string) => string | null;
  /** What to press with ⌘ / Ctrl to switch the layout, while it is held; else null. */
  layoutHint: string | null;
  /** The same for the shortcut that opens the settings. */
  settingsHint: string | null;
  /** A press on an account: it may turn into a drag onto the grid, or to another place. */
  onDragStart: (id: string, event: PointerEvent) => void;
  /** A press on a pinned conversation: it may turn into a drag onto the grid, never a reorder. */
  onPinDragStart: (id: string, event: PointerEvent) => void;
  /** The account or pin being dragged, if any: the rail shows where it would land. */
  drag: DragState | null;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onSaveLayout: () => void;
  onManageLayouts: () => void;
}

/**
 * The sidebar reduced to a rail of icons: the accounts, "add", the pinned conversations, then the
 * layout and the settings. It keeps what the full sidebar does with an account (select, reorder, drag onto the grid), and
 * the names come back on hover.
 */
export function SidebarRail({
  state,
  providerLabel,
  shortcutOf,
  layoutHint,
  settingsHint,
  onDragStart,
  onPinDragStart,
  drag,
  settingsOpen,
  onToggleSettings,
  onSaveLayout,
  onManageLayouts,
}: Props) {
  const t = useT();
  const gridIds = new Set(state.rects.map((r) => r.id));
  const unreadIds = new Set(state.unread);
  const now = useNow(
    30_000,
    Object.keys(state.quotas).length > 0 || Object.keys(state.sessions).length > 0
  );
  const { sort } = state.accountView;
  const listed = visibleAccounts(state.accounts, state.providers, state.accountView);
  const nextLayout = state.layout === 'grid' ? 'single' : 'grid';
  return (
    <aside
      class="absolute inset-y-0 left-0 flex flex-col bg-panel"
      style={{ width: `${state.sidebarW}px` }}
    >
      {/* Same height and color as the cell headers: with them it reads as one top bar, and on
          macOS the window buttons sit in it. It also moves the window. */}
      <div
        aria-hidden="true"
        class="h-8 w-full flex-none border-b border-line bg-bg [-webkit-app-region:drag]"
      />
      {/* The divider starts under the strip, so the top bar runs across without a line in it. */}
      <div class="flex min-h-0 flex-1 flex-col items-center border-r border-line pb-3">
        <button
          type="button"
          title={t('sidebar.toHidden')}
          aria-label={t('sidebar.toHidden')}
          class="sidebar-mode mt-2 mb-2 grid size-[30px] flex-none cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-muted hover:bg-active hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void api.cycleSidebarMode()}
        >
          <SidebarIcon />
        </button>
        <nav
          id="accounts"
          aria-label={t('sidebar.accounts')}
          class="flex min-h-0 flex-col items-center gap-1.5 overflow-y-auto px-2"
        >
          {listed.map((acc) => (
            <RailItem
              key={acc.id}
              account={acc}
              providerLabel={providerLabel(acc.provider)}
              providerIcon={state.providers.find((p) => p.id === acc.provider)?.icon}
              shortcut={shortcutOf(acc.id)}
              active={acc.id === state.activeId}
              unread={unreadIds.has(acc.id)}
              outsideGrid={state.layout === 'grid' && !gridIds.has(acc.id)}
              inGrid={state.layout === 'grid' && gridIds.has(acc.id)}
              onDragStart={(e) => onDragStart(acc.id, e)}
              dragging={drag?.id === acc.id}
              dropEdge={
                drag?.slot?.targetId === acc.id ? (drag.slot.after ? 'after' : 'before') : null
              }
              onMove={(step) => {
                const slot = stepSlot(state.accounts, listed, sort, acc.id, step);
                return slot ? api.moveAccount(acc.id, slot.targetId, slot.after) : undefined;
              }}
              state={state}
              now={now}
            />
          ))}
        </nav>
        <AddAccount providers={state.providers} compact />
        {state.pinned.length > 0 && (
          // A short line sets them apart from the accounts, whose icons they look like.
          <>
            <div aria-hidden="true" class="my-2 h-px w-8 flex-none bg-line" />
            <section
              aria-label={t('sidebar.pinned')}
              class="rail-pins flex min-h-0 flex-col items-center gap-1.5 overflow-y-auto px-2"
            >
              {state.pinned.map((pin) => {
                const account = state.accounts.find((a) => a.id === pin.accountId);
                return (
                  <RailPin
                    key={pin.id}
                    pin={pin}
                    accountColor={account?.color}
                    accountName={account?.name}
                    providerLabel={providerLabel(pin.provider)}
                    providerIcon={state.providers.find((p) => p.id === pin.provider)?.icon}
                    onDragStart={(e) => onPinDragStart(pin.id, e)}
                    dragging={drag?.id === pin.id}
                  />
                );
              })}
            </section>
          </>
        )}
        <div class="flex-1" />
        <LayoutSwitcher
          state={state}
          variant="icon"
          onSave={onSaveLayout}
          onManage={onManageLayouts}
        />
        <button
          type="button"
          title={t(nextLayout === 'grid' ? 'layout.grid' : 'layout.single')}
          aria-label={t(nextLayout === 'grid' ? 'layout.grid' : 'layout.single')}
          class="layout-toggle relative mb-1 grid size-10 flex-none cursor-pointer place-items-center rounded-[10px] border-0 bg-transparent p-0 text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void api.setLayout(nextLayout)}
        >
          {nextLayout === 'grid' ? <GridLayoutIcon /> : <SingleLayoutIcon />}
          {layoutHint && (
            // What comes after ⌘ / Ctrl: the whole shortcut does not fit on an icon.
            <kbd class="shortcut absolute top-0 right-0 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 font-sans text-[10px] font-semibold text-bg">
              {layoutHint}
            </kbd>
          )}
        </button>
        <SettingsButton
          variant="icon"
          open={settingsOpen}
          onToggle={onToggleSettings}
          hint={settingsHint}
        />
      </div>
    </aside>
  );
}

interface ItemProps {
  account: Account;
  providerLabel: string;
  providerIcon?: string;
  /** Shortcut to show (⌘ / Ctrl held), or null. */
  shortcut: string | null;
  active: boolean;
  unread: boolean;
  /** Grid mode, and this account is not in the grid. */
  outsideGrid: boolean;
  /** Grid mode, and this account is in the grid: a bar in its color says so. */
  inGrid: boolean;
  onDragStart: (event: PointerEvent) => void;
  dragging: boolean;
  /** The drag would drop it just before or just after this icon: a line shows it. */
  dropEdge: 'before' | 'after' | null;
  /** Alt+↑ / Alt+↓: moves the account one place up or down (resolves once it has moved). */
  onMove: (step: -1 | 1) => Promise<unknown> | undefined;
  state: PublicState;
  now: number;
}

function RailItem({
  account,
  providerLabel,
  providerIcon,
  shortcut,
  active,
  unread,
  outsideGrid,
  inGrid,
  onDragStart,
  dragging,
  dropEdge,
  onMove,
  state,
  now,
}: ItemProps) {
  const t = useT();
  const quota = state.quotas[account.id];
  const session = quota ? undefined : state.sessions[account.id];
  // What the hover says: the account and its service (or its usage limit), and the grid.
  const title = [
    quota
      ? quotaTooltip(t, state.locale, account.name, quota, now)
      : session
        ? sessionTooltip(t, state.locale, account.name, session, now)
        : `${account.name} · ${providerLabel}`,
    inGrid ? t('account.inGrid') : null,
    outsideGrid ? t('account.notInGrid') : null,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <button
      type="button"
      aria-label={account.name}
      aria-current={active}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      data-account-id={account.id}
      title={title}
      class={`account rail group relative grid size-11 flex-none cursor-pointer place-items-center rounded-[10px] border-0 bg-transparent p-0 hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${active ? 'active' : ''} ${outsideGrid ? 'outside opacity-60' : ''} ${dragging ? 'dragging opacity-40' : ''}`}
      style={{ '--account': account.color }}
      onPointerDown={(e) => onDragStart(e)}
      onClick={() => void api.selectAccount(account.id)}
      onKeyDown={(e) => {
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        // The icon is moved in the DOM, which drops its focus: give it back once it has moved.
        const item = e.currentTarget;
        const moved = onMove(e.key === 'ArrowUp' ? -1 : 1);
        void moved?.then(() => requestAnimationFrame(() => item.focus()));
      }}
    >
      {dropEdge && (
        <span
          aria-hidden="true"
          data-edge={dropEdge}
          class={`drop-line pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-accent ${dropEdge === 'before' ? '-top-[4px]' : '-bottom-[4px]'}`}
        />
      )}
      {inGrid && (
        <span
          aria-hidden="true"
          class="grid-bar absolute inset-y-2.5 left-0 w-[3px] rounded-full"
          style={{ backgroundColor: `color-mix(in srgb, ${account.color} 85%, var(--color-ink))` }}
        />
      )}
      {/* The service's icon, with the account's color as a badge on its corner. */}
      <span class="relative flex-none">
        <ProviderLogo label={providerLabel} icon={providerIcon} class="size-[26px] text-[12px]" />
        <span class="absolute -right-[3px] -bottom-[3px] grid size-[11px] place-items-center rounded-full bg-panel">
          <span
            class={`dot size-[7px] rounded-full ${outsideGrid ? 'hollow' : ''}`}
            style={
              outsideGrid
                ? { boxShadow: `inset 0 0 0 1.5px ${account.color}` }
                : { backgroundColor: account.color }
            }
          />
        </span>
        {quota && (
          <span
            aria-hidden="true"
            class={`absolute -top-[3px] -left-[3px] size-[9px] rounded-full border-2 border-panel ${toneClasses(quota, now).bar}`}
          />
        )}
      </span>
      {shortcut ? (
        // Only the digit: the whole "⌘1" does not fit on an icon.
        <kbd class="shortcut absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 font-sans text-[10px] font-semibold text-bg">
          {shortcut.replace(/^\D+/, '')}
        </kbd>
      ) : (
        unread && (
          <span
            role="img"
            aria-label={t('account.unread')}
            title={t('account.unread')}
            class="unread-dot absolute top-1.5 right-1.5 size-[7px] rounded-full bg-accent"
          />
        )
      )}
    </button>
  );
}

interface PinProps {
  pin: PinnedConversation;
  accountColor?: string;
  accountName?: string;
  providerLabel: string;
  providerIcon?: string;
  onDragStart: (event: PointerEvent) => void;
  dragging: boolean;
}

/** A pinned conversation on the rail: what PinnedItem does in the full sidebar, as an icon. Its
 * title comes on hover, with the button that unpins it. */
function RailPin({
  pin,
  accountColor,
  accountName,
  providerLabel,
  providerIcon,
  onDragStart,
  dragging,
}: PinProps) {
  const t = useT();
  const title = [pin.title, accountName, pin.broken ? t('pinned.brokenBody') : null]
    .filter(Boolean)
    .join('\n');
  return (
    <div
      data-pin-id={pin.id}
      title={title}
      class={`pin group relative grid size-11 flex-none place-items-center rounded-[10px] ${pin.broken ? 'broken bg-danger/10' : 'cursor-grab hover:bg-hover'} ${dragging ? 'dragging opacity-40' : ''}`}
      onPointerDown={(e) => {
        if (!pin.broken && !(e.target as Element).closest('button')) onDragStart(e);
      }}
    >
      <span class="sr-only">{pin.title}</span>
      {pin.broken ? (
        <span class="text-danger">
          <WarningIcon size={18} />
        </span>
      ) : (
        <AccountBadge
          label={providerLabel}
          icon={providerIcon}
          color={accountColor ?? 'var(--color-muted)'}
        />
      )}
      {/* Transparent rather than hidden at rest, so the keyboard can still reach it. */}
      <button
        type="button"
        title={t(pin.broken ? 'pinned.remove' : 'pin.unpin')}
        aria-label={t(pin.broken ? 'pinned.remove' : 'pin.unpin')}
        class="unpin absolute top-0 right-0 grid size-4 cursor-pointer place-items-center rounded-full border border-line bg-panel p-0 text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent [&>svg]:size-2.5"
        onClick={() => void api.removePinned(pin.id)}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
