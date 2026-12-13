import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { BUTTON_CLASS, Section } from './settings/parts';

/** Exports the diagnostics journal (see diagnostics-log.ts) to a text file, and copies it. */
export function DiagnosticsField() {
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const exportJournal = async () => {
    setBusy(true);
    setMessage(null);
    const path = await api.exportDiagnostics().catch(() => null);
    setBusy(false);
    setMessage(
      path === null ? t('settings.diagnosticsCopied') : t('settings.diagnosticsSaved', { path })
    );
  };
  return (
    <Section title={t('settings.diagnostics')} hint={t('settings.diagnosticsHint')}>
      <button
        type="button"
        disabled={busy}
        data-testid="diagnostics-export"
        class={BUTTON_CLASS}
        onClick={() => void exportJournal()}
      >
        {t('settings.diagnosticsExport')}
      </button>
      {message && (
        <p data-testid="diagnostics-status" class="mt-1 break-all px-0.5 text-[11px] text-muted">
          {message}
        </p>
      )}
    </Section>
  );
}
