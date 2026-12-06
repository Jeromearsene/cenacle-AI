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
  /** Selects an account (mouse over a tile). False when it is not in the list (or no switch is under way). */
  select(id: string): boolean;
  /**
   * The accounts one can go to changed during the switch: the ones that are gone leave the list,
   * the new ones come at its end, and the selection stays where it is when it still can.
   */
  update(list: readonly string[]): void;
  /** Goes to the selected account and ends the switch. */
  commit(): void;
  /** Ends the switch without going anywhere (Escape, the window loses focus…). */
  cancel(): void;
}

interface Options {
  /** The panel appears, or its selection changes. */
  onPanel: (panel: SwitcherPanel) => void;
  /** The panel was shown and goes away. */
  onHide: () => void;
  /** The switch goes to this account (called after `onEnd`). */
  onCommit: (id: string) => void;
  /** The switch is over, whether or not the panel was shown, and whether or not it went anywhere. */
  onEnd?: (committed: boolean) => void;
  /** How long the modifier is held before the panel appears: a quick press does not flash it. */
  delayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export function createSwitcherSession({
  onPanel,
  onHide,
  onCommit,
  onEnd = () => {},
  delayMs = 200,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
}: Options): SwitcherSession {
  let ids: string[] | null = null;
  let selectedId = '';
  let shown = false;
  let timer: unknown = null;

  const panel = (): SwitcherPanel => ({ ids: ids ?? [], selectedId });
  const end = (committed: boolean) => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    ids = null;
    if (shown) {
      shown = false;
      onHide();
    }
    onEnd(committed);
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
    update(list) {
      if (ids === null) return;
      const next = [
        ...ids.filter((id) => list.includes(id)),
        ...list.filter((id) => !ids?.includes(id)),
      ];
      if (next.length === 0) return end(false);
      const same = next.length === ids.length && next.every((id, i) => id === ids?.[i]);
      if (same) return;
      if (!next.includes(selectedId)) {
        // the selected account is gone: the one that took its place in the list
        selectedId = next[Math.min(ids.indexOf(selectedId), next.length - 1)] ?? next[0] ?? '';
      }
      ids = next;
      if (shown) onPanel(panel());
    },
    select(id) {
      if (ids === null || !ids.includes(id)) return false;
      if (id !== selectedId) {
        selectedId = id;
        if (shown) onPanel(panel());
      }
      return true;
    },
    commit() {
      if (ids === null) return;
      const id = selectedId;
      end(true);
      onCommit(id);
    },
    cancel() {
      if (ids !== null) end(false);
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
  /** The shortcut holds no key (a function key, say): there is nothing to let go, so it goes at once. */
  | { action: 'go'; step: 1 | -1 }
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
 * While a switch is under way Enter confirms and Escape cancels, and Left and Right move when
 * the panel has the focus (they would otherwise move the caret of the page behind it).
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
  // A key press that shows a held key is no longer held: its release got lost (the focus was in
  // a window the switcher does not listen to, say). The switch ends rather than wait for it.
  if (ctx.active && !heldStill(input, ctx)) return { action: 'commit' };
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
  const step = chord === ctx.accelerator ? 1 : chord !== null && chord === ctx.reverse ? -1 : 0;
  if (step !== 0) {
    return heldKeys(ctx.accelerator, ctx.isMac).length === 0
      ? { action: 'go', step }
      : { action: 'press', step };
  }
  if (!ctx.active) return null;
  switch (input.code) {
    case 'Escape':
      return { action: 'cancel' };
    case 'Enter':
    case 'NumpadEnter':
      return { action: 'commit' };
    // (Up and Down move between the rows of tiles: only the panel's page knows where they are.)
    case 'ArrowRight':
      return ctx.fromPanel ? { action: 'press', step: 1 } : null;
    case 'ArrowLeft':
      return ctx.fromPanel ? { action: 'press', step: -1 } : null;
    default:
      return null;
  }
}

/** Are the keys that the shortcut holds all still down, as far as this key event tells? */
function heldStill(input: SwitcherInput, ctx: KeyContext): boolean {
  const down: Record<string, boolean> = {
    Control: input.control,
    Meta: input.meta,
    Alt: input.alt,
  };
  return heldKeys(ctx.accelerator, ctx.isMac).every((key) => down[key] !== false);
}
