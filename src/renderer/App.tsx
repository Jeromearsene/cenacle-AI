import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { translator } from '../shared/i18n';
import { displayOrder } from '../shared/provider-view';
import {
  accountShortcutLabel,
  formatAccelerator,
  formatAcceleratorRest,
  SETTINGS_SHORTCUT,
} from '../shared/shortcuts';
import { type AutoActions, AutoActionsContext } from './components/AutoButton';
import { AutoMenu } from './components/AutoMenu';
import { CellHeaders } from './components/CellHeaders';
import { GridOverlay } from './components/GridOverlay';
import { SaveLayoutDialog } from './components/SaveLayoutDialog';
import { ScheduleDialog } from './components/ScheduleDialog';
import { SearchPanel } from './components/SearchPanel';
import { Settings } from './components/Settings';
import { Sidebar } from './components/Sidebar';
import { SidebarRail } from './components/SidebarRail';
import type { SettingsPageId } from './components/settings/parts';
import { I18nProvider } from './i18n';
import { useAppearance } from './use-appearance';
import { useAccountDrag, useDividerDrag, useDragCursor, useSidebarDrag } from './use-grid-drag';
import {
  api,
  useMultiState,
  useOpenSearchRequest,
  useOpenSettingsRequest,
  useRenameRequest,
  useShortcutHint,
} from './use-multi';

const isMac = api.platform === 'darwin';

/** How long a cancelled scheduling can be taken back (ms). */
const UNDO_MS = 8000;

