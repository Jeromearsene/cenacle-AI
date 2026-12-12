import type { MessageKey } from '../../../shared/i18n';
import {
  fixedAccelerators,
  formatAccelerator,
  type ShortcutTarget,
} from '../../../shared/shortcuts';
import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { ShortcutField } from '../ShortcutField';
import { isMac, Section } from './parts';

export function ShortcutsPage({
  state,
  focused,
}: {
  state: PublicState;
  /** The shortcut another page sent the user here to change. */
  focused: ShortcutTarget | null;
}) {
  const t = useT();
  const fixed = fixedAccelerators(isMac);
  const show = (list: string[], separator = '  ') =>
    list.map((a) => formatAccelerator(a, isMac)).join(separator);
  const rows: [MessageKey, string][] = [
    ['settings.keysAccount', show(fixed.accounts, ' … ')],
    ['settings.keysSettings', show(fixed.settings)],
    ['settings.keysReload', show(fixed.reload)],
    ['settings.keysZoom', show(fixed.zoom)],
    ['settings.keysFullscreen', show(fixed.fullscreen)],
    ['settings.keysDevTools', show(fixed.devTools)],
  ];
  return (
    <>
      <Section title={t('settings.keysChangeable')}>
        <div class="rounded-[10px] border border-line">
          <ShortcutField
            target="switcher"
            accelerator={state.switcherShortcut}
            label="settings.switcherShortcut"
            hint="settings.switcherShortcutHint"
            focused={focused === 'switcher'}
          />
          <ShortcutField
            target="layout"
            accelerator={state.layoutShortcut}
            label="settings.layoutShortcut"
            hint="settings.layoutShortcutHint"
            focused={focused === 'layout'}
          />
          <ShortcutField
            target="sidebar"
            accelerator={state.sidebarShortcut}
            label="settings.sidebarShortcut"
            hint="settings.sidebarShortcutHint"
            focused={focused === 'sidebar'}
          />
        </div>
      </Section>
      <Section title={t('settings.keysFixed')}>
        <ul class="m-0 list-none rounded-[10px] border border-line p-0">
          {rows.map(([label, keys]) => (
            <li
              key={label}
              class="flex items-center gap-3 border-t border-line px-3.5 py-2 first:border-t-0"
            >
              <span class="flex-1">{t(label)}</span>
              <kbd class="whitespace-pre rounded-md border border-line bg-panel px-2 py-1 font-sans text-[12px] font-medium text-ink">
                {keys}
              </kbd>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
