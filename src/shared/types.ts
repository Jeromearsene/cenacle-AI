// Types shared between the main process, the preload and the interface.
// Types only: this file must not import anything from Node or Electron.
import type { Area, Divider, DropZone, GridNode } from './grid';
import type { Locale } from './i18n';
import type { SavedLayout } from './layouts';
import type { ResourceUsage } from './metrics';
import type { AccountNotifications, NotificationKey, NotificationSettings } from './notifications';
import type { PinnedConversation } from './pinned';
import type { QuotaInfo, QuotaSession, SavedUsage } from './quota';
import type { ArmedResume, ResumeMode, ResumeStage } from './resume';
import type { SearchResultEvent, SearchTarget } from './search';
import type { CaptureTarget, ShortcutTarget } from './shortcuts';
import type { SidebarMode } from './sidebar';
import type { SwitcherOrder, SwitcherPanel } from './switcher';

export type Layout = 'single' | 'grid';

/** 'system' follows the OS light/dark setting. */
export type Theme = 'light' | 'dark' | 'system';

export const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark' || v === 'system';

/** How turning the wake on went: done, the password prompt was closed, or it did not work. */
export type WakeOutcome = 'ok' | 'cancelled' | 'failed';

/** Longest message that can be scheduled (characters). */
export const MAX_SCHEDULED_LENGTH = 2000;

/** A message the user wrote for an account, to be sent once, when its usage window ends. */
export interface ScheduledMessage {
  text: string;
  /** The conversation it goes to, or null for a new one. */
  url: string | null;
}

export interface Account {
  id: string;
  name: string;
  color: string;
  /** Service identifier (see providers.ts). */
  provider: string;
  /** Address of the conversation the account was on, reopened at the next launch. */
  lastUrl?: string;
  /** The user closed the side panel of the service's page: it is closed again when reloaded. */
  sidePanelClosed?: boolean;
  /** The user asked not to be offered to set up the service's own notifications again. */
  pushHintDismissed?: boolean;
  /**
   * Say hello when a usage window ends, so the next one starts by itself (see
   * main/auto-greeting.ts). Only for services that can be written to from a hidden page.
   */
  autoGreeting?: boolean;
  /** What this account does when the limit interrupts an answer; absent: the global choice. */
  resumeMode?: ResumeMode;
  /** Where this account departs from the common notification choice. */
  notifications?: AccountNotifications;
}

/** `manual`: the order of the accounts as they are (shortcuts follow it). `provider`: grouped by service. */
export type AccountSort = 'manual' | 'provider';

