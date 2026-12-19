// The shape of a JSON answer, for the session recorder (see session-recorder.ts): the names of its
// fields and the kind of each, so that what a service's page asks and gets can be read without
// keeping what it carries.
//
// Never a text: a string is only `string`. What is kept besides names is what cannot be
// private: booleans, numbers, and a moment (a field that holds one) as how far it is from now,
// which is how a field that says when a usage limit resets shows itself (`time(+4h52m)`).
//
// No dependency on Electron: testable without launching the app.

const MAX_DEPTH = 6;
const MAX_KEYS = 40;
const MAX_KEY_LENGTH = 40;
const MAX_LENGTH = 1500;
/** A moment further than this from now is not shown as one: it is a number, or a date long ago. */
const NEAR_MS = 400 * 24 * 3600e3;

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const TOKEN_RE = /[A-Za-z0-9_-]{12,}/g;
const ISO_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
// A name that looks like the name of a field. Anything else (a space, a symbol) may be something
// a person wrote, used as a key. A name can start with a digit when it is a short count with a unit
// (`5h`, `7d`, `24h`): usage windows are named so. A number alone is not a name.
const KEY_RE = /^(?:[A-Za-z_$][A-Za-z0-9_.$:-]*|\d{1,3}[A-Za-z_][A-Za-z0-9_]{0,11})$/;

/** Replaces what looks like an identifier (a UUID, a long token with a digit) by `{id}`. */
export function maskIdentifiers(text: string): string {
  return text
    .replace(UUID_RE, '{id}')
    .replace(TOKEN_RE, (token) => (/\d/.test(token) ? '{id}' : token));
}

/** `+4h52m`, `-3d2h`, `+45s`: how far a moment is from now. */
export function formatOffset(ms: number): string {
  const sign = ms < 0 ? '-' : '+';
  const seconds = Math.floor(Math.abs(ms) / 1000);
  if (seconds < 60) return `${sign}${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${sign}${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${sign}${hours}h${String(minutes % 60).padStart(2, '0')}m`;
  return `${sign}${Math.floor(hours / 24)}d${hours % 24}h`;
}

/** The moment a value holds (epoch seconds or milliseconds, or an ISO date), if it is a recent one. */
export function momentOf(value: unknown, now: number): number | null {
  let at: number | null = null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value >= 1e9 && value < 1e10) at = value * 1000;
    else if (value >= 1e12 && value < 1e13) at = value;
  } else if (typeof value === 'string' && ISO_RE.test(value)) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) at = parsed;
  }
  return at !== null && Math.abs(at - now) <= NEAR_MS ? at : null;
}

function scalarShape(value: unknown, now: number): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return `bool(${value})`;
  const moment = momentOf(value, now);
  if (moment !== null) return `time(${formatOffset(moment - now)})`;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? `number(${Number(value.toPrecision(4))})` : 'number(invalid)';
  }
  if (typeof value === 'string') {
    if (value === '') return 'string(empty)';
    return new RegExp(`^${UUID_RE.source}$`, 'i').test(value) ? 'uuid' : 'string';
  }
  return typeof value;
}

function shapeOf(value: unknown, now: number, depth: number): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return depth >= MAX_DEPTH ? '[…]' : `[${shapeOf(value[0], now, depth + 1)}]×${value.length}`;
  }
  if (typeof value !== 'object' || value === null) return scalarShape(value, now);
  if (depth >= MAX_DEPTH) return '{…}';

  const parts: string[] = [];
  let identifiers = 0;
  let identifierShape = '';
  let shown = 0;
  let hidden = 0;
  for (const [key, inner] of Object.entries(value)) {
    // A key that is an identifier (an object indexed by conversation) is told once, with a count.
    if (maskIdentifiers(key) !== key) {
      if (identifiers++ === 0) identifierShape = shapeOf(inner, now, depth + 1);
      continue;
    }
    if (shown >= MAX_KEYS) {
      hidden++;
      continue;
    }
    shown++;
    const name = key.length <= MAX_KEY_LENGTH && KEY_RE.test(key) ? key : '{key}';
    parts.push(`${name}:${shapeOf(inner, now, depth + 1)}`);
  }
  if (identifiers > 0)
    parts.push(`{id}${identifiers > 1 ? `×${identifiers}` : ''}:${identifierShape}`);
  if (hidden > 0) parts.push(`…+${hidden}`);
  return `{${parts.join(',')}}`;
}

/** The shape of a parsed JSON value, on one line. */
export function jsonShape(value: unknown, now: number): string {
  const shape = shapeOf(value, now, 0);
  return shape.length > MAX_LENGTH ? `${shape.slice(0, MAX_LENGTH)}…` : shape;
}

const MAX_EVENT_LINES = 60;

/**
 * The shape of a server-sent events stream (`text/event-stream`), one line per run of events of the
 * same name: `message_limit {windows:{…}}`, `content_block_delta ×120 {…}`. Only the name of each
 * event and the shape of its data are kept, never a text. The shape shown for a run is the one of
 * its first event.
 */
export function eventStreamShape(body: string, now: number): string[] {
  const runs: { name: string; shape: string; count: number }[] = [];
  for (const block of body.split(/\r?\n\r?\n/)) {
    let name = 'message';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) name = line.slice(6).trim() || 'message';
      else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    if (data.length === 0) continue;
    // A name comes from the service, but it is shown as is: keep only what looks like a name.
    const safeName = KEY_RE.test(name) && name.length <= MAX_KEY_LENGTH ? name : '{name}';
    let shape: string;
    try {
      shape = jsonShape(JSON.parse(data.join('\n')), now);
    } catch {
      shape = 'text';
    }
    const last = runs[runs.length - 1];
    if (last && last.name === safeName) last.count++;
    else runs.push({ name: safeName, shape, count: 1 });
  }
  const lines = runs
    .slice(0, MAX_EVENT_LINES)
    .map(({ name, shape, count }) => `${name}${count > 1 ? ` ×${count}` : ''} ${shape}`);
  if (runs.length > MAX_EVENT_LINES) lines.push(`…+${runs.length - MAX_EVENT_LINES} more runs`);
  return lines;
}
