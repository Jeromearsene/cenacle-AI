import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  HandlerDetails,
  IpcMainEvent,
  IpcMainInvokeEvent,
  MenuItemConstructorOptions,
  MessageBoxOptions,
  Rectangle,
  WebContents,
  WindowOpenHandlerResponse,
} from 'electron';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  Notification,
  nativeImage,
  nativeTheme,
  powerMonitor,
  powerSaveBlocker,
  type Session,
  safeStorage,
  screen,
  session,
  shell,
  systemPreferences,
  WebContentsView,
} from 'electron';
import { name as packageName } from '../../package.json';
import { moveAccount } from '../shared/account-order';
import {
  type Area,
  appendFitting,
  computeGrid,
  type Divider,
  type DropZone,
  equalizeAll,
  equalizeSplit,
  FOCUS_FRAME,
  type GridNode,
  insetArea,
  isDropZone,
  layoutAllowed,
  leaves,
  placeLeaf,
  pruneTo,
  removeLeaf,
  resizeSplit,
  syncGrid,
} from '../shared/grid';
import {
  isLocale,
  type Locale,
  type MessageKey,
  resolveLocale,
  type Translate,
  translator,
} from '../shared/i18n';
import { isId } from '../shared/id';
import {
  addLayout,
  duplicateLayout,
  pruneLayouts,
  removeLayout,
  renameLayout,
  replaceLayoutGrid,
  type SavedLayout,
  setLayoutShortcut,
} from '../shared/layouts';
import { computeUsage, type ResourceUsage } from '../shared/metrics';
import {
  chooseForAccount,
  chooseForAll,
  isNotificationKey,
  type NotificationKey,
  type NotificationKind,
  notificationAllowed,
} from '../shared/notifications';
import {
  addPinned as addPinnedEntry,
  type PinnedConversation,
  prunePinned,
  removePinned as removePinnedEntry,
  setPinnedBroken,
} from '../shared/pinned';
import { activeFilter, displayOrder, moveGroup } from '../shared/provider-view';
import { formatTime, parseBanner, type QuotaInfo } from '../shared/quota';
import {
  effectiveResumeMode,
  isResumeMode,
  MAX_RESUME_TEXT,
  onInterruption,
  type ResumeMode,
  type ResumeStage,
} from '../shared/resume';
import { isSearchTarget, type SearchResultEvent, type SearchTarget } from '../shared/search';
import {
  acceleratorFromChord,
  acceleratorTaken,
  type CaptureTarget,
  defaultShortcut,
  formatAccelerator,
  isAccelerator,
  isCaptureTarget,
  isShortcutTarget,
  MAX_ACCOUNT_SHORTCUTS,
  reverseAccelerator,
  SETTINGS_SHORTCUT,
  type ShortcutTarget,
  targetLayoutId,
} from '../shared/shortcuts';
import {
  clampSidebarW,
  isSidebarMode,
  nextSidebarMode,
  SIDEBAR_DEFAULT_W,
  type SidebarMode,
  sidebarWidthFor,
} from '../shared/sidebar';
import { isSwitcherOrder, recentOrder, stepAccount, touchRecent } from '../shared/switcher';
import {
  type Account,
  isTheme,
  type Layout,
  MAX_SCHEDULED_LENGTH,
  type PersistedState,
  type PublicState,
  type Rect,
  type ScheduledMessage,
  type ShortcutCapture,
  type WakeOutcome,
} from '../shared/types';
import { dotDataUrl, type NotificationIdentity } from './account-notifications';
import { dockIconFile, windowIconFile } from './app-icon';
import { type AutoMessageTrace, createAutoMessage } from './auto-message';
import { newChatUrl, type SendFailure, sendMessage } from './auto-send';
import { AUTOPUSH_URL } from './autopush';
import { createBurst } from './burst';
import { attachContextMenu } from './context-menu';
import { bannerStart, createDiagnosticsLog, momentDetail } from './diagnostics-log';
import { conversationScript, parseConversationOutcome } from './dom-capture';
import { checkEstimate, createWindowGaps } from './estimate-accuracy';
import { closeHiddenPages, createHiddenPage } from './hidden-window';
import type { KeyInput } from './key-input';
import { createLandmarkAlerts, landmarkReport } from './landmark-alert';
import { createLandmarkCheck, DEFAULT_LANDMARK_TIMEOUTS } from './landmark-check';
import { OAUTH_PATH, restorableUrl } from './last-url';
import type { LimitAnswer } from './limit-answer';
import { createLimitReader, type LimitReader } from './limit-reader';
import { ignoreShortcutsWhile } from './menu-guard';
import { APP_SOUND, installSounds, notificationSound, SERVICE_SOUND } from './notification-sounds';
import {
  formatReport,
  parseWebOutcome,
  testNative,
  type WebOutcome,
  webProbeScript,
} from './notification-test';
import { createNotificationTracker } from './notification-tracker';
import { isPermissionAllowed } from './permissions';
import {
  iconCandidates,
  iconSource,
  MAX_ICON_LENGTH,
  readBundledIcons,
  toIconUrl,
} from './provider-icons';
import {
  DEFAULT_PROVIDER,
  isAuthHost,
  isProviderId,
  PROVIDERS,
  type Provider,
  providerOf,
} from './providers';
import {
  createProbeLimiter,
  PROBE_CHANNEL,
  readProbeReport,
  watchPushRequests,
  watchServiceWorkerConsole,
} from './push-probe';
import { createQuotaTracker } from './quota';
import { createResponseProbe, type ResponseProbe } from './response-probe';
import { captureScript, parseCaptureOutcome } from './search-capture';
import { formatDiagnosisReport, runSearchDiagnosis } from './search-diagnose';
import {
  COLD_FOCUS_SCHEDULE,
  COLD_RESULTS_SCHEDULE,
  COLD_SEARCH_TIMEOUT_MS,
  DRIVERS,
  openReplay,
  searchAccount,
} from './search-drive';
import { readSecret, systemSecrets, writeSecret } from './secret-file';
import { countRecognized, createRequestLog, formatRequests, type RequestLog } from './send-capture';
import { watchSentMessages } from './sent-message';
import {
  cleanDomEvents,
  createSessionRecorder,
  formatRecording,
  landmarksScript,
  parseLandmarks,
} from './session-recorder';
import { createShortcutHint, shortcutModifierFor } from './shortcut-hint';
import { isAccountColor, MAX_NAME, makeAccount, PALETTE, readState, writeStateFile } from './state';
import { createSwitcher } from './switcher-view';
import { createUnread } from './unread';
import { checkForUpdates, RELEASES_URL } from './updater';
import {
  asAdministrator,
  cancelCommand,
  createWakePlanner,
  installScript,
  isSafeUserName,
  probeCommand,
  uninstallScript,
  wakeTarget,
} from './wake';
import { createFakeRun, createRun, runNow } from './wake-run';
import {
  chatPath,
  chatShapeOf,
  createWebPush,
  isServerKey,
  type PushReceived,
  readContent,
  type WebPush,
  type WebPushStore,
} from './web-push';

// ------------------------------------------------------------------ constants

// App icons (resources/ folder at the project root).
const RESOURCES = path.join(__dirname, '../../resources');
const resource = (file: string) => path.join(RESOURCES, file);

// Icons of the services shipped with the app (resources/provider-icons/), read at startup. A
// service that has one never needs its icon looked up. CENACLE_ICONS_DIR points elsewhere (tests).
let bundledIcons: Record<string, string> = {};
const iconsDir = () =>
  (!app.isPackaged && process.env.CENACLE_ICONS_DIR) || resource('provider-icons');

const HEADER_H = 32; // height of each cell header (px)
const STRIP_H = 36; // height of the strip that offers a resume or a setup, under a header (px)
const isMac = process.platform === 'darwin';

// Windows groups and names notifications by this identifier. The installer already uses the same
// value (`appId` in electron-builder.yml); setting it here also names them when run from source.
if (process.platform === 'win32') app.setAppUserModelId('io.github.jeromearsene.cenacle');

// Interface language: the system language by default (English or French, English as the
// fallback), or the user's override (see applyLocale). Tests can force the system language with
// CENACLE_LANG; ignored in a packaged app.
const systemLocale = (): Locale =>
  resolveLocale((!app.isPackaged && process.env.CENACLE_LANG) || app.getLocale());
let locale: Locale = systemLocale();
// Reads `locale` at call time (not when `t` was handed out), so every menu, dialog and context
// menu follows a language change without having to be rebuilt by hand.
const t: Translate = (key, params) => translator(locale)(key, params);

// Window background shown before a page paints (also the "frame" around maximized/resized
// content); kept in sync with the chosen theme by the nativeTheme 'updated' listener below.
// Must match --palette-light-bg / --palette-dark-bg in styles.css by hand: a native window
// background has to be a literal hex string, so it can't reference that CSS variable directly.
const BG_LIGHT = '#f5f4ee';
const BG_DARK = '#1f1e1d';

// Browser identifier. Chromium mis-encodes accents in a User-Agent ("Cénacle" turns into
// "CÃ©nacle"), so the app name appears there without the accent.
const escapeRe = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const compactName = app.getName().replace(/\s+/g, '');
const asciiName = compactName.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
app.userAgentFallback = app.userAgentFallback.replace(
  new RegExp(`${escapeRe(compactName)}(?=/)`),
  asciiName
);

// "Clean" version (without the "Electron/x" and "app-name/x" tokens): that of a standard
// Chrome. Each service picks 'clean' or 'native' in providers.ts.
const UA_TOKENS = ['Electron', app.getName(), compactName, asciiName, packageName];
const CLEAN_USER_AGENT = app.userAgentFallback.replace(
  new RegExp(`\\s+(?:${[...new Set(UA_TOKENS)].map(escapeRe).join('|')})\\/\\S+`, 'gi'),
  ''
);

// Remote debugging (Playwright / Puppeteer). Off by default, limited to localhost.
const debugPort = Number(process.env.CENACLE_DEBUG_PORT);
if (Number.isInteger(debugPort) && debugPort > 0 && debugPort < 65536) {
  app.commandLine.appendSwitch('remote-debugging-port', String(debugPort));
  app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1');
}

// Tests: MULTI_TEST_URL replaces the address of every service (local server). Ignored in a
// packaged app.
const urlOf = (acc: Account): string =>
  (!app.isPackaged && process.env.MULTI_TEST_URL) || providerOf(acc.provider).url;

// ------------------------------------------------------------------ state

let state: PersistedState;
let win: BrowserWindow | null = null;
const views = new Map<string, WebContentsView>();
let rects: Rect[] = [];
let dividers: Divider[] = [];
// What the interface is actually shown right now, which lags behind `state.sidebarW` while a
// tween is gliding it there (see `startTween`) the same way `rects` lags behind the target cells.
let displaySidebarW = 0;
// True while the interface drags an account or a resize handle: the service pages are hidden so
// the interface receives every mouse event, and they are placed again when it ends.
let dragging = false;
// True while the Settings dialog is open: the service pages are WebContentsViews, native layers
// stacked above the window's own page, so a dialog drawn in that page (however "big" or
// "centered") can never paint over them on its own. Hiding them is the only way a dialog in the
// window's own page can appear to cover the whole window.
let settingsOpen = false;
// The shortcut the Settings dialog waits for a new key combination for (null when none): every
// key press is then taken by `captureShortcut` instead of the menu or the page.
let capturingShortcut: CaptureTarget | null = null;
// True while the global-search panel is open: hidden the same way, for the same reason, as
// `settingsOpen` — see `placeViews`.
let searchOpen = false;
// Bumped by every `runSearch` call. A result arriving after a newer search has already started
// (the user retyped before the previous query's accounts all answered) carries its own, now
// stale, generation and is dropped rather than overwriting the current one — see search.ts.
let searchGeneration = 0;
// Aborted at the top of every `runSearch` call, then replaced: the previous generation's own
// per-account work (see search-drive.ts) stops touching its page at its very next checkpoint
// instead of running out its full schedule for an answer nobody is waiting for any more — this is
// what makes superseding a search actually cancel it, not just outlive it (see runSearch's own
// comment).
let searchAbort: AbortController | null = null;
// One account's own latest search, so the next one against that same account (the next
// generation, or a replay) can wait for it to actually finish — closing its dialog, if it opened
// one — before starting its own, rather than risk two sequences mid-flight on the same page at
// once (see runSearch's own comment). Keyed per account rather than one shared chain for every
// account at once, so a slow account never holds up a new search against a different, unrelated
// one.
const searchAccountChains = new Map<string, Promise<unknown>>();
// True while View → Development → Diagnose search (below) is running: a second click while one
// run is already hiding every account's page and writing the same output file and clipboard would
// race it, rather than queue behind it.
let diagnosingSearch = false;
let saveTimer: NodeJS.Timeout | null = null;
// Accounts that raised a notification nobody has looked at yet (see unread.ts).
const unread = createUnread(onUnreadChange);
// System notifications still open, closed again once the user is back where they point (see
// notification-tracker.ts).
const notificationTracker = createNotificationTracker();
// Dev builds only: the POST requests each account's page made (see send-capture.ts).
const requestLogs = new Map<string, RequestLog>();
function requestLogOf(id: string): RequestLog {
  const known = requestLogs.get(id);
  if (known) return known;
  const log = createRequestLog();
  requestLogs.set(id, log);
  return log;
}

// Dev builds only: the session being recorded, if any (see session-recorder.ts). The probe reads
// the shape of the answers through the page's debugger; it is null when that was not possible.
const sessionRecorder = createSessionRecorder();
// View → Development → "Test: ask the site to subscribe to push": the pages of every account are
// shown as if the permission to notify had never been asked, so that a service goes through its own
// steps to subscribe (see preload/service.ts), even where the app already holds a subscription.
// Off at each launch; pages follow it when loaded. An account the app holds no subscription for
// is shown that way anyway (see `account:probe-first-run`).
let pushFirstRun = false;
// The push subscriptions of the accounts (see web-push.ts), once there is one.
let webPush: WebPush | undefined;
// The computer sleeps (see `powerMonitor` below), and since when the push connection has been in trouble.
let asleep = false;
let pushTroubleAt: number | null = null;
let recording: { id: string; probe: ResponseProbe | null; answers: string } | null = null;

// The "claude-" prefix is historical (the tool only handled Claude): it names the session
// folder of every account, whatever the service. Changing it would lose the sign-ins.
const partitionOf = (id: string) => `persist:claude-${id}`;
const findAccount = (id: string) => state.accounts.find((a) => a.id === id);
const findPinned = (id: string) => state.pinned.find((p) => p.id === id);
/** Whether `id` is something the grid can hold: an account or a pinned conversation. */
const isLeafId = (id: string) => !!findAccount(id) || !!findPinned(id);
const stateFile = () => path.join(app.getPath('userData'), 'state.json');

// ------------------------------------------------------------------ diagnostics journal

// What was decided about usage windows, scheduled messages and waking the Mac, and what service
// pages do about notifications, kept for a week in its own file, shown in the settings and copied
// or exported from there (see diagnostics-log.ts). Never the text of a message.
const journalFile = () => path.join(app.getPath('userData'), 'diagnostics.json');
let journalTimer: NodeJS.Timeout | null = null;

function writeJournal(): void {
  if (journalTimer) clearTimeout(journalTimer);
  journalTimer = null;
  try {
    const file = journalFile();
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, journal.serialize(), 'utf8');
    fs.renameSync(temporary, file);
  } catch (err) {
    console.error('Could not save the diagnostics journal:', err);
  }
}

// The settings show the journal as it grows: told once per burst, and they ask for the entries.
let journalShownTimer: NodeJS.Timeout | null = null;

function tellJournalChanged(): void {
  journalShownTimer = null;
  if (win && !win.isDestroyed()) win.webContents.send('diagnostics:changed');
}

// Entries come in bursts (a window ends for three accounts at once): written once, a little later.
const journal = createDiagnosticsLog({
  onChange: () => {
    if (!journalTimer) journalTimer = setTimeout(writeJournal, 2000);
    if (!journalShownTimer) journalShownTimer = setTimeout(tellJournalChanged, 250);
  },
});

// What service pages do about notifications and web push is journaled (see push-probe.ts); a page
// that loops must not fill the journal, so each account gets a few entries a minute.
const probeLimiter = createProbeLimiter();

/** What a page, or the service worker of a page, reported (see push-probe.ts), for the journal. */
function recordProbeReport(id: string, raw: unknown): void {
  const report = readProbeReport(raw);
  if (!report || !probeLimiter.allow(id)) return;
  journal.record(report.event, who(id), report.detail);
}

// Whether the message box is still where Cénacle looks for it (see landmark-check.ts), on the
// pages the user opens. CENACLE_TEST_LANDMARK_MS shortens the wait (ignored in a packaged app).
const landmarkWait = (!app.isPackaged && Number(process.env.CENACLE_TEST_LANDMARK_MS)) || 0;
const landmarkAlerts = createLandmarkAlerts();
const landmarks = createLandmarkCheck({
  record: (event, id, detail) => journal.record(event, who(id), detail),
  changed: landmarkChanged,
  ...(landmarkWait
    ? { timeouts: { ...DEFAULT_LANDMARK_TIMEOUTS, appear: landmarkWait, poll: 50 } }
    : {}),
});

/** The warning on the cells of the accounts whose message box is gone (see landmark-alert.ts). */
function landmarkChanged(id: string, lost: boolean): void {
  if (lost) {
    const acc = findAccount(id);
    if (!acc) return;
    const site = new URL(providerOf(acc.provider).url).host;
    const entry = { provider: acc.provider, site, since: Date.now() };
    if (!landmarkAlerts.lose(id, entry)) return;
    // A newer version may know the page as it is now: the app may have been open for days.
    void lookForUpdate({ announce: false });
  } else if (!landmarkAlerts.remove(id)) return;
  refresh();
}

function dismissLandmarkAlert(id: string): boolean {
  if (!landmarkAlerts.dismiss(id)) return false;
  refresh();
  return true;
}

/** The newer version of the app, once one is known (see updater.ts). */
let updateVersion: string | null = null;

async function lookForUpdate(options: { announce: boolean }): Promise<void> {
  const version = await checkForUpdates(options);
  if (!version || version === updateVersion) return;
  updateVersion = version;
  notify();
}

// What a service says of its windows when it refuses a message (see limit-answer.ts), read through
// the page's debugger. The weekly window is kept (the banner of the page does not give it); the
// short one is only journaled, next to what the banner says, to compare them.
function noteLimitAnswer(id: string, answer: LimitAnswer): void {
  journal.record('limit-answer', who(id), {
    claim: answer.claim,
    windows: answer.windows.length,
    resetsAt: momentDetail(answer.resetsAt),
    sessionResetsAt: momentDetail(answer.session?.resetsAt),
    sessionUtilization: answer.session?.utilization ?? null,
    weeklyResetsAt: momentDetail(answer.weekly?.resetsAt),
    weeklyUtilization: answer.weekly?.utilization ?? null,
  });
  if (answer.weekly && quota.reportWeekly(id, answer.weekly)) {
    journal.record('weekly-known', who(id), {
      resetsAt: momentDetail(answer.weekly.resetsAt),
      utilization: answer.weekly.utilization ?? null,
    });
  }
}

