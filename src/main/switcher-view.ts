// The account switcher's panel and the keys that drive it, on the Electron side: the panel is the
// interface's own page, in a transparent view above the service pages (which are native views
// too, so nothing drawn in the window's page could cover them). What a switch is, and what each
// key means, is in switcher-session.ts.

import path from 'node:path';
import {
  app,
  type BrowserWindow,
  ipcMain,
  type WebContents,
  WebContentsView,
  webContents,
} from 'electron';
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
  /** Goes to an account; false when there is no such account (it was just removed, say). */
  goTo(id: string): boolean;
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
  /** Is a switch under way (the panel may not be shown yet)? */
  active(): boolean;
  /** Ends the switch under way, if any, without going anywhere. */
  cancel(): void;
  /** The window is gone. */
  dispose(): void;
}

/** How long the panel's page is kept once a switch is over: it takes as much memory as a page. */
const IDLE_MS = 2 * 60_000;

export function createSwitcher(host: SwitcherHost, { idleMs = IDLE_MS } = {}): Switcher {
  let view: WebContentsView | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let current: SwitcherPanel | null = null;
  // The page that had the focus when the switch began: it gets it back if nothing is gone to.
  let before: WebContents | null = null;

  const owns = (wc: WebContents) => view !== null && wc === view.webContents;

  /** The panel's page is made again by the next switch, whose delay covers its loading. */
  function release(): void {
    idleTimer = null;
    const gone = view;
    view = null;
    if (!gone) return;
    host.window()?.contentView.removeChildView(gone);
    if (!gone.webContents.isDestroyed()) gone.webContents.close();
  }

  function ensureView(win: BrowserWindow): WebContentsView {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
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
    // A panel whose page crashed shows nothing: end the switch (it would only wait for a click
    // on a blank view) and make another page for the next one.
    wc.on('render-process-gone', () => {
      if (view !== created) return;
      const gone = view;
      view = null;
      session.cancel();
      host.window()?.contentView.removeChildView(gone);
    });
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
    },
    onEnd(committed) {
      // The page was made by the press, so it is there after a quick press too: the panel may
      // never have been shown, and it must go all the same.
      if (view && !idleTimer) { idleTimer = setTimeout(release, idleMs); idleTimer.unref?.(); }
      // Going to an account gives it the focus (see `onCommit`): nowhere else to put it.
      if (!committed) restoreFocus();
    },
    onCommit(id) {
      // Staying where it is, or the account is gone: the keys are back where they were.
      if (id === host.activeId() || !host.goTo(id)) restoreFocus();
      before = null;
    },
  });

  /** Where the keys were: the page that had the focus, which is not always the active account's. */
  function restoreFocus(): void {
    const page = before;
    before = null;
    if (page && !page.isDestroyed() && !owns(page)) page.focus();
    else host.focusActive();
  }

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
          before = webContents.getFocusedWebContents();
          session.press(ids, host.activeId(), key.step);
        } else {
          session.press([], host.activeId(), key.step);
        }
        // The key is not kept from the page, nor the menu: Chromium would drop the release of
        // the held key that follows (see `switcherKey`). The menu item ignores the shortcut.
      } else if (key.action === 'go') {
        // Nothing to hold, so nothing to wait for: straight to the account, and the key is not
        // the page's (there is no release to lose here).
        if (!input.isAutoRepeat && !active) {
          const ids = host.sequence();
          if (ids.length >= 2) {
            session.press(ids, host.activeId(), key.step);
            session.commit();
          }
        }
        event.preventDefault();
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
  // A tile that was clicked as its account left the list goes nowhere (not to the selected one).
  handle('switcher:commit', (id) => {
    if (typeof id === 'string' && session.select(id)) session.commit();
  });
  handle('switcher:cancel', () => session.cancel());

  return {
    track,
    layout,
    notify(published) {
      // Accounts may come and go while the panel is open.
      if (session.active) session.update(host.sequence());
      if (view?.getVisible()) view.webContents.send('state', published);
    },
    owns,
    active: () => session.active,
    cancel: () => session.cancel(),
    dispose() {
      session.cancel();
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
      const gone = view;
      view = null;
      if (gone && !gone.webContents.isDestroyed()) gone.webContents.close();
    },
  };
}
