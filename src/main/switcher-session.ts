// One use of the account switcher: the shortcut is pressed (and its modifier held), Tab moves
// from one account to the next, and letting go of the modifier goes to the one that is selected.
// A quick press never shows the panel; holding the modifier a moment does. No dependency on
// Electron: the logic can be tested without launching the app.

import { acceleratorFromChord, heldKeys } from '../shared/shortcuts';
import { type SwitcherPanel, stepAccount } from '../shared/switcher';

export interface SwitcherSession {
  /** A switch is under way (the panel may not be shown yet). */
  readonly active: boolean;
  /** The shortcut was pressed: starts a switch, or goes `step` accounts further in the one under way. */
  press(ids: readonly string[], activeId: string, step: number): void;
  /** Selects an account (mouse over a tile). */
  select(id: string): void;
  /** Goes to the selected account and ends the switch. */
  commit(): void;
  /** Ends the switch without going anywhere (Escape, the window loses focus…). */
  cancel(): void;
}

interface Options {
  /** The panel appears, or its selection changes. */
  onPanel: (panel: SwitcherPanel) => void;
  onHide: () => void;
  onCommit: (id: string) => void;
  /** How long the modifier is held before the panel appears: a quick press does not flash it. */
  delayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export function createSwitcherSession({
  onPanel,
  onHide,
  onCommit,
  delayMs = 200,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
}: Options): SwitcherSession {
  let ids: string[] | null = null;
  let selectedId = '';
  let shown = false;
  let timer: unknown = null;

  const panel = (): SwitcherPanel => ({ ids: ids ?? [], selectedId });
  const end = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    ids = null;
    if (shown) {
      shown = false;
      onHide();
    }
  };

  return {
    get active() {
      return ids !== null;
    },
    press(list, activeId, step) {
      if (ids === null) {
        if (list.length === 0) return;
        ids = [...list];
        selectedId = stepAccount(ids, activeId, step) ?? activeId;
        timer = setTimer(() => {
          timer = null;
          shown = true;
          onPanel(panel());
        }, delayMs);
        return;
      }
      selectedId = stepAccount(ids, selectedId, step) ?? selectedId;
      if (shown) onPanel(panel());
    },
    select(id) {
      if (ids === null || !ids.includes(id) || id === selectedId) return;
      selectedId = id;
      if (shown) onPanel(panel());
    },
    commit() {
      if (ids === null) return;
      const id = selectedId;
      end();
      onCommit(id);
    },
    cancel() {
      if (ids !== null) end();
    },
  };
}

/** The bits of an Electron `before-input-event` event the switcher reads. */
export interface SwitcherInput {
  type: string;
  key: string;
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  isAutoRepeat?: boolean;
}

export type SwitcherKey =
  | { action: 'press'; step: 1 | -1 }
  | { action: 'commit' }
  | { action: 'cancel' };

interface KeyContext {
  accelerator: string;
  /** The way back (the accelerator with Shift added), or null when it has none. */
  reverse: string | null;
  isMac: boolean;
  /** A switch is under way. */
  active: boolean;
  /** The key went to the panel's page, which has the focus once it is shown. */
  fromPanel: boolean;
}

/**
 * What a key press or release means for the switcher, or null when it is none of its business.
 * While a switch is under way Enter confirms and Escape cancels, and the arrows move when the
 * panel has the focus (they would otherwise move the caret of the page behind it).
 *
 * The caller must not keep any other key from reaching the page: Chromium then drops every key
 * release that follows, up to the next key press, and the release of the held key is what ends
 * the switch. Only Enter and Escape may be kept back, since they end it themselves.
 */
export function switcherKey(input: SwitcherInput, ctx: KeyContext): SwitcherKey | null {
  if (input.type === 'keyUp') {
    return ctx.active && heldKeys(ctx.accelerator, ctx.isMac).includes(input.key)
      ? { action: 'commit' }
      : null;
  }
  if (input.type !== 'keyDown') return null;
  const chord = acceleratorFromChord(
    {
      code: input.code,
      ctrl: input.control,
      meta: input.meta,
      alt: input.alt,
      shift: input.shift,
    },
    ctx.isMac
  );
  if (chord === ctx.accelerator) return { action: 'press', step: 1 };
  if (chord !== null && chord === ctx.reverse) return { action: 'press', step: -1 };
  if (!ctx.active) return null;
  switch (input.code) {
    case 'Escape':
      return { action: 'cancel' };
    case 'Enter':
    case 'NumpadEnter':
      return { action: 'commit' };
    case 'ArrowRight':
    case 'ArrowDown':
      return ctx.fromPanel ? { action: 'press', step: 1 } : null;
    case 'ArrowLeft':
    case 'ArrowUp':
      return ctx.fromPanel ? { action: 'press', step: -1 } : null;
    default:
      return null;
  }
}
