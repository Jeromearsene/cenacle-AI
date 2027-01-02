import type { ComponentType } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { MessageKey } from '../../shared/i18n';
import type { ShortcutTarget } from '../../shared/shortcuts';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { IconButton } from './IconButton';
import {
  BackIcon,
  BellIcon,
  EqualizeIcon,
  GearIcon,
  KeyboardIcon,
  PersonIcon,
  PulseIcon,
  RelaunchIcon,
  SidebarIcon,
  SlidersIcon,
} from './icons';
import { AccountsPage } from './settings/AccountsPage';
import { AutomationPage } from './settings/AutomationPage';
import { DiagnosticsPage } from './settings/DiagnosticsPage';
import { DisplayPage } from './settings/DisplayPage';
import { GeneralPage } from './settings/GeneralPage';
import { LayoutsPage } from './settings/LayoutsPage';
import { NotificationsPage } from './settings/NotificationsPage';
import type { AutomationTab, Navigate, SettingsPageId } from './settings/parts';
import { ShortcutsPage } from './settings/ShortcutsPage';

const PAGES: { id: SettingsPageId; label: MessageKey; icon: ComponentType }[] = [
  { id: 'general', label: 'settings.general', icon: SlidersIcon },
  { id: 'display', label: 'settings.display', icon: () => <SidebarIcon size={17} /> },
  { id: 'layouts', label: 'settings.layouts', icon: EqualizeIcon },
  { id: 'accounts', label: 'settings.accounts', icon: PersonIcon },
  { id: 'automation', label: 'settings.automation', icon: () => <RelaunchIcon size={17} /> },
  { id: 'notifications', label: 'settings.notifications', icon: BellIcon },
  { id: 'shortcuts', label: 'settings.shortcuts', icon: KeyboardIcon },
  { id: 'diagnostics', label: 'settings.diagnostics', icon: PulseIcon },
];

/** The button that opens the settings: wide in the full sidebar, a small icon in the rail. */
export function SettingsButton({
  variant,
  open,
  onToggle,
  hint,
}: {
  variant: 'bar' | 'icon';
  open: boolean;
  onToggle: () => void;
  /** The shortcut that opens the settings, shown while ⌘ / Ctrl is held; else null. */
  hint: string | null;
}) {
  const t = useT();
  return (
    <div id="settings" class="relative mt-2">
      <button
        id="settings-button"
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t('settings.title')}
        title={variant === 'icon' ? t('settings.title') : undefined}
        class={`cursor-pointer border border-line bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${variant === 'icon' ? 'grid size-10 place-items-center rounded-[10px] border-0 p-0' : 'flex h-8 w-full items-center justify-center gap-2 rounded-[7px]'}`}
        onClick={onToggle}
      >
        {variant === 'icon' ? (
          <GearIcon />
        ) : (
          <>
            <GearIcon size={15} />
            {t('settings.title')}
          </>
        )}
        {hint && (
          <kbd
            class={`shortcut absolute grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 font-sans text-[10px] font-semibold text-bg ${variant === 'icon' ? 'top-0 right-0' : 'top-1/2 right-2 -translate-y-1/2'}`}
          >
            {hint}
          </kbd>
        )}
      </button>
    </div>
  );
}

/**
 * The settings dialog: the categories at the left, one page at a time at the right. It is mounted
 * once, by the app, whatever the sidebar looks like: changing the sidebar mode from here swaps the
 * sidebar for another one, and must not close the dialog. ⌘, / Ctrl+, (and the menu) open it even
 * when there is no button on screen.
 */
