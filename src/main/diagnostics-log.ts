// A journal of what the app decided about usage windows, scheduled messages and the Mac's wake, so
// that "it did not send" can be explained afterwards (and, since it is the same tool, what service
// pages do about notifications, to find out why none shows). Entries are kept for a week, saved in their
// own file (not state.json: it is a log, not a setting), shown in the settings, and copied or
// exported as text by the user.
//
// What is written here may be pasted in a bug report: never the text of a message, never a
// conversation address, only what was decided and when. No dependency on Electron.

import type { JournalLine } from '../shared/types';

/** What an entry can say about: a value that is safe to show. */
export type Detail = Record<string, string | number | boolean | null>;

export interface JournalEntry {
  /** Epoch milliseconds. */
  at: number;
  /** What happened, as a short word: `banner`, `window-ended`, `send-attempt`... */
  event: string;
  /** The account it is about, as shown to the user, or absent for the app itself. */
  account?: string;
  detail?: Detail;
}

export interface DiagnosticsLogOptions {
  now?: () => number;
  /** How long an entry is kept, in milliseconds (a week by default). */
  keepMs?: number;
  /** A ceiling on the number of entries, so that a loop cannot fill the disk. */
  maxEntries?: number;
  /** An entry was added: the caller saves the journal (soon). */
  onChange?: () => void;
}

export interface DiagnosticsLog {
  record(event: string, account?: string, detail?: Detail): void;
  entries(): JournalEntry[];
  /** The same entries as they are shown: oldest first, each with an id of its own. */
  lines(): JournalLine[];
  /** The journal as text for a person, oldest first, with a few lines saying what it is. */
  format(header?: Detail): string;
  /** What must be written to disk. */
  serialize(): string;
  /** Puts back what `serialize` returned; anything unreadable is ignored. */
  restore(raw: string): void;
}

export const KEEP_MS = 7 * 24 * 3600e3;
export const MAX_ENTRIES = 5000;
// A value longer than this is cut: nothing here should be long, so a long one is a mistake.
const MAX_VALUE_LENGTH = 200;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** `2026-12-11 14:03:05.123 +01:00`: the user's own clock, with its offset. */
export function formatMoment(at: number): string {
  const d = new Date(at);
  const offset = -d.getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)} ` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

function formatValue(value: string | number | boolean | null): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'invalid';
  if (value === null) return 'none';
  const text = String(value).replace(/\s+/g, ' ');
  const cut = text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
  return /[\s="]/.test(cut) || cut === '' ? JSON.stringify(cut) : cut;
}

/** A moment given as a value of an entry, written for a person. */
export function momentDetail(at: number | undefined): string | null {
  return at === undefined || !Number.isFinite(at) ? null : formatMoment(at);
}

const formatWho = (entry: JournalEntry): string => (entry.account ? `[${entry.account}]` : '[app]');

const formatDetail = (entry: JournalEntry): string =>
  Object.entries(entry.detail ?? {})
    .map(([key, value]) => `${key}=${formatValue(value)}`)
    .join(' ');

/** What an entry says, without its moment: `[account] event key=value ...`. */
export function formatEntryBody(entry: JournalEntry): string {
  return [formatWho(entry), entry.event, formatDetail(entry)].filter(Boolean).join(' ');
}

export function formatEntry(entry: JournalEntry): string {
  return `${formatMoment(entry.at)} ${formatEntryBody(entry)}`;
}

function isDetailValue(value: unknown): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function parseEntry(raw: unknown): JournalEntry | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { at, event, account, detail } = raw as Record<string, unknown>;
  if (typeof at !== 'number' || !Number.isFinite(at) || typeof event !== 'string' || !event) {
    return undefined;
  }
  const entry: JournalEntry = { at, event };
  if (typeof account === 'string' && account) entry.account = account;
  if (typeof detail === 'object' && detail !== null && !Array.isArray(detail)) {
    const clean: Detail = {};
    for (const [key, value] of Object.entries(detail)) {
      if (isDetailValue(value)) clean[key] = value;
    }
    if (Object.keys(clean).length > 0) entry.detail = clean;
  }
  return entry;
}

export function createDiagnosticsLog({
  now = () => Date.now(),
  keepMs = KEEP_MS,
  maxEntries = MAX_ENTRIES,
  onChange,
}: DiagnosticsLogOptions = {}): DiagnosticsLog {
  let list: JournalEntry[] = [];
  // Given when an entry is first shown: what is shown keeps its place when older ones are dropped.
  const ids = new WeakMap<JournalEntry, number>();
  let nextId = 0;
  const idOf = (entry: JournalEntry) => {
    const known = ids.get(entry);
    if (known !== undefined) return known;
    ids.set(entry, nextId);
    return nextId++;
  };

  // Oldest first, so what is too old or too many is at the front.
  const prune = () => {
    const oldest = now() - keepMs;
    let first = 0;
    while (first < list.length && (list[first] as JournalEntry).at < oldest) first++;
    if (list.length - first > maxEntries) first = list.length - maxEntries;
    if (first > 0) list = list.slice(first);
  };

  return {
    record(event, account, detail) {
      const entry: JournalEntry = { at: now(), event };
      if (account) entry.account = account;
      if (detail && Object.keys(detail).length > 0) entry.detail = detail;
      // Kept in order even if the clock stepped back: the journal is read from top to bottom.
      const last = list[list.length - 1];
      if (last && entry.at < last.at) entry.at = last.at;
      list.push(entry);
      prune();
      onChange?.();
    },
    entries() {
      prune();
      return list.map((e) => ({ ...e }));
    },
    lines() {
      prune();
      return list.map((e) => ({
        id: idOf(e),
        at: e.at,
        who: formatWho(e),
        event: e.event,
        detail: formatDetail(e),
      }));
    },
    format(header = {}) {
      prune();
      const lines = [
        'Cénacle diagnostics journal',
        `Exported ${formatMoment(now())}. Entries older than ${Math.round(keepMs / 86400e3)} days are dropped.`,
        'It holds what was decided about usage windows, scheduled messages and wake-ups, and what service pages do about notifications.',
        'It never holds message text or conversation addresses.',
      ];
      for (const [key, value] of Object.entries(header)) lines.push(`${key}: ${value ?? 'none'}`);
      lines.push('', ...list.map(formatEntry));
      if (list.length === 0) lines.push('(no entry)');
      return `${lines.join('\n')}\n`;
    },
    serialize() {
      prune();
      return JSON.stringify({ version: 1, entries: list });
    },
    restore(raw) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return;
      }
      const stored = (parsed as { entries?: unknown } | null)?.entries;
      if (!Array.isArray(stored)) return;
      const restored = stored.map(parseEntry).filter((e): e is JournalEntry => e !== undefined);
      // What was recorded before the file was read (a launch is quick) stays after it.
      list = [...restored, ...list].sort((a, b) => a.at - b.at);
      prune();
    },
  };
}

const BANNER_START = 80;
const BANNER_START_MARKED = 160;

/**
 * The start of a banner the app could not understand, for the journal. A banner the page found by
 * its marker is the service's own notice for sure, so more of it is kept; one found by scanning the
 * page's text could be anything, so it stays short.
 */
export function bannerStart(text: string, found: 'marked' | 'scan' | 'unknown'): string {
  return text.slice(0, found === 'marked' ? BANNER_START_MARKED : BANNER_START);
}
