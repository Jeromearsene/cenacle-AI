// "Record session…" (View → Development, dev builds only — see the `!app.isPackaged` guard in
// index.ts): one timeline of what a service page does while the person uses it, to understand
// what it really calls and shows, and so refine what the app detects from it (the estimated reset
// of a usage window, for one).
//
// It brings together what the other dev captures show apart (send-capture.ts: POST requests;
// dom-capture.ts: a snapshot of the conversation) and puts it on one clock, with the decisions of
// the diagnostics journal in between: "the request went out, 1.5 s later the reply started
// streaming, the composer emptied, the app opened a window".
//
// What is kept, as in the other captures, never what a person wrote or read:
//   - requests: method, path (ids masked), the NAMES of the query parameters (never their values),
//     status, type of the answer. No header value other than the type, no body.
//   - answers: only the shape of a JSON, event-stream or protobuf answer, field names and kinds (see
//     json-shape.ts); a moment shows as its distance from now (`time(+4h52m)`), never a text.
//   - the page: elements that appeared, went away or changed (tag, `data-testid`, `role`, a few
//     state attributes), never their text.
//
// No dependency on Electron: testable without launching the app.
import { formatEntryBody, formatMoment, type JournalEntry } from './diagnostics-log';
import { maskIdentifiers } from './json-shape';
import { maskPath } from './send-capture';
import { type RequestInfo, responseType } from './sent-message';

export type EntryKind = 'net' | 'body' | 'dom' | 'journal';

export interface TimelineEntry {
  /** Epoch milliseconds. */
  at: number;
  kind: EntryKind;
  text: string;
  /** How many times the same thing happened within a second (a streaming reply rewrites often). */
  count: number;
}

/** What the page tells about itself while it is recorded (see the observer in preload/service.ts). */
export interface DomEvent {
  at: number;
  kind: 'added' | 'removed' | 'attr' | 'composer';
  /** `div[data-testid=assistant-message]`: tag, test id, role, never a text. */
  selector: string;
  /** For `attr`: which attribute changed, and to what (a short word). */
  attr?: string;
  value?: string;
}

export interface Recording {
  provider: string;
  origin: string;
  /** The account that was recorded, as the journal names it (see `who` in index.ts). */
  account?: string;
  startedAt: number;
  endedAt: number;
  entries: TimelineEntry[];
  /** Entries left out because the recording grew too long. */
  dropped: number;
}

export interface SessionRecorder {
  readonly active: boolean;
  start(provider: string, origin: string, at: number, account?: string): void;
  request(request: RequestInfo, recognized: boolean, at: number): void;
  /** The shape of an answer, as lines: one for a JSON answer, one per run of events for a stream. */
  body(
    request: { method: string; url: string },
    lines: string[],
    at: number,
    stream?: boolean
  ): void;
  dom(events: DomEvent[], receivedAt: number): void;
  /** Stops recording and gives what was seen; null when nothing was being recorded. */
  finish(at: number): Recording | null;
}

export const MAX_ENTRIES = 3000;
/** The same thing within this time is one entry with a count. */
const SAME_WITHIN_MS = 1000;

// What a page asks for that says something about the service: its calls, not its images and code.
const SHOWN_RESOURCES = new Set(['xhr', 'ping', 'other', 'mainframe', 'subframe']);

/** The names of the query parameters of an address, as `?a&b`: never the values. */
export function queryNames(url: string): string {
  try {
    const names = [...new Set([...new URL(url).searchParams.keys()])]
      .map((name) => maskIdentifiers(name).slice(0, 40))
      .slice(0, 8);
    return names.length > 0 ? `?${names.join('&')}` : '';
  } catch {
    return '';
  }
}

/** Is this request one to show? Not a script, a style or an image of the page. */
export function isShownRequest(request: RequestInfo): boolean {
  return (
    request.resourceType === undefined || SHOWN_RESOURCES.has(request.resourceType.toLowerCase())
  );
}

// A selector as the page describes an element: letters, digits and the few signs of that format.
const SELECTOR_RE = /^[\w\-.:[\]={}|]{1,120}$/;
// The attributes whose change is told, and the shape of the value that is kept.
const WATCHED_ATTRIBUTES = new Set([
  'data-is-streaming',
  'aria-busy',
  'aria-disabled',
  'aria-expanded',
  'disabled',
  'data-state',
]);
const VALUE_RE = /^[\w\-.]{0,24}$/;
const MAX_DOM_EVENTS_PER_BATCH = 200;

