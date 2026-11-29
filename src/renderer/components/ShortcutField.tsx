import { useEffect, useRef, useState } from 'preact/hooks';
import { DEFAULT_SIDEBAR_SHORTCUT, formatAccelerator } from '../../shared/shortcuts';
import { useT } from '../i18n';
import { api } from '../use-multi';

const isMac = api.platform === 'darwin';

/**
 * The shortcut that switches the sidebar mode, and the way to change it. While it waits for the
 * new combination the main process takes the key presses (see `captureSidebarShortcut`), so that
 * pressing a combination the menu already uses cannot also run its action.
 */
export function ShortcutField({ accelerator }: { accelerator: string }) {
  const t = useT();
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!recording) return;
    void api.captureSidebarShortcut(true);
    const off = api.onShortcutCapture((result) => {
      if (result.status === 'invalid') {
        setProblem(t('settings.shortcutInvalid'));
      } else if (result.status === 'taken') {
        setProblem(t('settings.shortcutTaken', { shortcut: result.shortcut }));
      } else {
        // saved or cancelled
        setProblem(null);
        setRecording(false);
        button.current?.focus();
      }
    });
    return () => {
      off();
      void api.captureSidebarShortcut(false);
    };
  }, [recording, t]);

  return (
    <div>
      <div class="mb-1 px-0.5 text-[11px] text-muted">{t('settings.sidebarShortcut')}</div>
      <div class="flex flex-wrap items-center gap-2">
        <kbd
          data-testid="sidebar-shortcut"
          class="rounded-md border border-line bg-panel px-2 py-1 font-sans text-[12px] font-medium text-ink"
        >
          {formatAccelerator(accelerator, isMac)}
        </kbd>
        <button
          ref={button}
          type="button"
          class="h-7 cursor-pointer rounded-md border border-line bg-transparent px-2.5 text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => {
            setProblem(null);
            setRecording((v) => !v);
          }}
        >
          {recording ? t('settings.shortcutRecording') : t('settings.shortcutChange')}
        </button>
        {accelerator !== DEFAULT_SIDEBAR_SHORTCUT && !recording && (
          <button
            type="button"
            class="h-7 cursor-pointer border-0 bg-transparent px-1 text-muted underline hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => void api.resetSidebarShortcut()}
          >
            {t('settings.shortcutReset')}
          </button>
        )}
      </div>
      <p class="m-0 mt-1.5 px-0.5 text-[11px] text-muted">{t('settings.sidebarShortcutHint')}</p>
      {problem && (
        <p role="alert" class="m-0 mt-1 px-0.5 text-[12px] text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
