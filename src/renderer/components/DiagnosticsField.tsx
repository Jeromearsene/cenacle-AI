import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { api } from '../use-multi';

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
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed
    <div role="group" aria-label={t('settings.diagnostics')}>
      <div class="mb-1 px-0.5 text-[11px] text-muted">{t('settings.diagnostics')}</div>
      <p class="mb-1.5 px-0.5 text-[11px] text-muted">{t('settings.diagnosticsHint')}</p>
      <button
        type="button"
        disabled={busy}
        data-testid="diagnostics-export"
        class="cursor-pointer rounded-[7px] border border-line bg-transparent px-2.5 py-1 text-[12px] text-ink hover:bg-hover disabled:opacity-60 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        onClick={() => void exportJournal()}
      >
        {t('settings.diagnosticsExport')}
      </button>
      {message && (
        <p data-testid="diagnostics-status" class="mt-1 break-all px-0.5 text-[11px] text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