/** The readers of refused messages, by account id (one per account whose service has them). */
const limitReaders = new Map<string, LimitReader>();

/** How an account is named in the journal: the name it has, its service and its id. */
function who(id: string): string {
  const acc = state?.accounts.find((a) => a.id === id);
  return acc ? `${acc.name} (${acc.provider}) #${id}` : `#${id}`;
}

/** What is known of the end of an account's usage window, and from where. */
function noteWindow(id: string, why: string): void {
  const banner = quota.snapshot()[id];
  const deduced = quota.sessions()[id];
  journal.record('window-known', who(id), {
    why,
    source: banner ? 'banner' : deduced ? 'deduced' : 'none',
    level: banner?.level ?? null,
    endsAt: momentDetail(banner?.resetsAt ?? deduced?.resetsAt),
  });
}

// The accounts a strip offers to set up the service's own notifications for. It comes up when a
// message is sent from an account that has none (that is when being told matters), and goes when
// the account is set up, or the user asks not to be offered again.
const pushHinted = new Set<string>();

function offerPushHint(id: string): void {
  const acc = findAccount(id);
  if (!acc || !providerOf(acc.provider).webPush) return;
  if (acc.pushHintDismissed || webPush?.has(id) || pushHinted.has(id)) return;
  pushHinted.add(id);
  journal.record('push-hint', who(id), { shown: true });
  refresh();
}

function dismissPushHint(id: string): boolean {
  const acc = findAccount(id);
  if (!acc) return false;
  acc.pushHintDismissed = true;
  pushHinted.delete(id);
  journal.record('push-hint', who(id), { dismissed: true });
  scheduleSave();
  refresh();
  return true;
}

/** A message went out of an account, from its page or from the hidden one. */
function noteMessageSent(id: string, from: 'page' | 'auto'): void {
  const opened = quota.messageSent(id);
  const known = id in quota.snapshot() || id in quota.sessions();
  journal.record('message-sent', who(id), {
    from,
    windowOpened: opened,
    // How long the account stayed idle after its window ended, before this first message.
    ...(opened ? { afterEndMin: windowGaps.opened(id, Date.now()) } : {}),
    // Why no window was deduced: one is known already, or the last one was never seen ending.
    ...(opened ? {} : { reason: known ? 'window-already-known' : 'window-end-unknown' }),
  });
  if (opened) noteWindow(id, 'message-sent');
  if (from === 'page') offerPushHint(id);
  // The user is writing again, in the conversation or another: there is nothing to offer.
  if (from === 'page' && (proposals.delete(id) || paused.delete(id))) {
    journal.record('resume-dropped', who(id), { why: 'user-wrote' });
    proposalsChanged();
  }
}

function traceAutoMessage(event: AutoMessageTrace): void {
  const account = who(event.id);
  switch (event.type) {
    case 'ignored':
      journal.record('send-ignored', account, { reason: event.reason, atLaunch: event.atLaunch });
      break;
    case 'attempt':
      journal.record('send-attempt', account, {
        attempt: event.attempt + 1,
        kind: event.kind,
        newConversation: event.newChat,
      });
      break;
    case 'result':
      journal.record(
        'send-result',
        account,
        event.ok
          ? { attempt: event.attempt + 1, ok: true, ms: event.ms }
          : { attempt: event.attempt + 1, ok: false, reason: event.reason, ms: event.ms }
      );
      break;
    case 'stopped':
      journal.record('send-stopped', account, {
        attempt: event.attempt + 1,
        reason: event.reason,
      });
      break;
    case 'sent':
      journal.record('send-done', account, { kind: event.kind, attempt: event.attempt + 1 });
      break;
    case 'gave-up':
      journal.record('send-gave-up', account, { kind: event.kind, reason: event.reason });
      break;
  }
}

/** Where every account stands, to read the rest of the journal against. */
function noteAccounts(why: string): void {
  const limits = quota.snapshot();
  const sessions = quota.sessions();
  for (const acc of state.accounts) {
    if (!providerOf(acc.provider).autoSend) continue;
    const limit = limits[acc.id];
    const session = sessions[acc.id];
    journal.record('account-status', who(acc.id), {
      why,
      scheduled: acc.id in state.scheduled,
      resume: resumeStage(acc.id) ?? 'none',
      greeting: acc.autoGreeting === true,
      windowSource: limit ? 'banner' : session ? 'deduced' : 'none',
      windowEndsAt: momentDetail(limit?.resetsAt ?? session?.resetsAt),
    });
  }
}

/** The journal as text, with what it was taken from. */
function journalText(): string {
  return journal.format({
    app: `${app.getName()} ${app.getVersion()}`,
    system: `${process.platform} ${process.arch} (electron ${process.versions.electron})`,
    wake: !WAKE_SUPPORTED
      ? 'unsupported'
      : `${state.wakeMac ? 'on' : 'off'}, allowed=${wakeAllowed}`,
  });
}

/** Saves the journal in the Downloads folder. Returns where, or null. */
function exportJournal(): string | null {
  try {
    const text = journalText();
    const day = new Date().toISOString().slice(0, 10);
    const file = path.join(app.getPath('downloads'), `cenacle-diagnostics-${day}.txt`);
    fs.writeFileSync(file, text, 'utf8');
    return file;
  } catch (err) {
    console.error('Could not export the diagnostics journal:', err);
    return null;
  }
}

// First launch: the window fills the usable area of the screen (below the menu bar and the
// Dock). Later launches: last known size, as long as it is still visible on a connected
// screen (an unplugged external display, for example).
function initialBounds(): Rectangle {
  const b = state.bounds;
  if (b) {
    const visible = screen.getAllDisplays().some((d) => {
      const w = d.workArea;
      const overlapW = Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x);
      const overlapH = Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y);
      return overlapW >= 200 && overlapH >= 120;
    });
    if (visible) return b;
  }
  return screen.getPrimaryDisplay().workArea;
}

function writeState(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  try {
    state.usage = quota.save();
    writeStateFile(stateFile(), state);
  } catch (err) {
    console.error('Could not save the state:', err);
  }
}

function scheduleSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(writeState, 300);
}

// ------------------------------------------------------------------ usage limits

// When each account's last window ended, to tell in the journal how long it stayed idle after it.
const windowGaps = createWindowGaps();

// The service pages report the usage banner they show (see preload/service.ts); the tracker
// turns it into a state per account and wakes up when the limit is reset.
const quota = createQuotaTracker({
  onChange: () => {
    notify();
    scheduleSave();
    updateWake();
  },
  onReset: (id, previous) => {
    journal.record('limit-reset', who(id), {
      level: previous.level,
      resetsAt: momentDetail(previous.resetsAt),
    });
    notifyQuotaBack(id, previous);
    // The limit is lifted: what was offered or turned off belonged to that window.
    if (proposals.delete(id) || paused.delete(id)) proposalsChanged();
  },
  // What ended while the computer slept is told when it wakes (see `powerMonitor` below), what
  // ended while the app was closed when the state is put back (`launching`).
  onWindowEnded: (id, end) => {
    windowGaps.ended(id, end.endedAt);
    journal.record('window-ended', who(id), {
      endedAt: momentDetail(end.endedAt),
      exact: end.exact,
      // How late it is told: a long delay means the computer slept or the app was closed.
      lateMs: Date.now() - end.endedAt,
      atLaunch: launching,
    });
    // A Mac woken for this must not fall asleep again before the message is out (retries wait).
    const blocker = powerSaveBlocker.start('prevent-app-suspension');
    void autoMessage.windowEnded(id, { atLaunch: launching }).finally(() => {
      powerSaveBlocker.stop(blocker);
    });
  },
});
// True until the previous launch's state is put back: the windows that ended meanwhile are told then.
let launching = true;

// A limit that was reached is back: tell the user, as the service's own notifications do (the
// account name, its color dot). Nothing for the simple "more than 90 %" warning.
function notifyQuotaBack(id: string, previous: QuotaInfo): void {
  const acc = findAccount(id);
  if (!acc || previous.level !== 'reached') return;
  notifyAccount(acc, 'quota', t('quota.notifyTitle'), t('quota.notifyBody'));
}

const allows = (acc: Account, kind: NotificationKind): boolean =>
  notificationAllowed(state.notifications, acc.notifications, kind);

// The service pages hold back their own notifications themselves: each one is told what to do.
function tellPages(): void {
  for (const acc of state.accounts) {
    const view = views.get(acc.id);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send('account:quiet', !allows(acc, 'site'));
    }
  }
}

function setNotification(id: string | null, key: NotificationKey, shown: boolean): boolean {
  if (id === null) {
    state.notifications = chooseForAll(state.notifications, key, shown);
  } else {
    const acc = findAccount(id);
    if (!acc) return false;
    const own = chooseForAccount(state.notifications, acc.notifications, key, shown);
    if (own) acc.notifications = own;
    else delete acc.notifications;
  }
  tellPages();
  scheduleSave();
  notify();
  return true;
}

// A system notification about an account: its name and color dot, and a click that goes to it.
// `chat` is the conversation it is about (see notification-tracker.ts), when there is one: the
// notification then closes by itself once the user is back on that very conversation, instead of
// lingering in the notification center.
function notifyAccount(
  acc: Account,
  kind: NotificationKind,
  title: string,
  body: string,
  /** What the click does besides showing the account. */
  then?: () => void,
  chat?: string
): void {
  if (!Notification.isSupported() || !allows(acc, kind)) return;
  const id = acc.id;
  const n = new Notification({
    title: `${acc.name} · ${title}`,
    body,
    icon: nativeImage.createFromDataURL(dotDataUrl(acc.color)),
    sound: notificationSound(kind),
  });
  const forget = notificationTracker.track(id, chat, n);
  n.once('close', forget);
  n.on('click', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
    selectAccount(id);
    then?.();
  });
  n.show();
}

// The account `id` is in front and on screen: closes the system notifications it makes moot (see
// notification-tracker.ts). Called whenever that could have just become true (the view gained
// focus, the window came back, the account's page navigated).
function checkNotificationsSeen(id: string): void {
  if (!win || win.isDestroyed() || !win.isFocused()) return;
  const view = views.get(id);
  if (!view || view.webContents.isDestroyed() || !view.getVisible()) return;
  let chat: string | undefined;
  try {
    chat = new URL(view.webContents.getURL()).pathname;
  } catch {
    chat = undefined;
  }
  notificationTracker.seen(id, chat);
}

// ------------------------------------------------------------------ automatic messages

// When a usage window ends, an account sends by itself, from a hidden page, what it has to send: a
// message the user scheduled (once, then it is removed), else the resume of a conversation the
// limit cut short (once too), else a greeting if its box is ticked.
// Either one starts the next window (see auto-message.ts). A greeting always goes to the same
// conversation, a new one when it is gone; a scheduled message goes to the one it was written for.
const SENT_TITLES = {
  scheduled: 'scheduled.sentTitle',
  resume: 'resume.sentTitle',
  greeting: 'autoGreeting.sentTitle',
} as const;

// A resume that will not be sent: the user is told by the strip or the mark disappearing.
function dropResume(id: string, why: string): void {
  if (!(id in state.resumes)) return;
  delete state.resumes[id];
  journal.record('resume-dropped', who(id), { why });
  scheduleSave();
  updateWake();
  notify();
}

const autoMessage = createAutoMessage({
  trace: traceAutoMessage,
  job: (id, atLaunch) => {
    const acc = findAccount(id);
    if (!acc || !providerOf(acc.provider).autoSend) return null;
    const scheduled = state.scheduled[id];
    if (scheduled) {
      return {
        kind: 'scheduled',
        text: scheduled.text,
        url: scheduled.url === null ? null : restorableUrl(scheduled.url, urlOf(acc)),
        replaceable: false,
      };
    }
    // A resume was armed by the user (or by their choice of "automatic"): like a message they
    // wrote, it is caught up with after the app was closed. It goes to the conversation that was
    // cut, and only to that one.
    const resume = state.resumes[id];
    if (resume) {
      return {
        kind: 'resume',
        text: state.resumeText || t('resume.text'),
        url: restorableUrl(resume.url, urlOf(acc)),
        replaceable: false,
      };
    }
    // What ended while the app was closed is only caught up with for a message the user wrote:
    // they are back, and their own next message opens the window.
    if (atLaunch || acc.autoGreeting !== true) return null;
    return {
      kind: 'greeting',
      text: t('autoGreeting.text'),
      url: restorableUrl(state.greetingChats[id], urlOf(acc)),
      replaceable: true,
    };
  },
  // A banner that is shown (even a warning) or a deduced window: one is open, nothing to start.
  isWindowOpen: (id) => id in quota.snapshot() || id in quota.sessions(),
  send: async (id, job, url) => {
    const acc = findAccount(id);
    const provider = acc ? providerOf(acc.provider) : undefined;
    const shape = provider?.autoSend;
    if (!acc || !provider || !shape) return { ok: false, reason: 'no-composer' };
    return sendMessage(
      createHiddenPage({
        partition: partitionOf(acc.id),
        userAgent: provider.ua === 'clean' ? CLEAN_USER_AGENT : undefined,
      }),
      { url: url ?? newChatUrl(urlOf(acc), shape), text: job.text, shape }
    );
  },
  onSent: (id, job, conversationUrl) => {
    const acc = findAccount(id);
    const shape = acc && providerOf(acc.provider).autoSend;
    if (!acc || !shape) return;
    // The hidden page has no link with the tracker: it is told here that a message went out.
    noteMessageSent(id, 'auto');
    if (job.kind === 'greeting') {
      // A conversation address, not the page that starts one (the service did not move it yet).
      const saved = restorableUrl(conversationUrl, urlOf(acc));
      if (
        saved &&
        new URL(saved).pathname !== shape.newChatPath &&
        state.greetingChats[id] !== saved
      ) {
        state.greetingChats[id] = saved;
        scheduleSave();
      }
    } else if (job.kind === 'scheduled') {
      delete state.scheduled[id];
    }
    // A window is open now: a resume that waited behind the message has no reason to go out later.
    if (job.kind !== 'greeting') {
      delete state.resumes[id];
      scheduleSave();
      notify();
    }
    const end = quota.sessions()[id]?.resetsAt;
    notifyAccount(
      acc,
      job.kind,
      t(SENT_TITLES[job.kind]),
      end === undefined
        ? t('autoGreeting.sentBodyUnknown')
        : t('autoGreeting.sentBody', { time: formatTime(end, locale) }),
      undefined,
      chatPath(conversationUrl, urlOf(acc))
    );
  },
  // A scheduled message that finds a window open stays scheduled; without this, nothing says so.
  // A resume does not stay: the user went on by themselves, in that conversation or another.
  onSkipped: (id, job) => {
    const acc = findAccount(id);
    if (acc && job.kind === 'resume') dropResume(id, 'window-open');
    if (!acc || job.kind !== 'scheduled') return;
    notifyAccount(acc, 'failure', t('scheduled.skippedTitle'), t('scheduled.skippedBody'));
  },
  onGaveUp: (id, job, reason: SendFailure) => {
    const acc = findAccount(id);
    if (!acc) return;
    const why = t(`autoGreeting.reason.${reason}`);
    // A resume that could not go out is not kept for the next window: it was meant for this one.
    if (job.kind === 'resume') dropResume(id, 'gave-up');
    notifyAccount(
      acc,
      'failure',
      t(job.kind === 'resume' ? 'resume.failedTitle' : 'autoGreeting.failedTitle'),
      job.kind === 'greeting'
        ? t('autoGreeting.failedBody', { reason: why })
        : job.kind === 'resume'
          ? t('resume.failedBody', { reason: why })
          : t('scheduled.failedBody', { reason: why })
    );
  },
});

// ------------------------------------------------------------------ waking the Mac

// A Mac asleep at the end of a usage window sends nothing. With the setting on, it is woken just
// after the earliest end among the accounts that have something to send (see wake.ts). The test
// harness replaces the Mac by a log: CENACLE_TEST_WAKE_LOG (ignored in a packaged app).
const wakeTestLog = (!app.isPackaged && process.env.CENACLE_TEST_WAKE_LOG) || undefined;
const fakeMac = wakeTestLog ? createFakeRun(wakeTestLog) : undefined;
const runWake = fakeMac?.run ?? createRun();
const runWakeNow = fakeMac?.runNow ?? runNow;
const WAKE_SUPPORTED = process.platform === 'darwin' || fakeMac !== undefined;
const wakePlanner = createWakePlanner(runWake);
// The administrator rule that lets the app schedule a wake without a password is in place.
let wakeAllowed = false;
let wakeTimer: NodeJS.Timeout | undefined;

let wakeProbed = false;
async function probeWake(): Promise<void> {
  const before = wakeAllowed;
  wakeAllowed = WAKE_SUPPORTED && (await runWake(probeCommand())).ok;
  // Told the first time and whenever the answer changes.
  if (WAKE_SUPPORTED && (!wakeProbed || wakeAllowed !== before)) {
    journal.record('wake-probe', undefined, { allowed: wakeAllowed });
  }
  wakeProbed = true;
}

/** The moment to wake the Mac for, if any (see `wakeTarget`). */
function wantedWake(): number | null {
  if (!WAKE_SUPPORTED || !state.wakeMac || !wakeAllowed) return null;
  const limits = quota.snapshot();
  const sessions = quota.sessions();
  const ends: number[] = [];
  for (const acc of state.accounts) {
    if (!providerOf(acc.provider).autoSend) continue;
    // Nothing to send when its window ends: no reason to wake the Mac for it.
    if (!state.scheduled[acc.id] && !state.resumes[acc.id] && acc.autoGreeting !== true) continue;
    const end = limits[acc.id]?.resetsAt ?? sessions[acc.id]?.resetsAt;
    if (end !== undefined) ends.push(end);
  }
  return wakeTarget(ends, Date.now());
}

// Called whenever what decides the moment may have changed; many changes come at once.
function updateWake(): void {
  if (!state || !WAKE_SUPPORTED) return;
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(async () => {
    const wanted = wantedWake();
    const before = wakePlanner.current();
    const ok = await wakePlanner.plan(wanted);
    if (!ok || wakePlanner.current() !== before) {
      journal.record('wake-plan', undefined, {
        wakeAt: momentDetail(wanted ?? undefined),
        ok,
        setting: state.wakeMac === true,
      });
    }
    // Refused: the rule was probably taken away since. The setting then says so.
    if (!ok) await probeWake();
    notify();
  }, 500);
}

