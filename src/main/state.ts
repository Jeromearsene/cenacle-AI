import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseGrid, pruneTo } from '../shared/grid';
import { isLocale } from '../shared/i18n';
import { isId } from '../shared/id';
import { parseLayouts } from '../shared/layouts';
import {
  defaultNotifications,
  parseAccountNotifications,
  parseNotifications,
} from '../shared/notifications';
import { parsePinned } from '../shared/pinned';
import { activeFilter } from '../shared/provider-view';
import type { SavedUsage } from '../shared/quota';
import {
  type ArmedResume,
  DEFAULT_RESUME_MODE,
  isResumeMode,
  MAX_RESUME_TEXT,
} from '../shared/resume';
import {
  acceleratorsOf,
  defaultShortcut,
  isAccelerator,
  reservedAccelerators,
  SHORTCUT_TARGETS,
  type ShortcutTarget,
  shortcutsClash,
} from '../shared/shortcuts';
import { clampSidebarW, isSidebarMode, SIDEBAR_DEFAULT_W } from '../shared/sidebar';
import { DEFAULT_SWITCHER_ORDER, isSwitcherOrder, parseRecent } from '../shared/switcher';
import {
  type Account,
  type AccountView,
  type Bounds,
  isTheme,
  MAX_SCHEDULED_LENGTH,
  type PersistedState,
  type ScheduledMessage,
} from '../shared/types';
import { MAX_URL_LENGTH } from './last-url';
import { parseProviderIcons } from './provider-icons';
import { DEFAULT_PROVIDER, isProviderId, providerOf } from './providers';

export const MAX_NAME = 40;
/** A color an account can have: `#rrggbb`. */
export const isAccountColor = (v: unknown): v is string =>
  typeof v === 'string' && COLOR_RE.test(v);
const COLOR_RE = /^#[0-9a-f]{6}$/i;
/** The grey that used to be the eighth default color, and the color that took its place. */
const FORMER_GREY = '#8d8d8d';
const GREY_REPLACEMENT = '#a3b83f';
export const PALETTE = [
  '#d97757',
  '#6a9bcc',
  '#788c5d',
  '#b58bd1',
  '#d4a72c',
  '#4aa3a2',
  '#cc6b8e',
  '#a3b83f',
];

export function makeAccount(existing: Account[], providerId: string = DEFAULT_PROVIDER): Account {
  const provider = providerOf(providerId);
  const sameProvider = existing.filter((a) => a.provider === provider.id).length;
  return {
    id: randomBytes(4).toString('hex'),
    name: `${provider.label} ${sameProvider + 1}`,
    color: PALETTE[existing.length % PALETTE.length] as string,
    provider: provider.id,
  };
}

