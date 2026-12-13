import type { MessageKey } from '../../../shared/i18n';
import { splitShortcut } from '../../../shared/shortcuts';
import type { SidebarMode } from '../../../shared/sidebar';
import type { SwitcherOrder } from '../../../shared/switcher';
import type { PublicState } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { ChoiceCards } from './ChoiceCards';
import {
  diagramColors,
  LayoutDrawing,
  OrderDrawing,
  SidebarDrawing,
  SwitcherDrawing,
} from './diagrams';
import { isMac, type Navigate, Section, ShortcutLink } from './parts';

const SIDEBAR_MODES: { value: SidebarMode; label: MessageKey }[] = [
  { value: 'full', label: 'settings.sidebarFull' },
  { value: 'icons', label: 'settings.sidebarIcons' },
  { value: 'hidden', label: 'settings.sidebarHidden' },
];

const SWITCHER_ORDERS: { value: SwitcherOrder; label: MessageKey; hint: MessageKey }[] = [
  {
    value: 'recent',
    label: 'settings.switcherOrderRecent',
    hint: 'settings.switcherOrderRecentHint',
  },
  { value: 'list', label: 'settings.switcherOrderList', hint: 'settings.switcherOrderListHint' },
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
        <ChoiceCards
          label={t('settings.sidebar')}
          value={state.sidebarMode}
          choices={SIDEBAR_MODES.map(({ value, label }) => ({
            value,
            label: t(label),
            drawing: <SidebarDrawing mode={value} colors={diagramColors(state, 3)} />,
          }))}
          onChange={(mode) => void api.setSidebarMode(mode)}
        />
      </Section>
      <section class="flex flex-wrap items-center gap-5 border-t border-line pt-5">
        <div class="min-w-[220px] flex-1">
          <h3 class="m-0 text-[14px] font-semibold text-ink">{t('settings.layout')}</h3>
          <p class="mt-0.5 mb-2 text-muted">{t('settings.layoutHint')}</p>
          <ShortcutLink
            target="layout"
            accelerator={state.layoutShortcut}
            name="settings.layoutShortcut"
            navigate={navigate}
          />
        </div>
        <LayoutDrawing colors={diagramColors(state, 3)} />
      </section>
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
        <SwitcherDrawing held={held} pressed={key} colors={diagramColors(state, 4)} />
        <ChoiceCards
          label={t('settings.switcherOrder')}
          value={state.switcherOrder}
          choices={SWITCHER_ORDERS.map(({ value, label, hint }) => ({
            value,
            label: t(label),
            hint: t(hint),
            drawing: <OrderDrawing order={value} colors={diagramColors(state, 4)} />,
          }))}
          onChange={(order) => void api.setSwitcherOrder(order)}
        />
      </Section>
    </>
  );
}
