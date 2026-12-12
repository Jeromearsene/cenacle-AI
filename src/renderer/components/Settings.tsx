import type { ComponentType } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { LOCALE_LABELS, LOCALES, type MessageKey } from '../../shared/i18n';
import type { SidebarMode } from '../../shared/sidebar';
import type { SwitcherOrder } from '../../shared/switcher';
import type { PublicState, Theme } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { hideServiceViews } from '../views-hidden';
import { AccountsField } from './AccountsField';
import { AutoGreetingField } from './AutoGreetingField';
import { DiagnosticsField } from './DiagnosticsField';
import { IconButton } from './IconButton';
import {
  LanguageBadge,
  MoonIcon,
  SidebarFullIcon,
  SidebarHiddenIcon,
  SidebarIconsIcon,
  SunIcon,
  SystemIcon,
} from './icons';
import { SegmentedControl } from './SegmentedControl';
import { ShortcutField } from './ShortcutField';
import { WakeField } from './WakeField';

// "System" comes first in both groups: it is the default, and the same place in each.
const THEMES: { value: Theme; label: MessageKey; icon: ComponentType }[] = [
  { value: 'system', label: 'settings.system', icon: SystemIcon },
  { value: 'light', label: 'settings.themeLight', icon: SunIcon },
  { value: 'dark', label: 'settings.themeDark', icon: MoonIcon },
];

const SIDEBAR_MODES: { value: SidebarMode; label: MessageKey; icon: ComponentType }[] = [
  { value: 'full', label: 'settings.sidebarFull', icon: SidebarFullIcon },
  { value: 'icons', label: 'settings.sidebarIcons', icon: SidebarIconsIcon },
  { value: 'hidden', label: 'settings.sidebarHidden', icon: SidebarHiddenIcon },
];

const SWITCHER_ORDERS: { value: SwitcherOrder; label: MessageKey }[] = [
  { value: 'recent', label: 'settings.switcherOrderRecent' },
  { value: 'list', label: 'settings.switcherOrderList' },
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
 * The settings dialog. It is mounted once, by the app, whatever the sidebar looks like: changing
 * the sidebar mode from here swaps the sidebar for another one, and must not close the dialog.
 * ⌘, / Ctrl+, (and the menu) open it even when there is no button on screen.
 */
export function Settings({
  state,
  open,
  onClose,
}: {
  state: PublicState;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const dialog = useRef<HTMLDivElement>(null);

  // The service pages are WebContentsViews, native layers the main process stacks above this
  // window's own page (see main/index.ts), so this dialog can only ever appear to cover them if
  // main hides those views while it's open, and shows them again once it's closed.
  useEffect(() => (open ? hideServiceViews() : undefined), [open]);

  useEffect(() => {
    if (!open) return;
    // The default selection ('system' for both groups' first render) is also the only tabbable
    // radio in its group (roving tabindex, see SegmentedControl): target that one, not just "the
    // first button", which may no longer be reachable by Tab.
    dialog.current
      ?.querySelector<HTMLElement>('[role=radiogroup] [role=radio][tabindex="0"]')
      ?.focus();
    // "Outside" means outside the panel itself: the backdrop behind it (and, incidentally, the
    // gear button, which already toggles via its own onClick) both count as outside.
    const onClick = (e: MouseEvent) => {
      if (!dialog.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        document.getElementById('settings-button')?.focus();
        return;
      }
      // Keep Tab inside the open panel: nothing behind it should be reachable while it's shown,
      // and the dialog has no backdrop to make that obvious otherwise.
      if (e.key !== 'Tab') return;
      const focusable = dialog.current?.querySelectorAll<HTMLElement>(
        'button:not([tabindex="-1"])'
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  // Full-window backdrop: a big, centered dialog (⌘, is a "stop and configure the app" moment, not
  // a quick tweak), closer to VS Code's or Discord's preferences than to the small anchored
  // popover this used to be.
  return (
    <div
      data-testid="settings-backdrop"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6"
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-heading"
        class="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-line bg-bg shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="settings-heading" class="text-[15px] font-semibold text-ink">
            {t('settings.title')}
          </h2>
          <IconButton label={t('settings.close')} glyph="✕" onClick={onClose} />
        </div>
        <div class="flex flex-col gap-6 overflow-y-auto p-5">
          <SegmentedControl
            label={t('settings.language')}
            value={state.localeOverride ?? 'system'}
            options={[
              { value: 'system', label: t('settings.system'), icon: <SystemIcon /> },
              ...LOCALES.map((l) => ({
                value: l,
                label: LOCALE_LABELS[l],
                icon: <LanguageBadge code={l} />,
              })),
            ]}
            onChange={(pref) => void api.setLocale(pref)}
          />
          <SegmentedControl
            label={t('settings.theme')}
            value={state.theme}
            options={THEMES.map(({ value, label, icon: Glyph }) => ({
              value,
              label: t(label),
              icon: <Glyph />,
            }))}
            onChange={(pref) => void api.setTheme(pref)}
          />
          <AccountsField state={state} />
          <SegmentedControl
            label={t('settings.sidebar')}
            value={state.sidebarMode}
            options={SIDEBAR_MODES.map(({ value, label, icon: Glyph }) => ({
              value,
              label: t(label),
              icon: <Glyph />,
            }))}
            onChange={(mode) => void api.setSidebarMode(mode)}
          />
          <ShortcutField
            target="sidebar"
            accelerator={state.sidebarShortcut}
            label="settings.sidebarShortcut"
            hint="settings.sidebarShortcutHint"
          />
          <ShortcutField
            target="layout"
            accelerator={state.layoutShortcut}
            label="settings.layoutShortcut"
            hint="settings.layoutShortcutHint"
          />
          <ShortcutField
            target="switcher"
            accelerator={state.switcherShortcut}
            label="settings.switcherShortcut"
            hint="settings.switcherShortcutHint"
          />
          <div>
            <SegmentedControl
              label={t('settings.switcherOrder')}
              value={state.switcherOrder}
              options={SWITCHER_ORDERS.map(({ value, label }) => ({ value, label: t(label) }))}
              onChange={(order) => void api.setSwitcherOrder(order)}
            />
            <p class="m-0 mt-1.5 px-0.5 text-[11px] text-muted">
              {t(
                state.switcherOrder === 'recent'
                  ? 'settings.switcherOrderRecentHint'
                  : 'settings.switcherOrderListHint'
              )}
            </p>
          </div>
          <AutoGreetingField state={state} />
          <WakeField state={state} />
          <DiagnosticsField />
        </div>
      </div>
    </div>
  );
}