async function setWake(enabled: boolean): Promise<WakeOutcome> {
  if (!WAKE_SUPPORTED) return 'failed';
  if (enabled && !wakeAllowed) {
    const user = os.userInfo().username;
    if (!isSafeUserName(user)) return 'failed';
    const done = await runWake(asAdministrator(installScript(user)));
    if (done.cancelled) return 'cancelled';
    await probeWake();
    if (!done.ok || !wakeAllowed) return 'failed';
  }
  state.wakeMac = enabled;
  scheduleSave();
  updateWake();
  notify();
  return 'ok';
}

async function removeWakePermission(): Promise<boolean> {
  if (!WAKE_SUPPORTED) return false;
  // The wake event is cancelled while the rule still allows it.
  await wakePlanner.plan(null);
  const done = await runWake(asAdministrator(uninstallScript()));
  await probeWake();
  if (done.ok && !wakeAllowed) {
    state.wakeMac = false;
    scheduleSave();
  }
  updateWake();
  notify();
  return done.ok;
}

function setAutoGreeting(id: string, enabled: boolean): boolean {
  const acc = findAccount(id);
  if (!acc || !providerOf(acc.provider).autoSend) return false;
  if (enabled) acc.autoGreeting = true;
  else delete acc.autoGreeting;
  updateWake();
  refresh({ relayout: false });
  return true;
}

// The address a message written now is meant for: the conversation the account's page shows, or
// null (a new conversation) when it shows the page that starts one, or none that can be reopened.
function conversationOf(acc: Account): string | null {
  const shape = providerOf(acc.provider).autoSend;
  const view = views.get(acc.id);
  const shown = view && !view.webContents.isDestroyed() ? view.webContents.getURL() : acc.lastUrl;
  const url = restorableUrl(shown, urlOf(acc));
  if (!url || !shape) return null;
  const { pathname } = new URL(url);
  return pathname === shape.newChatPath || pathname === '/' ? null : url;
}

function setScheduledMessage(id: string, text: unknown): boolean {
  const acc = findAccount(id);
  if (!acc || !providerOf(acc.provider).autoSend) return false;
  if (text === null) {
    delete state.scheduled[id];
  } else {
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean || clean.length > MAX_SCHEDULED_LENGTH) return false;
    state.scheduled[id] = { text: clean, url: conversationOf(acc) };
  }
  journal.record(text === null ? 'schedule-removed' : 'schedule-set', who(id), {
    ...(text === null ? {} : { textLength: state.scheduled[id]?.text.length ?? 0 }),
    ...(text === null ? {} : { conversation: state.scheduled[id]?.url ? 'existing' : 'new' }),
  });
  noteWindow(id, 'schedule');
  scheduleSave();
  updateWake();
  notify();
  return true;
}

// ------------------------------------------------------------------ resume

// The resumes offered to the user (by account id, with the conversation they are about), until they
// answer, write something, or the limit is lifted. In memory only: a proposal is for the moment.
const proposals = new Map<string, string>();
// The resumes the user turned off, kept so that they can turn them on again until the limit is
// lifted (a refused offer, or an armed resume that was cancelled). In memory only.
const paused = new Map<string, string>();

function resumeStage(id: string): ResumeStage | null {
  if (id in state.resumes) return 'armed';
  if (proposals.has(id)) return 'proposed';
  return paused.has(id) ? 'paused' : null;
}

// The strip that offers a resume takes room: the pages are placed again, then the window is told.
function proposalsChanged(): void {
  applyLayout();
  notify();
}

// A service page showed that the limit was reached while a reply was being written. The reply may
// have been cut; or it may have been the last one the limit allowed, which cannot be told apart.
// Hence the proposal as the default: only an account set to "automatic" acts without being asked.
function noteInterruption(acc: Account): void {
  if (!providerOf(acc.provider).autoSend) return;
  const url = conversationOf(acc);
  const mode = effectiveResumeMode(acc.resumeMode, state.resumeMode);
  const outcome = onInterruption({
    mode,
    conversation: url !== null,
    scheduled: acc.id in state.scheduled,
    armed: acc.id in state.resumes,
    proposed: proposals.has(acc.id),
    paused: paused.has(acc.id),
  });
  journal.record('interruption', who(acc.id), {
    mode,
    outcome: outcome.action,
    ...(outcome.action === 'ignore' ? { reason: outcome.reason } : {}),
  });
  if (outcome.action === 'ignore' || url === null) return;
  if (outcome.action === 'arm') {
    armResume(acc.id, url);
  } else {
    proposals.set(acc.id, url);
    proposalsChanged();
  }
}

function armResume(id: string, url: string): void {
  state.resumes[id] = { url };
  proposals.delete(id);
  paused.delete(id);
  applyLayout();
  journal.record('resume-armed', who(id), { text: state.resumeText ? 'custom' : 'default' });
  noteWindow(id, 'resume');
  scheduleSave();
  updateWake();
  notify();
}

function acceptResume(id: string, replaceScheduled: boolean): boolean {
  const acc = findAccount(id);
  // Offered, or turned off by the user who changed their mind.
  const url = proposals.get(id) ?? paused.get(id);
  if (!acc || url === undefined) return false;
  if (replaceScheduled) cancelScheduledMessage(id);
  armResume(id, url);
  return true;
}

// Turns off the resume offered to an account, or the one that is armed. It is not forgotten: the
// header keeps a button to turn it on again, until the limit is lifted or the user writes.
function dismissResume(id: string): boolean {
  if (!findAccount(id)) return false;
  const offered = proposals.get(id);
  if (offered !== undefined) {
    proposals.delete(id);
    paused.set(id, offered);
    journal.record('resume-paused', who(id), { why: 'declined' });
    proposalsChanged();
    return true;
  }
  const armed = state.resumes[id];
  if (!armed) return false;
  delete state.resumes[id];
  paused.set(id, armed.url);
  journal.record('resume-paused', who(id), { why: 'cancelled' });
  scheduleSave();
  updateWake();
  notify();
  return true;
}

function setResumeMode(id: string | null, mode: ResumeMode | null): boolean {
  if (id === null) {
    if (mode === null) return false;
    state.resumeMode = mode;
  } else {
    const acc = findAccount(id);
    if (!acc || !providerOf(acc.provider).autoSend) return false;
    if (mode === null) delete acc.resumeMode;
    else acc.resumeMode = mode;
  }
  scheduleSave();
  notify();
  return true;
}

function setResumeText(text: string): boolean {
  const clean = text.trim();
  if (clean.length > MAX_RESUME_TEXT) return false;
  state.resumeText = clean;
  scheduleSave();
  notify();
  return true;
}

// What was cancelled last for each account, so that "Restore" gives the message back exactly as it
// was (the conversation it is meant for included). Kept in memory only: it is a few seconds' grace.
const cancelledSchedules = new Map<string, ScheduledMessage>();

function cancelScheduledMessage(id: string): boolean {
  const current = state.scheduled[id];
  if (!current) return false;
  cancelledSchedules.set(id, current);
  delete state.scheduled[id];
  journal.record('schedule-cancelled', who(id));
  scheduleSave();
  updateWake();
  notify();
  return true;
}

function restoreScheduledMessage(id: string): boolean {
  const previous = cancelledSchedules.get(id);
  cancelledSchedules.delete(id);
  // Something was scheduled since, or the account is gone: that one wins.
  if (!previous || state.scheduled[id] || !findAccount(id)) return false;
  state.scheduled[id] = previous;
  journal.record('schedule-restored', who(id));
  scheduleSave();
  updateWake();
  notify();
  return true;
}

// ------------------------------------------------------------------ settings (language, theme)

// Recomputes the effective interface language from the current override (or the system
// language). Must run once after `state` is loaded, and again whenever the override changes.
//
// Unlike applyTheme() below, this cannot also react to the OS setting changing while the app is
// running: Electron has no equivalent of nativeTheme's 'updated' event for the system language,
// so "System" only re-reads app.getLocale() the next time the app starts.
function applyLocale(): void {
  locale = state.localeOverride ?? systemLocale();
}

// `nativeTheme.themeSource` is what actually drives the look: Electron matches
// `prefers-color-scheme` in every renderer (this interface and every service page) to it, so our
// CSS (styles.css) and each service's own dark mode follow without further wiring.
function applyTheme(): void {
  nativeTheme.themeSource = state.theme;
}

// Keeps the window's own background in step: on an explicit theme change (above) and whenever
// 'system' tracks the OS and the OS theme itself changes.
nativeTheme.on('updated', () => {
  if (win && !win.isDestroyed())
    win.setBackgroundColor(nativeTheme.shouldUseDarkColors ? BG_DARK : BG_LIGHT);
});

// 'system' resets the override (see applyLocale); it isn't itself a Locale, hence the extra check
// isLocale doesn't cover, unlike isTheme below where 'system' is already one of Theme's members.
function setLocaleOverride(pref: unknown): void {
  if (pref !== 'system' && !isLocale(pref)) return;
  state.localeOverride = pref === 'system' ? null : pref;
  applyLocale();
  refresh({ relayout: false });
}

function setTheme(pref: unknown): void {
  if (!isTheme(pref)) return;
  state.theme = pref;
  applyTheme();
  refresh({ relayout: false });
}

// ------------------------------------------------------------------ links and popups

// Sign-in popups (OAuth, GitHub connectors, etc.) must stay in the same session as their
// originating page so the sign-in ends up on the right account. Everything else (links in
// conversations, for example) opens in the default browser.

const makeWindowOpenHandler =
  (provider: Provider) =>
  (details: HandlerDetails): WindowOpenHandlerResponse => {
    let url: URL;
    try {
      url = new URL(details.url);
    } catch {
      return { action: 'deny' };
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      if (url.protocol === 'mailto:') void shell.openExternal(details.url);
      return { action: 'deny' };
    }
    if (
      details.disposition === 'new-window' ||
      isAuthHost(url.hostname, provider) ||
      OAUTH_PATH.test(url.pathname)
    ) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 720,
          autoHideMenuBar: true,
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    void shell.openExternal(url.toString());
    return { action: 'deny' };
  };

// ------------------------------------------------------------------ views (one per account)

const restrictedSessions = new WeakSet<Session>();

/** Limits what service pages may ask for (see permissions.ts). Done once per session. */
function restrictPermissions(ses: Session): void {
  if (restrictedSessions.has(ses)) return;
  restrictedSessions.add(ses);
  ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
    callback(
      isPermissionAllowed({
        permission,
        mediaTypes: 'mediaTypes' in details ? details.mediaTypes : undefined,
        isMainFrame: details.isMainFrame,
      })
    );
  });
  // Synchronous checks (`Notification.permission`, `navigator.permissions.query`).
  ses.setPermissionCheckHandler((_wc, permission, _origin, details) =>
    isPermissionAllowed({
      permission,
      // A device-enumeration check ('unknown') grants no capture: only refuse the camera.
      mediaTypes: 'mediaType' in details && details.mediaType !== 'video' ? ['audio'] : undefined,
      isMainFrame: details.isMainFrame ?? true,
    })
  );
}

// Holding ⌘ / Ctrl shows each account's number in the interface. The focus is usually inside a
// service page, not in the interface, so every view is listened to.
const shortcutHint = createShortcutHint({
  modifier: shortcutModifierFor(process.platform),
  onChange: (visible) => {
    if (win && !win.isDestroyed()) win.webContents.send('shortcut-hint', visible);
  },
});

function trackShortcutHint(wc: WebContents): void {
  wc.on('before-input-event', (_event, input) => shortcutHint.handleInput(input));
  wc.on('blur', () => shortcutHint.reset());
  switcher.track(wc);
}

// ------------------------------------------------------------------ account switcher

// Holding the shortcut to the next account shows the panel of the accounts (switcher-view.ts).
const switcher = createSwitcher(
  {
    window: () => win,
    isMac,
    shortcut: () => state.switcherShortcut,
    publicState: () => publicState(),
    blocked: () => settingsOpen || !!capturingShortcut || dragging,
    sequence: () => switchSequence(),
    activeId: () => state.activeId,
    goTo: (id) => void selectAccount(id),
    focusActive: () => activeContents()?.focus(),
  },
  // (a test does not wait minutes for the panel's page to go)
  { idleMs: Number(process.env.CENACLE_TEST_SWITCHER_IDLE_MS) || undefined }
);

// Icons already looked at, by service: the page announces its icon again on each navigation.
const iconsSeen = new Map<string, string>();

/** The image at `source`, as a data URL, or null if it is missing, too big or not an image. */
async function fetchIcon(
  source: string,
  ses: Session,
  headers?: Record<string, string>
): Promise<string | null> {
  if (source.startsWith('data:')) return source;
  try {
    const res = await ses.fetch(source, { headers, signal: AbortSignal.timeout(8000) });
    const length = Number(res.headers.get('content-length') ?? 0);
    if (!res.ok || length > MAX_ICON_LENGTH) return null;
    return toIconUrl(res.headers.get('content-type'), new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

/** Keeps the icon a service's page announces, to show it next to the service's name. */
async function learnProviderIcon(acc: Account, wc: WebContents, favicons: string[]): Promise<void> {
  if (bundledIcons[acc.provider]) return;
  const serviceUrl = urlOf(acc);
  try {
    // Only the service's own pages count, not a sign-in page of another site.
    if (new URL(wc.getURL()).origin !== new URL(serviceUrl).origin) return;
  } catch {
    return;
  }
  for (const favicon of favicons.slice(0, 3)) {
    const source = iconSource(favicon, serviceUrl);
    if (!source) continue;
    if (iconsSeen.get(acc.provider) === source) return;
    const icon = await fetchIcon(source, wc.session);
    if (!icon) continue;
    iconsSeen.set(acc.provider, source);
    if (state.providerIcons[acc.provider] !== icon) {
      state.providerIcons[acc.provider] = icon;
      scheduleSave();
      notify();
    }
    return;
  }
}

const DISCOVERY_RETRY_MS = 10 * 60_000;
const lastDiscovery = new Map<string, number>();

/**
 * The icon of a service, found without opening its page in a view: the icon its start page
 * names, else the conventional `/favicon.ico`. A service whose account is never shown (it is
 * outside the grid) would otherwise never reveal its icon.
 */
async function discoverIcon(acc: Account): Promise<string | null> {
  const ses = session.fromPartition(partitionOf(acc.id));
  const page = urlOf(acc);
  const headers =
    providerOf(acc.provider).ua === 'clean' ? { 'user-agent': CLEAN_USER_AGENT } : undefined;
  let html = '';
  try {
    const res = await ses.fetch(page, { headers, signal: AbortSignal.timeout(8000) });
    if (res.ok && res.headers.get('content-type')?.includes('text/html')) html = await res.text();
  } catch {
    // offline, or the page refuses: the conventional address is still tried
  }
  for (const candidate of iconCandidates(html, page)) {
    const source = iconSource(candidate, page);
    const icon = source ? await fetchIcon(source, ses, headers) : null;
    if (icon) return icon;
  }
  return null;
}

/** Looks up the icon of every service in use that has none yet (at most once in a while). */
async function discoverProviderIcons(): Promise<void> {
  for (const id of new Set(state.accounts.map((a) => a.provider))) {
    if (state.providerIcons[id] || bundledIcons[id]) continue;
    if (Date.now() - (lastDiscovery.get(id) ?? Number.NEGATIVE_INFINITY) < DISCOVERY_RETRY_MS) {
      continue;
    }
    lastDiscovery.set(id, Date.now());
    const acc = state.accounts.find((a) => a.provider === id);
    const icon = acc ? await discoverIcon(acc) : null;
    // A page may have announced its own icon in the meantime: that one wins.
    if (icon && !state.providerIcons[id]) {
      state.providerIcons[id] = icon;
      scheduleSave();
      notify();
    }
  }
}

function createView(acc: Account, parent: BrowserWindow): WebContentsView {
  const provider = providerOf(acc.provider);
  const partition = partitionOf(acc.id);
  // 'native': leave Electron's identifier as is (see providers.ts).
  restrictPermissions(session.fromPartition(partition));
  if (provider.ua === 'clean') session.fromPartition(partition).setUserAgent(CLEAN_USER_AGENT);
  // A message accepted by the service opens a usage window when the previous one has ended.
  if (provider.sentMessage) {
    // Dev builds keep the POST requests of the page for View → Development → Capture send requests,
    // and every request while a session is recorded (View → Development → Record session).
    const log = app.isPackaged ? null : requestLogOf(acc.id);
    watchSentMessages(
      session.fromPartition(partition),
      new URL(urlOf(acc)).origin,
      provider.sentMessage,
      () => quota.messageSent(acc.id),
      log
        ? (request, recognized) => {
            log.add(request, recognized, Date.now());
            if (recording?.id === acc.id) sessionRecorder.request(request, recognized, Date.now());
          }
        : undefined
    );
  }

  // What the service asks of its server about notifications (a switch of its settings, a push key):
  // method, address without identifiers, status, never a header or a body. For the diagnostics
  // journal only; nothing changes for the page.
  const origin = new URL(urlOf(acc)).origin;
  watchPushRequests(session.fromPartition(partition), origin, (detail) => {
    if (probeLimiter.allow(acc.id)) journal.record('notification-request', who(acc.id), detail);
  });
  // The worker of the service does its part of push (it subscribes when the page asks it to): when
  // that fails, it says so in its console, which the journal keeps for push lines only.
  watchServiceWorkerConsole(session.fromPartition(partition), origin, (raw) =>
    recordProbeReport(acc.id, raw)
  );

  const view = new WebContentsView({
    webPreferences: {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Exposes nothing to the page: only dresses up its notifications (account name + color dot).
      preload: path.join(__dirname, '../preload/service.js'),
    },
  });
  const wc = view.webContents;
  const onWindowOpen = makeWindowOpenHandler(provider);
  wc.setWindowOpenHandler(onWindowOpen);
  attachContextMenu(wc, t);
  trackShortcutHint(wc);
  wc.on('page-favicon-updated', (_event, favicons) => void learnProviderIcon(acc, wc, favicons));
  // A page that loads while its session is recorded (a reload, a new address) is told again.
  wc.on('dom-ready', () => {
    if (recording?.id === acc.id) wc.send('recorder:set', true);
  });
  // The answer to a refused message tells the weekly window too. The debugger is the page's only
  // once a recording or DevTools has it: the reader gives it up then, and takes it back on a load.
  if (provider.sentMessage) {
    const reader = createLimitReader(
      wc.debugger,
      new URL(urlOf(acc)).origin,
      provider.sentMessage.path,
      (answer) => noteLimitAnswer(acc.id, answer)
    );
    limitReaders.set(acc.id, reader);
    wc.on('dom-ready', () => {
      if (recording?.id !== acc.id) reader.start();
    });
  }
  const { autoSend } = provider;
  if (autoSend) {
    const origin = new URL(urlOf(acc)).origin;
    const page = {
      url: () => (wc.isDestroyed() ? '' : wc.getURL()),
      run: (script: string) => wc.executeJavaScript(script),
    };
    wc.on('dom-ready', () => landmarks.navigated(acc.id, page, origin, autoSend, true));
    wc.on('did-navigate-in-page', (_event, _url, isMainFrame) => {
      if (isMainFrame) landmarks.navigated(acc.id, page, origin, autoSend, false);
    });
  }
  wc.on('did-create-window', (child) => {
    child.webContents.setWindowOpenHandler(onWindowOpen);
    attachContextMenu(child.webContents, t);
  });
  // On Windows a view takes the native focus while its first page is still committing. When that load
  // is slow, the account the user selected in the meantime must not be overridden by this late focus.
  let firstLoadDone = false;
  wc.once('did-stop-loading', () => {
    firstLoadDone = true;
  });
  wc.on('focus', () => {
    // A hidden view (another account, "single" mode) does not choose the active account: when the
    // app closes, Chromium may give it the focus back and skew the account kept at next launch.
    if (!view.getVisible()) return;
    if (!firstLoadDone && state.activeId !== acc.id) {
      // Not a choice of the user: give the focus back to the account that is really active.
      activeContents()?.focus();
      return;
    }
    unread.clear(acc.id);
    checkNotificationsSeen(acc.id);
    if (state.activeId !== acc.id && findAccount(acc.id)) {
      state.activeId = acc.id;
      refresh({ relayout: false });
    }
  });
  // Remember the conversation each account is on (pages of an app change address without
  // reloading: `did-navigate-in-page`).
  const remember = (url: string) => {
    const current = findAccount(acc.id);
    const next = restorableUrl(url, urlOf(acc));
    if (!current || next === null || current.lastUrl === next) return;
    current.lastUrl = next;
    scheduleSave();
    // So a pinned tile's "Épinglé" badge (see CellHeaders.tsx) notices the account navigated to
    // the conversation it points at without waiting for some unrelated state change to push it.
    notify();
  };
  wc.on('did-navigate', (_event, url) => {
    remember(url);
    checkNotificationsSeen(acc.id);
  });
  wc.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (!isMainFrame) return;
    remember(url);
    checkNotificationsSeen(acc.id);
  });
  wc.loadURL(restorableUrl(acc.lastUrl, urlOf(acc)) ?? urlOf(acc)).catch(() => {
    /* offline: Chromium's error page is shown, "reload" tries again */
  });
  parent.contentView.addChildView(view);
  views.set(acc.id, view);
  return view;
}

function destroyView(id: string): void {
  const view = views.get(id);
  if (!view) return;
  views.delete(id);
  limitReaders.get(id)?.stop();
  limitReaders.delete(id);
  landmarks.forget(id);
  landmarkAlerts.remove(id);
  if (win && !win.isDestroyed()) win.contentView.removeChildView(view);
  if (!view.webContents.isDestroyed()) view.webContents.close();
}

function activeContents(): WebContents | null {
  const view = views.get(state.activeId);
  return view && !view.webContents.isDestroyed() ? view.webContents : null;
}

// A pin's target is validated down to a `{kind:'url'}` one at creation time (see shared/pinned.ts'
// addPinned/parsePinned), so this is really just a type narrowing, never an actual fallback.
const pinnedUrl = (pin: PinnedConversation): string | null =>
  pin.target.kind === 'url' ? pin.target.url : null;

/** A pinned conversation's own page (see shared/pinned.ts): its account's session, no quota or
 * limit wiring, no greeting, no history — none of that applies to one specific conversation kept
 * reachable on its own, and a pin is never the active account for any of it to attach to anyway. */
function createPinnedView(
  pin: PinnedConversation,
  url: string,
  parent: BrowserWindow
): WebContentsView {
  const provider = providerOf(pin.provider);
  const partition = partitionOf(pin.accountId);
  const view = new WebContentsView({
    webPreferences: {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, '../preload/service.js'),
    },
  });
  const wc = view.webContents;
  const onWindowOpen = makeWindowOpenHandler(provider);
  wc.setWindowOpenHandler(onWindowOpen);
  attachContextMenu(wc, t);
  wc.on('did-create-window', (child) => {
    child.webContents.setWindowOpenHandler(onWindowOpen);
    attachContextMenu(child.webContents, t);
  });
  // -3 is a load Chromium cancelled itself (e.g. this very navigation, superseded right away) —
  // not a sign the conversation is actually gone, unlike every other failure.
  wc.on('did-fail-load', (_event, errorCode) => {
    if (errorCode !== -3) markPinnedBroken(pin.id, true);
  });
  wc.loadURL(url).catch(() => {
    /* offline: did-fail-load (above) marks the pin broken; "reload" is not offered on one */
  });
  parent.contentView.addChildView(view);
  views.set(pin.id, view);
  return view;
}

