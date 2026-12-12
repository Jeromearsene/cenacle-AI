import type { ComponentType } from 'preact';
import type { MessageKey } from '../../../shared/i18n';
import { splitShortcut } from '../../../shared/shortcuts';
import type { SidebarMode } from '../../../shared/sidebar';
import type { SwitcherOrder } from '../../../shared/switcher';
import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { SidebarFullIcon, SidebarHiddenIcon, SidebarIconsIcon } from '../icons';
import { SegmentedControl } from '../SegmentedControl';
import { isMac, type Navigate, Section, ShortcutLink } from './parts';

const SIDEBAR_MODES: { value: SidebarMode; label: MessageKey; icon: ComponentType }[] = [
  { value: 'full', label: 'settings.sidebarFull', icon: SidebarFullIcon },
  { value: 'icons', label: 'settings.sidebarIcons', icon: SidebarIconsIcon },
  { value: 'hidden', label: 'settings.sidebarHidden', icon: SidebarHiddenIcon },
];

const SWITCHER_ORDERS: { value: SwitcherOrder; label: MessageKey }[] = [
  { value: 'recent', label: 'settings.switcherOrderRecent' },
  { value: 'list', label: 'settings.switcherOrderList' },
];

export function DisplayPage({ state, navigate }: { state: PublicState; navigate: Navigate }) {
  const t = useT();
  const { held, key } = splitShortcut(state.switcherShortcut, isMac);
  return (
    <>
      <Section
        title={t('settings.sidebar')}
        hint={t('settings.sidebarHint')}
        aside={
          <ShortcutLink
            target="sidebar"
            accelerator={state.sidebarShortcut}
            name="settings.sidebarShortcut"
            prefix={t('settings.nextMode')}
            navigate={navigate}
          />
        }
      >
        <SegmentedControl
          hideLabel
          label={t('settings.sidebar')}
          value={state.sidebarMode}
          options={SIDEBAR_MODES.map(({ value, label, icon: Glyph }) => ({
            value,
            label: t(label),
            icon: <Glyph />,
          }))}
          onChange={(mode) => void api.setSidebarMode(mode)}
        />
      </Section>
      <Section
        title={t('settings.layout')}
        hint={t('settings.layoutHint')}
        aside={
          <ShortcutLink
            target="layout"
            accelerator={state.layoutShortcut}
            name="settings.layoutShortcut"
            navigate={navigate}
          />
        }
      />
      <Section
        title={t('settings.switching')}
        hint={
          held ? t('settings.switchingHold', { held, key }) : t('settings.switchingPress', { key })
        }
        aside={
          <ShortcutLink
            target="switcher"
            accelerator={state.switcherShortcut}
            name="settings.switcherShortcut"
            navigate={navigate}
          />
        }
      >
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
      </Section>
    </>
  );
}