/** How the sidebar lists accounts: kept between launches. */
export interface AccountView {
  /** A service id to list alone, or null for every service. */
  filter: string | null;
  sort: AccountSort;
  /** Service ids, in the order the user gave their groups. Absent: the order of the service list. */
  groups?: string[];
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What is written to state.json. */
export interface PersistedState {
  version: 6;
  accounts: Account[];
  activeId: string;
  layout: Layout;
  accountView: AccountView;
  /** Icon of each service (data URL), learned from the service's pages. */
  providerIcons: Record<string, string>;
  /** The grid mode layout; null until it is first shown (then every account is in it). */
  grid: GridNode | null;
  /** The pinned conversations (see shared/pinned.ts), in the order they were pinned. */
  pinned: PinnedConversation[];
  /** The library of saved grid layouts, in the order the user sees it. */
  layouts: SavedLayout[];
  /** The layout saved or shown last: the one a changed grid can be written back to. */
  currentLayout: string | null;
  bounds: Bounds | null;
  maximized: boolean;
  fullscreen: boolean;
  /** Manual language override; null follows the system language. */
  localeOverride: Locale | null;
  theme: Theme;
  /** Width of the sidebar (px), dragged by the user; see shared/sidebar.ts for the bounds. */
  sidebarW: number;
  /** How the sidebar is shown (see shared/sidebar.ts); `sidebarW` is the width of `full`. */
  sidebarMode: SidebarMode;
  /** Accelerator that switches the sidebar mode (see shared/shortcuts.ts). */
  sidebarShortcut: string;
  /** Accelerator that switches between a single account and the grid. */
  layoutShortcut: string;
  /** Accelerator that goes to the next account (with Shift added: the previous one). */
  switcherShortcut: string;
  /** The order that shortcut goes through the accounts in. */
  switcherOrder: SwitcherOrder;
  /** The accounts that were active, the most recent first (see `touchRecent`). */
  recent: string[];
  /** What the usage tracker keeps between launches, by account id (see main/quota.ts). */
  usage: Record<string, SavedUsage>;
  /** The conversation each account's greeting goes to, by account id (always the same one). */
  greetingChats: Record<string, string>;
  /** The message waiting for the end of the usage window of each account, by account id. */
  scheduled: Record<string, ScheduledMessage>;
  /** What every account does when the limit interrupts an answer, unless it says otherwise. */
  resumeMode: ResumeMode;
  /** What a resume writes; empty: the default text of the interface language. */
  resumeText: string;
  /** The resumes waiting for the end of the usage window, by account id. */
  resumes: Record<string, ArmedResume>;
  /** Wake the Mac from sleep for the end of a usage window (see main/wake.ts). */
  wakeMac: boolean;
  /** Which notifications are shown, for every account (see shared/notifications.ts). */
  notifications: NotificationSettings;
}

/** Position of a cell (header + service view below it), in window pixels. */
export interface Rect {
  id: string;
  x: number;
  y: number;
  width: number;
  /** Total height, header included. */
  height: number;
  /** Height above the service view: the header, and the strip that offers a resume if any. */
  headerH: number;
  /** Height of that strip, the lower part of `headerH` (0 when there is none). */
  stripH: number;
}

export interface ProviderInfo {
  id: string;
  label: string;
  /** The service's own icon, once known (a data URL). */
  icon?: string;
  /** Accounts of this service can say hello by themselves (see `Account.autoGreeting`). */
  autoSend?: true;
  /** The usage limit of this service's accounts is followed. */
  usageBanner?: true;
  /** This service's own search has no stable, direct URL to a result (see shared/pinned.ts): a
   * conversation of its accounts can never be pinned. Only Perplexity, for now. */
  noPin?: true;
  /** The service's own notifications reach the app through a push subscription it makes. */
  webPush?: true;
}

/** What the interface receives from the main process. */
export interface LandmarkAlert {
  /** The host of the service, e.g. claude.ai. */
  site: string;
  /** When the box was taken as gone (epoch milliseconds). */
  since: number;
  /** The user asked not to be warned. */
  dismissed: boolean;
}

export interface PublicState {
  appName: string;
  /** Interface language actually in use (the override, or the resolved system language). */
  locale: Locale;
  /** The user's choice: null means "follow the system language". */
  localeOverride: Locale | null;
  theme: Theme;
  providers: ProviderInfo[];
  /** The colors an account can be given, in the order they are offered. */
  palette: string[];
  accounts: Account[];
  activeId: string;
  /** Accounts that raised a notification nobody has looked at yet. */
  unread: string[];
  layout: Layout;
  accountView: AccountView;
  rects: Rect[];
  /** Resize handles between the cells (grid mode only). */
  dividers: Divider[];
  /** The grid tree (grid mode only) and the area its cells are drawn in. */
  grid: GridNode | null;
  area: Area;
  /** The pinned conversations (see shared/pinned.ts), in the order they were pinned. */
  pinned: PinnedConversation[];
  /** The saved grid layouts (see shared/layouts.ts). */
  layouts: SavedLayout[];
  /** The layout saved or shown last (see `layoutStatus`). */
  currentLayout: string | null;
  /** Width the sidebar takes right now (px): 0 when hidden, the rail's width in `icons` mode. */
  sidebarW: number;
  sidebarMode: SidebarMode;
  /** Accelerator that switches the sidebar mode, as written in the application menu. */
  sidebarShortcut: string;
  /** Accelerator that switches between a single account and the grid, written the same way. */
  layoutShortcut: string;
  /** Accelerator that goes to the next account, written the same way. */
  switcherShortcut: string;
  /** The order that shortcut goes through the accounts in. */
  switcherOrder: SwitcherOrder;
  /** The window is in full screen (on macOS, the window buttons are then hidden). */
  fullscreen: boolean;
  /** Accounts whose usage limit is close or reached, by account id. */
  quotas: Record<string, QuotaInfo>;
  /**
   * Accounts with a usage window whose end is deduced (the first message after a reset), by
   * account id. An account in `quotas` has the exact time from the page: that one wins.
   */
  sessions: Record<string, QuotaSession>;
  /** Which notifications are shown, for every account. */
  notifications: NotificationSettings;
  /**
   * The accounts the app holds a push subscription for (the service's own notifications reach
   * them), by account id, with when a message last came (epoch milliseconds) or null.
   */
  push: Record<string, { lastAt: number | null }>;
  /** The accounts a strip offers to set up the service's own notifications for. */
  pushHints: string[];
  /** Accounts whose message box is no longer found on their service's page, by account id. */
  landmarks: Record<string, LandmarkAlert>;
  /** A newer version of the app, when one is known. */
  updateVersion: string | null;
  /** Accounts with a message waiting for the end of their usage window, by account id. */
  scheduled: Record<string, { text: string; newChat: boolean }>;
  /** Accounts interrupted by the limit: a resume offered to the user, or armed; by account id. */
  resumes: Record<string, ResumeStage>;
  /** What every account does when the limit interrupts an answer, and what it then writes. */
  resume: { mode: ResumeMode; text: string };
  /** Waking the Mac from sleep for the end of a usage window. */
  wake: {
    /** The computer can do it (a Mac). */
    supported: boolean;
    enabled: boolean;
    /** The administrator rule that allows it is in place. */
    allowed: boolean;
    /** The moment the Mac is set to wake for, if any (epoch milliseconds). */
    at: number | null;
  };
}

/** The outcome of a shortcut capture (see `MultiApi.captureShortcut`), for the shortcut `target`. */
export type ShortcutCapture = { target: CaptureTarget } & (
  | { status: 'saved'; accelerator: string }
  | { status: 'cancelled' }
  /** Not a usable shortcut (for example a letter alone): keep capturing. */
  | { status: 'invalid' }
  /** Already used by the application menu or by the other shortcut: keep capturing. */
  | { status: 'taken'; shortcut: string }
);

/** API exposed by the preload as `window.multi`. */
/** An entry of the diagnostics journal, ready to be shown. */
export interface JournalLine {
  /** Stays the same for as long as the entry is kept. */
  id: number;
  /** Epoch milliseconds. */
  at: number;
  /** `[account]`, or `[app]`. */
  who: string;
  event: string;
  /** `key=value ...`, empty when there is none. */
  detail: string;
}

export interface MultiApi {
  platform: string;
  getState(): Promise<PublicState>;
  addAccount(providerId: string): Promise<string>;
  selectAccount(id: string): Promise<boolean>;
  /** Selects an account and puts its page on screen, leaving a grid it is not in for the single
   * view. False when the account does not exist. */
  revealAccount(id: string): Promise<boolean>;
  renameAccount(id: string, name: string): Promise<boolean>;
  /** Gives an account another color (`#rrggbb`). False when it cannot be done. */
  setAccountColor(id: string, color: string): Promise<boolean>;
  /** Ticks or unticks the automatic greeting of an account. False when it cannot be done. */
  setAutoGreeting(id: string, enabled: boolean): Promise<boolean>;
  /**
   * Schedules a message for an account, in the conversation its page shows (a new one if it shows
   * none), or removes it when `text` is null. False when it cannot be done.
   */
  setScheduledMessage(id: string, text: string | null): Promise<boolean>;
  /** Cancels the message scheduled for an account, keeping it for `restoreScheduledMessage`. */
  cancelScheduledMessage(id: string): Promise<boolean>;
  /**
   * Gives back the message that was cancelled last for an account, as it was. False when there is
   * none, or when another one was scheduled since.
   */
  restoreScheduledMessage(id: string): Promise<boolean>;
  /**
   * Chooses what an account does when the limit interrupts an answer (`id`), or what every account
   * does unless it says otherwise (`id` null). A null `mode` gives an account back the global one.
   */
  setResumeMode(id: string | null, mode: ResumeMode | null): Promise<boolean>;
  /**
   * Shows or hides one kind of notification (`all`: every kind), for every account (`id` null)
   * or for one. An account set as the others follows them again.
   */
  setNotification(id: string | null, key: NotificationKey, shown: boolean): Promise<boolean>;
  /** Sets what a resume writes; empty gives back the default text. False when it is too long. */
  setResumeText(text: string): Promise<boolean>;
  /**
   * Accepts the resume offered to an account, or turns on again one that was turned off. With `replaceScheduled`, the message scheduled for it
   * is cancelled (it can be restored) so that the resume goes out instead.
   */
  acceptResume(id: string, replaceScheduled: boolean): Promise<boolean>;
  /**
   * Turns off the resume offered to an account, or the one that is armed. It can be turned on again
   * with `acceptResume` until the limit is lifted.
   */
  dismissResume(id: string): Promise<boolean>;
  /** "Do not ask again" on the strip that offers to set up an account's own notifications. */
  dismissPushHint(id: string): Promise<boolean>;
  /** "Ignore" on the warning about a page that changed, for every account of that service. */
  dismissLandmarkAlert(id: string): Promise<boolean>;
  /** Copies the short diagnostic of what is missing on the pages. */
  copyLandmarkReport(): Promise<void>;
  /** Opens the page the newer version is downloaded from. */
  openUpdatePage(): Promise<void>;
  /**
   * Turns the wake from sleep on or off. Turning it on the first time asks macOS for an
   * administrator password, once, to allow it.
   */
  setWakeMac(enabled: boolean): Promise<WakeOutcome>;
  /** Takes the administrator rule away again (asks for the password). */
  removeWakePermission(): Promise<boolean>;
  /** Tries a system and a web notification, and says in a dialog what happened to each. */
  testNotifications(): Promise<void>;
  /**
   * Saves the diagnostics journal of the last seven days as a text file in the Downloads folder.
   * Returns the file's path, or null when it could not be saved. It holds what was decided about
   * usage windows and scheduled messages, never their text.
   */
  exportDiagnostics(): Promise<string | null>;
  /** Puts in the clipboard the same text as the exported file. */
  copyDiagnostics(): Promise<void>;
  /** The entries of the diagnostics journal, oldest first. */
  getDiagnostics(): Promise<JournalLine[]>;
  /** The journal has new entries: ask for them again. */
  onDiagnosticsChanged(cb: () => void): () => void;
  removeAccount(id: string): Promise<boolean>;
  /** Moves an account just before (or, with `after`, just after) another one in the list. */
  moveAccount(id: string, targetId: string, after: boolean): Promise<boolean>;
  /** Moves the group of a service just before (or, with `after`, just after) another one. */
  moveGroup(providerId: string, targetId: string, after: boolean): Promise<boolean>;
  setLayout(mode: Layout): Promise<void>;
  /** Filters and groups the accounts of the sidebar (kept between launches). */
  setAccountView(view: AccountView): Promise<void>;
  /**
   * Drops a leaf — an account or a pinned conversation (see shared/pinned.ts) — on a cell of the
   * grid: next to it (an edge) or in its place (center).
   */
  placeLeaf(id: string, targetId: string, zone: DropZone): Promise<void>;
  /** Equal sizes for the whole grid, or for the split found at `path`. */
  equalizeGrid(path?: number[]): Promise<void>;
  /** Takes a leaf — an account or a pinned conversation — out of the grid (it stays in the sidebar). */
  removeFromGrid(id: string): Promise<void>;
  /** Sets the share of child `index` of the split found at `path`. */
  resizeGrid(path: number[], index: number, size: number): Promise<void>;
  /** Saves the grid on screen under `name`; its id, or null when nothing was saved. */
  saveLayout(name: string, shortcut?: string): Promise<string | null>;
  /** Shows the grid with a saved layout; false when the window is too small for it. */
  showLayout(id: string): Promise<boolean>;
  renameLayout(id: string, name: string): Promise<void>;
  /** Saves the grid on screen in place of what a layout held. */
  updateLayout(id: string): Promise<void>;
  duplicateLayout(id: string, name: string): Promise<void>;
  /** Deletes a layout, after asking to confirm. */
  /** Takes the shortcut of a layout away (it gets one through `captureShortcut`). */
  removeLayoutShortcut(id: string): Promise<void>;
  removeLayout(id: string): Promise<void>;
  /** Sets the width of the sidebar (px), clamped to its bounds and kept between launches. */
  resizeSidebar(width: number): Promise<void>;
  /** Resets the sidebar to its default width, with the same glide as `equalizeGrid`. */
  resetSidebar(): Promise<void>;
  /** Shows the sidebar in this mode (kept between launches). */
  setSidebarMode(mode: SidebarMode): Promise<void>;
  /** Goes to the next mode: full, icons, hidden, then full again. */
  cycleSidebarMode(): Promise<void>;
  /** Sets the order the shortcut to the next account goes through the accounts in. */
  setSwitcherOrder(order: SwitcherOrder): Promise<void>;
  /**
   * Starts or stops capturing the next key combination as the shortcut `target`. While capturing,
   * the menu shortcuts are off (a press must not reload a page or close the window), and the
   * outcome comes back through `onShortcutCapture`.
   */
  captureShortcut(target: CaptureTarget, active: boolean): Promise<void>;
  /** Restores the default of the shortcut `target`. */
  resetShortcut(target: ShortcutTarget): Promise<void>;
  /** A key combination was captured: it became the shortcut, or it was refused (and why). */
  onShortcutCapture(cb: (result: ShortcutCapture) => void): () => void;
  /** True while the interface is dragging or resizing: the service pages are hidden meanwhile. */
  setDragging(active: boolean): Promise<void>;
  setLocale(pref: Locale | 'system'): Promise<void>;
  setTheme(pref: Theme): Promise<void>;
  /** True while the Settings dialog is open: the service pages are hidden meanwhile (see
   * `setDragging` above — same reason: they are native views stacked above this page). */
  setSettingsOpen(open: boolean): Promise<void>;
  reloadAccount(id: string): Promise<void>;
  onState(cb: (state: PublicState) => void): () => void;
  onRenameRequest(cb: (id: string) => void): () => void;
  /** True while the shortcut key (⌘ / Ctrl) is held. */
  onShortcutHint(cb: (visible: boolean) => void): () => void;
  /** Memory and CPU of each account's page (and of everything shared), right now. */
  getResourceUsage(): Promise<ResourceUsage>;
  /** The "Resource usage" menu entry was chosen: show or hide the panel. */
  onResourceUsageToggle(cb: () => void): () => void;
  /** The ⌘, / Ctrl, shortcut or the "Settings" menu item was used. */
  onOpenSettings(cb: () => void): () => void;
  /**
   * Runs `query` against every account's own search, live (see search-drive.ts). Returns right
   * away with a generation number: results arrive one account at a time through
   * `onSearchResult`, each tagged with this same number, so a reply to an older, already-replaced
   * query can be told apart from the current one and ignored.
   */
  search(query: string): Promise<number>;
  /** True while the global-search panel is open: the service pages are hidden meanwhile, the same
   * reason as `setSettingsOpen` — both are native views stacked above this page. */
  setSearchOpen(open: boolean): Promise<void>;
  /** One account's search settled (or could not be driven this time) — see SearchResultEvent. */
  onSearchResult(cb: (result: SearchResultEvent) => void): () => void;
  /** The ⌘⇧F / Ctrl+Shift+F shortcut or the "Search all spaces" menu item was used. */
  onOpenSearch(cb: () => void): () => void;
  /**
   * Opens a search hit's own conversation: brings that account's page to the front, then either
   * navigates it straight to the hit's URL, or — for a `replay` target, which has none — reopens
   * that account's own search, retypes `query` (the one that found this hit), and clicks through
   * to it there. `query` is the hit's own query, not necessarily the panel's current one (the
   * person may have kept typing since). False if it could not be opened at all.
   */
  openSearchHit(accountId: string, target: SearchTarget, query: string): Promise<boolean>;
  /**
   * Pins a conversation found by search, within its own account's session (see
   * shared/pinned.ts) — the id of the new pin, or null when it couldn't be (the account is gone,
   * the target isn't a direct `url` one — Perplexity's search has none — or the library is full).
   */
  addPinned(accountId: string, title: string, target: SearchTarget): Promise<string | null>;
  /**
   * Pins the conversation an account's own page is on right now, the same way `addPinned` pins
   * one found by search. Null for the same reasons, or if that account's page has none open.
   */
  pinActiveConversation(accountId: string): Promise<string | null>;
  /** Un-pins a conversation — also out of the grid, if it was dragged there. False if not found. */
  removePinned(id: string): Promise<boolean>;
  /** The account switcher: what its panel shows (null when it is closed). */
  getSwitcherPanel(): Promise<SwitcherPanel | null>;
  onSwitcherPanel(cb: (panel: SwitcherPanel | null) => void): () => void;
  /** The mouse is over an account of the panel. */
  selectSwitcherAccount(id: string): Promise<void>;
  /** An account of the panel was clicked: go to it and close the panel. */
  commitSwitcher(id: string): Promise<void>;
  /** The panel was dismissed (a click outside it). */
  cancelSwitcher(): Promise<void>;
}