// ------------------------------------------------------------------ layout

/** What the sidebar takes of the window now: its dragged width, the icon rail's, or nothing. */
const sidebarWidth = (): number => sidebarWidthFor(state.sidebarMode, state.sidebarW);

/** Where the cells are drawn: the window minus the sidebar. */
function contentArea(w: BrowserWindow): Area {
  const [width = 0, height = 0] = w.getContentSize();
  const sidebar = sidebarWidth();
  return { x: sidebar, y: 0, width: Math.max(0, width - sidebar), height };
}

/** Where the cells of the grid are drawn: the content area minus the margin that lets the frame of
 * the focused cell close on every side, including against the edges of the window. */
const gridArea = (w: BrowserWindow): Area => insetArea(contentArea(w), FOCUS_FRAME);

/** Same as `contentArea`, but measured against `displaySidebarW`: what the interface should draw
 * right now, mid-glide included, rather than the layout's final target. In grid mode it has the
 * same margin as `gridArea`. */
function displayArea(w: BrowserWindow): Area {
  const [width = 0, height = 0] = w.getContentSize();
  const area = { x: displaySidebarW, y: 0, width: Math.max(0, width - displaySidebarW), height };
  return state.layout === 'grid' ? insetArea(area, FOCUS_FRAME) : area;
}

/** Brings the grid in line with the accounts (and, in grid mode, makes the active account one of
 * its cells). Called before every layout so that computing the layout changes nothing. */
function syncGridState(): void {
  if (!win || win.isDestroyed()) return;
  const synced = syncGrid(
    state.grid,
    state.accounts.map((a) => a.id),
    state.activeId,
    gridArea(win),
    state.pinned.map((p) => p.id)
  );
  state.grid = synced.grid;
  if (state.layout === 'grid') state.activeId = synced.activeId;
}

function computeRects(w: BrowserWindow): { rects: Rect[]; dividers: Divider[] } {
  const toRect = (c: { id: string; x: number; y: number; width: number; height: number }): Rect => {
    // A cell that is offered a resume (or warned about its page, or offered to set up its
    // notifications) has a strip under its header: the page starts below it.
    const strip = proposals.has(c.id) || landmarkAlerts.warns(c.id) || pushHinted.has(c.id);
    const stripH = strip ? STRIP_H : 0;
    return { ...c, headerH: HEADER_H + stripH, stripH };
  };
  if (state.layout === 'grid') {
    const geometry = computeGrid(state.grid, gridArea(w));
    return { rects: geometry.cells.map(toRect), dividers: geometry.dividers };
  }
  return { rects: [toRect({ id: state.activeId, ...contentArea(w) })], dividers: [] };
}

/** The page a leaf of the grid should show: an account's, or a pinned conversation's own one (see
 * shared/pinned.ts) — null for a broken pin, which gets no page of its own at all (see
 * createPinnedView's own comment). */
function openLeafView(id: string, parent: BrowserWindow): WebContentsView | null {
  const acc = findAccount(id);
  if (acc) return createView(acc, parent);
  const pin = findPinned(id);
  const url = pin && !pin.broken ? pinnedUrl(pin) : null;
  return pin && url ? createPinnedView(pin, url, parent) : null;
}

/** Puts each service page where its cell is, and hides the ones that have no cell. */
function placeViews(list: Rect[]): void {
  if (!win || win.isDestroyed()) return;
  // Keep every service page hidden while the Settings dialog or the global-search panel covers
  // the window (see `settingsOpen`, `searchOpen`), whatever triggered this call (a resize, a
  // layout change…). Hiding a view only stops it from being painted — its page keeps running, so
  // a search already driving it live (searchAccount, see search-drive.ts) is unaffected.
  if (settingsOpen || searchOpen) {
    for (const view of views.values()) view.setVisible(false);
    return;
  }
  const shown = new Set(list.map((r) => r.id));
  for (const r of list) {
    const view = views.get(r.id) ?? openLeafView(r.id, win);
    if (!view) continue;
    view.setBounds({
      x: r.x,
      y: r.y + r.headerH,
      width: r.width,
      height: Math.max(0, r.height - r.headerH),
    });
    view.setVisible(true);
  }
  // Hidden views stay loaded: their conversations keep running in the background.
  for (const [id, view] of views) if (!shown.has(id)) view.setVisible(false);
}

// ------------------------------------------------------------------ transitions

const ANIMATION_MS = 160;
let tween: NodeJS.Timeout | null = null;

/** Off when the system asks for reduced motion. `CENACLE_ANIMATIONS` (0 or 1) overrides the
 * system, which the tests need: the CI machines have their animations switched off. */
function animationsEnabled(): boolean {
  if (process.env.CENACLE_ANIMATIONS === '0') return false;
  if (process.env.CENACLE_ANIMATIONS === '1') return true;
  try {
    return !systemPreferences.getAnimationSettings().prefersReducedMotion;
  } catch {
    return true;
  }
}

function stopTween(): void {
  if (tween) clearInterval(tween);
  tween = null;
}

const lerp = (from: number, to: number, t: number): number => Math.round(from + (to - from) * t);

/** Moves the cells from where they are to where they should be, in a few frames. The sidebar's own
 * width glides the same way, in lockstep, so a reset looks like one motion rather than the content
 * area sliding while the sidebar box itself jumps. */
function startTween(
  from: Rect[],
  target: { rects: Rect[]; dividers: Divider[] },
  fromSidebarW: number,
  targetSidebarW: number
): void {
  const began = Date.now();
  tween = setInterval(() => {
    const progress = Math.min(1, (Date.now() - began) / ANIMATION_MS);
    const eased = 1 - (1 - progress) ** 3;
    if (progress >= 1) {
      stopTween();
      ({ rects, dividers } = target);
      displaySidebarW = targetSidebarW;
    } else {
      rects = target.rects.map((r) => {
        const start = from.find((f) => f.id === r.id);
        if (!start) return r;
        return {
          ...r,
          x: lerp(start.x, r.x, eased),
          y: lerp(start.y, r.y, eased),
          width: lerp(start.width, r.width, eased),
          height: lerp(start.height, r.height, eased),
        };
      });
      // The resize handles come back when the cells have stopped moving.
      dividers = [];
      displaySidebarW = lerp(fromSidebarW, targetSidebarW, eased);
    }
    placeViews(rects);
    notify();
  }, 16);
}

/** `animate`: glide from the current layout to the new one (user actions, not window resizes). */
function applyLayout({ animate = false } = {}): void {
  if (!win || win.isDestroyed()) return;
  const from = rects;
  const fromSidebarW = displaySidebarW;
  const target = computeRects(win);
  stopTween();
  if (animate && !dragging && from.length > 0 && animationsEnabled()) {
    startTween(from, target, fromSidebarW, sidebarWidth());
    return;
  }
  ({ rects, dividers } = target);
  displaySidebarW = sidebarWidth();
  // While dragging, the pages stay hidden and are not moved: they are placed once at the end.
  if (!dragging) placeViews(rects);
}

function publicState(): PublicState {
  return {
    appName: app.getName(),
    locale,
    localeOverride: state.localeOverride,
    theme: state.theme,
    palette: PALETTE,
    providers: Object.values(PROVIDERS).map(
      ({ id, label, autoSend, usageBanner, noPin, webPush: push }) => {
        const icon = bundledIcons[id] ?? state.providerIcons[id];
        return {
          id,
          label,
          ...(icon ? { icon } : {}),
          ...(autoSend ? { autoSend: true as const } : {}),
          ...(usageBanner ? { usageBanner: true as const } : {}),
          ...(noPin ? { noPin: true as const } : {}),
          ...(push ? { webPush: true as const } : {}),
        };
      }
    ),
    accounts: state.accounts,
    activeId: state.activeId,
    unread: unread.ids(),
    layout: state.layout,
    accountView: state.accountView,
    rects,
    dividers,
    grid: state.layout === 'grid' ? state.grid : null,
    pinned: state.pinned,
    layouts: state.layouts,
    currentLayout: state.currentLayout,
    // Follows `displaySidebarW`, not `state.sidebarW`, so the content area (and the grid cells
    // drawn in it) glides in lockstep with the sidebar box instead of jumping ahead of it.
    area:
      win && !win.isDestroyed()
        ? displayArea(win)
        : { x: displaySidebarW, y: 0, width: 0, height: 0 },
    sidebarW: displaySidebarW,
    sidebarMode: state.sidebarMode,
    sidebarShortcut: state.sidebarShortcut,
    layoutShortcut: state.layoutShortcut,
    switcherShortcut: state.switcherShortcut,
    switcherOrder: state.switcherOrder,
    fullscreen: win && !win.isDestroyed() ? win.isFullScreen() : false,
    quotas: quota.snapshot(),
    sessions: quota.sessions(),
    wake: {
      supported: WAKE_SUPPORTED,
      enabled: state.wakeMac,
      allowed: wakeAllowed,
      at: wakePlanner.current(),
    },
    scheduled: Object.fromEntries(
      Object.entries(state.scheduled).map(([id, m]) => [
        id,
        { text: m.text, newChat: m.url === null },
      ])
    ),
    resumes: {
      ...Object.fromEntries([...paused.keys()].map((id) => [id, 'paused' as const])),
      ...Object.fromEntries([...proposals.keys()].map((id) => [id, 'proposed' as const])),
      ...Object.fromEntries(Object.keys(state.resumes).map((id) => [id, 'armed' as const])),
    },
    resume: { mode: state.resumeMode, text: state.resumeText },
    notifications: state.notifications,
    push: webPush?.subscribed() ?? {},
    pushHints: [...pushHinted].filter((id) => !proposals.has(id) && !landmarkAlerts.warns(id)),
    landmarks: landmarkAlerts.all(),
    updateVersion,
  };
}

function notify(): void {
  if (!win || win.isDestroyed()) return;
  const published = publicState();
  win.webContents.send('state', published);
  // The switcher panel shows the accounts as they are while it is open (a hidden one is brought
  // up to date when it appears).
  switcher.notify(published);
}

function refresh({ relayout = true, animate = false } = {}): void {
  syncGridState();
  // Every change of the active account goes through here, whatever started it (a click, a
  // shortcut, the focus coming back to a page, an account that was added).
  if (findAccount(state.activeId) && state.recent[0] !== state.activeId) {
    state.recent = touchRecent(state.recent, state.activeId);
  }
  // The saved filter must not outlive the accounts it was set for (one was removed).
  state.accountView.filter = activeFilter(state.accounts, state.accountView.filter);
  if (relayout) applyLayout({ animate });
  buildMenu();
  notify();
  scheduleSave();
}

// ------------------------------------------------------------------ actions

function addAccount(providerId: string): string {
  const acc = makeAccount(state.accounts, providerId);
  state.accounts.push(acc);
  state.activeId = acc.id;
  // A new account joins the grid where there is room (a grid not shown yet will include it).
  if (state.grid && win && !win.isDestroyed()) {
    state.grid = appendFitting(state.grid, acc.id, gridArea(win)) ?? state.grid;
  }
  refresh();
  void discoverProviderIcons();
  if (win && !win.isDestroyed()) win.webContents.send('rename-request', acc.id);
  return acc.id;
}

/** The accounts in the order of the sidebar, which the shortcut numbers follow. */
function orderedAccounts(): Account[] {
  return displayOrder(state.accounts, Object.values(PROVIDERS), state.accountView);
}

/** The accounts one can switch to: in grid mode, only the ones that are in the grid. */
function selectableIds(): string[] {
  return state.layout === 'grid' ? leaves(state.grid) : orderedAccounts().map((a) => a.id);
}

function selectAccount(id: string): boolean {
  if (!findAccount(id) || !selectableIds().includes(id)) return false;
  state.activeId = id;
  unread.clear(id);
  refresh();
  activeContents()?.focus();
  return true;
}

/** Makes sure `id`'s own page ends up on screen, whatever the current layout: switches to Single
 * first if the grid's own current selection does not already include it. Opening a search result
 * means "go to this specific conversation" — unlike selectAccount on its own (used e.g. for a
 * quota notification's click), this one is not allowed to just quietly do nothing. */
function revealAccount(id: string): boolean {
  if (selectAccount(id)) return true;
  setLayout('single');
  return selectAccount(id);
}

/** The accounts in the order the shortcut goes through them (see `SwitcherOrder`). */
function switchSequence(): string[] {
  const ids = selectableIds();
  return state.switcherOrder === 'recent' ? recentOrder(ids, state.recent, state.activeId) : ids;
}

/** Goes `step` accounts on (-1: back). In the recent order, 1 is the account used just before,
 * and -1 the one that was used the longest ago. */
function cycleAccount(step: number): void {
  const next = stepAccount(switchSequence(), state.activeId, step);
  if (next) selectAccount(next);
}

function setSwitcherOrder(order: unknown): void {
  if (!isSwitcherOrder(order) || order === state.switcherOrder) return;
  state.switcherOrder = order;
  // The menu words the shortcut after the order; the pages do not move.
  refresh({ relayout: false });
}

/** Puts an account just before (or after) another one. The shortcuts and the menu follow the new
 * order; the pages, the grid and the active account stay as they are. */
function reorderAccount(id: string, targetId: string, after: boolean): boolean {
  const next = moveAccount(state.accounts, id, targetId, after);
  if (!next) return false;
  state.accounts = next;
  refresh({ relayout: false });
  return true;
}

function setLayout(mode: Layout): void {
  if (mode !== 'single' && mode !== 'grid') return;
  state.layout = mode;
  refresh();
}

/** Puts the group of a service before (or after) another one in the grouped view. */
function reorderGroup(id: string, targetId: string, after: boolean): boolean {
  const providers = Object.values(PROVIDERS);
  const groups = moveGroup(state.accounts, providers, state.accountView, id, targetId, after);
  if (!groups) return false;
  state.accountView = { ...state.accountView, groups };
  refresh({ relayout: false });
  return true;
}

/** The sidebar list and the shortcut numbers follow it: the pages and the grid stay as they are. */
function setAccountView(filter: unknown, sort: unknown): void {
  if (filter !== null && !isProviderId(filter)) return;
  if (sort !== 'manual' && sort !== 'provider') return;
  state.accountView = { ...state.accountView, filter, sort };
  refresh({ relayout: false });
}

