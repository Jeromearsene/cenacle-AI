// Usage-limit ("quota") detection helpers, shared by the main process and the interface.
// Pure functions only (no Node, no Electron): testable without launching the app.

/** Length of the rolling usage window the hourglass bar is drawn against. */
export const WINDOW_MS = 5 * 60 * 60 * 1000;

/** Under this remaining time the bar turns green: the quota is about to come back. */
export const NEARLY_BACK_MS = 15 * 60 * 1000;

export type QuotaLevel = 'warning' | 'reached';
export type QuotaTone = 'warning' | 'full' | 'ok';

export interface QuotaInfo {
  level: QuotaLevel;
  /** When the limit resets (epoch milliseconds). */
  resetsAt: number;
}

/**
 * The longer usage window (a week), as the service tells it when it refuses a message because a
 * limit is reached. Read from that answer only: the page's banner does not give it.
 */
export interface WeeklyUsage {
  /** When it resets (epoch milliseconds). */
  resetsAt: number;
  /** How much of it is used, 1 being the limit (as the service gives it), when it is told. */
  utilization?: number;
}

/**
 * A usage window whose end is deduced instead of read from the page: it opened with the first
 * message sent after the previous window ended, and lasts WINDOW_MS. Only an estimate: messages
 * sent from another device or browser are not seen, and may have opened the window earlier.
 */
export interface QuotaSession {
  /** When the window opened: the first message sent after the previous window ended. */
  startedAt: number;
  /** When it ends (epoch milliseconds): `startedAt` + WINDOW_MS. */
  resetsAt: number;
}

/**
 * What the tracker keeps in state.json for an account, so that an estimate and the knowledge of a
 * reset do not vanish when the app is closed. Only times: the rest is rebuilt from them.
 */
export interface SavedUsage {
  /** Start of a deduced window (`openSession` gives its end). */
  windowStartedAt?: number;
  /** End of a limit read from the page: past it, the next message opens a window. */
  limitEndsAt?: number;
  /** The previous window is known to have ended: the next message opens one. */
  reopenable?: true;
  /** The weekly window read from a refused message (see `WeeklyUsage`). */
  weekly?: WeeklyUsage;
}

interface Clock {
  hours: number;
  minutes: number;
}

// "06:00", "6:00 PM", "6 h 00", "6h00"
// No word boundary after the minutes: the text of a page can run the time into the next element
// ("11:30Mettre à niveau"), which is no reason to miss it.
const CLOCK_RE = /\b(\d{1,2})\s?[:h]\s?(\d{2})(?!\d)\s*(?:([ap])\.?m\b\.?)?/i;
// "in 2 h 30", "dans 45 min", "in 1 hour and 5 minutes": how long, not what time.
const DURATION_RE =
  /\b(?:in|dans|en)\s+(?:(\d{1,2})\s*(?:h|hr|hrs|hours?|heures?)(?:\s*(?:and|et)?\s*(\d{1,2})\s*(?:m|min|mins|minutes?)?)?|(\d{1,3})\s*(?:m|min|mins|minutes?))(?![a-z])/i;
// "6 PM" (no minutes)
const HOUR_ONLY_RE = /\b(\d{1,2})\s*([ap])\.?m\b/i;
const PERCENT_RE = /\b(\d{1,3})\s*%/;

function toClock(
  hoursText: string,
  minutesText: string,
  meridiem: string | undefined
): Clock | null {
  let hours = Number(hoursText);
  const minutes = Number(minutesText);
  if (minutes > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem.toLowerCase() === 'p' ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  return { hours, minutes };
}

/** The time of day written in a banner, or null. */
export function parseClock(text: string): Clock | null {
  const full = CLOCK_RE.exec(text);
  if (full) return toClock(full[1] as string, full[2] as string, full[3]);
  const short = HOUR_ONLY_RE.exec(text);
  if (short) return toClock(short[1] as string, '0', short[2]);
  return null;
}

/** A duration written in a banner ("in 2 h 30"), in milliseconds, or null. */
export function parseDuration(text: string): number | null {
  const found = DURATION_RE.exec(text);
  if (!found) return null;
  const hours = Number(found[1] ?? 0);
  const minutes = Number(found[2] ?? found[3] ?? 0);
  const ms = (hours * 60 + minutes) * 60_000;
  return ms > 0 ? ms : null;
}

/** The next time the clock shows `clock`, strictly after `now` (local time). */
export function nextOccurrence(clock: Clock, now: number): number {
  const d = new Date(now);
  d.setHours(clock.hours, clock.minutes, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * Reads the text of the service's usage banner.
 *
 * Detection looks at the structure rather than at exact wording, so it survives a rewording or
 * another language: the reset is a time of day or a duration ("in 2 h 30"); a banner that quotes a percentage ("more than 90 %") is a warning, any other
 * banner that gives a reset time means the limit is reached. A banner without a time is ignored.
 */
export function parseBanner(text: string, now: number): QuotaInfo | null {
  // A duration comes first: "in 2 h 30" would otherwise be read as the time 2:30.
  const duration = parseDuration(text);
  const clock = duration === null ? parseClock(text) : null;
  if (duration === null && !clock) return null;
  const percent = PERCENT_RE.exec(text);
  const level: QuotaLevel = percent && Number(percent[1]) < 100 ? 'warning' : 'reached';
  return {
    level,
    resetsAt: duration !== null ? now + duration : nextOccurrence(clock as Clock, now),
  };
}

/** The window that a message sent at `at` opens. */
export function openSession(at: number): QuotaSession {
  return { startedAt: at, resetsAt: at + WINDOW_MS };
}

/** Share of the window left before the reset: 1 right after it opens, 0 at the reset. */
export function remainingRatio(info: Pick<QuotaInfo, 'resetsAt'>, now: number): number {
  return Math.min(1, Math.max(0, (info.resetsAt - now) / WINDOW_MS));
}

/** Color family of the indicators. */
export function quotaTone(info: QuotaInfo, now: number): QuotaTone {
  if (info.resetsAt - now <= NEARLY_BACK_MS) return 'ok';
  return info.level === 'warning' ? 'warning' : 'full';
}

/** "3 h 40", "4 h 05", "45 min", "1 min". Never shows less than one minute. */
export function formatRemaining(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

/** The reset time of day in the user's language ("06:00", "6:00 AM"). */
export function formatTime(ms: number, locale: string): string {
  return new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}
