// "Go to account n" shortcuts: ⌘1…⌘9 on macOS, Ctrl+1…9 elsewhere.
// Shared file: it must not import anything from Node or Electron.

/** Number of accounts reachable through a shortcut (the digits 1 to 9). */
export const MAX_ACCOUNT_SHORTCUTS = 9;

/** Shortcut text of the account at position `index` (0 = first), or null if it has none. */
export function accountShortcutLabel(index: number, isMac: boolean): string | null {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_ACCOUNT_SHORTCUTS) return null;
  return `${isMac ? '⌘' : 'Ctrl+'}${index + 1}`;
}

// Two shortcuts can be changed by the user: the one that switches the sidebar mode and the one
// that switches the layout (single account or grid). Each is an Electron accelerator
// ("CmdOrCtrl+Shift+B"), chosen in the settings and applied through the application menu, so it
// works whichever page has the focus. Modifiers are always written in the same order (see
// `MODIFIER_ORDER`), so that two spellings of one shortcut are the same string.

export const DEFAULT_SIDEBAR_SHORTCUT = 'CmdOrCtrl+Shift+B';
export const DEFAULT_LAYOUT_SHORTCUT = 'CmdOrCtrl+Shift+L';

/** The shortcuts the user can change. */
export type ShortcutTarget = 'sidebar' | 'layout';

export const SHORTCUT_TARGETS: readonly ShortcutTarget[] = ['sidebar', 'layout'];

export const DEFAULT_SHORTCUTS: Record<ShortcutTarget, string> = {
  sidebar: DEFAULT_SIDEBAR_SHORTCUT,
  layout: DEFAULT_LAYOUT_SHORTCUT,
};

export const isShortcutTarget = (v: unknown): v is ShortcutTarget =>
  typeof v === 'string' && (SHORTCUT_TARGETS as readonly string[]).includes(v);

/** The other changeable shortcut: two shortcuts may never be the same. */
export const otherShortcutTarget = (target: ShortcutTarget): ShortcutTarget =>
  target === 'sidebar' ? 'layout' : 'sidebar';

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
    'CmdOrCtrl+,',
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
    // next / previous account: Control+Tab everywhere (Ctrl is the "primary" key off macOS)
    ...(isMac
      ? ['Ctrl+Tab', 'Ctrl+Shift+Tab', 'CmdOrCtrl+Ctrl+F', 'CmdOrCtrl+H']
      : ['CmdOrCtrl+Tab', 'CmdOrCtrl+Shift+Tab', 'F11']),
  ];
  return new Set(reserved);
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