/** A selector that is safe to show: ids masked, anything unusual replaced. */
export function cleanSelector(raw: unknown): string {
  if (typeof raw !== 'string') return '{selector}';
  const masked = maskIdentifiers(raw.slice(0, 120));
  return SELECTOR_RE.test(masked) ? masked : '{selector}';
}

/**
 * What a page sent as DOM events, reduced to what may be shown. The page is not trusted: it is a
 * website, and what it reports goes through its own script world.
 */
export function cleanDomEvents(raw: unknown, receivedAt: number): DomEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: DomEvent[] = [];
  for (const item of raw.slice(0, MAX_DOM_EVENTS_PER_BATCH)) {
    if (typeof item !== 'object' || item === null) continue;
    const { at, kind, selector, attr, value } = item as Record<string, unknown>;
    // A moment from the page's clock is the same clock as the app's: only a nonsensical one is replaced.
    const when =
      typeof at === 'number' && Number.isFinite(at) && at <= receivedAt + 1000 ? at : receivedAt;
    if (kind === 'composer') {
      if (value === 'filled' || value === 'empty') {
        events.push({ at: when, kind, selector: 'composer', value });
      }
    } else if (kind === 'added' || kind === 'removed') {
      events.push({ at: when, kind, selector: cleanSelector(selector) });
    } else if (kind === 'attr' && typeof attr === 'string' && WATCHED_ATTRIBUTES.has(attr)) {
      const shown = typeof value === 'string' && VALUE_RE.test(value) ? value : '…';
      events.push({ at: when, kind, selector: cleanSelector(selector), attr, value: shown });
    }
  }
  return events;
}

function domText(event: DomEvent): string {
  switch (event.kind) {
    case 'added':
      return `+ ${event.selector}`;
    case 'removed':
      return `- ${event.selector}`;
    case 'composer':
      return `composer ${event.value}`;
    case 'attr':
      return `~ ${event.selector} ${event.attr}=${event.value}`;
  }
}

export function createSessionRecorder(): SessionRecorder {
  let session: Recording | null = null;

  const add = (kind: EntryKind, text: string, at: number) => {
    if (!session) return;
    const last = session.entries[session.entries.length - 1];
    if (last && last.kind === kind && last.text === text && at - last.at <= SAME_WITHIN_MS) {
      last.count++;
      return;
    }
    if (session.entries.length >= MAX_ENTRIES) {
      session.dropped++;
      return;
    }
    session.entries.push({ at, kind, text, count: 1 });
  };

  return {
    get active() {
      return session !== null;
    },
    start(provider, origin, at, account) {
      session = { provider, origin, account, startedAt: at, endedAt: at, entries: [], dropped: 0 };
    },
    request(request, recognized, at) {
      if (!isShownRequest(request)) return;
      const parts = [
        `${request.method} ${maskPath(request.url)}${queryNames(request.url)}`,
        String(request.statusCode),
        responseType(request.responseHeaders) ?? '-',
      ];
      add('net', parts.join('  ') + (recognized ? '  <- message' : ''), at);
    },
    body(request, lines, at, stream = lines.length > 1) {
      const call = `${request.method} ${maskPath(request.url)}${queryNames(request.url)}`;
      const [first] = lines;
      if (first === undefined) return;
      if (!stream) {
        add('body', `${call}  ${first}`, at);
        return;
      }
      add('body', `${call}  stream:`, at);
      for (const line of lines) add('body', `    ${line}`, at);
    },
    dom(events, receivedAt) {
      for (const event of events) add('dom', domText(event), event.at || receivedAt);
    },
    finish(at) {
      const done = session;
      session = null;
      if (!done) return null;
      done.endedAt = at;
      return done;
    },
  };
}