/** Drops a leaf — an account or a pinned conversation (see shared/pinned.ts) — on a cell of the
 * grid, unless a cell would get too small. */
function placeGridLeaf(id: string, targetId: string, zone: DropZone): boolean {
  if (state.layout !== 'grid' || !win || !isLeafId(id) || !isLeafId(targetId)) return false;
  const next = placeLeaf(state.grid, id, targetId, zone);
  if (!next || next === state.grid || !layoutAllowed(state.grid, next, gridArea(win))) {
    return false;
  }
  state.grid = next;
  // A pinned conversation is never the active account (see shared/pinned.ts): it has no page of
  // its own quota, history or greeting to attach one to, and reaching it is a drag, not a click.
  const acc = findAccount(id);
  if (acc) state.activeId = id;
  // The drop ends the drag (the interface says so right after): the pages come back by gliding
  // from where they were, which they could not do while the drag was still on.
  dragging = false;
  refresh({ animate: true });
  // The dropped account is the active one: what is typed next goes to it.
  if (acc) activeContents()?.focus();
  return true;
}

/** Takes an account out of the grid: it stays in the sidebar, session kept. The last one stays. */
function removeFromGrid(id: string): boolean {
  if (state.layout !== 'grid') return false;
  const inGrid = leaves(state.grid);
  if (inGrid.length <= 1 || !inGrid.includes(id)) return false;
  state.grid = removeLeaf(state.grid, id);
  if (state.activeId === id) state.activeId = leaves(state.grid)[0] ?? state.activeId;
  refresh({ animate: true });
  return true;
}

/** Back to every account side by side where they fit, equal sizes (also brings back the ones
 * taken out). */
function resetGrid(): void {
  if (state.layout !== 'grid') return;
  state.grid = null;
  refresh({ animate: true });
}

/** Equal sizes for the whole grid, or for the one split found at `path`. */
function equalizeGrid(path?: number[]): void {
  if (state.layout !== 'grid') return;
  state.grid = path ? equalizeSplit(state.grid, path) : equalizeAll(state.grid);
  refresh({ animate: true });
}

/** Takes a change of the library; null (refused by shared/layouts.ts) changes nothing. */
function setLayouts(next: SavedLayout[] | null): boolean {
  if (!next) return false;
  state.layouts = next;
  refresh({ relayout: false });
  return true;
}

const newLayoutId = (): string => randomBytes(4).toString('hex');

/** The grid on screen: the one a layout can be saved from. */
const shownGrid = (): GridNode | null => (state.layout === 'grid' ? state.grid : null);

/** Saves the grid on screen. A `shortcut` that cannot be used is left out. */
function saveLayout(name: unknown, shortcut: unknown): string | null {
  const id = newLayoutId();
  let next = addLayout(state.layouts, id, name, shownGrid());
  if (!next) return null;
  if (
    isAccelerator(shortcut) &&
    !acceleratorTaken('draft', shortcut, currentShortcuts(), isMac, state.layouts)
  ) {
    next = setLayoutShortcut(next, id, shortcut);
  }
  state.currentLayout = id;
  return setLayouts(next) ? id : null;
}

/** Writes the grid on screen over a layout. */
function updateLayout(id: string): void {
  const next = replaceLayoutGrid(state.layouts, id, shownGrid());
  if (next) state.currentLayout = id;
  setLayouts(next);
}

/** Shows the grid as a layout saved it, unless a cell would get too small. */
function showLayout(id: string): boolean {
  const saved = state.layouts.find((l) => l.id === id);
  if (!saved || !win || win.isDestroyed()) return false;
  if (!layoutAllowed(shownGrid(), saved.grid, gridArea(win))) return false;
  state.layout = 'grid';
  state.grid = saved.grid;
  state.currentLayout = id;
  const cells = leaves(saved.grid);
  if (!cells.includes(state.activeId)) state.activeId = cells[0] ?? state.activeId;
  refresh({ animate: true });
  return true;
}

/** From the menu or a shortcut there is no page to say that the window is too small: ask it. */
async function showLayoutFromMenu(id: string): Promise<void> {
  if (showLayout(id) || !win || win.isDestroyed()) return;
  await dialog.showMessageBox(win, { type: 'info', message: t('layouts.noRoom') });
}

async function deleteLayout(id: string): Promise<void> {
  const saved = state.layouts.find((l) => l.id === id);
  if (!saved) return;
  const options = {
    type: 'warning' as const,
    buttons: [t('dialog.delete'), t('dialog.cancel')],
    defaultId: 1,
    cancelId: 1,
    message: t('dialog.deleteLayoutTitle', { name: saved.name }),
    detail: t('dialog.deleteLayoutDetail'),
  };
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options);
  // Read again: the library may have changed while the question was on screen.
  if (response === 0) setLayouts(removeLayout(state.layouts, id));
}

function resizeGrid(path: number[], index: number, size: number): void {
  if (state.layout !== 'grid' || !win || win.isDestroyed()) return;
  state.grid = resizeSplit(state.grid, gridArea(win), path, index, size);
  // Called for every mouse move: only the layout (no menu rebuild).
  applyLayout();
  notify();
  scheduleSave();
}

/** Resizes the sidebar; the content area (and so the grid) follows immediately. */
function resizeSidebar(width: number): void {
  // Only the full sidebar has a handle: the rail has a fixed width.
  if (!win || win.isDestroyed() || state.sidebarMode !== 'full') return;
  const next = clampSidebarW(width);
  if (next === state.sidebarW) return;
  state.sidebarW = next;
  // Called for every mouse move: only the layout (no menu rebuild).
  applyLayout();
  notify();
  scheduleSave();
}

/** Resets the sidebar to its default width, gliding there the way "double-click to equalize"
 * does for a grid divider (a one-shot action, unlike the continuous `resizeSidebar` above). */
function resetSidebar(): void {
  if (state.sidebarMode !== 'full' || state.sidebarW === SIDEBAR_DEFAULT_W) return;
  state.sidebarW = SIDEBAR_DEFAULT_W;
  refresh({ animate: true });
}

/** Vertical place of the macOS window buttons: centered in the full sidebar's 40 px header, or
 * in the 32 px bar the other modes put there (the icon rail's top, the cell header). */
const trafficLightY = (): number => (state.sidebarMode === 'full' ? 14 : 10);

/** Shows the sidebar in `mode`; the cells take the room it leaves, or gives back. */
function setSidebarMode(mode: unknown): void {
  if (!isSidebarMode(mode) || mode === state.sidebarMode) return;
  state.sidebarMode = mode;
  if (isMac && win && !win.isDestroyed()) {
    win.setWindowButtonPosition({ x: 14, y: trafficLightY() });
  }
  refresh();
}

function cycleSidebarMode(): void {
  setSidebarMode(nextSidebarMode(state.sidebarMode));
}

/** The shortcuts as they are now, by target. */
const currentShortcuts = (): Record<ShortcutTarget, string> => ({
  sidebar: state.sidebarShortcut,
  layout: state.layoutShortcut,
  switcher: state.switcherShortcut,
});

function setShortcut(target: Exclude<CaptureTarget, 'draft'>, accelerator: string): void {
  const layoutId = targetLayoutId(target);
  if (layoutId !== null) {
    setLayouts(setLayoutShortcut(state.layouts, layoutId, accelerator));
    return;
  }
  if (target === 'layout') state.layoutShortcut = accelerator;
  else if (target === 'switcher') state.switcherShortcut = accelerator;
  else state.sidebarShortcut = accelerator;
  // The menu holds the accelerator, so it is rebuilt; the pages do not move.
  refresh({ relayout: false });
}

function sendShortcutCapture(result: ShortcutCapture): void {
  if (win && !win.isDestroyed()) win.webContents.send('shortcut-capture', result);
}

function setCapturingShortcut(target: CaptureTarget, active: boolean): void {
  if (!active) {
    // Another field may have taken over meanwhile: only stop our own capture.
    if (capturingShortcut === target) capturingShortcut = null;
    return;
  }
  // Only one field waits at a time: the one that was waiting must stop saying so.
  if (capturingShortcut && capturingShortcut !== target) {
    sendShortcutCapture({ target: capturingShortcut, status: 'cancelled' });
  }
  capturingShortcut = target;
}

/** Puts a shortcut back to its default, unless another shortcut already uses that one. */
function resetShortcut(target: ShortcutTarget): void {
  if (capturingShortcut === target) capturingShortcut = null;
  const accelerator = defaultShortcut(target, isMac);
  if (acceleratorTaken(target, accelerator, currentShortcuts(), isMac, state.layouts)) {
    sendShortcutCapture({
      target,
      status: 'taken',
      shortcut: formatAccelerator(accelerator, isMac),
    });
    return;
  }
  setShortcut(target, accelerator);
}

const MODIFIER_ONLY_CODE = /^(Control|Shift|Alt|Meta|OS)(Left|Right)$/;

/** A key press while the Settings dialog captures a shortcut (`capturingShortcut`). */
function captureShortcut(input: KeyInput): void {
  const target = capturingShortcut;
  if (!target || input.isAutoRepeat || MODIFIER_ONLY_CODE.test(input.code)) return;
  const bare = !input.control && !input.meta && !input.alt && !input.shift;
  if (input.code === 'Escape' && bare) {
    capturingShortcut = null;
    sendShortcutCapture({ target, status: 'cancelled' });
    return;
  }
  const accelerator = acceleratorFromChord(
    {
      code: input.code,
      ctrl: input.control,
      meta: input.meta,
      alt: input.alt,
      shift: input.shift,
    },
    isMac
  );
  if (!accelerator) {
    sendShortcutCapture({ target, status: 'invalid' });
  } else if (acceleratorTaken(target, accelerator, currentShortcuts(), isMac, state.layouts)) {
    sendShortcutCapture({
      target,
      status: 'taken',
      shortcut: formatAccelerator(accelerator, isMac),
    });
  } else {
    capturingShortcut = null;
    // a draft has no layout yet: the combination is only handed back
    if (target !== 'draft') setShortcut(target, accelerator);
    sendShortcutCapture({ target, status: 'saved', accelerator });
  }
}

/** A reloaded or crashed interface cannot finish its drag: show the pages again. */
function stopDragging(): void {
  if (dragging) setDragging(false);
}

/** Hides every service view and asks the window to repaint. Chromium can treat the strip a native
 * view used to own (a cell's edge, the gutter between two cells) as already correctly drawn and
 * skip it on the next paint, so without this a sliver of a now-hidden view can keep showing on top
 * of whatever HTML is meant to cover it next (the Settings dialog, the search panel, a drag) — a
 * native view is stacked above this page and no CSS z-index reaches it either way. */
function hideAllViews(): void {
  for (const view of views.values()) view.setVisible(false);
  win?.webContents.invalidate();
}

function setDragging(active: boolean): void {
  if (dragging === active) return;
  dragging = active;
  if (active) {
    stopTween();
    hideAllViews();
  } else {
    applyLayout();
  }
}

/** The Settings dialog just opened or closed (see `settingsOpen`). */
function setSettingsOpen(open: boolean): void {
  if (settingsOpen === open) return;
  settingsOpen = open;
  if (open) {
    stopTween();
    hideAllViews();
  } else {
    applyLayout();
  }
}

/** The global-search panel just opened or closed (see `searchOpen`). */
function setSearchOpen(open: boolean): void {
  if (searchOpen === open) return;
  searchOpen = open;
  if (open) {
    stopTween();
    hideAllViews();
    // Hiding the account views above does not, on its own, give this window's own webContents
    // back the native keyboard focus: whichever account was active a moment ago (selectAccount,
    // a grid drop…) explicitly took it with its own `.focus()` call, and that stays put until
    // something else explicitly claims it back — a hidden view keeps whatever native focus it
    // already had (see the `wc.on('focus', …)` handler just above, which deliberately ignores a
    // hidden view regaining focus, for the same reason: hidden is not the same as unfocused).
    // Without this, the panel's own renderer calling `input.focus()` on its search box (see
    // SearchPanel.tsx) only moves *DOM* focus inside this webContents — real keystrokes keep
    // going to the still-natively-focused account view instead, however long it takes before some
    // other event (the first keystroke that is long enough to actually start a search, whose own
    // account-side dialog focus reclaims this the same way — see runSearch's own reclaimFocus)
    // happens to hand it back. Confirmed live: a screen recording caught exactly this — several
    // seconds of typing into the newly opened panel going nowhere at all, until the first word's
    // own search finally kicked off and, as a side effect, reclaimed focus.
    win?.webContents.focus();
  } else {
    applyLayout();
  }
}

// How long to give an account's page to finish loading before giving up on waiting and trying to
// search it anyway (see runSearch below): an account that has not been opened in a long time can
// easily take longer than ACCOUNT_SEARCH_TIMEOUT_MS just to load, let alone focus its own search
// and answer — generous on purpose, since this is a one-off for that account, not something a
// person is sitting watching load the way they would if they had just clicked it themselves.
const COLD_LOAD_TIMEOUT_MS = 15000;

/** Waits for `wc`'s current load to finish, or `ms` to pass, whichever comes first. Never
 * rejects, and never throws if the load itself fails (offline, a bad redirect, anything):
 * searchAccount is handed the page either way, and has its own budget and its own
 * "nothing to work with" fallback if the page never became usable at all. */
function waitForLoad(wc: WebContents, ms: number): Promise<void> {
  if (!wc.isLoading()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      wc.removeListener('did-stop-loading', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    wc.once('did-stop-loading', done);
  });
}

// Runs `query` live against every account's own search (see search-drive.ts), in parallel, each
// against that account's own page — whether or not it is the one currently shown, and whether or
// not it even has a page yet (see the "not currently placed anywhere" branch below). Returns at
// once with a generation number; each account's own outcome is pushed separately, as it settles,
// through 'search:result' (see MultiApi.onSearchResult), rather than waited for here: one slow or
// unreachable account must not hold up the others, and the interface can show each group's result
// the moment it is the one that's ready, the same progressive way the design intends.
//
// Every `send` below is deferred past this function's own return (never called synchronously from
// within it), so its message is most often behind, not ahead of, the `gen` this function returns
// to SearchPanel.tsx's `api.search(query)` caller — but 'search:result' and that call's own reply
// are still two separate IPC messages, and nothing here (or on Electron's side) actually promises
// their relative order; under load the earlier one can still occasionally win. An account whose
// view was never created (not currently placed in the layout — see placeViews; most accounts, most
// of the time) used to hit this every single time, not just occasionally: `send` ran synchronously,
// inside this very function, so its message was guaranteed to reach the renderer before this
// function had even returned `gen` to it. `searchAccount(...).then(send)` was never at real risk
// the same way (a promise's own `.then` never runs before the function that created it has
// returned), but is deferred the same way below regardless, for the same reason neither branch
// here still needs to win that race: SearchPanel.tsx buffers a 'search:result' that arrives before
// its own `gen` is known, rather than dropping it (see splitBufferedResults in
// shared/search-groups.ts) — this ordering is a nicety, not what actually keeps a group from being
// stuck on "loading" forever.
//
// A search typed over an earlier one still in flight doesn't wait for that earlier one the way it
// used to (SearchPanel.tsx now fires every debounced query right away — see its own comment): the
// previous generation is aborted here instead, and each account's own new sequence only waits long
// enough for that same account's previous one to actually wind down (searchAccountChains), which
// cancellation now makes quick — a poll loop stuck mid-schedule stops at its very next checkpoint
// (see search-drive.ts) rather than running out however many seconds its schedule had left. That
// wait still matters even with a near-instant cancellation: the one `executeJavaScript` read in
// flight when the abort fires can't itself be interrupted (nothing can cancel one already issued),
// so without it, this generation's own open keystroke could land on the page a beat before the
// previous one's own closing Escape does, undoing what this generation had just opened.
function runSearch(query: string): number {
  searchAbort?.abort();
  searchGeneration += 1;
  const gen = searchGeneration;
  const controller = new AbortController();
  searchAbort = controller;
  // A visible account's own page takes this window's native focus the moment it focuses its own
  // search dialog to open it (see DriveOptions.onFocused in search-drive.ts) — confirmed live: the
  // global search box itself went dead mid-query, the person's own further keystrokes going
  // nowhere, until they noticed and clicked back into it. Reclaiming focus here the instant that
  // happens, rather than only once this account's full search settles, is what keeps that window
  // down to an unnoticeable flicker instead of lasting however long the slowest account takes.
  const reclaimFocus = () => win?.webContents.focus();

  for (const acc of state.accounts) {
    const send = (result: {
      status: SearchResultEvent['status'];
      hits: SearchResultEvent['hits'];
    }) => {
      if (gen !== searchGeneration || !win || win.isDestroyed()) return;
      const event: SearchResultEvent = { gen, accountId: acc.id, ...result };
      win.webContents.send('search:result', event);
    };
    const sendLater = (result: Parameters<typeof send>[0]) => {
      setImmediate(() => send(result));
    };
    const origin = new URL(urlOf(acc)).origin;
    const previous = searchAccountChains.get(acc.id) ?? Promise.resolve();
    const existingWc = views.get(acc.id)?.webContents;
    if (existingWc && !existingWc.isDestroyed()) {
      const run = previous
        .then(() => {
          // Already superseded again by the time this account's own turn came up (typing kept
          // going while the previous generation was still winding down): skip it entirely, rather
          // than open a dialog purely to immediately abort it.
          if (gen !== searchGeneration) return { status: 'search-unavailable' as const, hits: [] };
          return searchAccount(existingWc, acc.provider, acc.id, origin, query, {
            signal: controller.signal,
            onFocused: reclaimFocus,
          });
        })
        .catch(() => ({ status: 'search-unavailable' as const, hits: [] }));
      searchAccountChains.set(acc.id, run);
      void run.then(sendLater);
      continue;
    }
    // Not currently placed anywhere — excluded from the grid, or simply not opened this session
    // (see placeViews/createView: a view is only ever created for an account placeViews is asked
    // to show) — so there is no page at all yet to search. Load one now, purely to search it, the
    // same way actually clicking the account would; kept off-screen the same way placeViews
    // already keeps any account hidden once it is not the one shown (see its own comment: hiding a
    // view only stops it being painted, a search already driving it live is unaffected — the same
    // holds for a view that starts out hidden, since sendInputEvent is delivered to the renderer
    // directly and does not depend on the view ever having been on screen). It is left in `views`
    // afterward, loaded, the same as any other account that has been shown at least once — so a
    // second search, or actually opening the account, finds it ready rather than starting cold
    // again.
    if (!win || win.isDestroyed()) {
      sendLater({ status: 'search-unavailable', hits: [] });
      continue;
    }
    const view = createView(acc, win);
    const bounds = win.getContentBounds();
    view.setBounds({
      x: 0,
      y: 0,
      width: Math.max(bounds.width, 1),
      height: Math.max(bounds.height, 1),
    });
    view.setVisible(false);
    // searchAccount gets the longer, cold-specific schedules here (see their own comment in
    // search-drive.ts): waitForLoad only waits for the page's own network load to finish, not for
    // its client-side data to be ready, and the two confirmed live to be different things —
    // worth the extra wait precisely because this account would otherwise come back empty on its
    // very first search after a while, for no reason a person retrying the same search would ever
    // suspect. Creating the view itself is never skipped, even for a generation already superseded
    // by the time it would run — it is harmless preloading (see above), unlike actually driving a
    // dialog on the page, which is.
    const run = waitForLoad(view.webContents, COLD_LOAD_TIMEOUT_MS)
      .then(() => previous)
      .then(() => {
        if (gen !== searchGeneration) return { status: 'search-unavailable' as const, hits: [] };
        return searchAccount(view.webContents, acc.provider, acc.id, origin, query, {
          focusSchedule: COLD_FOCUS_SCHEDULE,
          resultsSchedule: COLD_RESULTS_SCHEDULE,
          timeoutMs: COLD_SEARCH_TIMEOUT_MS,
          signal: controller.signal,
          onFocused: reclaimFocus,
        });
      })
      .catch(() => ({ status: 'search-unavailable' as const, hits: [] }));
    searchAccountChains.set(acc.id, run);
    void run.then(sendLater);
  }
  return gen;
}

