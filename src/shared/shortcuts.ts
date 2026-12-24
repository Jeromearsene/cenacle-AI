// "Go to account n" shortcuts: ⌘1…⌘9 on macOS, Ctrl+1…9 elsewhere.
// Shared file: it must not import anything from Node or Electron.

/** Number of accounts reachable through a shortcut (the digits 1 to 9). */
export const MAX_ACCOUNT_SHORTCUTS = 9;

/** Shortcut text of the account at position `index` (0 = first), or null if it has none. */
export function accountShortcutLabel(index: number, isMac: boolean): string | null {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_ACCOUNT_SHORTCUTS) return null;
  return `${isMac ? '⌘' : 'Ctrl+'}${index + 1}`;
}

// Three shortcuts can be changed by the user: the one that switches the sidebar mode, the one
// that switches the layout (single account or grid) and the one that goes to the next account.
// Each is an Electron accelerator ("CmdOrCtrl+Shift+B"), chosen in the settings and applied
// through the application menu, so it works whichever page has the focus. Modifiers are always
// written in the same order (see `MODIFIER_ORDER`), so that two spellings of one shortcut are
// the same string.

export const DEFAULT_SIDEBAR_SHORTCUT = 'CmdOrCtrl+Shift+B';
export const DEFAULT_LAYOUT_SHORTCUT = 'CmdOrCtrl+Shift+L';
/** On macOS ⌘Tab belongs to the system, so the Control key is used; elsewhere Ctrl is the
 * "primary" key. These are the spellings `acceleratorFromChord` produces for Control+Tab. */
export const DEFAULT_SWITCHER_SHORTCUT_MAC = 'Ctrl+Tab';
export const DEFAULT_SWITCHER_SHORTCUT = 'CmdOrCtrl+Tab';

/** The shortcut that opens the settings. It cannot be changed. */
export const SETTINGS_SHORTCUT = 'CmdOrCtrl+,';

/** The shortcuts the user can change. */
export type ShortcutTarget = 'sidebar' | 'layout' | 'switcher';

export const SHORTCUT_TARGETS: readonly ShortcutTarget[] = ['sidebar', 'layout', 'switcher'];

/** The shortcut a target has until the user changes it. */
export function defaultShortcut(target: ShortcutTarget, isMac: boolean): string {
  if (target === 'sidebar') return DEFAULT_SIDEBAR_SHORTCUT;
  if (target === 'layout') return DEFAULT_LAYOUT_SHORTCUT;
  return isMac ? DEFAULT_SWITCHER_SHORTCUT_MAC : DEFAULT_SWITCHER_SHORTCUT;
}

export const isShortcutTarget = (v: unknown): v is ShortcutTarget =>
  typeof v === 'string' && (SHORTCUT_TARGETS as readonly string[]).includes(v);

/**
 * What a capture is for: one of the three above, the shortcut of a saved layout, or (`draft`) that
 * of a layout about to be saved, which is only checked and handed back.
 */
export type CaptureTarget = ShortcutTarget | `saved:${string}` | 'draft';

export const layoutTarget = (id: string): CaptureTarget => `saved:${id}`;

/** The id of the layout a target is about, or null when it is one of the app's shortcuts. */
export const targetLayoutId = (target: CaptureTarget): string | null =>
  target.startsWith('saved:') ? target.slice('saved:'.length) : null;

export const isCaptureTarget = (v: unknown): v is CaptureTarget =>
  isShortcutTarget(v) || v === 'draft' || (typeof v === 'string' && /^saved:[\w-]{1,64}$/.test(v));

/** `CmdOrCtrl` is ⌘ on macOS, Ctrl elsewhere; `Ctrl` is the Control key (macOS only). */
const MODIFIER_ORDER = ['CmdOrCtrl', 'Ctrl', 'Alt', 'Shift'] as const;

const NAMED_KEYS = new Set([
  'Space',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Enter',
  'Up',
  'Down',
  'Left',
  'Right',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Plus',
  '-',
  '=',
  ',',
  '.',
  '/',
  ';',
  "'",
  '[',
  ']',
  '\\',
  '`',
]);

const isFunctionKey = (key: string): boolean => /^F([1-9]|1\d|2[0-4])$/.test(key);
const isKey = (key: string): boolean =>
  /^[A-Z0-9]$/.test(key) || isFunctionKey(key) || NAMED_KEYS.has(key);

/** Splits "CmdOrCtrl+Shift+B" into its modifiers and its key ("+" itself is spelled "Plus"). */
function splitAccelerator(value: string): { modifiers: string[]; key: string } | null {
  const parts = value.split('+');
  const key = parts.pop();
  return key ? { modifiers: parts, key } : null;
}