// The elements of the page that say something, listed once at the end of the recording. The
// description is the one the page's observer uses (preload/service.ts): tag, test id, role.
const LANDMARKS_SCRIPT = `(() => {
  const counts = new Map();
  for (const el of document.querySelectorAll('[data-testid],[role="alert"],[role="status"],[aria-live]')) {
    let key = el.tagName.toLowerCase();
    const testId = el.getAttribute('data-testid');
    if (testId) key += '[data-testid=' + testId + ']';
    const role = el.getAttribute('role');
    if (role) key += '[role=' + role + ']';
    const live = el.getAttribute('aria-live');
    if (live) key += '[aria-live=' + live + ']';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 80);
})()`;

/** The script that lists the elements of the page that say something. */
export const landmarksScript = (): string => LANDMARKS_SCRIPT;

/** What the script above gave, as lines, anything unexpected left out. */
export function parseLandmarks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const lines: string[] = [];
  for (const item of raw.slice(0, 80)) {
    if (!Array.isArray(item) || typeof item[1] !== 'number' || !Number.isFinite(item[1])) continue;
    lines.push(`${cleanSelector(item[0])}${item[1] > 1 ? ` ×${item[1]}` : ''}`);
  }
  return lines;
}

const KIND_COLUMN: Record<EntryKind, string> = {
  net: 'net    ',
  body: 'body   ',
  dom: 'dom    ',
  journal: 'journal',
};

/** `03:30:01.234`: the time of day, to the millisecond. */
const timeOfDay = (at: number): string => formatMoment(at).slice(11, 23);

export interface RecordingReport {
  recording: Recording;
  /** What the diagnostics journal says about the same period. */
  journal: JournalEntry[];
  /** The elements of the page at the end (see `landmarksScript`). */
  landmarks: string[];
  /** Whether the answers could be read, and if not, why. */
  answers: string;
}

/** The report that is copied, saved and pasted in a conversation. */
export function formatRecording({
  recording,
  journal,
  landmarks,
  answers,
}: RecordingReport): string {
  const seconds = ((recording.endedAt - recording.startedAt) / 1000).toFixed(1);
  const timeline = [
    ...recording.entries,
    ...journal
      .filter((e) => e.at >= recording.startedAt && e.at <= recording.endedAt)
      // What was decided about another account is not about this page: only this account's
      // entries, and the app's own (an entry without an account), are kept.
      .filter(
        (e) => recording.account === undefined || !e.account || e.account === recording.account
      )
      .map(
        (e): TimelineEntry => ({ at: e.at, kind: 'journal', text: formatEntryBody(e), count: 1 })
      ),
  ]
    // Stable: entries of the same millisecond stay in the order they were seen.
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.at - b.entry.at || a.index - b.index)
    .map(({ entry }) => entry);

  const lines = [
    'Cénacle session recording',
    `Service: ${recording.provider} (${recording.origin})`,
    ...(recording.account ? [`Account: ${recording.account}`] : []),
    `From ${formatMoment(recording.startedAt)} to ${formatMoment(recording.endedAt)} (${seconds} s)`,
    `Answers: ${answers}`,
    '',
    'Kinds of lines (nothing a person wrote or read is kept):',
    '  net      request seen by the app: method, path (ids masked), query parameter names, status, type of the answer',
    '  body     shape of a JSON, event-stream or protobuf answer: field names and kinds (protobuf: field numbers); time(+4h52m) is a moment, 4h52m from now',
    '  dom      element of the page added (+), removed (-) or changed (~): tag, data-testid, role; composer = the message box',
    '  journal  what the app decided, as in the diagnostics journal',
    '',
    'Timeline, oldest first (time of day, seconds since the start):',
  ];
  for (const { at, kind, text, count } of timeline) {
    const since = ((at - recording.startedAt) / 1000).toFixed(3).padStart(7);
    lines.push(
      `${timeOfDay(at)} +${since}s  ${KIND_COLUMN[kind]}  ${text}${count > 1 ? `  ×${count}` : ''}`
    );
  }
  if (timeline.length === 0) lines.push('(nothing was seen)');
  if (recording.dropped > 0) {
    lines.push(`(${recording.dropped} more lines were left out: the recording was too long)`);
  }
  lines.push('', 'Elements of the page at the end (tag, data-testid, role):');
  lines.push(...(landmarks.length > 0 ? landmarks.map((l) => `  ${l}`) : ['  (none)']));
  return `${lines.join('\n')}\n`;
}