export function defaultState(): PersistedState {
  const first = makeAccount([]);
  return {
    version: 6,
    accounts: [first],
    activeId: first.id,
    layout: 'single',
    accountView: { filter: null, sort: 'manual' },
    providerIcons: {},
    grid: null,
    pinned: [],
    layouts: [],
    currentLayout: null,
    bounds: null,
    maximized: false,
    fullscreen: false,
    localeOverride: null,
    theme: 'system',
    sidebarW: SIDEBAR_DEFAULT_W,
    sidebarMode: 'full',
    sidebarShortcut: defaultShortcut('sidebar', process.platform === 'darwin'),
    layoutShortcut: defaultShortcut('layout', process.platform === 'darwin'),
    switcherShortcut: defaultShortcut('switcher', process.platform === 'darwin'),
    switcherOrder: DEFAULT_SWITCHER_ORDER,
    recent: [],
    usage: {},
    greetingChats: {},
    scheduled: {},
    resumeMode: DEFAULT_RESUME_MODE,
    resumeText: '',
    resumes: {},
    wakeMac: false,
    notifications: defaultNotifications(),
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function parseAccount(a: unknown): Account | null {
  if (!isRecord(a)) return null;
  const { id, name, color, provider, lastUrl } = a;
  const notifications = parseAccountNotifications(a.notifications);
  if (!isId(id) || typeof name !== 'string' || typeof color !== 'string' || !COLOR_RE.test(color)) {
    return null;
  }
  return {
    id,
    name: name.slice(0, MAX_NAME),
    // before state.json was read this way, the palette ended with a grey that looked inactive
    color: color.toLowerCase() === FORMER_GREY ? GREY_REPLACEMENT : color,
    // state v1 (Claude only): no "provider" field
    provider: isProviderId(provider) ? provider : DEFAULT_PROVIDER,
    // Only the shape is checked here: the site it must belong to is checked when it is reopened.
    ...(typeof lastUrl === 'string' && lastUrl.length <= MAX_URL_LENGTH ? { lastUrl } : {}),
    // state v1 to v6: no "autoGreeting" field, nothing was sent by itself
    ...(a.autoGreeting === true ? { autoGreeting: true as const } : {}),
    // state v1 to v6: no "resumeMode" field, the account follows the global choice
    ...(isResumeMode(a.resumeMode) ? { resumeMode: a.resumeMode } : {}),
    // state v1 to v6: no "sidePanelClosed" field, the side panel was left as the service opens it
    ...(a.sidePanelClosed === true ? { sidePanelClosed: true as const } : {}),
    // state before the strip that offers the service's own notifications: it is offered again
    ...(a.pushHintDismissed === true ? { pushHintDismissed: true as const } : {}),
    ...(notifications ? { notifications } : {}),
  };
}

/** A state saved before the sidebar could be filtered has no view: every account, in order. */
export function parseAccountView(v: unknown, accounts: Account[]): AccountView {
  const raw = isRecord(v) ? v : {};
  const groups = Array.isArray(raw.groups) ? [...new Set(raw.groups.filter(isProviderId))] : [];
  return {
    filter: activeFilter(accounts, isProviderId(raw.filter) ? raw.filter : null),
    sort: raw.sort === 'provider' ? 'provider' : 'manual',
    // state v1 to v6: no "groups" field, the groups followed the order of the service list
    ...(groups.length > 0 ? { groups } : {}),
  };
}

/**
 * The shortcuts the user can change. Each one is the saved value if the menu can still register
 * it, else its default (hand-edited file); and no two of them are alike.
 */
export function parseShortcuts(
  sidebar: unknown,
  layout: unknown,
  switcher: unknown = null
): { sidebarShortcut: string; layoutShortcut: string; switcherShortcut: string } {
  const isMac = process.platform === 'darwin';
  const reserved = reservedAccelerators(isMac);
  const saved: Record<ShortcutTarget, unknown> = { sidebar, layout, switcher };
  const defaults = {} as Record<ShortcutTarget, string>;
  const current = {} as Record<ShortcutTarget, string>;
  for (const target of SHORTCUT_TARGETS) {
    defaults[target] = defaultShortcut(target, isMac);
    const value = saved[target];
    const usable =
      isAccelerator(value) && !acceleratorsOf(target, value).some((a) => reserved.has(a));
    current[target] = usable ? value : defaults[target];
  }
  // Two shortcuts that clash: the one that is not its default gives way (the later one when both
  // are changed). The defaults never clash with each other, so this ends.
  for (;;) {
    const clash = SHORTCUT_TARGETS.flatMap((a, i) =>
      SHORTCUT_TARGETS.slice(i + 1).map((b) => [a, b] as const)
    ).find(([a, b]) =>
      shortcutsClash({ target: a, accelerator: current[a] }, { target: b, accelerator: current[b] })
    );
    if (!clash) break;
    const [first, second] = clash;
    const loser = current[second] !== defaults[second] ? second : first;
    current[loser] = defaults[loser];
  }
  return {
    sidebarShortcut: current.sidebar,
    layoutShortcut: current.layout,
    switcherShortcut: current.switcher,
  };
}

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** What the usage tracker saved: only accounts that still exist, only times and the one flag. */
export function parseUsage(raw: unknown, accounts: Account[]): Record<string, SavedUsage> {
  if (!isRecord(raw)) return {};
  const known = new Set(accounts.map((a) => a.id));
  const usage: Record<string, SavedUsage> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!known.has(id) || !isRecord(value)) continue;
    const saved: SavedUsage = {
      ...(isTime(value.windowStartedAt) ? { windowStartedAt: value.windowStartedAt } : {}),
      ...(isTime(value.limitEndsAt) ? { limitEndsAt: value.limitEndsAt } : {}),
      ...(value.reopenable === true ? { reopenable: true as const } : {}),
      ...(isRecord(value.weekly) && isTime(value.weekly.resetsAt)
        ? {
            weekly: {
              resetsAt: value.weekly.resetsAt,
              ...(typeof value.weekly.utilization === 'number' &&
              Number.isFinite(value.weekly.utilization)
                ? { utilization: value.weekly.utilization }
                : {}),
            },
          }
        : {}),
    };
    if (Object.keys(saved).length > 0) usage[id] = saved;
  }
  return usage;
}