/**
 * True for a shortcut this app can register: modifiers in the canonical order, one key, and
 * something besides Shift (or a function key), so that typing never triggers it by accident.
 */
export function isAccelerator(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 40) return false;
  const parts = splitAccelerator(value);
  if (!parts || !isKey(parts.key)) return false;
  const known = MODIFIER_ORDER.filter((m) => parts.modifiers.includes(m));
  if (known.length !== parts.modifiers.length || known.join('+') !== parts.modifiers.join('+')) {
    return false;
  }
  return isFunctionKey(parts.key) || known.some((m) => m !== 'Shift');
}

/** The shortcuts already taken by the application menu, written the way `isAccelerator` does. */
export function reservedAccelerators(isMac: boolean): ReadonlySet<string> {
  const reserved = [
    ...Array.from({ length: MAX_ACCOUNT_SHORTCUTS }, (_, i) => `CmdOrCtrl+${i + 1}`),
    SETTINGS_SHORTCUT,
    'CmdOrCtrl+R',
    'CmdOrCtrl+Shift+F',
    'CmdOrCtrl+Plus',
    'CmdOrCtrl+=',
    'CmdOrCtrl+-',
    'CmdOrCtrl+0',
    'CmdOrCtrl+Alt+I',
    // standard edit and window menus
    'CmdOrCtrl+A',
    'CmdOrCtrl+C',
    'CmdOrCtrl+V',
    'CmdOrCtrl+X',
    'CmdOrCtrl+Z',
    'CmdOrCtrl+Shift+Z',
    'CmdOrCtrl+W',
    'CmdOrCtrl+M',
    'CmdOrCtrl+Q',
    ...(isMac ? ['CmdOrCtrl+Ctrl+F', 'CmdOrCtrl+H'] : ['F11']),
  ];
  return new Set(reserved);
}

/**
 * The accelerator that does the same thing the other way round (the switcher goes back with
 * Shift added), or null when the shortcut already uses Shift: it then has no way back.
 */
export function reverseAccelerator(accelerator: string): string | null {
  const parts = splitAccelerator(accelerator);
  if (!parts || parts.modifiers.includes('Shift')) return null;
  return [...parts.modifiers, 'Shift', parts.key].join('+');
}

/**
 * The keys (`KeyboardEvent.key` names) that are held while the shortcut is pressed, Shift left
 * out: letting go of one of them is what ends a switch (the way Alt+Tab ends on releasing Alt).
 */
export function heldKeys(accelerator: string, isMac: boolean): string[] {
  const keys = (splitAccelerator(accelerator)?.modifiers ?? []).flatMap((m) =>
    m === 'CmdOrCtrl'
      ? [isMac ? 'Meta' : 'Control']
      : m === 'Ctrl'
        ? ['Control']
        : m === 'Alt'
          ? ['Alt']
          : []
  );
  return [...new Set(keys)];
}

/** Every accelerator a shortcut registers in the menu: the switcher also takes its reverse. */
export function acceleratorsOf(target: ShortcutTarget, accelerator: string): string[] {
  if (target !== 'switcher') return [accelerator];
  const reverse = reverseAccelerator(accelerator);
  return reverse ? [accelerator, reverse] : [accelerator];
}

/** True when two shortcuts register an accelerator in common, so one would shadow the other. */
export function shortcutsClash(
  a: { target: ShortcutTarget; accelerator: string },
  b: { target: ShortcutTarget; accelerator: string }
): boolean {
  const mine = acceleratorsOf(a.target, a.accelerator);
  return acceleratorsOf(b.target, b.accelerator).some((x) => mine.includes(x));
}

/**
 * Whether `accelerator` cannot become the shortcut `target`: the menu already uses it (or, for the
 * switcher, its reverse), another shortcut of `current` does, or a saved layout does.
 */
export function acceleratorTaken(
  target: CaptureTarget,
  accelerator: string,
  current: Record<ShortcutTarget, string>,
  isMac: boolean,
  layouts: readonly { id: string; shortcut?: string }[] = []
): boolean {
  const mine = isShortcutTarget(target) ? acceleratorsOf(target, accelerator) : [accelerator];
  const reserved = reservedAccelerators(isMac);
  if (mine.some((a) => reserved.has(a))) return true;
  const layoutId = targetLayoutId(target);
  if (layouts.some((l) => l.id !== layoutId && l.shortcut && mine.includes(l.shortcut))) {
    return true;
  }
  return SHORTCUT_TARGETS.some(
    (other) =>
      other !== target && acceleratorsOf(other, current[other]).some((a) => mine.includes(a))
  );
}

