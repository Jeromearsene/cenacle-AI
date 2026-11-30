// Width of the sidebar: the user can drag it wider or narrower; the choice is kept between
// launches (see PersistedState.sidebarW). Pure, so the main process, the interface and the tests
// share the same bounds.

/** Width (px) on first launch, and what a double-click on the resize handle restores. */
export const SIDEBAR_DEFAULT_W = 220;
/** Narrower than this and an account name has nowhere to go. */
export const SIDEBAR_MIN_W = 180;
/** Wider than this and the sidebar starts eating into the grid for no good reason. */
export const SIDEBAR_MAX_W = 420;

export const clampSidebarW = (w: number): number =>
  Math.round(Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, w)));

// The three ways of showing the sidebar. The shortcut (see shared/shortcuts.ts) goes through them
// in this order, then starts again.

/** `full`: icons, names and controls. `icons`: a narrow rail of icons. `hidden`: nothing at all. */
export type SidebarMode = 'full' | 'icons' | 'hidden';

export const SIDEBAR_MODES: readonly SidebarMode[] = ['full', 'icons', 'hidden'];

export const isSidebarMode = (v: unknown): v is SidebarMode =>
  typeof v === 'string' && (SIDEBAR_MODES as readonly string[]).includes(v);

/** Width (px) of the icon rail: wide enough for the three macOS window buttons above it. */
export const SIDEBAR_ICONS_W = 72;

/** The mode the shortcut switches to from `mode`. */
export const nextSidebarMode = (mode: SidebarMode): SidebarMode =>
  SIDEBAR_MODES[(SIDEBAR_MODES.indexOf(mode) + 1) % SIDEBAR_MODES.length] ?? 'full';

/** What the sidebar takes of the window in `mode`; `fullW` is the width the user dragged it to. */
export const sidebarWidthFor = (mode: SidebarMode, fullW: number): number =>
  mode === 'full' ? fullW : mode === 'icons' ? SIDEBAR_ICONS_W : 0;