/** The conversation of each account's greeting: only accounts that still exist, only the shape. */
export function parseGreetingChats(raw: unknown, accounts: Account[]): Record<string, string> {
  if (!isRecord(raw)) return {};
  const known = new Set(accounts.map((a) => a.id));
  const chats: Record<string, string> = {};
  for (const [id, url] of Object.entries(raw)) {
    if (known.has(id) && typeof url === 'string' && url.length <= MAX_URL_LENGTH) chats[id] = url;
  }
  return chats;
}

/** The messages waiting for a window to end: only accounts that still exist, only the shape. */
export function parseScheduled(
  raw: unknown,
  accounts: Account[]
): Record<string, ScheduledMessage> {
  if (!isRecord(raw)) return {};
  const known = new Set(accounts.map((a) => a.id));
  const scheduled: Record<string, ScheduledMessage> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!known.has(id) || !isRecord(value)) continue;
    const { text, url } = value;
    if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_SCHEDULED_LENGTH) {
      continue;
    }
    if (url !== null && !(typeof url === 'string' && url.length <= MAX_URL_LENGTH)) continue;
    scheduled[id] = { text, url };
  }
  return scheduled;
}

/** The resumes waiting for a window to end: only accounts that still exist, only the shape. */
export function parseResumes(raw: unknown, accounts: Account[]): Record<string, ArmedResume> {
  if (!isRecord(raw)) return {};
  const known = new Set(accounts.map((a) => a.id));
  const resumes: Record<string, ArmedResume> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!known.has(id) || !isRecord(value)) continue;
    const { url } = value;
    if (typeof url === 'string' && url.length <= MAX_URL_LENGTH) resumes[id] = { url };
  }
  return resumes;
}

function parseBounds(b: unknown): Bounds | null {
  if (!isRecord(b)) return null;
  const { x, y, width, height } = b;
  const nums = [x, y, width, height];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return { x, y, width, height } as Bounds;
}

/** Every accelerator the menu already holds: the fixed ones and the three the user can change. */
function appShortcuts(shortcuts: ReturnType<typeof parseShortcuts>): ReadonlySet<string> {
  return new Set([
    ...reservedAccelerators(process.platform === 'darwin'),
    ...acceleratorsOf('sidebar', shortcuts.sidebarShortcut),
    ...acceleratorsOf('layout', shortcuts.layoutShortcut),
    ...acceleratorsOf('switcher', shortcuts.switcherShortcut),
  ]);
}