export function Settings({
  state,
  open,
  onClose,
  page,
  onPage,
  openAt,
}: {
  state: PublicState;
  open: boolean;
  onClose: () => void;
  /** The page on show. The app holds it: other parts of the window open the dialog on one. */
  page: SettingsPageId;
  onPage: (page: SettingsPageId) => void;
  /** The account the page opens on, when something outside the dialog sent it there. */
  openAt?: string;
}) {
  const t = useT();
  const dialog = useRef<HTMLDivElement>(null);
  // The shortcut a link of another page leads to.
  const [shortcut, setShortcut] = useState<ShortcutTarget | null>(null);

  // The account a link of another page leads to.
  const [account, setAccount] = useState<string | undefined>(undefined);
  // The subject of the Automation page a link of another page leads to.
  const [subject, setSubject] = useState<AutomationTab | undefined>(undefined);

  const focusTab = useCallback((id: SettingsPageId) => {
    dialog.current?.querySelector<HTMLElement>(`#settings-tab-${id}`)?.focus();
  }, []);
  const navigate: Navigate = (next, target, accountId, tab) => {
    onPage(next);
    setAccount(accountId);
    setSubject(tab);
    setShortcut(target ?? null);
    // The link that was pressed goes away with its page: the focus must stay in the dialog. A
    // shortcut takes it itself (see ShortcutField).
    if (!target) focusTab(next);
  };

  // The service pages are WebContentsViews, native layers the main process stacks above this
  // window's own page (see main/index.ts), so this dialog can only ever appear to cover them if
  // main hides those views while it's open, and shows them again once it's closed.
  useEffect(() => (open ? hideServiceViews() : undefined), [open]);

  // Opened from a strip of an account: its page opens on that account.
  useEffect(() => {
    if (open && openAt) setAccount(openAt);
  }, [open, openAt]);

  // Only when it opens: a page change moves the focus itself.
  const opened = useRef(page);
  opened.current = page;
  useEffect(() => {
    if (!open) return;
    focusTab(opened.current);
    return () => {
      setShortcut(null);
      setAccount(undefined);
      setSubject(undefined);
    };
  }, [open, focusTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        document.getElementById('settings-button')?.focus();
        return;
      }
      // Keep Tab inside the open panel: nothing behind it should be reachable while it's shown.
      if (e.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>(
        'button:not([tabindex="-1"]):not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]'
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const inside = dialog.current?.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  // The WAI-ARIA "tabs" pattern, vertical: one Tab stop, the arrows move and select.
  const onTabKey = (e: KeyboardEvent) => {
    const step =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const i = PAGES.findIndex((p) => p.id === page);
    const next = PAGES[(i + step + PAGES.length) % PAGES.length];
    if (next) navigate(next.id);
  };

  const isMac = api.platform === 'darwin';
  // The header stands where the title bar is: on macOS it takes the height of the bar the window
  // buttons are centered in (see trafficLightY in main/index.ts).
  const headerSize = !isMac ? 'py-3.5' : state.sidebarMode === 'full' ? 'h-10' : 'h-8';

  // A full-window page, not a dialog floating over the app: ⌘, is a "stop and configure the app"
  // moment, and the settings have grown too long to fit a centered box without scrolling past the
  // fold on every page. No veil is drawn and no cell outline is needed (see Backdrop) because this
  // covers the window edge to edge; there is no "outside" left to click to dismiss it, only the
  // back arrow and Escape.
  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
      class="fixed inset-0 z-50 flex flex-col bg-bg"
    >
      <div
        class={`flex flex-none items-center gap-3 border-b border-line px-5 [-webkit-app-region:drag] ${headerSize}`}
      >
        {isMac && !state.fullscreen && <span class="w-[50px] flex-none" aria-hidden="true" />}
        <IconButton label={t('settings.close')} glyph={<BackIcon />} onClick={onClose} />
        <h2 id="settings-heading" class="m-0 text-[15px] font-semibold text-ink">
          {t('settings.title')}
        </h2>
      </div>
      <div class="flex min-h-0 flex-1">
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label={t('settings.categories')}
          onKeyDown={onTabKey}
          class="flex w-56 flex-none flex-col gap-0.5 border-r border-line bg-panel p-2.5 max-[640px]:w-14"
        >
          {PAGES.map(({ id, label, icon: Glyph }) => (
            <button
              key={id}
              id={`settings-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={page === id}
              aria-controls="settings-page-panel"
              tabIndex={page === id ? 0 : -1}
              title={t(label)}
              class="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 text-left text-muted aria-selected:bg-bg aria-selected:font-semibold aria-selected:text-ink aria-selected:shadow-sm hover:bg-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
              onClick={() => navigate(id)}
            >
              <span aria-hidden="true" class="grid w-[17px] flex-none place-items-center">
                <Glyph />
              </span>
              <span class="truncate max-[640px]:sr-only">{t(label)}</span>
            </button>
          ))}
        </div>
        <div
          // a new element for each page: it starts at its top
          key={page}
          id="settings-page-panel"
          role="tabpanel"
          aria-labelledby={`settings-tab-${page}`}
          class="min-w-0 flex-1 overflow-y-auto px-10 py-7 max-[640px]:px-4"
        >
          <div class="mx-auto flex w-full max-w-[760px] flex-col gap-5 [&>*]:flex-none">
            {page === 'general' && <GeneralPage state={state} />}
            {page === 'display' && <DisplayPage state={state} navigate={navigate} />}
            {page === 'layouts' && <LayoutsPage state={state} onShown={onClose} />}
            {page === 'accounts' && <AccountsPage state={state} navigate={navigate} />}
            {page === 'automation' && <AutomationPage state={state} initial={subject} />}
            {page === 'notifications' && (
              <NotificationsPage state={state} initial={account} onShown={onClose} />
            )}
            {page === 'shortcuts' && <ShortcutsPage state={state} focused={shortcut} />}
            {page === 'diagnostics' && <DiagnosticsPage state={state} />}
          </div>
        </div>
      </div>
    </div>
  );
}
