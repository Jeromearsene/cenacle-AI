import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { JournalLine } from '../../shared/types';
import { useT } from '../i18n';
import { api } from '../use-multi';
import { CheckIcon, CopyIcon } from './icons';
import { BUTTON_CLASS } from './settings/parts';

/** How long the copy button says that it did it. */
const COPIED_MS = 2000;

const pad = (n: number) => String(n).padStart(2, '0');

/** `30/12 08:00:01`: the day and the time are enough for a week. The export has the rest. */
function shortMoment(at: number): string {
  const d = new Date(at);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** The entries of the journal, followed live, in a box that scrolls, and a button to copy it. */
export function DiagnosticsLines() {
  const t = useT();
  const [lines, setLines] = useState<JournalLine[] | null>(null);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLElement>(null);
  // At the bottom, the box follows what comes in; scrolled up, it stays where it is read.
  const following = useRef(true);

  useEffect(() => {
    let gone = false;
    const load = () =>
      void api.getDiagnostics().then((next) => {
        if (!gone) setLines(next);
      });
    const stop = api.onDiagnosticsChanged(load);
    load();
    return () => {
      gone = true;
      stop();
    };
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [lines]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    await api.copyDiagnostics();
    setCopied(true);
  };

  return (
    <div class="mt-2 overflow-hidden rounded-[10px] border border-line bg-cell">
      <div class="flex items-center gap-3 border-b border-line py-1 pr-1.5 pl-3">
        <span data-testid="diagnostics-count" class="text-[11px] text-muted">
          {lines && t('settings.diagnosticsCount', { count: String(lines.length) })}
        </span>
        <button
          type="button"
          data-testid="diagnostics-copy"
          class={`${BUTTON_CLASS} ml-auto flex items-center gap-1.5`}
          onClick={() => void copy()}
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
          <span aria-live="polite">
            {t(copied ? 'settings.diagnosticsCopied' : 'settings.diagnosticsCopy')}
          </span>
        </button>
      </div>
      <section
        ref={box}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a box that scrolls is reached by keyboard
        tabIndex={0}
        aria-label={t('settings.diagnosticsLines')}
        data-testid="diagnostics-lines"
        class="h-[400px] select-text overflow-y-auto py-1.5 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] font-mono text-[11px] leading-[1.55] focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        onScroll={(e) => {
          const el = e.currentTarget;
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
        }}
      >
        {lines?.length === 0 && <p class="m-0 px-3 text-muted">{t('settings.diagnosticsEmpty')}</p>}
        {lines?.map((line) => (
          // Only what is on screen is laid out (there can be thousands), and all of it stays
          // there to be selected.
          <div
            key={line.id}
            data-testid="diagnostics-line"
            class="grid grid-cols-[104px_minmax(0,1fr)] gap-x-2.5 px-3 py-0.5 [contain-intrinsic-size:auto_21px] [content-visibility:auto]"
          >
            <span class="text-muted">{shortMoment(line.at)}</span>
            <span class="text-ink [overflow-wrap:anywhere]">
              <strong class="font-semibold">{line.who}</strong>{' '}
              <span class="text-accent-ink">{line.event}</span>{' '}
              <span class="text-muted">{line.detail}</span>
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