/** The first free "⌘⌥n" (macOS) or "Ctrl+Shift+n" for a new layout, or null when all are taken. */
export function suggestLayoutShortcut(
  current: Record<ShortcutTarget, string>,
  layouts: readonly { id: string; shortcut?: string }[],
  isMac: boolean
): string | null {
  // Ctrl+Alt is AltGr on many Windows and Linux keyboards, hence Shift there.
  const prefix = isMac ? 'CmdOrCtrl+Alt+' : 'CmdOrCtrl+Shift+';
  for (let n = 1; n <= MAX_ACCOUNT_SHORTCUTS; n += 1) {
    const accelerator = `${prefix}${n}`;
    if (!acceleratorTaken('draft', accelerator, current, isMac, layouts)) return accelerator;
  }
  return null;
}

/** The bits of a keyboard event (renderer) or of an Electron `Input` (main) the capture needs. */
export interface KeyChord {
  /** Physical key ("KeyB", "Digit1", "F5", "ArrowUp"…): does not change with the layout. */
  code: string;
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

const CODE_KEYS: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Space: 'Space',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Enter: 'Enter',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
};

/**
 * The accelerator for a key press, or null while it is not a complete shortcut (only a modifier
 * is down, the key is not one we accept, or there is no modifier besides Shift).
 */
export function acceleratorFromChord(chord: KeyChord, isMac: boolean): string | null {
  const letter = /^Key([A-Z])$/.exec(chord.code)?.[1];
  const digit = /^Digit(\d)$/.exec(chord.code)?.[1];
  const key = letter ?? digit ?? (isFunctionKey(chord.code) ? chord.code : CODE_KEYS[chord.code]);
  if (!key) return null;
  // Off macOS the Windows / Super key is not a modifier we can register.
  if (!isMac && chord.meta) return null;
  const modifiers = [
    (isMac ? chord.meta : chord.ctrl) && 'CmdOrCtrl',
    isMac && chord.ctrl && 'Ctrl',
    chord.alt && 'Alt',
    chord.shift && 'Shift',
  ].filter(Boolean);
  const accelerator = [...modifiers, key === '+' ? 'Plus' : key].join('+');
  return isAccelerator(accelerator) ? accelerator : null;
}

const MAC_SYMBOLS: Record<string, string> = {
  CmdOrCtrl: '⌘',
  Ctrl: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Plus: '+',
  Backspace: '⌫',
  Delete: '⌦',
  Enter: '↩',
};

/** How the shortcut is written for the user: "⌘⇧B" on macOS, "Ctrl+Shift+B" elsewhere. */
export function formatAccelerator(accelerator: string, isMac: boolean): string {
  const parts = splitAccelerator(accelerator);
  if (!parts) return accelerator;
  const all = [...parts.modifiers, parts.key];
  if (isMac) return all.map((p) => MAC_SYMBOLS[p] ?? p).join('');
  return all.map((p) => (p === 'CmdOrCtrl' ? 'Ctrl' : p === 'Plus' ? '+' : p)).join('+');
}

/**
 * What is left to press once ⌘ / Ctrl is held: "⇧L" for `CmdOrCtrl+Shift+L`. A shortcut that does
 * not start with that key is written whole, since holding ⌘ / Ctrl would not be part of it.
 */
export function formatAcceleratorRest(accelerator: string, isMac: boolean): string {
  const parts = splitAccelerator(accelerator);
  if (!parts || parts.modifiers[0] !== 'CmdOrCtrl') return formatAccelerator(accelerator, isMac);
  return formatAccelerator([...parts.modifiers.slice(1), parts.key].join('+'), isMac);
}

/**
 * A shortcut in two parts, for sentences such as "hold ⌃, press Tab": the modifiers that stay down
 * (empty when the shortcut has none, a function key alone) and the key that is pressed.
 */
export function splitShortcut(accelerator: string, isMac: boolean): { held: string; key: string } {
  const parts = splitAccelerator(accelerator);
  if (!parts) return { held: '', key: accelerator };
  const held = parts.modifiers.length
    ? formatAccelerator([...parts.modifiers, 'X'].join('+'), isMac).slice(0, isMac ? -1 : -2)
    : '';
  return { held, key: formatAccelerator(parts.key, isMac) };
}

/** The shortcuts that cannot be changed, as the settings list them (see the application menu). */
export function fixedAccelerators(isMac: boolean) {
  return {
    accounts: ['CmdOrCtrl+1', `CmdOrCtrl+${MAX_ACCOUNT_SHORTCUTS}`],
    settings: [SETTINGS_SHORTCUT],
    reload: ['CmdOrCtrl+R'],
    zoom: ['CmdOrCtrl+Plus', 'CmdOrCtrl+-', 'CmdOrCtrl+0'],
    fullscreen: [isMac ? 'CmdOrCtrl+Ctrl+F' : 'F11'],
    devTools: ['CmdOrCtrl+Alt+I'],
  };
}
