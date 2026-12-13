import { LOCALE_LABELS, LOCALES, type MessageKey } from '../../../shared/i18n';
import type { PublicState, Theme } from '../../../shared/types';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { LanguageBadge, SystemIcon } from '../icons';
import { SegmentedControl } from '../SegmentedControl';
import { ChoiceCards } from './ChoiceCards';
import { ThemeDrawing } from './diagrams';
import { Section } from './parts';

// "System" comes first in both groups: it is the default, and the same place in each.
const THEMES: { value: Theme; label: MessageKey }[] = [
  { value: 'system', label: 'settings.system' },
  { value: 'light', label: 'settings.themeLight' },
  { value: 'dark', label: 'settings.themeDark' },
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
        <ChoiceCards
          label={t('settings.theme')}
          value={state.theme}
          choices={THEMES.map(({ value, label }) => ({
            value,
            label: t(label),
            drawing: <ThemeDrawing theme={value} />,
          }))}
          onChange={(pref) => void api.setTheme(pref)}
        />
      </Section>
    </>
  );
}
