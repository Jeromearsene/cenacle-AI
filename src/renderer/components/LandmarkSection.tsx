import { useState } from 'preact/hooks';
import type { PublicState } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { BUTTON_CLASS, Section } from './settings/parts';

/**
 * On the Diagnostics page, only while something is missing on a service's page: which accounts,
 * since when, a diagnostic to copy and the newer version when there is one.
 */
export function LandmarkSection({ state }: { state: PublicState }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const lost = state.accounts.flatMap((acc) => {
    const alert = state.landmarks[acc.id];
    return alert ? [{ acc, alert }] : [];
  });
  if (lost.length === 0) return null;
  const when = new Intl.DateTimeFormat(state.locale, { dateStyle: 'short', timeStyle: 'short' });

  const copy = async () => {
    await api.copyLandmarkReport();
    setCopied(true);
  };
  return (
    <div data-testid="landmark-section">
      <Section title={t('settings.landmarks')} hint={t('settings.landmarksHint')}>
        <ul class="mb-2 list-none p-0 text-[12px] text-ink">
          {lost.map(({ acc, alert }) => (
            <li key={acc.id}>
              {t('settings.landmarksLine', {
                name: acc.name,
                site: alert.site,
                time: when.format(alert.since),
              })}
            </li>
          ))}
        </ul>
        <button
          type="button"
          data-testid="landmark-copy"
          class={BUTTON_CLASS}
          onClick={() => void copy()}
        >
          {t(copied ? 'settings.diagnosticsCopied' : 'settings.landmarksCopy')}
        </button>
        {state.updateVersion && (
          <>
            <p class="mt-3 mb-2 px-0.5 text-[12px] text-muted">
              {t('settings.landmarksUpdate', { version: state.updateVersion })}
            </p>
            <button
              type="button"
              data-testid="landmark-section-update"
              class={BUTTON_CLASS}
              onClick={() => void api.openUpdatePage()}
            >
              {t('landmark.update')}
            </button>
          </>
        )}
      </Section>
    </div>
  );
}