/** Validates the content of state.json (v1 to v6); falls back to the default state if unusable. */
export function parseState(raw: unknown): PersistedState {
  if (!isRecord(raw) || !Array.isArray(raw.accounts)) return defaultState();
  const accounts = raw.accounts.map(parseAccount).filter((a): a is Account => a !== null);
  const first = accounts[0];
  if (!first) return defaultState();
  const accountIds = new Set(accounts.map((a) => a.id));
  // state v1 to v6: no "pinned" field, nothing was pinned
  const pinned = parsePinned(raw.pinned, accountIds);
  // A pinned conversation is a grid leaf like an account (see shared/pinned.ts), so it stays valid
  // wherever a leaf id is checked below, even though it is never itself an account.
  const leafIds = new Set([...accountIds, ...pinned.map((p) => p.id)]);
  // Accounts and pins that no longer exist leave the grid; an empty grid (null) is rebuilt when
  // shown.
  const grid = pruneTo(parseGrid(raw.grid), leafIds);
  // state v1 to v6: no "layoutShortcut" field either, the layout shortcut was fixed; and no
  // "switcherShortcut" field, Control+Tab was always the shortcut to the next account
  const shortcuts = parseShortcuts(raw.sidebarShortcut, raw.layoutShortcut, raw.switcherShortcut);
  // A layout cannot take a shortcut the app uses.
  const layouts = parseLayouts(raw.layouts, leafIds, appShortcuts(shortcuts));
  return {
    version: 6,
    accounts,
    activeId: accounts.some((a) => a.id === raw.activeId) ? (raw.activeId as string) : first.id,
    // "columns" is the former name of the grid mode
    layout: raw.layout === 'grid' || raw.layout === 'columns' ? 'grid' : 'single',
    accountView: parseAccountView(raw.accountView, accounts),
    providerIcons: parseProviderIcons(raw.providerIcons, isProviderId),
    grid,
    pinned,
    // state v1 to v6: no "layouts" field, no layout was saved
    layouts,
    currentLayout: layouts.find((l) => l.id === raw.currentLayout)?.id ?? null,
    bounds: parseBounds(raw.bounds),
    maximized: raw.maximized === true,
    fullscreen: raw.fullscreen === true,
    localeOverride: isLocale(raw.localeOverride) ? raw.localeOverride : null,
    theme: isTheme(raw.theme) ? raw.theme : 'system',
    // state v1 to v3: no "sidebarW" field, the sidebar had a fixed width
    sidebarW:
      typeof raw.sidebarW === 'number' && Number.isFinite(raw.sidebarW)
        ? clampSidebarW(raw.sidebarW)
        : SIDEBAR_DEFAULT_W,
    // state v1 to v5: no "sidebarMode" field, the sidebar was always shown in full
    sidebarMode: isSidebarMode(raw.sidebarMode) ? raw.sidebarMode : 'full',
    ...shortcuts,
    // state v1 to v6: no "switcherOrder" field, the accounts went round in the order of the list
    switcherOrder: isSwitcherOrder(raw.switcherOrder) ? raw.switcherOrder : DEFAULT_SWITCHER_ORDER,
    // state v1 to v6: no "recent" field, no account was used before the launch
    recent: parseRecent(raw.recent, new Set(accounts.map((a) => a.id))),
    // state v1 to v4: no "usage" field
    usage: parseUsage(raw.usage, accounts),
    // state v1 to v6: no "greetingChats" field
    greetingChats: parseGreetingChats(raw.greetingChats, accounts),
    // state v1 to v6: no "scheduled" field
    scheduled: parseScheduled(raw.scheduled, accounts),
    // state v1 to v6: no "resumeMode" field, an interrupted account asks what to do
    resumeMode: isResumeMode(raw.resumeMode) ? raw.resumeMode : DEFAULT_RESUME_MODE,
    // state v1 to v6: no "resumeText" field, the default text of the language is written
    resumeText:
      typeof raw.resumeText === 'string' ? raw.resumeText.trim().slice(0, MAX_RESUME_TEXT) : '',
    // state v1 to v6: no "resumes" field
    resumes: parseResumes(raw.resumes, accounts),
    // state v1 to v6: no "wakeMac" field, the Mac was never woken
    wakeMac: raw.wakeMac === true,
    notifications: parseNotifications(raw.notifications),
  };
}

export interface ReadState {
  state: PersistedState;
  /** Where the original was kept when state.json could not be read whole, else null. */
  backup: string | null;
}

/** Whether `state` kept every account of the file: the next save would erase a missing one. */
const keepsEveryAccount = (raw: unknown): boolean =>
  isRecord(raw) && Array.isArray(raw.accounts) && raw.accounts.every((a) => parseAccount(a));

/** Copies the file next to itself, or moves it if it cannot be copied; null if neither works. */
function setAside(file: string, now: Date): string | null {
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const backup = path.join(path.dirname(file), `state.unreadable-${stamp}.json`);
  for (const keep of [fs.copyFileSync, fs.renameSync]) {
    try {
      keep(file, backup);
      return backup;
    } catch (err) {
      console.error('Could not keep a copy of the state:', err);
    }
  }
  return null;
}

export function readState(file: string, now = new Date()): ReadState {
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    const state = parseState(raw);
    return { state, backup: keepsEveryAccount(raw) ? null : setAside(file, now) };
  } catch (err) {
    // No file: a first launch, there is nothing to lose.
    const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
    return { state: defaultState(), backup: missing ? null : setAside(file, now) };
  }
}

export function writeStateFile(file: string, state: PersistedState): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}
