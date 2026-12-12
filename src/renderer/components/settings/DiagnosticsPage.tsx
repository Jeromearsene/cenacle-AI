import { useState } from 'preact/hooks';
import { useT } from '../../i18n';
import { api } from '../../use-multi';
import { DiagnosticsField } from '../DiagnosticsField';
import { BUTTON_CLASS, Section } from './parts';

export function DiagnosticsPage() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true);
    // It answers once the dialog that tells the result is closed.
    await api.testNotifications().catch(() => undefined);
    setBusy(false);
  };
  return (
    <>
      <DiagnosticsField />
      <Section title={t('settings.notifications')} hint={t('settings.notificationsHint')}>
        <button
          type="button"
          disabled={busy}
          data-testid="notifications-test"
          class={BUTTON_CLASS}
          onClick={() => void test()}
        >
          {t('settings.notificationsTest')}
        </button>
      </Section>
    </>
  );
}
