// Which icon the app shows: the real one in a package, a different one (the same mark with a
// "DEV" pill) when it runs from source (`yarn dev`, `yarn start`), so the two cannot be mixed up
// in the Dock, the taskbar or the window switcher. Pure functions (no dependency on Electron):
// testable without launching the app.

/** Window and taskbar icon when run from source on Windows and Linux (512 px). */
export const DEV_ICON = 'icon-dev.png';
/** Dock icon when run from source on macOS (1024 px, with the margin macOS expects). */
export const DEV_MAC_ICON = 'icon-mac-dev.png';

/**
 * The icon file (in `resources/`) for the window, or null to keep the platform's own: macOS takes
 * the icon from the app bundle, and the Dock icon is set apart (see `dockIconFile`).
 */
export function windowIconFile(platform: string, packaged: boolean): string | null {
  if (platform === 'darwin') return null;
  if (!packaged) return DEV_ICON;
  return platform === 'win32' ? 'icon.ico' : 'icon.png';
}

/**
 * The icon file (in `resources/`) to put in the macOS Dock, or null to leave it alone. A package
 * has its icon in the bundle; run from source, the Dock would show Electron's own icon.
 */
export function dockIconFile(platform: string, packaged: boolean): string | null {
  return platform === 'darwin' && !packaged ? DEV_MAC_ICON : null;
}
