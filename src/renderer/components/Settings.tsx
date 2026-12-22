import type { ComponentType } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { MessageKey } from '../../shared/i18n';
import type { ShortcutTarget } from '../../shared/shortcuts';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { hideServiceViews } from '../views-hidden';
import { Backdrop } from './Backdrop';
import { IconButton } from './IconButton';
import {
  CloseIcon,
  EqualizeIcon,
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
import type { Navigate, SettingsPageId } from './settings/parts';
import { ShortcutsPage } from './settings/ShortcutsPage';

const PAGES: { id: SettingsPageId; label: MessageKey; icon: ComponentType }[] = [
  { id: 'general', label: 'settings.general', icon: SlidersIcon },
  { id: 'display', label: 'settings.display', icon: () => <SidebarIcon size={17} /> },
  { id: 'layouts', label: 'settings.layouts', icon: EqualizeIcon },
  { id: 'accounts', label: 'settings.accounts', icon: PersonIcon },
  { id: 'automation', label: 'settings.automation', icon: () => <RelaunchIcon size={17} /> },
  { id: 'shortcuts', label: 'settings.shortcuts', icon: KeyboardIcon },
  { id: 'diagnostics', label: 'settings.diagnostics', icon: PulseIcon },
];

/** The button that opens the settings: wide in the full sidebar, a small icon in the rail. */
export function SettingsButton({
  variant,
  open,
  onToggle,
}: {
  variant: 'bar' | 'icon';
  open: boolean;
  onToggle: () => void;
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
        class={`cursor-pointer border border-line bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent ${variant === 'icon' ? 'grid size-10 place-items-center rounded-[10px] border-0 p-0 text-[16px]' : 'h-8 w-full rounded-[7px]'}`}
        onClick={onToggle}
      >
        {variant === 'icon' ? (
          <span aria-hidden="true">⚙</span>
        ) : (
          <>
            <span aria-hidden="true">⚙</span> {t('settings.title')}
          </>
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
}: {
  state: PublicState;
  open: boolean;
  onClose: () => void;
  /** The page on show. The app holds it: other parts of the window open the dialog on one. */
  page: SettingsPageId;
  onPage: (page: SettingsPageId) => void;
}) {
  const t = useT();
  const dialog = useRef<HTMLDivElement>(null);
  // The shortcut a link of another page leads to.
  const [shortcut, setShortcut] = useState<ShortcutTarget | null>(null);

  const focusTab = useCallback((id: SettingsPageId) => {
    dialog.current?.querySelector<HTMLElement>(`#settings-tab-${id}`)?.focus();
  }, []);
  const navigate: Navigate = (next, target) => {
    onPage(next);
    setShortcut(target ?? null);
    // The link that was pressed goes away with its page: the focus must stay in the dialog. A
    // shortcut takes it itself (see ShortcutField).
    if (!target) focusTab(next);
  };

  // The service pages are WebContentsViews, native layers the main process stacks above this
  // window's own page (see main/index.ts), so this dialog can only ever appear to cover them if
  // main hides those views while it's open, and shows them again once it's closed.
  useEffect(() => (open ? hideServiceViews() : undefined), [open]);

  // Only when it opens: a page change moves the focus itself.
  const opened = useRef(page);
  opened.current = page;
  useEffect(() => {
    if (!open) return;
    focusTab(opened.current);
    return () => setShortcut(null);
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
        'button:not([tabindex="-1"]):not(:disabled), input:not(:disabled)'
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

  // Full-window backdrop: a big, centered dialog (⌘, is a "stop and configure the app" moment, not
  // a quick tweak), closer to VS Code's or Discord's preferences than to an anchored popover.
  return (
    <Backdrop
      rects={state.rects}
      testId="settings-backdrop"
      class="flex items-center justify-center p-6 max-[640px]:p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-heading"
        class="flex h-[min(720px,85vh)] w-full max-w-[920px] flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 id="settings-heading" class="m-0 text-[15px] font-semibold text-ink">
            {t('settings.title')}
          </h2>
          <IconButton label={t('settings.close')} glyph={<CloseIcon />} onClick={onClose} />
        </div>
        <div class="flex min-h-0 flex-1">
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label={t('settings.categories')}
            onKeyDown={onTabKey}
            class="flex w-48 flex-none flex-col gap-0.5 border-r border-line bg-panel p-2.5 max-[640px]:w-14"
          >
            {PAGES.map(({ id, label, icon: Glyph }) => (
              <button
                key={id}
                id={`settings-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={page === id}
                aria-controls="settings-page"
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
            id="settings-page"
            role="tabpanel"
            aria-labelledby={`settings-tab-${page}`}
            class="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-7 py-5 max-[640px]:px-4 [&>*]:flex-none"
          >
            {page === 'general' && <GeneralPage state={state} />}
            {page === 'display' && <DisplayPage state={state} navigate={navigate} />}
            {page === 'layouts' && <LayoutsPage state={state} onShown={onClose} />}
            {page === 'accounts' && <AccountsPage state={state} navigate={navigate} />}
            {page === 'automation' && <AutomationPage state={state} />}
            {page === 'shortcuts' && <ShortcutsPage state={state} focused={shortcut} />}
            {page === 'diagnostics' && <DiagnosticsPage />}
          </div>
        </div>
      </div>
    </Backdrop>
  );
}
