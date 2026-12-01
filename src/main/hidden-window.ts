// The window a message is sent from (see auto-send.ts): a real browser window that is never shown,
// in the account's own session, so the page is signed in as the account is and the service sees
// what it sees when a person types.
//
// A window and not a view that is never attached: a page that is not on screen is not given the
// keyboard, and typing is the whole point.
import { BrowserWindow } from 'electron';
import type { PageDriver } from './auto-send';

// Chromium's "navigation cancelled" error: a page that redirects while it loads (a sign-in
// redirect, a client-side route) cancels the first load. The page goes on loading: not a failure.
const ERR_ABORTED = -3;

const open = new Set<BrowserWindow>();

/** Opens a hidden window in the session of `partition`, and gives the way to drive it. */
export function createHiddenPage({
  partition,
  userAgent,
}: {
  partition: string;
  userAgent?: string;
}): PageDriver {
  const win = new BrowserWindow({
    show: false,
    width: 1100,
    height: 800,
    skipTaskbar: true,
    webPreferences: {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Nobody looks at it: its timers must still run at full speed.
      backgroundThrottling: false,
    },
  });
  open.add(win);
  win.on('closed', () => open.delete(win));
  const wc = win.webContents;
  if (userAgent) wc.setUserAgent(userAgent);
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  return {
    async load(url) {
      try {
        await wc.loadURL(url);
      } catch (err) {
        if ((err as { errno?: number }).errno !== ERR_ABORTED) throw err;
      }
    },
    run: (script) => wc.executeJavaScript(script),
    currentUrl: () => wc.getURL(),
    focus: () => wc.focus(),
    insertText: (text) => {
      void wc.insertText(text).catch(() => {});
    },
    pressEnter({ shift = false } = {}) {
      const modifiers: ('shift' | 'control')[] = shift ? ['shift'] : [];
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter', modifiers });
      wc.sendInputEvent({ type: 'char', keyCode: '\r', modifiers });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter', modifiers });
    },
    close() {
      if (!win.isDestroyed()) win.destroy();
    },
  };
}

/** Throws every hidden window away (the app quits, or its window closed). */
export function closeHiddenPages(): void {
  for (const win of [...open]) if (!win.isDestroyed()) win.destroy();
}
