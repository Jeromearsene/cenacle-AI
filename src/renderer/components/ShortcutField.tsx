import { useEffect, useRef, useState } from 'preact/hooks';
import type { MessageKey } from '../../shared/i18n';
import { defaultShortcut, formatAccelerator, type ShortcutTarget } from '../../shared/shortcuts';
import { useT } from '../i18n';
import { api } from '../use-multi';

const isMac = api.platform === 'darwin';

interface Props {
  /** The shortcut this field changes. */
  target: ShortcutTarget;
  accelerator: string;
  label: MessageKey;
  hint: MessageKey;
}

/**
 * One changeable shortcut, and the way to change it. While it waits for the new combination the
 * main process takes the key presses (see `captureShortcut`), so that pressing a combination the
 * menu already uses cannot also run its action. Only one field waits at a time.
 */
export function ShortcutField({ target, accelerator, label, hint }: Props) {
  const t = useT();
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  // The listener is always there; the field only reacts to the answers about its own shortcut.
  useEffect(() => {
    const off = api.onShortcutCapture((result) => {
      if (result.target !== target) return;
      if (result.status === 'invalid') {
        setProblem(t('settings.shortcutInvalid'));
      } else if (result.status === 'taken') {
        setProblem(t('settings.shortcutTaken', { shortcut: result.shortcut }));
      } else {
        // saved or cancelled (by Esc, or because the other field took over)
        setProblem(null);
        setRecording(false);
        // Give the focus back, unless the user already moved on to something else.
        const active = document.activeElement;
        if (active === document.body || active === button.current) button.current?.focus();
      }
    });
    return off;
  }, [t, target]);

  // Closing the dialog while it waits for a combination gives the keys back to the menu.
  useEffect(() => () => void api.captureShortcut(target, false), [target]);

  const toggle = async () => {
    setProblem(null);
    if (recording) {
      setRecording(false);
      await api.captureShortcut(target, false);
      return;
    }
    // "Recording" is shown once the main process takes the keys: a combination pressed right
    // after it appears must not reach the menu.
    await api.captureShortcut(target, true);
    setRecording(true);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a <fieldset> brings its own border and layout; a labelled group is all that is needed to tell the two fields apart
    <div role="group" aria-label={t(label)}>
      <div class="mb-1 px-0.5 text-[11px] text-muted">{t(label)}</div>
      <div class="flex flex-wrap items-center gap-2">
        <kbd
          data-testid={`${target}-shortcut`}
          class="rounded-md border border-line bg-panel px-2 py-1 font-sans text-[12px] font-medium text-ink"
        >
          {formatAccelerator(accelerator, isMac)}
        </kbd>
        <button
          ref={button}
          type="button"
          class="h-7 cursor-pointer rounded-md border border-line bg-transparent px-2.5 text-muted hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          onClick={() => void toggle()}
        >
          {recording ? t('settings.shortcutRecording') : t('settings.shortcutChange')}
        </button>
        {accelerator !== defaultShortcut(target, isMac) && !recording && (
          <button
            type="button"
            class="h-7 cursor-pointer border-0 bg-transparent px-1 text-muted underline hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => void api.resetShortcut(target)}
          >
            {t('settings.shortcutReset')}
          </button>
        )}
      </div>
      <p class="m-0 mt-1.5 px-0.5 text-[11px] text-muted">{t(hint)}</p>
      {problem && (
        <p role="alert" class="m-0 mt-1 px-0.5 text-[12px] text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