/**
 * Opens one search result's conversation (see SearchTarget): brings that account's page on
 * screen (revealAccount), then either navigates it straight to the URL the result carries, or —
 * Perplexity's id-only results, which have none — reopens that account's own search, retypes
 * `query` (the one that found it), and clicks through to the option that still carries this id
 * (openReplay, see search-drive.ts). False if the account is gone, its page is gone, or — for a
 * replay — the result is no longer there to click.
 */
async function openSearchHit(
  accountId: string,
  target: SearchTarget,
  query: string
): Promise<boolean> {
  const acc = findAccount(accountId);
  const wc = views.get(accountId)?.webContents;
  if (!acc || !wc || wc.isDestroyed() || !revealAccount(accountId)) return false;
  if (target.kind === 'url') {
    await wc.loadURL(target.url).catch(() => {});
    return true;
  }
  return openReplay(wc, acc.provider, target.resultId, query);
}

/**
 * Pins a conversation — found by search, or the one an account's page is on right now (see
 * pinActiveConversation) — within that account's own session (see shared/pinned.ts). The id of the
 * new pin, or null when it couldn't be: the account is gone, the target isn't a direct `url` one
 * (Perplexity's search has none), the url is not one restorableUrl accepts (an OAuth page, a
 * different origin…), or the library is full.
 */
function pinConversation(accountId: string, title: unknown, target: SearchTarget): string | null {
  const acc = findAccount(accountId);
  const url =
    acc && !providerOf(acc.provider).noPin && target.kind === 'url'
      ? restorableUrl(target.url, urlOf(acc))
      : null;
  if (!acc || !url) return null;
  const id = randomBytes(4).toString('hex');
  const next = addPinnedEntry(
    state.pinned,
    id,
    accountId,
    acc.provider,
    title,
    { kind: 'url', url },
    Date.now()
  );
  if (!next) return null;
  state.pinned = next;
  refresh({ relayout: false });
  return id;
}

/**
 * Pins the conversation an account's own page is on right now, the same way pinConversation pins
 * one found by search. Null for the same reasons, or if that account has no page open at all.
 */
function pinActiveConversation(accountId: string): string | null {
  const wc = views.get(accountId)?.webContents;
  if (!wc || wc.isDestroyed()) return null;
  return pinConversation(accountId, wc.getTitle(), { kind: 'url', url: wc.getURL() });
}

/** Un-pins a conversation: out of the sidebar, and out of the grid too if it had been dragged
 * there (same as removeAccount, which a deleted account's own pins go through instead — see
 * there). False if there is no such pin. */
function unpinConversation(id: string): boolean {
  const next = removePinnedEntry(state.pinned, id);
  if (!next) return false;
  state.pinned = next;
  destroyView(id);
  if (state.grid) state.grid = removeLeaf(state.grid, id);
  refresh({ animate: true });
  return true;
}

/** Marks a pin reachable or not (see shared/pinned.ts). A view already open for it is torn down
 * either way, so `placeViews` decides fresh whether to make one next — see its own and
 * createPinnedView's comments. No-op if the pin is already in that state, or doesn't exist. */
function markPinnedBroken(id: string, broken: boolean): void {
  const next = setPinnedBroken(state.pinned, id, broken);
  if (!next) return;
  state.pinned = next;
  destroyView(id);
  refresh({ relayout: false });
}

function renameAccount(id: string, name: unknown): boolean {
  const acc = findAccount(id);
  const clean = typeof name === 'string' ? name.trim().slice(0, MAX_NAME) : '';
  if (!acc || !clean) return false;
  acc.name = clean;
  // This account's notifications carry its name: tell the service page.
  const view = views.get(id);
  if (view && !view.webContents.isDestroyed()) view.webContents.send('account:renamed', clean);
  refresh({ relayout: false });
  return true;
}

function setAccountColor(id: string, color: unknown): boolean {
  const acc = findAccount(id);
  if (!acc || !isAccountColor(color)) return false;
  const next = color.toLowerCase();
  if (acc.color === next) return true;
  acc.color = next;
  // The notifications of this account carry its color as their icon: tell the service page.
  const view = views.get(id);
  if (view && !view.webContents.isDestroyed()) {
    view.webContents.send('account:recolored', dotDataUrl(next));
  }
  refresh({ relayout: false });
  return true;
}

async function removeAccount(id: string): Promise<boolean> {
  const acc = findAccount(id);
  if (!acc || state.accounts.length <= 1) return false;
  const options = {
    type: 'warning' as const,
    buttons: [t('dialog.delete'), t('dialog.cancel')],
    defaultId: 1,
    cancelId: 1,
    message: t('dialog.deleteTitle', { name: acc.name }),
    detail: t('dialog.deleteDetail'),
  };
  const { response } = win
    ? await dialog.showMessageBox(win, options)
    : await dialog.showMessageBox(options);
  if (response !== 0) return false;

  destroyView(id);
  webPush?.forget(id);
  quota.forget(id);
  windowGaps.forget(id);
  autoMessage.cancel(id);
  delete state.greetingChats[id];
  delete state.scheduled[id];
  delete state.resumes[id];
  proposals.delete(id);
  paused.delete(id);
  cancelledSchedules.delete(id);
  requestLogs.delete(id);
  unread.forget(id);
  notificationTracker.forget(id);
  // Every pin on this account's own session goes with it (see shared/pinned.ts): its partition is
  // wiped whole just below, so none of them would still point at anything real.
  for (const pin of state.pinned) if (pin.accountId === id) destroyView(pin.id);
  const ses = session.fromPartition(partitionOf(id));
  await ses.clearStorageData().catch(() => {});
  await ses.clearCache().catch(() => {});
  pushHinted.delete(id);
  state.accounts = state.accounts.filter((a) => a.id !== id);
  state.pinned = prunePinned(state.pinned, new Set(state.accounts.map((a) => a.id)));
  // A leaf of the grid, or of a saved layout, is an account or a pin (see shared/pinned.ts) — so
  // what is still valid there is the union of both, not accounts alone.
  const leafIds = new Set([...state.accounts.map((a) => a.id), ...state.pinned.map((p) => p.id)]);
  if (state.grid) state.grid = pruneTo(state.grid, leafIds);
  state.layouts = pruneLayouts(state.layouts, leafIds);
  const first = state.accounts[0];
  if (state.activeId === id && first) state.activeId = first.id;
  refresh();
  return true;
}

function reloadAccount(id: string): void {
  const view = views.get(id);
  if (view && !view.webContents.isDestroyed()) view.webContents.reload();
}

// state.json could not be read whole: says where the original is, before the user wonders where
// their accounts went.
async function tellStateKept(backup: string): Promise<void> {
  const options = {
    type: 'warning' as const,
    buttons: [t('stateUnreadable.ok'), t('stateUnreadable.show')],
    defaultId: 0,
    cancelId: 0,
    message: t('stateUnreadable.title'),
    detail: t('stateUnreadable.detail', { file: backup }),
  };
  const { response } =
    win && !win.isDestroyed()
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options);
  if (response === 1) shell.showItemInFolder(backup);
}

// View → Development → Test notifications (see notification-test.ts): raises a system
// notification and a web notification from the active account's page, then tells what happened to
// each.
async function testNotifications(): Promise<void> {
  const title = t('notifTest.title');
  const nativeBody = t('notifTest.nativeLabel');
  const webBody = t('notifTest.webLabel');
  const wc = activeContents();
  const native = await testNative(
    () => new Notification({ title, body: nativeBody, sound: APP_SOUND }),
    Notification.isSupported()
  );
  // macOS presents only one of two notifications raised together: the web one waits for the
  // banner of the system one to leave.
  if (isMac && native.event === 'show') await new Promise((resolve) => setTimeout(resolve, 7000));
  const web = wc
    ? await wc
        .executeJavaScript(webProbeScript(title, webBody))
        .then((raw): WebOutcome => parseWebOutcome(raw))
        .catch(() => null)
    : null;
  const options = {
    type: 'info' as const,
    message: title,
    detail: formatReport(native, web, t, isMac),
  };
  if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
  else await dialog.showMessageBox(options);
}

// View → Development → Capture search DOM (dev builds only, see search-capture.ts): grabs the
// search-results panel open in the active account's page and copies it to the clipboard, so it
// can be pasted into the conversation building the global search feature.
async function captureSearchDom(): Promise<void> {
  const acc = findAccount(state.activeId);
  const wc = activeContents();
  const info = async (detail: string) => {
    const options = { type: 'info' as const, message: t('searchCapture.title'), detail };
    if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
    else await dialog.showMessageBox(options);
  };
  if (!acc || !wc) {
    await info(t('searchCapture.noAccount'));
    return;
  }
  const outcome = parseCaptureOutcome(
    await wc.executeJavaScript(captureScript()).catch(() => null)
  );
  if (outcome.status === 'not-found' || !outcome.html) {
    await info(t('searchCapture.notFound'));
    return;
  }
  const dir = path.join(app.getPath('userData'), 'search-captures');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${acc.provider}-${Date.now()}.html`);
  fs.writeFileSync(file, outcome.html, 'utf8');
  clipboard.writeText(outcome.html);
  await info(
    t('searchCapture.ok', { provider: acc.provider, length: String(outcome.length), path: file })
  );
}

// View → Development → Capture send requests (dev builds only, see send-capture.ts): lists the POST
// requests the active account's page made since the last capture and which of them were taken for
// a message sent, copies the list to the clipboard and saves it next to state.json.
async function captureSendRequests(): Promise<void> {
  const acc = findAccount(state.activeId);
  const info = async (detail: string) => {
    const options = { type: 'info' as const, message: t('sendCapture.title'), detail };
    if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
    else await dialog.showMessageBox(options);
  };
  const log = acc ? requestLogs.get(acc.id) : undefined;
  if (!acc || !log) {
    await info(t('sendCapture.noAccount'));
    return;
  }
  const requests = log.list();
  if (requests.length === 0) {
    await info(t('sendCapture.none'));
    return;
  }
  const report = formatRequests(new URL(urlOf(acc)).origin, requests);
  const dir = path.join(app.getPath('userData'), 'send-captures');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${acc.provider}-${Date.now()}.txt`);
  fs.writeFileSync(file, report, 'utf8');
  clipboard.writeText(report);
  // The next capture only covers what happens from now on, not what this one already showed.
  log.clear();
  const recognized = countRecognized(requests);
  await info(
    t(recognized > 0 ? 'sendCapture.found' : 'sendCapture.notFound', {
      count: String(requests.length),
      recognized: String(recognized),
      path: file,
    })
  );
}

// View → Development → Capture conversation DOM (dev builds only, see dom-capture.ts): grabs the
// cleaned markup of the conversation open in the active account's page, copies it to the clipboard
// and saves it next to state.json.
async function captureConversationDom(): Promise<void> {
  const acc = findAccount(state.activeId);
  const wc = activeContents();
  const info = async (detail: string) => {
    const options = { type: 'info' as const, message: t('domCapture.title'), detail };
    if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
    else await dialog.showMessageBox(options);
  };
  if (!acc || !wc) {
    await info(t('domCapture.noAccount'));
    return;
  }
  const outcome = parseConversationOutcome(
    await wc.executeJavaScript(conversationScript()).catch(() => null)
  );
  if (outcome.status === 'not-found' || !outcome.html) {
    await info(t('domCapture.notFound'));
    return;
  }
  const dir = path.join(app.getPath('userData'), 'dom-captures');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${acc.provider}-${Date.now()}.html`);
  fs.writeFileSync(file, outcome.html, 'utf8');
  clipboard.writeText(outcome.html);
  await info(
    t(outcome.truncated ? 'domCapture.okTruncated' : 'domCapture.ok', {
      provider: acc.provider,
      length: String(outcome.length),
      path: file,
    })
  );
}

// The query every account is tested with — a fixed, nonsense string distinctive enough that if
// an old, unrelated result ever matches it by coincidence, that would be obvious in the report.
// There is no Electron dialog to type a different one into, and the whole point of this tool is
// to need nothing from the person beyond triggering the menu item.
const DIAGNOSE_QUERY = 'cenacle-diagnostic-query';

// View → Development → Diagnose search (dev builds only, see search-diagnose.ts): runs the same
// open/type/read sequence the live global search drives, against every account's own page in
// turn, but samples every step closely and keeps the whole timeline instead of stopping at the
// first result that looks done — built to tell apart two different explanations for the same
// symptom (a typed query never changing what the panel shows): the typed characters never
// reaching the real input at all, versus them landing but the results panel never reacting (what
// withoutBackgroundThrottling in search-drive.ts was already built to fix, without resolving the
// report that prompted this tool).
//
// Every page is hidden for the whole run, the same way (and the same reason — see placeViews)
// the live search panel hides them all for as long as it stays open: that is the exact condition
// the bug was reported under, so this reproduces it directly rather than asking the person to
// hold the real search panel open and pick an account from underneath it, which the panel's own
// backdrop does not even allow (see e2e/search-panel.spec.ts's "closes … on an outside click").
// One menu click, every account, nothing to copy or select first.
async function diagnoseSearch(): Promise<void> {
  const info = async (detail: string) => {
    const options = { type: 'info' as const, message: t('searchDiagnose.title'), detail };
    if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
    else await dialog.showMessageBox(options);
  };
  if (diagnosingSearch) {
    await info(t('searchDiagnose.running'));
    return;
  }
  const candidates = state.accounts.flatMap((acc) => {
    const wc = views.get(acc.id)?.webContents;
    const driver = DRIVERS[acc.provider];
    if (!wc || wc.isDestroyed() || !driver) return [];
    return [{ acc, wc, driver }];
  });
  if (candidates.length === 0) {
    await info(t('searchDiagnose.noAccount'));
    return;
  }
  diagnosingSearch = true;
  stopTween();
  for (const view of views.values()) view.setVisible(false);
  const reports: string[] = [];
  try {
    for (const { acc, wc, driver } of candidates) {
      try {
        const log = await runSearchDiagnosis(
          wc,
          acc.provider,
          driver,
          DIAGNOSE_QUERY,
          process.platform
        );
        // The raw timeline above is deliberately uninterpreted (see runSearchDiagnosis) — this is
        // the other half: what the live global search itself (searchAccount, same timeout budget
        // a real search gets) actually concludes from this same page, right now. Read side by
        // side, a timeline that looks fine but a verdict that still comes back empty or
        // unavailable points at searchAccount's own done-check or timeout, not at the page.
        const origin = new URL(urlOf(acc)).origin;
        const verdict = await searchAccount(wc, acc.provider, acc.id, origin, DIAGNOSE_QUERY);
        const verdictLine =
          `\n\nWhat the live search itself concludes for this same query, right now ` +
          `(searchAccount, same timeout budget a real search gets):\n` +
          `  status=${verdict.status} hits=${verdict.hits.length}` +
          (verdict.hits[0] ? ` firstTitle=${JSON.stringify(verdict.hits[0].title)}` : '');
        reports.push(formatDiagnosisReport(log) + verdictLine);
      } catch (err) {
        // This account's page crashing or navigating away mid-run is exactly the kind of thing
        // this tool is probing for, so it must not cost every other account its own result —
        // same principle as sampleFor's own resilience in search-diagnose.ts, one level up.
        const message = err instanceof Error ? err.message : String(err);
        reports.push(
          `Search diagnosis — ${acc.provider} — query: ${JSON.stringify(DIAGNOSE_QUERY)}\n\n` +
            `Diagnosis failed before finishing: ${message}`
        );
      }
    }
  } finally {
    // Whether every account ran or one of them threw, every page goes back exactly where it
    // belongs (shown or not, per the current layout) the same way closing the real search panel
    // does — not left hidden because the loop didn't reach the end.
    applyLayout();
    diagnosingSearch = false;
  }
  const report = reports.join(`\n\n${'='.repeat(72)}\n\n`);
  const dir = path.join(app.getPath('userData'), 'search-diagnoses');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `diagnosis-${Date.now()}.txt`);
  fs.writeFileSync(file, report, 'utf8');
  clipboard.writeText(report);
  await info(t('searchDiagnose.ok', { count: candidates.length, path: file }));
}

// View → Development → Record session (dev builds only, see session-recorder.ts): starts, then
// stops, the recording of what the active account's page does, on one timeline with the decisions of
// the diagnostics journal. The report is copied to the clipboard and saved next to state.json.
async function toggleSessionRecording(): Promise<void> {
  const info = async (detail: string) => {
    const options = { type: 'info' as const, message: t('sessionRecord.title'), detail };
    if (win && !win.isDestroyed()) await dialog.showMessageBox(win, options);
    else await dialog.showMessageBox(options);
  };

  if (recording) {
    const current = recording;
    recording = null;
    const wc = views.get(current.id)?.webContents;
    const alive = wc && !wc.isDestroyed() ? wc : null;
    // The page reports what it still holds, and the last answers are read, before it all stops.
    alive?.send('recorder:set', false);
    await new Promise((resolve) => setTimeout(resolve, 400));
    current.probe?.stop();
    if (alive) limitReaders.get(current.id)?.start();
    const landmarks = alive
      ? parseLandmarks(await alive.executeJavaScript(landmarksScript()).catch(() => null))
      : [];
    const done = sessionRecorder.finish(Date.now());
    buildMenu();
    if (!done) return;
    const report = formatRecording({
      recording: done,
      journal: journal.entries(),
      landmarks,
      answers: current.answers,
    });
    const dir = path.join(app.getPath('userData'), 'session-recordings');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${done.provider}-${done.startedAt}.txt`);
    fs.writeFileSync(file, report, 'utf8');
    clipboard.writeText(report);
    await info(
      t('sessionRecord.done', {
        count: String(done.entries.length),
        seconds: String(Math.round((done.endedAt - done.startedAt) / 1000)),
        path: file,
      })
    );
    return;
  }

  const acc = findAccount(state.activeId);
  const wc = activeContents();
  if (!acc || !wc) {
    await info(t('sessionRecord.noAccount'));
    return;
  }
  // The requests are watched for the services whose way of taking a message is known.
  if (!providerOf(acc.provider).sentMessage) {
    await info(t('sessionRecord.unsupported', { provider: acc.provider }));
    return;
  }
  const origin = new URL(urlOf(acc)).origin;
  sessionRecorder.start(acc.provider, origin, Date.now(), who(acc.id));
  recording = { id: acc.id, probe: null, answers: 'not read' };
  // The recording takes the page's debugger: the reader of refused messages gives it up.
  limitReaders.get(acc.id)?.stop();
  const probe = createResponseProbe(wc.debugger, origin, (answer) =>
    sessionRecorder.body(answer, answer.lines, answer.at, answer.stream)
  );
  const started = await probe.start();
  if (recording) {
    recording.probe = started.ok ? probe : null;
    recording.answers = started.ok
      ? 'shapes of JSON, event-stream and protobuf answers read through the page debugger'
      : `not read, the page debugger could not be attached (${started.reason})`;
  }
  wc.send('recorder:set', true);
  buildMenu();
  await info(t(started.ok ? 'sessionRecord.started' : 'sessionRecord.startedNoAnswers'));
}