export function App() {
  const state = useMultiState();
  const showHints = useShortcutHint();
  const { drag, start: startAccountDrag } = useAccountDrag(state);
  const { resizing, start: startDividerDrag } = useDividerDrag();
  const { resizingSidebar, start: startSidebarDrag } = useSidebarDrag();
  useDragCursor(
    drag
      ? 'grabbing'
      : resizing
        ? resizing.axis === 'row'
          ? 'col-resize'
          : 'row-resize'
        : resizingSidebar
          ? 'col-resize'
          : null
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  // Only the full sidebar has a name field: a request made without it is dropped.
  const fullSidebar = useRef(true);
  fullSidebar.current = state?.sidebarMode === 'full';
  useRenameRequest(
    useCallback((id: string) => {
      if (fullSidebar.current) setRenamingId(id);
    }, [])
  );
  // The settings dialog belongs to the app, not to a sidebar: it stays open when the sidebar
  // changes mode, and ⌘, / Ctrl+, / the menu open it even when the sidebar is hidden.
  const openSettingsRequest = useOpenSettingsRequest();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    setSettingsAccount(undefined);
  }, []);
  // Kept while the app runs: the dialog opens again where it was left.
  const [settingsPage, setSettingsPage] = useState<SettingsPageId>('general');
  // The account the dialog opens on (its Notifications page), when a strip sent it there.
  const [settingsAccount, setSettingsAccount] = useState<string | undefined>(undefined);
  const setupPush = useCallback((id: string) => {
    setSettingsAccount(id);
    setSettingsPage('notifications');
    setSettingsOpen(true);
  }, []);
  const showDiagnostics = useCallback(() => {
    setSettingsPage('diagnostics');
    setSettingsOpen(true);
  }, []);
  const manageLayouts = useCallback(() => {
    setSettingsPage('layouts');
    setSettingsOpen(true);
  }, []);
  // The dialog that saves the grid on screen, opened from the sidebar.
  const [savingLayout, setSavingLayout] = useState(false);
  const saveLayout = useCallback(() => setSavingLayout(true), []);
  const closeSaveLayout = useCallback(() => {
    setSavingLayout(false);
    // back to the button the dialog was opened from
    document.querySelector<HTMLElement>('.layout-switcher')?.focus();
  }, []);
  const toggleSettings = useCallback(() => setSettingsOpen((open) => !open), []);
  useEffect(() => {
    if (openSettingsRequest != null) setSettingsOpen(true);
  }, [openSettingsRequest]);
  // Same reasoning as Settings: belongs to the app, not to a sidebar, and opens from the
  // shortcut/menu even when there's no button for it on screen.
  const openSearchRequest = useOpenSearchRequest();
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  useEffect(() => {
    if (openSearchRequest != null) setSearchOpen(true);
  }, [openSearchRequest]);

  // The account a message is being scheduled for, if any (see ScheduleDialog).
  const [scheduleFor, setScheduleFor] = useState<string | null>(null);
  const closeSchedule = useCallback(() => setScheduleFor(null), []);
  // The menu of the automatic messages (see AutoMenu), and the scheduled one cancelled last, which
  // stays easy to take back for a few seconds.
  const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [cancelledId, setCancelledId] = useState<string | null>(null);
  useEffect(() => {
    if (cancelledId === null) return;
    const timer = setTimeout(() => setCancelledId(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [cancelledId]);
  const autoActions = useMemo<AutoActions>(
    () => ({
      openMenu: (id, anchor) => setMenu({ id, anchor }),
      openAnchor: menu?.anchor ?? null,
      cancelledId,
      restore: (id) => {
        setCancelledId(null);
        void api.restoreScheduledMessage(id);
      },
    }),
    [cancelledId, menu]
  );

  useEffect(() => {
    if (state) document.title = state.appName;
  }, [state?.appName]);
  useAppearance(state);

  if (!state) return null;
  const providerLabel = (id: string) => state.providers.find((p) => p.id === id)?.label ?? id;
  // Shortcut of each account, only while ⌘ / Ctrl is held.
  const inGrid = new Set(state.rects.map((r) => r.id));
  const ordered = displayOrder(state.accounts, state.providers, state.accountView);
  const shortcutOf = (id: string): string | null =>
    // an account outside the grid cannot be switched to, so it has no shortcut either
    showHints && (state.layout !== 'grid' || inGrid.has(id))
      ? accountShortcutLabel(
          ordered.findIndex((a) => a.id === id),
          isMac
        )
      : null;

  // The layout and settings shortcuts, only while ⌘ / Ctrl is held: whole in the sidebar, and without that
  // key on the icon rail, where it is already held.
  const layoutHint = showHints ? formatAccelerator(state.layoutShortcut, isMac) : null;
  const layoutHintRest = showHints ? formatAcceleratorRest(state.layoutShortcut, isMac) : null;
  const settingsHint = showHints ? formatAccelerator(SETTINGS_SHORTCUT, isMac) : null;
  const settingsHintRest = showHints ? formatAcceleratorRest(SETTINGS_SHORTCUT, isMac) : null;

  return (
    <I18nProvider value={translator(state.locale)}>
      <AutoActionsContext.Provider value={autoActions}>
        {state.sidebarMode === 'full' && (
          <Sidebar
            state={state}
            isMac={isMac}
            renamingId={renamingId}
            setRenamingId={setRenamingId}
            providerLabel={providerLabel}
            shortcutOf={shortcutOf}
            layoutHint={layoutHint}
            settingsHint={settingsHint}
            onDragStart={(id, e) => startAccountDrag(id, e, true)}
            onPinDragStart={(id, e) => startAccountDrag(id, e, false)}
            drag={drag}
            settingsOpen={settingsOpen}
            onToggleSettings={toggleSettings}
            onSaveLayout={saveLayout}
            onManageLayouts={manageLayouts}
            onResizeStart={startSidebarDrag}
            resizing={resizingSidebar}
          />
        )}
        {state.sidebarMode === 'icons' && (
          <SidebarRail
            state={state}
            providerLabel={providerLabel}
            shortcutOf={shortcutOf}
            layoutHint={layoutHintRest}
            settingsHint={settingsHintRest}
            onDragStart={(id, e) => startAccountDrag(id, e, true)}
            onPinDragStart={(id, e) => startAccountDrag(id, e, false)}
            drag={drag}
            settingsOpen={settingsOpen}
            onToggleSettings={toggleSettings}
            onSaveLayout={saveLayout}
            onManageLayouts={manageLayouts}
          />
        )}
        <CellHeaders
          state={state}
          isMac={isMac}
          providerLabel={providerLabel}
          shortcutOf={shortcutOf}
          onDragStart={startAccountDrag}
          onSetupPush={setupPush}
          onShowDiagnostics={showDiagnostics}
        />
        <GridOverlay
          state={state}
          drag={drag}
          resizing={resizing}
          onDividerDown={startDividerDrag}
        />
        <Settings
          state={state}
          open={settingsOpen}
          onClose={closeSettings}
          page={settingsPage}
          onPage={setSettingsPage}
          openAt={settingsAccount}
        />
        {savingLayout && <SaveLayoutDialog state={state} onClose={closeSaveLayout} />}
        <SearchPanel state={state} isMac={isMac} open={searchOpen} onClose={closeSearch} />
        {menu && (
          <AutoMenu
            state={state}
            accountId={menu.id}
            anchor={menu.anchor}
            onClose={closeMenu}
            onEdit={() => {
              // The dialog gives the focus back to what had it: the button, not the closed menu.
              menu.anchor.focus();
              setScheduleFor(menu.id);
              closeMenu();
            }}
            onCancel={() => {
              void api.cancelScheduledMessage(menu.id).then((done) => {
                if (done) setCancelledId(menu.id);
              });
              closeMenu();
            }}
          />
        )}
        {scheduleFor && (
          <ScheduleDialog state={state} accountId={scheduleFor} onClose={closeSchedule} />
        )}
      </AutoActionsContext.Provider>
    </I18nProvider>
  );
}
