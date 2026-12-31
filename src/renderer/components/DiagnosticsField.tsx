import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { DiagnosticsLines } from './DiagnosticsLines';
import { BUTTON_CLASS, Section } from './settings/parts';

/** The diagnostics journal (see diagnostics-log.ts): its export to a file, and its lines. */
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
      path === null ? t('settings.diagnosticsFailed') : t('settings.diagnosticsSaved', { path })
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
      <DiagnosticsLines />
    </Section>
  );
}
