// What a service says when it refuses a message because a usage limit is reached, as the session
// recording showed it for Claude: the refused request (HTTP 429) is answered with
//   { error: { details: { message_limit: { resetsAt, representativeClaim,
//       windows: { <name>: { status, resets_at, utilization } } } } } }
// where each window is one of the limits (the short one, the weekly one). The banner of the page
// only gives the reset of the one that was reached: the other window is told here only.
//
// Only numbers are taken (when a window resets, how much of it is used) and the name of the window
// that counted, if it is a plain word. Nothing else of the answer is kept.
//
// No dependency on Electron: testable without launching the app.
import type { WeeklyUsage } from '../shared/quota';

export interface LimitWindow {
  /** Name of the window as the service gives it, when it is a plain word. */
  name: string | null;
  resetsAt: number;
  utilization?: number;
}

export interface LimitAnswer {
  /** The window the service says counted (`representativeClaim`), when it is a plain word. */
  claim: string | null;
  /** When the limit that was reached resets (`resetsAt` of the limit itself), if told. */
  resetsAt?: number;
  /** All the windows told, soonest reset first. */
  windows: LimitWindow[];
  /** The short window (the one that resets first). */
  session?: LimitWindow;
  /** The weekly window: told by its name, or the one resetting last when there are several. */
  weekly?: WeeklyUsage;
}

const WORD_RE = /^[A-Za-z][A-Za-z0-9_]{0,30}$/;
const WEEK_NAME_RE = /(7d|seven|week)/i;
const SHORT_NAME_RE = /(5h|five|hour|session)/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A moment as the service writes it: epoch seconds or milliseconds, or an ISO date. */
function momentOf(value: unknown): number | null {
  let at: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 1e9 && value < 1e10) at = value * 1000;
    else if (value >= 1e12 && value < 1e13) at = value;
  } else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) at = parsed;
  }
  return at;
}

const wordOf = (value: unknown): string | null =>
  typeof value === 'string' && WORD_RE.test(value) ? value : null;

/** What the answer to a refused message says about the windows, or null if it says nothing. */
export function parseLimitAnswer(body: unknown): LimitAnswer | null {
  if (!isRecord(body) || !isRecord(body.error) || !isRecord(body.error.details)) return null;
  const limit = body.error.details.message_limit;
  if (!isRecord(limit)) return null;

  const windows: LimitWindow[] = [];
  if (isRecord(limit.windows)) {
    for (const [key, value] of Object.entries(limit.windows).slice(0, 10)) {
      if (!isRecord(value)) continue;
      const resetsAt = momentOf(value.resets_at);
      if (resetsAt === null) continue;
      const { utilization } = value;
      windows.push({
        name: wordOf(key) ?? (/^\d{1,3}[A-Za-z_][A-Za-z0-9_]{0,11}$/.test(key) ? key : null),
        resetsAt,
        ...(typeof utilization === 'number' && Number.isFinite(utilization) ? { utilization } : {}),
      });
    }
  }
  windows.sort((a, b) => a.resetsAt - b.resetsAt);

  const resetsAt = momentOf(limit.resetsAt) ?? undefined;
  if (windows.length === 0 && resetsAt === undefined) return null;

  // The weekly window is the one named so; failing that, the last one to reset when it resets after
  // another (a lone window is not told apart from the short one).
  const named = windows.find((w) => w.name !== null && WEEK_NAME_RE.test(w.name));
  const last = windows[windows.length - 1];
  const other = windows.find((w) => w.name !== null && SHORT_NAME_RE.test(w.name));
  const weeklyWindow =
    named ??
    (windows.length > 1 && last && last.resetsAt > (windows[0]?.resetsAt ?? 0) ? last : undefined);
  const sessionWindow =
    other ?? (windows[0] && windows[0] !== weeklyWindow ? windows[0] : undefined);

  return {
    claim: wordOf(limit.representativeClaim),
    ...(resetsAt === undefined ? {} : { resetsAt }),
    windows,
    ...(sessionWindow ? { session: sessionWindow } : {}),
    ...(weeklyWindow
      ? {
          weekly: {
            resetsAt: weeklyWindow.resetsAt,
            ...(weeklyWindow.utilization === undefined
              ? {}
              : { utilization: weeklyWindow.utilization }),
          },
        }
      : {}),
  };
}