// What View → Development → Send test message sends.
const TEST_MESSAGE = 'Bonjour';

// View → Development → Send test message (dev builds only, see auto-send.ts): sends a message in a
// new conversation of the active account, from a window nobody sees, and tells which step worked.
// It uses a message of the account's usage limit, so it asks first. The way to check, on the real
// service, that the message box and the reply mark in providers.ts still match the page.
async function sendTestMessage(): Promise<void> {
  const acc = findAccount(state.activeId);
  const show = (options: MessageBoxOptions) =>
    win && !win.isDestroyed()
      ? dialog.showMessageBox(win, options)
      : dialog.showMessageBox(options);
  const info = (detail: string) => show({ type: 'info', message: t('sendTest.title'), detail });
  if (!acc) {
    await info(t('sendTest.noAccount'));
    return;
  }
  const shape = providerOf(acc.provider).autoSend;
  if (!shape) {
    await info(t('sendTest.unsupported', { provider: acc.provider }));
    return;
  }
  const answer = await show({
    type: 'question',
    message: t('sendTest.title'),
    detail: t('sendTest.confirm', { name: acc.name, text: TEST_MESSAGE }),
    buttons: [t('sendTest.send'), t('sendTest.cancel')],
    defaultId: 1,
    cancelId: 1,
  });
  if (answer.response !== 0) return;
  const result = await sendMessage(
    createHiddenPage({
      partition: partitionOf(acc.id),
      userAgent: providerOf(acc.provider).ua === 'clean' ? CLEAN_USER_AGENT : undefined,
    }),
    { url: newChatUrl(urlOf(acc), shape), text: TEST_MESSAGE, shape }
  );
  if (!result.ok) {
    await info(t(`sendTest.failed.${result.reason satisfies SendFailure}`));
    return;
  }
  await info(
    t(result.replyFinished ? 'sendTest.ok' : 'sendTest.okUnfinished', {
      name: acc.name,
      seconds: (result.replyStartedMs / 1000).toFixed(1),
      url: result.conversationUrl,
    })
  );
}

function zoomActive(delta: number): void {
  const wc = activeContents();
  if (!wc) return;
  wc.setZoomLevel(delta === 0 ? 0 : wc.getZoomLevel() + delta);
}

/** Memory and CPU of each account's page, and of everything that belongs to none of them. */
function resourceUsage(): ResourceUsage {
  const samples = app.getAppMetrics().map((m) => ({
    pid: m.pid,
    cpu: m.cpu.percentCPUUsage,
    memoryKb: m.memory.workingSetSize,
  }));
  // Each account has its own session, hence its own page process. 0 means "not started yet".
  const pids = new Map(
    state.accounts.map((a) => {
      const wc = views.get(a.id)?.webContents;
      return [a.id, wc && !wc.isDestroyed() ? wc.getOSProcessId() || null : null] as const;
    })
  );
  return computeUsage(samples, pids);
}

// ⌘, / Ctrl, (see buildMenu) or the "Settings" menu item: tell the sidebar to open its own
// Settings dialog. Settings' open/closed state is deliberately local, transient UI state, not
// part of PersistedState/PublicState, so this is a one-shot push rather than a state field.
function requestOpenSettings(): void {
  if (win && !win.isDestroyed()) win.webContents.send('open-settings');
}

// ⌘⇧F / Ctrl+Shift+F (see buildMenu) or the "Search all spaces" menu item: tell the sidebar to
// open its own global-search panel. Same one-shot push as requestOpenSettings, for the same
// reason — its open/closed state is transient UI state, not part of PersistedState/PublicState.
function requestOpenSearch(): void {
  if (win && !win.isDestroyed()) win.webContents.send('open-search');
}

// ------------------------------------------------------------------ IPC (interface → main process)

/** The account and view whose page (main frame only) sent this message. */
function senderAccount(event: IpcMainEvent): { id: string; view: WebContentsView } | null {
  const entry = [...views].find(([, view]) => view.webContents === event.sender);
  if (!entry || event.senderFrame !== event.sender.mainFrame) return null;
  return { id: entry[0], view: entry[1] };
}

// The unread list changed: the interface shows it, and the app icon carries the number of
// accounts concerned (Dock badge on macOS, Unity launcher on Linux; Windows has no equivalent).
function onUnreadChange(ids: string[]): void {
  app.setBadgeCount(ids.length);
  notify();
}

// A service raised a notification. If the user is not looking at that page, mark the account and
// call them back: the Dock icon bounces (macOS) or the taskbar entry flashes (Windows, Linux).
ipcMain.on('account:notification-shown', (event) => {
  const sender = senderAccount(event);
  if (!sender || !win || win.isDestroyed()) return;
  const seen = win.isFocused() && sender.view.getVisible();
  if (probeLimiter.allow(sender.id)) {
    journal.record('notification-shown', who(sender.id), { watched: seen });
  }
  if (!unread.notify(sender.id, seen) || win.isFocused()) return;
  // Muted: the account is marked, but the user is not called back.
  const account = findAccount(sender.id);
  if (account && !allows(account, 'site')) return;
  if (isMac) app.dock?.bounce('informational');
  else win.flashFrame(true);
});

// What a service page does about notifications and web push (permission asked, service worker
// registered, push subscription tried), read by the probe of the preload. Journaled to learn how
// a service wants to reach the user when it has something to say; nothing changes for the page.
ipcMain.on(PROBE_CHANNEL, (event, raw: unknown) => {
  const sender = senderAccount(event);
  if (sender) recordProbeReport(sender.id, raw);
});

// Click on a service notification: show its account and bring the app to the foreground.
ipcMain.on('account:notification-click', (event) => {
  const sender = senderAccount(event);
  if (!sender) return;
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  selectAccount(sender.id);
});

// A service page that loads asks whether to hold back its notifications (the arguments it was
// created with would be out of date after a change).
// The push messages that arrive for the accounts (see web-push.ts): a notification of the account,
// as the page's own would be, unless the page is the one being looked at.
const webPushFile = () => path.join(app.getPath('userData'), 'web-push.json');

// What the subscriptions' keys are encrypted with, where the system allows it (not on macOS).
const pushSecrets = systemSecrets(process.platform, safeStorage);

function startWebPush(): WebPush {
  webPush ??= createWebPush({
    url: (!app.isPackaged && process.env.CENACLE_AUTOPUSH_URL) || AUTOPUSH_URL,
    load: () => {
      const read = readSecret(webPushFile(), pushSecrets);
      if (read.status === 'unreadable') {
        // The key that encrypted it is gone or is not used any more (a keyring that is locked,
        // a file encrypted on macOS by an earlier version): kept aside, and the accounts
        // subscribe again.
        journal.record('push-store-unreadable', undefined, {});
        try {
          fs.renameSync(webPushFile(), `${webPushFile()}.unreadable`);
        } catch {
          /* it is written over at the next save */
        }
        return undefined;
      }
      if (read.status === 'missing') return undefined;
      try {
        const store = JSON.parse(read.text) as WebPushStore;
        // A file written before it could be encrypted is now.
        if (read.plain && pushSecrets.available())
          writeSecret(webPushFile(), read.text, pushSecrets);
        return store;
      } catch {
        return undefined;
      }
    },
    save: (store) => {
      try {
        writeSecret(webPushFile(), JSON.stringify(store), pushSecrets);
      } catch {
        /* the subscriptions are made again at the next sign of life of the page */
      }
    },
    onMessage: (id, received) => onPushMessage(id, received),
    onProblem: (what) => {
      // The connection drops by itself while the computer sleeps: that is not worth a line.
      if (asleep) return;
      pushTroubleAt ??= Date.now();
      journal.record('push-problem', undefined, { what });
    },
    // How long a trouble lasted, once the connection is back.
    onState: (state) => {
      if (state !== 'connected' || pushTroubleAt === null) return;
      journal.record('push-connected', undefined, { afterMs: Date.now() - pushTroubleAt });
      pushTroubleAt = null;
    },
  });
  webPush.start();
  return webPush;
}

// At most this many notifications of the services in a rush (see burst.ts): after that, they are
// counted and told once, so a long absence does not bury the screen.
const pushBurst = createBurst({
  max: 3,
  quietMs: 3000,
  onHeld: (count) => {
    journal.record('push-held', undefined, { count });
    if (!Notification.isSupported() || !notificationAllowed(state.notifications, undefined, 'site'))
      return;
    const n = new Notification({
      title: app.getName(),
      body: t('push.more', { count }),
      sound: SERVICE_SOUND,
    });
    n.on('click', () => {
      if (!win || win.isDestroyed()) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    });
    n.show();
  },
});

function onPushMessage(id: string, received: PushReceived): void {
  // The settings say when a message last came.
  notify();
  const acc = findAccount(id);
  const view = views.get(id);
  if (!acc || !view) return;
  const origin = new URL(view.webContents.getURL()).origin;
  const chatShape = chatShapeOf(acc.provider);
  const content = received.plain ? readContent(received.plain, origin, chatShape) : undefined;
  journal.record('push-received', who(id), {
    bytes: received.bytes,
    ...(received.encoding ? { encoding: received.encoding } : {}),
    headers: received.headers.join(' '),
    ...(received.problem ? { problem: received.problem } : {}),
    readable: content !== undefined,
    title: Boolean(content?.title),
    body: Boolean(content?.body),
    chat: Boolean(content?.chat),
    ...(content?.shape ? { shape: content.shape.slice(0, 190) } : {}),
    ...(content?.data ? { data: content.data } : {}),
    ...(content?.inner ? { inner: content.inner } : {}),
    ...(content?.request ? { request: content.request } : {}),
    ...(content?.top ? { top: content.top } : {}),
    ...(content?.links ? { links: content.links } : {}),
  });
  if (!win || win.isDestroyed()) return;
  const seen = win.isFocused() && view.getVisible();
  if (seen) return;
  unread.notify(id, false);
  // Past the limit of a rush, the mark in the sidebar stays and the rest is told at the end.
  if (allows(acc, 'site') && !pushBurst.allow()) return;
  // A push that could not be read still means the service has something to show.
  const path = chatPath(content?.chat, origin, chatShape);
  notifyAccount(
    acc,
    'site',
    content?.title ?? t('push.fallbackTitle'),
    content?.body ?? (content ? '' : t('push.fallbackBody')),
    () => {
      const open = Boolean(path) && !view.webContents.isDestroyed();
      journal.record('push-opened', who(id), { chat: Boolean(path), loaded: open });
      if (path && open) void view.webContents.loadURL(new URL(path, origin).href);
    },
    path
  );
  if (!win.isFocused() && allows(acc, 'site')) {
    if (isMac) app.dock?.bounce('informational');
    else win.flashFrame(true);
  }
}

// The page of an account asks for a push subscription (see probeScript in preload/service.ts).
ipcMain.handle('account:push-subscribe', async (event, key: unknown) => {
  const acc = accountOfPage(event as unknown as IpcMainEvent);
  if (!acc || !providerOf(acc.provider).webPush || !isServerKey(key)) return null;
  try {
    const made = await startWebPush().subscribe(acc.id, key);
    journal.record('push-subscribed', who(acc.id), { host: new URL(made.endpoint).hostname });
    // The strip that offered it goes, and the page takes back the room it held.
    pushHinted.delete(acc.id);
    refresh();
    return made;
  } catch (error) {
    journal.record('push-problem', who(acc.id), {
      what: error instanceof Error ? error.message.slice(0, 60) : 'subscribe failed',
    });
    return null;
  }
});

ipcMain.on('account:probe-first-run', (event) => {
  const acc = accountOfPage(event);
  const native = Boolean(acc && providerOf(acc.provider).webPush);
  // A page that has no subscription of ours believes the permission was never asked: that is what
  // makes it subscribe when the user switches its notifications on, whatever it saw before.
  event.returnValue = {
    firstRun: pushFirstRun || (native && !webPush?.has(acc?.id ?? '')),
    native,
  };
});

ipcMain.on('account:is-quiet', (event) => {
  const acc = accountOfPage(event);
  event.returnValue = acc ? !allows(acc, 'site') : false;
});

// The account whose service page (main frame) sent this message, if any.
function accountOfPage(event: IpcMainEvent | IpcMainInvokeEvent): Account | undefined {
  const entry = [...views].find(([, view]) => view.webContents === event.sender);
  if (!entry || event.senderFrame !== event.sender.mainFrame) return undefined;
  return findAccount(entry[0]);
}

// The name and color dot the page's notifications carry, asked by its preload at each load.
ipcMain.on('account:identity', (event) => {
  const acc = accountOfPage(event);
  const identity: NotificationIdentity | null = acc
    ? { name: acc.name, icon: dotDataUrl(acc.color) }
    : null;
  event.returnValue = identity;
});

// The usage banner read in a service page. Only the main frame of a service that has such a
// banner is listened to, and the text is bounded: it is parsed, never displayed or stored.
ipcMain.on('account:quota-banner', (event, text: unknown, how: unknown, interrupted: unknown) => {
  const acc = accountOfPage(event);
  if (!acc || !providerOf(acc.provider).usageBanner) return;
  if (typeof text !== 'string' || text.length === 0 || text.length > 500) return;
  // How the page found it: by its marker, or by reading the text of the page (see preload/service.ts).
  const found = how === 'marked' || how === 'scan' ? how : 'unknown';
  const read = parseBanner(text, Date.now());
  // A banner replaces the estimate of the window: what it was has to be taken before.
  const estimated = quota.sessions()[acc.id];
  const changed = quota.report(acc.id, text);
  if (!read) {
    // The text is the service's notice, not the user's: its start helps to see what was not understood.
    journal.record('banner-unreadable', who(acc.id), {
      length: text.length,
      start: bannerStart(text, found),
      found,
    });
  } else if (changed) {
    journal.record('banner-read', who(acc.id), {
      level: read.level,
      resetsAt: momentDetail(read.resetsAt),
      found,
    });
    // The first real end after an estimate says how far the estimate was.
    if (estimated) journal.record('estimate-checked', who(acc.id), checkEstimate(estimated, read));
    noteWindow(acc.id, 'banner');
    // A reply was being written when the limit was reached: it may be cut (see `noteInterruption`).
    if (read.level === 'reached' && interrupted === true) noteInterruption(acc);
  }
});

// A reply started to stream in a service page: the service accepted a message, which opens a usage
// window when the previous one has ended (see preload/service.ts). Only the fact is told.
ipcMain.on('account:message-sent', (event) => {
  const acc = accountOfPage(event);
  if (!acc || !providerOf(acc.provider).sentMessageInPage) return;
  noteMessageSent(acc.id, 'page');
});

// The side panel of a service page (see preload/service.ts): the page asks, each time it loads,
// whether the user had closed it, then tells when that changes.
ipcMain.handle('account:side-panel-closed', (event) => {
  const acc = accountOfPage(event);
  return !!acc && providerOf(acc.provider).sidePanel === true && acc.sidePanelClosed === true;
});

ipcMain.on('account:side-panel', (event, open: unknown) => {
  const acc = accountOfPage(event);
  if (!acc || !providerOf(acc.provider).sidePanel || typeof open !== 'boolean') return;
  if (open === !acc.sidePanelClosed) return;
  if (open) delete acc.sidePanelClosed;
  else acc.sidePanelClosed = true;
  scheduleSave();
});

// What the page does while its session is recorded (dev builds only, see session-recorder.ts): the
// page is a website, so what it says is cleaned before it is kept.
ipcMain.on('account:record-dom', (event, raw: unknown) => {
  if (app.isPackaged || !recording) return;
  const sender = senderAccount(event);
  if (!sender || sender.id !== recording.id) return;
  const now = Date.now();
  sessionRecorder.dom(cleanDomEvents(raw, now), now);
});

function handle(channel: string, fn: (...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event, ...args: unknown[]) => {
    if (!win || event.sender !== win.webContents) throw new Error('IPC rejected');
    return fn(...args);
  });
}

