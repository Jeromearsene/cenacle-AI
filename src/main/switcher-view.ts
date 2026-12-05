// The account switcher's panel and the keys that drive it, on the Electron side: the panel is the
// interface's own page, in a transparent view above the service pages (which are native views
// too, so nothing drawn in the window's page could cover them). What a switch is, and what each
// key means, is in switcher-session.ts.

import path from 'node:path';
import { app, type BrowserWindow, ipcMain, type WebContents, WebContentsView } from 'electron';
import { reverseAccelerator } from '../shared/shortcuts';
import type { SwitcherPanel } from '../shared/switcher';
import type { PublicState } from '../shared/types';
import { createSwitcherSession, switcherKey } from './switcher-session';

/** What the switcher needs from the rest of the main process. */
export interface SwitcherHost {
  window(): BrowserWindow | null;
  isMac: boolean;
  /** The shortcut that starts a switch. */
  shortcut(): string;
  publicState(): PublicState;
  /** A dialog, a drag or a shortcut being captured: not the moment to start a switch. */
  blocked(): boolean;
  /** The accounts in the order a switch goes through them. */
  sequence(): string[];
  activeId(): string;
  /** Goes to an account. */
  goTo(id: string): void;
  /** Gives the focus back to the page of the active account. */
  focusActive(): void;
}

export interface Switcher {
  /** Listens to the keys that go to a page: the ones that start, move and end a switch. */
  track(wc: WebContents): void;
  /** Fits the panel's view to the window. */
  layout(): void;
  /** The state changed: the panel, if it is open, shows it. */
  notify(state: PublicState): void;
  /** Is this the panel's page? */
  owns(wc: WebContents): boolean;
  /** Ends the switch under way, if any, without going anywhere. */
  cancel(): void;
  /** The window is gone. */
  dispose(): void;
}

export function createSwitcher(host: SwitcherHost): Switcher {
  let view: WebContentsView | null = null;
  let current: SwitcherPanel | null = null;

  const owns = (wc: WebContents) => view !== null && wc === view.webContents;

  function ensureView(win: BrowserWindow): WebContentsView {
    if (view && !view.webContents.isDestroyed()) return view;
    const created = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    created.setBackgroundColor('#00000000');
    created.setVisible(false);
    const wc = created.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    // The mouse may have given it the focus: the keys that end the switch must still be heard.
    track(wc);
    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (!app.isPackaged && devUrl) void wc.loadURL(`${devUrl}#switcher`);
    else void wc.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: 'switcher' });
    win.contentView.addChildView(created);
    view = created;
    return created;
  }

  function layout(): void {
    const win = host.window();
    if (!win || win.isDestroyed() || !view) return;
    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: 0, width, height });
  }

  const session = createSwitcherSession({
    onPanel(panel) {
      const win = host.window();
      if (!win || win.isDestroyed()) return;
      const shown = ensureView(win);
      current = panel;
      if (!shown.getVisible()) {
        // Added again, it goes back above every service page, whenever those were created.
        win.contentView.addChildView(shown);
        layout();
        shown.setVisible(true);
        shown.webContents.send('state', host.publicState());
        // The arrows and the mouse are for the panel, not for the page behind it.
        shown.webContents.focus();
      }
      shown.webContents.send('switcher-panel', panel);
    },
    onHide() {
      current = null;
      if (view && !view.webContents.isDestroyed()) {
        view.setVisible(false);
        view.webContents.send('switcher-panel', null);
      }
      host.focusActive();
    },
    onCommit(id) {
      if (id !== host.activeId()) host.goTo(id);
    },
  });

  function track(wc: WebContents): void {
    wc.on('before-input-event', (event, input) => {
      const win = host.window();
      if (!win || win.isDestroyed()) return;
      const active = session.active;
      if (!active && host.blocked()) return;
      const accelerator = host.shortcut();
      const key = switcherKey(input, {
        accelerator,
        reverse: reverseAccelerator(accelerator),
        isMac: host.isMac,
        active,
        fromPanel: owns(wc),
      });
      if (!key) return;
      if (key.action === 'press') {
        if (!active) {
          // A key held down from a switch that was cancelled does not start another one, and
          // there is nowhere to go with a single account.
          if (input.isAutoRepeat) return;
          const ids = host.sequence();
          if (ids.length < 2) return;
          // The panel's page loads while the delay runs, so that it is there when it is due.
          ensureView(win);
          session.press(ids, host.activeId(), key.step);
        } else {
          session.press([], host.activeId(), key.step);
        }
        // The key is not kept from the page, nor the menu: Chromium would drop the release of
        // the held key that follows (see `switcherKey`). The menu item ignores the shortcut.
      } else if (key.action === 'commit') {
        session.commit();
        if (input.type === 'keyDown') event.preventDefault();
      } else {
        session.cancel();
        event.preventDefault();
      }
    });
  }

  /** An IPC call that only the switcher panel may make. */
  function handle(channel: string, fn: (...args: unknown[]) => unknown): void {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!view || event.sender !== view.webContents) throw new Error('IPC rejected');
      return fn(...args);
    });
  }
  handle('switcher:getPanel', () => current);
  handle('switcher:select', (id) => {
    if (typeof id === 'string') session.select(id);
  });
  handle('switcher:commit', (id) => {
    if (typeof id !== 'string') return;
    session.select(id);
    session.commit();
  });
  handle('switcher:cancel', () => session.cancel());

  return {
    track,
    layout,
    notify(published) {
      if (view?.getVisible()) view.webContents.send('state', published);
    },
    owns,
    cancel: () => session.cancel(),
    dispose() {
      session.cancel();
      view = null;
    },
  };
}
