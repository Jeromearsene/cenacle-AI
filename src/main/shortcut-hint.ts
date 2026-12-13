// Detects that the shortcut key (⌘ on macOS, Ctrl elsewhere) is being held, so the interface can
// show each account's number, as Slack does. No dependency on Electron: the logic can be tested
// without launching the app.

import type { KeyInput } from './key-input';

export type ShortcutModifier = 'Meta' | 'Control';

export const shortcutModifierFor = (platform: string): ShortcutModifier =>
  platform === 'darwin' ? 'Meta' : 'Control';

/** The bare minimum of a key event: all this needs is which key goes down or up. */
export type HintInput = Pick<KeyInput, 'type' | 'key' | 'isAutoRepeat'>;

export interface ShortcutHint {
  handleInput(input: HintInput): void;
  /** Call when the window loses focus: the key release would never reach us. */
  reset(): void;
}

interface Options {
  modifier: ShortcutModifier;
  onChange: (visible: boolean) => void;
}

export function createShortcutHint({ modifier, onChange }: Options): ShortcutHint {
  let visible = false;

  const show = (next: boolean) => {
    if (next === visible) return;
    visible = next;
    onChange(next);
  };

  return {
    reset: () => show(false),
    handleInput(input) {
      if (input.key !== modifier) return;
      if (input.type === 'keyUp') show(false);
      else if (input.type === 'keyDown' && !input.isAutoRepeat) show(true);
    },
  };
}
