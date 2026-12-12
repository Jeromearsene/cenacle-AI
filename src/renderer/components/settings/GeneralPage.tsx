import type { ComponentType } from 'preact';
import { LOCALE_LABELS, LOCALES, type MessageKey } from '../../../shared/i18n';
import type { PublicState, Theme } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { LanguageBadge, MoonIcon, SunIcon, SystemIcon } from '../icons';
import { SegmentedControl } from '../SegmentedControl';
import { Section } from './parts';

// "System" comes first in both groups: it is the default, and the same place in each.
const THEMES: { value: Theme; label: MessageKey; icon: ComponentType }[] = [
  { value: 'system', label: 'settings.system', icon: SystemIcon },
  { value: 'light', label: 'settings.themeLight', icon: SunIcon },
  { value: 'dark', label: 'settings.themeDark', icon: MoonIcon },
];

export function GeneralPage({ state }: { state: PublicState }) {
  const t = useT();
  return (
    <>
      <Section title={t('settings.language')} hint={t('settings.languageHint')}>
        <SegmentedControl
          hideLabel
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
      </Section>
      <Section title={t('settings.theme')} hint={t('settings.themeHint')}>
        <SegmentedControl
          hideLabel
          label={t('settings.theme')}
          value={state.theme}
          options={THEMES.map(({ value, label, icon: Glyph }) => ({
            value,
            label: t(label),
            icon: <Glyph />,
          }))}
          onChange={(pref) => void api.setTheme(pref)}
        />
      </Section>
    </>
  );
}
