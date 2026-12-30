import { Fragment } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { stepSlot } from '../../shared/account-order';
import { providersInUse, visibleAccounts } from '../../shared/provider-view';
import { clampSidebarW, SIDEBAR_MAX_W, SIDEBAR_MIN_W } from '../../shared/sidebar';
import type { Account, PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { type DragState, useDragCursor, useGroupDrag } from '../use-grid-drag';
import { api } from '../use-multi';
import { useNow } from '../use-now';
import { AccountItem } from './AccountItem';
import { AddAccount } from './AddAccount';
import { CenacleMark, EqualizeIcon, SidebarIcon } from './icons';
import { LayoutSwitcher } from './LayoutSwitcher';
import { LayoutToggle } from './LayoutToggle';
import { PinnedItem } from './PinnedItem';
import { ProviderFilter } from './ProviderFilter';
import { ProviderGroupHead } from './ProviderGroupHead';
import { ResourceUsagePanel } from './ResourceUsagePanel';
import { SettingsButton } from './Settings';
import { SidebarSection } from './SidebarSection';

interface Props {
  state: PublicState;
  isMac: boolean;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  providerLabel: (id: string) => string;
  shortcutOf: (id: string) => string | null;
  /** The shortcut that switches the layout, while ⌘ / Ctrl is held; else null. */
  layoutHint: string | null;
  /** The same for the shortcut that opens the settings. */
  settingsHint: string | null;
  /** A press on an account: it may turn into a drag onto the grid. */
  onDragStart: (id: string, event: PointerEvent) => void;
  /** A press on a pinned conversation (see shared/pinned.ts): it may turn into a drag onto the
   * grid, same as an account's, but never a reorder — the pinned list has none of its own yet. */
  onPinDragStart: (id: string, event: PointerEvent) => void;
  /** The account or pin being dragged, if any: the list shows where it would land. */
  drag: DragState | null;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onSaveLayout: () => void;
  onManageLayouts: () => void;
  /** A press on the resize handle: it may turn into a drag of the sidebar's own width. */
  onResizeStart: (width: number, event: PointerEvent) => void;
  /** The resize handle is the one being dragged right now. */
  resizing: boolean;
}

/** Width moved by one press of an arrow key on the resize handle. */
const SIDEBAR_KEY_STEP = 16;
/** A press that comes sooner than this after the previous one builds on it (see `lastKey`). */
const KEY_CHAIN_MS = 300;

export function Sidebar({
  state,
  isMac,
  renamingId,
  setRenamingId,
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
  onResizeStart,
  resizing,
}: Props) {
  const t = useT();
  // Collapsed state of the "Spaces" and "Pinned" sections: kept only for the session, not saved
  // (see SidebarSection's own comment).
  const [spacesCollapsed, setSpacesCollapsed] = useState(false);
  const [pinnedCollapsed, setPinnedCollapsed] = useState(false);
  // The width asked by the last key press. The window answers a little later, and a held key
  // repeats faster: a press must start from where the previous one went, not from the width
  // still drawn, or the presses made in between are lost.
  const lastKey = useRef<{ width: number; at: number } | null>(null);
  const gridIds = new Set(state.rects.map((r) => r.id));
  // Services whose accounts can relaunch their usage window by themselves.
  const canRelaunch = new Set(state.providers.filter((p) => p.autoSend).map((p) => p.id));
  const unreadIds = new Set(state.unread);
  const now = useNow(
    30_000,
    Object.keys(state.quotas).length > 0 || Object.keys(state.sessions).length > 0
  );
  const { filter, sort } = state.accountView;
  const inUse = providersInUse(state.accounts, state.providers);
  // The filter and the grouping only matter once there are several services to tell apart.
  const several = inUse.length > 1;
  const listed = visibleAccounts(state.accounts, state.providers, state.accountView);
  const grouped = several && sort === 'provider';
  const groups = [...new Set(listed.map((a) => a.provider))];
  const { groupDrag, start: startGroupDrag } = useGroupDrag(state);
  useDragCursor(groupDrag ? 'grabbing' : null);
  /** Where the line of a dragged group or account shows on this row, if it does. */
  const dropEdgeOf = (acc: Account, next: Account | undefined): 'before' | 'after' | null => {
    if (drag?.slot?.targetId === acc.id) return drag.slot.after ? 'after' : 'before';
    // A group dropped after another one: the line is under its last account.
    const { id, after } = groupDrag?.target ?? {};
    return after && id === acc.provider && next?.provider !== acc.provider ? 'after' : null;
  };
  return (
    <aside
      class="absolute inset-y-0 left-0 flex flex-col border-r border-line bg-panel px-2.5 pb-3"
      style={{ width: `${state.sidebarW}px` }}
    >
      {/* The top of the sidebar: the app name and mark, which also drag the window. On macOS the
          window buttons sit at its left, except in full screen where they are hidden. */}
      <header
        class={`-mx-2.5 mb-1 flex items-center gap-2 px-4 [-webkit-app-region:drag] ${isMac ? 'h-10' : 'h-12'}`}
      >
        {isMac && !state.fullscreen && <span class="w-[58px] flex-none" aria-hidden="true" />}
        <CenacleMark />
        <h1 class="brand m-0 min-w-0 flex-1 truncate font-serif text-[20px] leading-none font-medium tracking-[-0.01em]">
          {state.appName}
        </h1>
        <button
          type="button"
          title={t('sidebar.toIcons')}
          aria-label={t('sidebar.toIcons')}
          class="sidebar-mode grid size-[26px] flex-none cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-muted [-webkit-app-region:no-drag] hover:bg-active hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void api.cycleSidebarMode()}
        >
          <SidebarIcon />
        </button>
      </header>
      {several && (
        <ProviderFilter
          providers={inUse}
          total={state.accounts.length}
          filter={filter}
          onFilter={(next) => void api.setAccountView({ filter: next, sort })}
          sort={sort}
          onSort={(next) => void api.setAccountView({ filter, sort: next })}
        />
      )}
      <SidebarSection
        label={t('sidebar.spaces')}
        count={listed.length}
        collapsed={spacesCollapsed}
        onToggle={() => setSpacesCollapsed((v) => !v)}
      >
        <nav
          id="accounts"
          aria-label={t('sidebar.accounts')}
          class="flex flex-col gap-0.5 overflow-y-auto"
        >
          {listed.map((acc, i) => (
            <Fragment key={acc.id}>
              {grouped && acc.provider !== listed[i - 1]?.provider && (
                <ProviderGroupHead
                  id={acc.provider}
                  label={providerLabel(acc.provider)}
                  icon={state.providers.find((p) => p.id === acc.provider)?.icon}
                  count={listed.filter((a) => a.provider === acc.provider).length}
                  movable={groups.length > 1}
                  dragging={groupDrag?.id === acc.provider}
                  dropBefore={
                    groupDrag?.target?.id === acc.provider && groupDrag.target.after === false
                  }
                  onDragStart={(e) => startGroupDrag(acc.provider, e)}
                  onMove={(step) => {
                    const target = groups[groups.indexOf(acc.provider) + step];
                    return target ? api.moveGroup(acc.provider, target, step === 1) : undefined;
                  }}
                />
              )}
              <AccountItem
                account={acc}
                providerLabel={providerLabel(acc.provider)}
                providerIcon={state.providers.find((p) => p.id === acc.provider)?.icon}
                shortcut={shortcutOf(acc.id)}
                active={acc.id === state.activeId}
                unread={unreadIds.has(acc.id)}
                scheduled={acc.id in state.scheduled}
                resume={state.resumes[acc.id]}
                relaunch={canRelaunch.has(acc.provider) ? acc.autoGreeting === true : undefined}
                outsideGrid={state.layout === 'grid' && !gridIds.has(acc.id)}
                gridCells={state.layout === 'grid' && gridIds.has(acc.id) ? state.rects : undefined}
                onDragStart={(e) => onDragStart(acc.id, e)}
                dragging={drag?.id === acc.id || groupDrag?.id === acc.provider}
                dropEdge={dropEdgeOf(acc, listed[i + 1])}
                onMove={(step) => {
                  const slot = stepSlot(state.accounts, listed, sort, acc.id, step);
                  return slot ? api.moveAccount(acc.id, slot.targetId, slot.after) : undefined;
                }}
                removable={state.accounts.length > 1}
                editing={renamingId === acc.id}
                quota={state.quotas[acc.id]}
                session={state.sessions[acc.id]}
                now={now}
                locale={state.locale}
                palette={state.palette}
                onStartRename={() => setRenamingId(acc.id)}
                onCancelEdit={() => setRenamingId(null)}
                onEdit={({ name, color }) => {
                  setRenamingId(null);
                  const clean = name.trim();
                  if (clean && clean !== acc.name) void api.renameAccount(acc.id, clean);
                  if (color !== acc.color) void api.setAccountColor(acc.id, color);
                }}
              />
            </Fragment>
          ))}
        </nav>
      </SidebarSection>
      <AddAccount providers={state.providers} />
      {state.pinned.length > 0 && (
        <SidebarSection
          label={t('sidebar.pinned')}
          count={state.pinned.length}
          collapsed={pinnedCollapsed}
          onToggle={() => setPinnedCollapsed((v) => !v)}
        >
          <div class="flex flex-col gap-0.5 overflow-y-auto">
            {state.pinned.map((pin) => (
              <PinnedItem
                key={pin.id}
                pin={pin}
                accountColor={state.accounts.find((a) => a.id === pin.accountId)?.color}
                accountName={state.accounts.find((a) => a.id === pin.accountId)?.name}
                providerLabel={providerLabel(pin.provider)}
                providerIcon={state.providers.find((p) => p.id === pin.provider)?.icon}
                onDragStart={(e) => onPinDragStart(pin.id, e)}
                dragging={drag?.id === pin.id}
              />
            ))}
          </div>
        </SidebarSection>
      )}
      <div class="flex-1" />
      {state.layout === 'grid' && state.rects.length > 1 && (
        <button
          type="button"
          class="equalize mb-2 flex h-[28px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void api.equalizeGrid()}
        >
          <EqualizeIcon />
          {t('grid.equalize')}
        </button>
      )}
      <LayoutToggle layout={state.layout} hint={layoutHint} />
      <LayoutSwitcher
        state={state}
        variant="bar"
        onSave={onSaveLayout}
        onManage={onManageLayouts}
      />
      <ResourceUsagePanel accounts={state.accounts} locale={state.locale} />
      <SettingsButton
        variant="bar"
        open={settingsOpen}
        onToggle={onToggleSettings}
        hint={settingsHint}
      />
      {/* biome-ignore lint/a11y/useSemanticElements: a focusable "window splitter" (WAI-ARIA); an <hr> cannot take the pointer or the arrow keys */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('sidebar.resize')}
        aria-valuenow={state.sidebarW}
        aria-valuemin={SIDEBAR_MIN_W}
        aria-valuemax={SIDEBAR_MAX_W}
        data-grabbed={resizing}
        tabIndex={0}
        title={t('sidebar.resizeHint')}
        class={`sidebar-handle absolute inset-y-0 right-0 w-[5px] cursor-col-resize [-webkit-app-region:no-drag] hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none ${resizing ? 'bg-accent/60' : ''}`}
        onPointerDown={(e) => {
          lastKey.current = null;
          onResizeStart(state.sidebarW, e);
        }}
        onKeyDown={(e) => {
          const step =
            e.key === 'ArrowRight'
              ? SIDEBAR_KEY_STEP
              : e.key === 'ArrowLeft'
                ? -SIDEBAR_KEY_STEP
                : 0;
          if (!step) return;
          e.preventDefault();
          const last = lastKey.current;
          const chained = last !== null && performance.now() - last.at < KEY_CHAIN_MS;
          const width = clampSidebarW((chained ? last.width : state.sidebarW) + step);
          lastKey.current = { width, at: performance.now() };
          void api.resizeSidebar(width);
        }}
        onDblClick={() => {
          lastKey.current = null;
          void api.resetSidebar();
        }}
      />
    </aside>
  );
}
