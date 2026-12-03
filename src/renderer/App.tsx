import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { translator } from '../shared/i18n';
import {
  accountShortcutLabel,
  formatAccelerator,
  formatAcceleratorRest,
} from '../shared/shortcuts';
import { CellHeaders } from './components/CellHeaders';
import { GridOverlay } from './components/GridOverlay';
import { ScheduleDialog } from './components/ScheduleDialog';
import { SearchPanel } from './components/SearchPanel';
import { Settings } from './components/Settings';
import { Sidebar } from './components/Sidebar';
import { SidebarRail } from './components/SidebarRail';
import { I18nProvider } from './i18n';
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
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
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

  useEffect(() => {
    if (state) document.title = state.appName;
  }, [state?.appName]);
  useEffect(() => {
    if (state) document.documentElement.lang = state.locale;
  }, [state?.locale]);
  useEffect(() => {
    // 'system' removes the attribute: styles.css then follows prefers-color-scheme, as before
    // this setting existed. An explicit light/dark choice always wins (see styles.css).
    if (!state) return;
    if (state.theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = state.theme;
  }, [state?.theme]);

  if (!state) return null;
  const providerLabel = (id: string) => state.providers.find((p) => p.id === id)?.label ?? id;
  // Shortcut of each account, only while ⌘ / Ctrl is held.
  const inGrid = new Set(state.rects.map((r) => r.id));
  const shortcutOf = (id: string): string | null =>
    // an account outside the grid cannot be switched to, so it has no shortcut either
    showHints && (state.layout !== 'grid' || inGrid.has(id))
      ? accountShortcutLabel(
          state.accounts.findIndex((a) => a.id === id),
          isMac
        )
      : null;

  // The layout shortcut, only while ⌘ / Ctrl is held: whole in the sidebar, and without that
  // key on the icon rail, where it is already held.
  const layoutHint = showHints ? formatAccelerator(state.layoutShortcut, isMac) : null;
  const layoutHintRest = showHints ? formatAcceleratorRest(state.layoutShortcut, isMac) : null;

  return (
    <I18nProvider value={translator(state.locale)}>
      {state.sidebarMode === 'full' && (
        <Sidebar
          state={state}
          isMac={isMac}
          renamingId={renamingId}
          setRenamingId={setRenamingId}
          providerLabel={providerLabel}
          shortcutOf={shortcutOf}
          layoutHint={layoutHint}
          onDragStart={(id, e) => startAccountDrag(id, e, true)}
          drag={drag}
          settingsOpen={settingsOpen}
          onToggleSettings={toggleSettings}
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
          onDragStart={(id, e) => startAccountDrag(id, e, true)}
          drag={drag}
          settingsOpen={settingsOpen}
          onToggleSettings={toggleSettings}
        />
      )}
      <CellHeaders
        state={state}
        isMac={isMac}
        providerLabel={providerLabel}
        shortcutOf={shortcutOf}
        onDragStart={startAccountDrag}
        onSchedule={setScheduleFor}
      />
      <GridOverlay state={state} drag={drag} resizing={resizing} onDividerDown={startDividerDrag} />
      <Settings state={state} open={settingsOpen} onClose={closeSettings} />
      <SearchPanel state={state} isMac={isMac} open={searchOpen} onClose={closeSearch} />
      {scheduleFor && (
        <ScheduleDialog state={state} accountId={scheduleFor} onClose={closeSchedule} />
      )}
    </I18nProvider>
  );
}
