import { contextBridge, ipcRenderer } from 'electron';
import type { Locale } from '../shared/i18n';
import type { SearchResultEvent, SearchTarget } from '../shared/search';
import type { SwitcherPanel } from '../shared/switcher';
import type { Layout, MultiApi, PublicState, ShortcutCapture, Theme } from '../shared/types';

// Minimal surface exposed to the interface (sidebar). Service pages see none of it: their
// preload (service.ts) exposes nothing.
const api: MultiApi = {
  platform: process.platform,
  getState: () => ipcRenderer.invoke('state:get'),
  addAccount: (providerId: string) => ipcRenderer.invoke('accounts:add', providerId),
  selectAccount: (id: string) => ipcRenderer.invoke('accounts:select', id),
  revealAccount: (id: string) => ipcRenderer.invoke('accounts:reveal', id),
  renameAccount: (id: string, name: string) => ipcRenderer.invoke('accounts:rename', id, name),
  setAccountColor: (id: string, color: string) =>
    ipcRenderer.invoke('accounts:setColor', id, color),
  setAutoGreeting: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('accounts:setAutoGreeting', id, enabled),
  setScheduledMessage: (id: string, text: string | null) =>
    ipcRenderer.invoke('accounts:setScheduledMessage', id, text),
  cancelScheduledMessage: (id: string) => ipcRenderer.invoke('accounts:cancelScheduled', id),
  setResumeMode: (id: string | null, mode: string | null) =>
    ipcRenderer.invoke('accounts:setResumeMode', id, mode),
  setNotification: (id, key, shown) =>
    ipcRenderer.invoke('accounts:setNotification', id, key, shown),
  setResumeText: (text: string) => ipcRenderer.invoke('accounts:setResumeText', text),
  acceptResume: (id: string, replaceScheduled: boolean) =>
    ipcRenderer.invoke('accounts:acceptResume', id, replaceScheduled),
  dismissResume: (id: string) => ipcRenderer.invoke('accounts:dismissResume', id),
  dismissPushHint: (id: string) => ipcRenderer.invoke('accounts:dismissPushHint', id),
  dismissLandmarkAlert: (id: string) => ipcRenderer.invoke('landmarks:dismiss', id),
  copyLandmarkReport: () => ipcRenderer.invoke('landmarks:copy'),
  openUpdatePage: () => ipcRenderer.invoke('updates:open'),
  restoreScheduledMessage: (id: string) => ipcRenderer.invoke('accounts:restoreScheduled', id),
  setWakeMac: (enabled: boolean) => ipcRenderer.invoke('wake:set', enabled),
  removeWakePermission: () => ipcRenderer.invoke('wake:removePermission'),
  exportDiagnostics: () => ipcRenderer.invoke('diagnostics:export'),
  copyDiagnostics: () => ipcRenderer.invoke('diagnostics:copy'),
  getDiagnostics: () => ipcRenderer.invoke('diagnostics:get'),
  onDiagnosticsChanged: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('diagnostics:changed', listener);
    return () => ipcRenderer.removeListener('diagnostics:changed', listener);
  },
  testNotifications: () => ipcRenderer.invoke('notifications:test'),
  removeAccount: (id: string) => ipcRenderer.invoke('accounts:remove', id),
  moveAccount: (id, targetId, after) => ipcRenderer.invoke('accounts:move', id, targetId, after),
  moveGroup: (providerId, targetId, after) =>
    ipcRenderer.invoke('accounts:moveGroup', providerId, targetId, after),
  setLayout: (mode: Layout) => ipcRenderer.invoke('layout:set', mode),
  setAccountView: (view) => ipcRenderer.invoke('view:set', view),
  placeLeaf: (id, targetId, zone) => ipcRenderer.invoke('grid:place', id, targetId, zone),
  equalizeGrid: (path) => ipcRenderer.invoke('grid:equalize', path),
  removeFromGrid: (id) => ipcRenderer.invoke('grid:remove', id),
  resizeGrid: (path, index, size) => ipcRenderer.invoke('grid:resize', path, index, size),
  saveLayout: (name, shortcut) => ipcRenderer.invoke('layouts:save', name, shortcut),
  showLayout: (id) => ipcRenderer.invoke('layouts:show', id),
  renameLayout: (id, name) => ipcRenderer.invoke('layouts:rename', id, name),
  updateLayout: (id) => ipcRenderer.invoke('layouts:update', id),
  duplicateLayout: (id, name) => ipcRenderer.invoke('layouts:duplicate', id, name),
  removeLayout: (id) => ipcRenderer.invoke('layouts:remove', id),
  resizeSidebar: (width) => ipcRenderer.invoke('sidebar:resize', width),
  resetSidebar: () => ipcRenderer.invoke('sidebar:reset'),
  setDragging: (active) => ipcRenderer.invoke('grid:dragging', active),
  setLocale: (pref: Locale | 'system') => ipcRenderer.invoke('settings:setLocale', pref),
  setTheme: (pref: Theme) => ipcRenderer.invoke('settings:setTheme', pref),
  setSettingsOpen: (open: boolean) => ipcRenderer.invoke('settings:setOpen', open),
  setSidebarMode: (mode) => ipcRenderer.invoke('sidebar:setMode', mode),
  cycleSidebarMode: () => ipcRenderer.invoke('sidebar:cycle'),
  setSwitcherOrder: (order) => ipcRenderer.invoke('switcher:setOrder', order),
  removeLayoutShortcut: (id) => ipcRenderer.invoke('layouts:removeShortcut', id),
  captureShortcut: (target, active) =>
    ipcRenderer.invoke('settings:captureShortcut', target, active),
  resetShortcut: (target) => ipcRenderer.invoke('settings:resetShortcut', target),
  onShortcutCapture: (cb) => {
    const listener = (_event: unknown, result: ShortcutCapture) => cb(result);
    ipcRenderer.on('shortcut-capture', listener);
    return () => ipcRenderer.removeListener('shortcut-capture', listener);
  },
  reloadAccount: (id: string) => ipcRenderer.invoke('account:reload', id),
  onState: (cb) => {
    const listener = (_event: unknown, s: PublicState) => cb(s);
    ipcRenderer.on('state', listener);
    return () => ipcRenderer.removeListener('state', listener);
  },
  onRenameRequest: (cb) => {
    const listener = (_event: unknown, id: string) => cb(id);
    ipcRenderer.on('rename-request', listener);
    return () => ipcRenderer.removeListener('rename-request', listener);
  },
  onShortcutHint: (cb) => {
    const listener = (_event: unknown, visible: boolean) => cb(visible);
    ipcRenderer.on('shortcut-hint', listener);
    return () => ipcRenderer.removeListener('shortcut-hint', listener);
  },
  getResourceUsage: () => ipcRenderer.invoke('resource-usage:get'),
  onResourceUsageToggle: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('resource-usage:toggle', listener);
    return () => ipcRenderer.removeListener('resource-usage:toggle', listener);
  },
  getSwitcherPanel: () => ipcRenderer.invoke('switcher:getPanel'),
  onSwitcherPanel: (cb) => {
    const listener = (_event: unknown, panel: SwitcherPanel | null) => cb(panel);
    ipcRenderer.on('switcher-panel', listener);
    return () => ipcRenderer.removeListener('switcher-panel', listener);
  },
  selectSwitcherAccount: (id) => ipcRenderer.invoke('switcher:select', id),
  commitSwitcher: (id) => ipcRenderer.invoke('switcher:commit', id),
  cancelSwitcher: () => ipcRenderer.invoke('switcher:cancel'),
  onOpenSettings: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-settings', listener);
    return () => ipcRenderer.removeListener('open-settings', listener);
  },
  search: (query: string) => ipcRenderer.invoke('search:run', query),
  setSearchOpen: (open: boolean) => ipcRenderer.invoke('search:setOpen', open),
  onSearchResult: (cb) => {
    const listener = (_event: unknown, result: SearchResultEvent) => cb(result);
    ipcRenderer.on('search:result', listener);
    return () => ipcRenderer.removeListener('search:result', listener);
  },
  onOpenSearch: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('open-search', listener);
    return () => ipcRenderer.removeListener('open-search', listener);
  },
  openSearchHit: (accountId: string, target: SearchTarget, query: string) =>
    ipcRenderer.invoke('search:open', accountId, target, query),
  addPinned: (accountId: string, title: string, target: SearchTarget) =>
    ipcRenderer.invoke('pins:add', accountId, title, target),
  pinActiveConversation: (accountId: string) => ipcRenderer.invoke('pins:pinActive', accountId),
  removePinned: (id: string) => ipcRenderer.invoke('pins:remove', id),
};

contextBridge.exposeInMainWorld('multi', api);