// The switcher panel is a page of its own: it reads the state like the interface does.
ipcMain.handle('state:get', (event) => {
  if (!win || (event.sender !== win.webContents && !switcher.owns(event.sender))) {
    throw new Error('IPC rejected');
  }
  applyLayout();
  return publicState();
});
handle('accounts:add', (providerId) =>
  addAccount(isProviderId(providerId) ? providerId : DEFAULT_PROVIDER)
);
handle('accounts:select', (id) => isId(id) && selectAccount(id));
handle('accounts:reveal', (id) => isId(id) && revealAccount(id));
handle('accounts:rename', (id, name) => isId(id) && renameAccount(id, name));
handle('accounts:setColor', (id, color) => isId(id) && setAccountColor(id, color));
handle('wake:set', (enabled) => (typeof enabled === 'boolean' ? setWake(enabled) : 'failed'));
handle('wake:removePermission', () => removeWakePermission());
handle('diagnostics:export', () => exportJournal());
handle('diagnostics:copy', () => clipboard.writeText(journalText()));
handle('diagnostics:get', () => journal.lines());
handle('accounts:setScheduledMessage', (id, text) => {
  if (!isId(id) || (text !== null && typeof text !== 'string')) return false;
  return setScheduledMessage(id, text);
});
handle('accounts:setResumeMode', (id, mode) => {
  if (id !== null && !isId(id)) return false;
  if (mode !== null && !isResumeMode(mode)) return false;
  return setResumeMode(id, mode);
});
handle('accounts:setNotification', (id, key, shown) => {
  if (id !== null && !isId(id)) return false;
  if (!isNotificationKey(key) || typeof shown !== 'boolean') return false;
  return setNotification(id, key, shown);
});
handle('accounts:setResumeText', (text) => typeof text === 'string' && setResumeText(text));
handle(
  'accounts:acceptResume',
  (id, replace) => isId(id) && typeof replace === 'boolean' && acceptResume(id, replace)
);
handle('accounts:dismissResume', (id) => isId(id) && dismissResume(id));
handle('accounts:dismissPushHint', (id) => isId(id) && dismissPushHint(id));
handle('landmarks:dismiss', (id) => isId(id) && dismissLandmarkAlert(id));
handle('landmarks:copy', () =>
  clipboard.writeText(
    landmarkReport({
      app: `${app.getName()} ${app.getVersion()}`,
      system: `${process.platform} ${process.arch} (electron ${process.versions.electron})`,
      alerts: landmarkAlerts.all(),
    })
  )
);
handle('updates:open', () => shell.openExternal(RELEASES_URL));
handle('accounts:cancelScheduled', (id) => isId(id) && cancelScheduledMessage(id));
handle('accounts:restoreScheduled', (id) => isId(id) && restoreScheduledMessage(id));
handle(
  'accounts:setAutoGreeting',
  (id, enabled) => isId(id) && typeof enabled === 'boolean' && setAutoGreeting(id, enabled)
);
handle('accounts:remove', (id) => (isId(id) ? removeAccount(id) : false));
handle(
  'accounts:move',
  (id, targetId, after) =>
    isId(id) && isId(targetId) && typeof after === 'boolean' && reorderAccount(id, targetId, after)
);
handle(
  'accounts:moveGroup',
  (id, targetId, after) =>
    isProviderId(id) &&
    isProviderId(targetId) &&
    typeof after === 'boolean' &&
    reorderGroup(id, targetId, after)
);
handle('layout:set', (mode) => setLayout(mode as Layout));
handle('view:set', (view) => {
  if (typeof view === 'object' && view !== null) {
    const { filter, sort } = view as Record<string, unknown>;
    setAccountView(filter, sort);
  }
});
handle(
  'grid:place',
  (id, targetId, zone) =>
    isId(id) && isId(targetId) && isDropZone(zone) && placeGridLeaf(id, targetId, zone)
);
handle('grid:remove', (id) => isId(id) && removeFromGrid(id));
/** The path of a split in the grid tree, as sent by the interface. */
const isPath = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length <= 8 && v.every((n) => Number.isInteger(n) && n >= 0);
handle('grid:resize', (path, index, size) => {
  if (isPath(path) && Number.isInteger(index) && typeof size === 'number') {
    resizeGrid(path, index as number, size);
  }
});
handle('grid:equalize', (path) => {
  if (path === undefined || isPath(path)) equalizeGrid(path);
});
handle('layouts:save', (name, shortcut) => saveLayout(name, shortcut));
handle('layouts:show', (id) => isId(id) && showLayout(id));
handle('layouts:rename', (id, name) => {
  if (isId(id)) setLayouts(renameLayout(state.layouts, id, name));
});
handle('layouts:update', (id) => {
  if (isId(id)) updateLayout(id);
});
handle('layouts:duplicate', (id, name) => {
  if (isId(id)) setLayouts(duplicateLayout(state.layouts, id, newLayoutId(), name));
});
handle('layouts:removeShortcut', (id) => {
  if (isId(id)) setLayouts(setLayoutShortcut(state.layouts, id, null));
});
handle('layouts:remove', (id) => (isId(id) ? deleteLayout(id) : undefined));
handle('grid:dragging', (active) => setDragging(active === true));
handle('sidebar:resize', (width) => typeof width === 'number' && resizeSidebar(width));
handle('sidebar:reset', () => resetSidebar());
handle('settings:setLocale', (pref) => setLocaleOverride(pref));
handle('settings:setTheme', (pref) => setTheme(pref));
handle('settings:setOpen', (open) => setSettingsOpen(open === true));
handle('sidebar:setMode', (mode) => setSidebarMode(mode));
handle('sidebar:cycle', () => cycleSidebarMode());
handle('switcher:setOrder', (order) => setSwitcherOrder(order));
handle('settings:captureShortcut', (target, active) => {
  if (isCaptureTarget(target)) setCapturingShortcut(target, active === true);
});
handle('settings:resetShortcut', (target) => {
  if (isShortcutTarget(target)) resetShortcut(target);
});
handle('account:reload', (id) => isId(id) && reloadAccount(id));
handle('notifications:test', () => testNotifications());
handle('resource-usage:get', () => resourceUsage());
handle('search:run', (query) => (typeof query === 'string' ? runSearch(query) : -1));
handle('search:setOpen', (open) => setSearchOpen(open === true));
handle('search:open', (accountId, target, query) =>
  isId(accountId) && isSearchTarget(target) && typeof query === 'string'
    ? openSearchHit(accountId, target, query)
    : false
);
handle('pins:add', (accountId, title, target) =>
  isId(accountId) && typeof title === 'string' && isSearchTarget(target)
    ? pinConversation(accountId, title, target)
    : null
);
handle('pins:pinActive', (accountId) =>
  isId(accountId) ? pinActiveConversation(accountId) : null
);
handle('pins:remove', (id) => isId(id) && unpinConversation(id));

// ------------------------------------------------------------------ menu

const SIDEBAR_MODE_LABELS: Record<SidebarMode, MessageKey> = {
  full: 'menu.sidebarFull',
  icons: 'menu.sidebarIcons',
  hidden: 'menu.sidebarHidden',
};

function buildMenu(): void {
  const accountItems: MenuItemConstructorOptions[] = orderedAccounts()
    .slice(0, MAX_ACCOUNT_SHORTCUTS)
    .map((acc, i) => ({
      label: acc.name.replace(/&/g, '&&'),
      type: 'radio',
      checked: acc.id === state.activeId,
      accelerator: `CmdOrCtrl+${i + 1}`,
      click: () => selectAccount(acc.id),
    }));

  // ⌘, / Ctrl, (see t('menu.settings') below): the closest thing to a platform convention for
  // opening an app's settings/preferences — Apple's Human Interface Guidelines mandate Cmd+, on
  // macOS; Windows has no equivalent of its own, but Ctrl+, is the de facto cross-platform
  // convention (VS Code, Slack, Discord, Spotify…), so it's used here too. CmdOrCtrl picks the
  // right one for the current platform automatically.
  const settingsItem: MenuItemConstructorOptions = {
    label: t('menu.settings'),
    accelerator: SETTINGS_SHORTCUT,
    click: () => requestOpenSettings(),
  };

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              settingsItem,
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ] as MenuItemConstructorOptions[],
          },
        ]
      : [
          {
            label: t('menu.file'),
            submenu: [
              settingsItem,
              { type: 'separator' },
              { role: 'quit' },
            ] as MenuItemConstructorOptions[],
          },
        ]),
    { role: 'editMenu' },
    {
      label: t('menu.accounts'),
      submenu: [
        {
          label: t('menu.newAccount'),
          submenu: Object.values(PROVIDERS).map((p) => ({
            label: p.label,
            click: () => addAccount(p.id),
          })),
        },
        { type: 'separator' },
        ...accountItems,
        { type: 'separator' },
        {
          id: 'next-account',
          label: t(state.switcherOrder === 'recent' ? 'menu.recentAccount' : 'menu.nextAccount'),
          accelerator: state.switcherShortcut,
          // The keyboard shortcut is the switcher's own (see switcher-view.ts): it holds the keys.
          click: (_item, _window, event) => {
            if (!event?.triggeredByAccelerator) cycleAccount(1);
          },
        },
        {
          id: 'previous-account',
          label: t(
            state.switcherOrder === 'recent' ? 'menu.oldestAccount' : 'menu.previousAccount'
          ),
          // A shortcut that already uses Shift has no way back: the item stays, without one.
          accelerator: reverseAccelerator(state.switcherShortcut) ?? undefined,
          click: (_item, _window, event) => {
            if (!event?.triggeredByAccelerator) cycleAccount(-1);
          },
        },
        { type: 'separator' },
        {
          label: t('menu.reloadActive'),
          accelerator: 'CmdOrCtrl+R',
          click: () => reloadAccount(state.activeId),
        },
      ],
    },
    {
      label: t('menu.view'),
      submenu: [
        {
          label: t('menu.search'),
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => requestOpenSearch(),
        },
        { type: 'separator' },
        ...(state.layouts.length
          ? [
              {
                id: 'layouts',
                label: t('menu.layouts'),
                submenu: state.layouts.map(
                  (layout): MenuItemConstructorOptions => ({
                    id: `layout-${layout.id}`,
                    // "&" would mark the next letter as a mnemonic on Windows and Linux
                    label: isMac ? layout.name : layout.name.replaceAll('&', '&&'),
                    accelerator: layout.shortcut,
                    click: () => void showLayoutFromMenu(layout.id),
                  })
                ),
              },
            ]
          : []),
        {
          id: 'toggle-layout',
          label: state.layout === 'grid' ? t('menu.showSingle') : t('menu.showGrid'),
          accelerator: state.layoutShortcut,
          click: () => setLayout(state.layout === 'grid' ? 'single' : 'grid'),
        },
        {
          label: t('menu.sidebar'),
          submenu: [
            ...(['full', 'icons', 'hidden'] as const).map(
              (mode): MenuItemConstructorOptions => ({
                label: t(SIDEBAR_MODE_LABELS[mode]),
                type: 'radio',
                checked: state.sidebarMode === mode,
                click: () => setSidebarMode(mode),
              })
            ),
            { type: 'separator' },
            {
              id: 'cycle-sidebar',
              label: t('menu.cycleSidebar'),
              accelerator: state.sidebarShortcut,
              click: cycleSidebarMode,
            },
          ],
        },
        {
          label: t('menu.equalizeGrid'),
          enabled: state.layout === 'grid' && leaves(state.grid).length > 1,
          click: () => equalizeGrid(),
        },
        { label: t('menu.resetGrid'), enabled: state.layout === 'grid', click: resetGrid },
        { type: 'separator' },
        { label: t('menu.zoomIn'), accelerator: 'CmdOrCtrl+Plus', click: () => zoomActive(0.5) },
        { label: t('menu.zoomOut'), accelerator: 'CmdOrCtrl+-', click: () => zoomActive(-0.5) },
        { label: t('menu.actualSize'), accelerator: 'CmdOrCtrl+0', click: () => zoomActive(0) },
        { type: 'separator' },
        { role: 'togglefullscreen', accelerator: isMac ? 'Ctrl+Cmd+F' : 'F11' },
        ...(isMac
          ? []
          : [
              {
                label: t('menu.maximizeWindow'),
                click: () => win && (win.isMaximized() ? win.unmaximize() : win.maximize()),
              },
            ]),
        { type: 'separator' },
        {
          label: t('menu.development'),
          submenu: [
            {
              label: t('menu.devTools'),
              accelerator: 'CmdOrCtrl+Alt+I',
              click: () => activeContents()?.openDevTools({ mode: 'detach' }),
            },
            {
              id: 'resource-usage',
              label: t('menu.resourceUsage'),
              click: () => {
                if (win && !win.isDestroyed()) win.webContents.send('resource-usage:toggle');
              },
            },
            { type: 'separator' },
            {
              id: 'test-notifications',
              label: t('menu.testNotifications'),
              click: () => void testNotifications(),
            },
            {
              id: 'push-first-run',
              label: t('menu.pushFirstRun'),
              type: 'checkbox',
              checked: pushFirstRun,
              click: (item) => {
                pushFirstRun = item.checked;
                journal.record('push-first-run', undefined, { on: pushFirstRun });
              },
            },
            // Dev/maintenance tools for the global-search fixtures and the estimated reset time, not
            // meant for end users: left out of packaged builds (see search-capture.ts, send-capture.ts).
            ...(app.isPackaged
              ? []
              : [
                  {
                    id: 'capture-search-dom',
                    label: t('menu.captureSearchDom'),
                    click: () => void captureSearchDom(),
                  },
                  {
                    id: 'capture-send-requests',
                    label: t('menu.captureSendRequests'),
                    click: () => void captureSendRequests(),
                  },
                  {
                    id: 'capture-conversation-dom',
                    label: t('menu.captureConversationDom'),
                    click: () => void captureConversationDom(),
                  },
                  {
                    id: 'diagnose-search',
                    label: t('menu.diagnoseSearch'),
                    click: () => void diagnoseSearch(),
                  },
                  {
                    id: 'record-session',
                    label: recording ? t('menu.stopSessionRecording') : t('menu.recordSession'),
                    click: () => void toggleSessionRecording(),
                  },
                  {
                    id: 'send-test-message',
                    label: t('menu.sendTestMessage'),
                    click: () => void sendTestMessage(),
                  },
                ]),
          ],
        },
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(ignoreShortcutsWhile(switcher.active, template, buildMenu))
  );
}

// ------------------------------------------------------------------ window

function createWindow(): void {
  const b = initialBounds();
  const iconFile = windowIconFile(process.platform, app.isPackaged);
  const w = new BrowserWindow({
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    minWidth: 900,
    minHeight: 560,
    resizable: true,
    maximizable: true,
    fullscreenable: true, // green button / ⌃⌘F on macOS
    title: app.getName(),
    // Packaged: macOS takes the icon from the bundle (the Dock icon is set below), Windows prefers
    // .ico, Linux .png. Run from source: every system shows the dev icon (see app-icon.ts).
    icon: iconFile ? resource(iconFile) : undefined,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? BG_DARK : BG_LIGHT,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 14, y: trafficLightY() },
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win = w;
  w.webContents.on('did-start-loading', stopDragging);
  w.webContents.on('render-process-gone', stopDragging);

  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && devUrl) void w.loadURL(devUrl);
  else void w.loadFile(path.join(__dirname, '../renderer/index.html'));

  // The interface itself must never navigate or open a window.
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.on('page-title-updated', (e) => e.preventDefault());
  trackShortcutHint(w.webContents);
  // Capturing a new shortcut: preventDefault keeps the key away from the menu shortcuts
  // (⌘R must not reload a page, ⌘W must not close the window) as well as from the page.
  w.webContents.on('before-input-event', (event, input) => {
    if (!capturingShortcut || input.type !== 'keyDown') return;
    event.preventDefault();
    captureShortcut(input);
  });
  w.on('blur', () => {
    shortcutHint.reset();
    switcher.cancel();
    if (capturingShortcut) {
      sendShortcutCapture({ target: capturingShortcut, status: 'cancelled' });
      capturingShortcut = null;
    }
  });
  // Coming back to the app: the account on screen counts as seen.
  w.on('focus', () => {
    if (views.get(state.activeId)?.getVisible()) unread.clear(state.activeId);
    checkNotificationsSeen(state.activeId);
  });

  const relayout = () => {
    applyLayout();
    switcher.layout();
    notify();
  };
  w.on('resize', relayout);
  w.on('maximize', relayout);
  w.on('unmaximize', relayout);
  w.on('enter-full-screen', relayout);
  w.on('leave-full-screen', relayout);

  // Remember the "normal" size (not maximized / full screen) and the maximized state.
  w.on('close', () => {
    state.fullscreen = w.isFullScreen();
    state.maximized = w.isMaximized();
    state.bounds = w.getNormalBounds();
    writeState();
  });

  w.once('ready-to-show', () => {
    if (state.fullscreen) w.setFullScreen(true);
    else if (state.maximized) w.maximize();
    w.show();
  });
  w.on('closed', () => {
    switcher.dispose();
    stopTween();
    dragging = false;
    views.clear();
    win = null;
    // A message being sent from a hidden window must not keep the app alive.
    closeHiddenPages();
  });

  applyLayout();
}

// ------------------------------------------------------------------ lifecycle

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  void app.whenReady().then(() => {
    // macOS looks for the sounds of the notifications there (see notification-sounds.ts). Only
    // for the built app: `yarn dev` and the tests leave the user's folder alone.
    if (isMac && app.isPackaged) {
      const library = path.join(app.getPath('home'), 'Library', 'Sounds');
      installSounds(process.resourcesPath, library).catch((error: Error) =>
        console.warn('notification sounds not installed:', error.message)
      );
    }
    const { state: saved, backup } = readState(stateFile());
    state = saved;
    try {
      journal.restore(fs.readFileSync(journalFile(), 'utf8'));
    } catch {
      // No journal yet.
    }
    journal.record('app-start', undefined, {
      version: app.getVersion(),
      platform: process.platform,
      wakeSupported: WAKE_SUPPORTED,
    });
    if (backup) journal.record('state-unreadable', undefined, { copy: path.basename(backup) });
    quota.restore(state.usage);
    launching = false;
    noteAccounts('launch');
    // The accounts that have a push subscription hear again from their service at once.
    if (fs.existsSync(webPushFile())) startWebPush();
    // A computer that sleeps leaves the usage timers late: check them as soon as it wakes.
    powerMonitor.on('suspend', () => {
      asleep = true;
      journal.record('power-suspend');
    });
    powerMonitor.on('resume', () => {
      asleep = false;
      // What went wrong before the sleep is not the trouble of the wake-up.
      pushTroubleAt = null;
      journal.record('power-resume');
      quota.resume();
      webPush?.reconnect();
    });
    // A Mac woken for a window may not say it woke (the screen can stay off): while one is
    // planned, the timers are checked against the clock now and then too.
    setInterval(() => {
      if (wakePlanner.current() !== null) quota.resume();
    }, 30_000).unref();
    void probeWake().then(updateWake);
    bundledIcons = readBundledIcons(iconsDir(), isProviderId);
    applyLocale();
    applyTheme();
    // Outside a package (yarn dev / start), the Dock shows Electron's icon: set the dev one.
    const dockIcon = dockIconFile(process.platform, app.isPackaged);
    if (dockIcon) app.dock?.setIcon(nativeImage.createFromPath(resource(dockIcon)));
    buildMenu();
    createWindow();
    // Once the window is on screen: opened before, the dialog ends up hidden behind it.
    if (backup) win?.once('show', () => void tellStateKept(backup));
    void discoverProviderIcons();
    void lookForUpdate({ announce: true });
  });

  app.on('before-quit', () => {
    journal.record('app-quit');
    writeJournal();
    if (state) writeState();
    quota.dispose();
    autoMessage.dispose();
    // The app will not be there to use it: no reason to wake the Mac.
    clearTimeout(wakeTimer);
    const planned = wakePlanner.current();
    if (planned !== null) runWakeNow(cancelCommand(planned));
    closeHiddenPages();
    webPush?.stop();
    pushBurst.stop();
  });
  app.on('window-all-closed', () => app.quit());
}
