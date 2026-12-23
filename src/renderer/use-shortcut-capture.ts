import { useEffect, useRef, useState } from 'preact/hooks';
import type { CaptureTarget } from '../shared/shortcuts';
import { useT } from './i18n';
import { api } from './use-multi';

/**
 * Waits for a new combination for `target`. While it does, the main process takes the key presses
 * (see `captureShortcut`), so that pressing a combination the menu already uses cannot also run its
 * action. Only one capture waits at a time.
 */
export function useShortcutCapture(target: CaptureTarget, onSaved?: (accelerator: string) => void) {
  const t = useT();
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const saved = useRef(onSaved);
  saved.current = onSaved;

  // The listener is always there; it only reacts to the answers about its own shortcut.
  useEffect(() => {
    const off = api.onShortcutCapture((result) => {
      if (result.target !== target) return;
      if (result.status === 'invalid') {
        setProblem(t('settings.shortcutInvalid'));
      } else if (result.status === 'taken') {
        setProblem(t('settings.shortcutTaken', { shortcut: result.shortcut }));
      } else {
        if (result.status === 'saved') saved.current?.(result.accelerator);
        // saved or cancelled (by Esc, or because another one took over)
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

  return { recording, problem, toggle, button };
}
