// Pinned conversations: a specific conversation inside one account's own session, kept reachable
// without reopening a search — and, once dragged onto the grid (see shared/grid.ts, whose leaves
// are opaque ids and so need no change at all), shown as a cell of its own, the same way an
// account is. Pure functions only (no Electron, no DOM): testable without launching the app, the
// same as shared/grid.ts and shared/layouts.ts, whose "named collection" shape this mirrors.
//
// Perplexity is not supported: its own search has no stable, direct URL to a result (see
// shared/search.ts's SearchTarget — a `replay` target has to replay a click in the service's own
// search instead of navigating straight there), which a pin could not keep pointing at reliably.
// So only a `{kind:'url'}` target is ever pinned; see addPinned.
import { isId } from './id';
import { isSearchTarget, type SearchTarget } from './search';

export interface PinnedConversation {
  id: string;
  /** The account whose own session this conversation is pinned within (see partitionOf). */
  accountId: string;
  /** The service's own provider id, kept alongside in case the account is removed first. */
  provider: string;
  /** The title as it was when pinned; never kept in sync with the real page afterwards. */
  title: string;
  /** Where to load the conversation. Always a `url` target (see the file's own doc comment). */
  target: SearchTarget;
  pinnedAt: number;
  /** Set once its page fails to load (see main/index.ts): shown as a broken tile and kept until
   * the user removes it by hand, rather than left blank or dropped silently. */
  broken?: true;
}

/** A library beyond this size would make the sidebar's own "Pinned" section unusable. */
export const MAX_PINNED = 60;
const MAX_TITLE_LENGTH = 200;

const cleanTitle = (title: unknown): string =>
  typeof title === 'string' ? title.trim().slice(0, MAX_TITLE_LENGTH) : '';

const sameTarget = (a: SearchTarget, b: SearchTarget): boolean =>
  a.kind === 'url' && b.kind === 'url' && a.url === b.url;

/** Keeps the pins whose account still exists; the others go along with their session. */
export function prunePinned(
  pinned: readonly PinnedConversation[],
  accountIds: ReadonlySet<string>
): PinnedConversation[] {
  return pinned.filter((p) => accountIds.has(p.accountId));
}

/** Validates the pins read from state.json (anything can be in there). */
export function parsePinned(raw: unknown, accountIds: ReadonlySet<string>): PinnedConversation[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const pinned: PinnedConversation[] = [];
  for (const entry of raw) {
    if (pinned.length >= MAX_PINNED) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, accountId, provider, title, target, pinnedAt, broken } = entry as Record<
      string,
      unknown
    >;
    const label = cleanTitle(title);
    if (
      !isId(id) ||
      seen.has(id) ||
      typeof accountId !== 'string' ||
      !accountIds.has(accountId) ||
      typeof provider !== 'string' ||
      !label ||
      !isSearchTarget(target) ||
      target.kind !== 'url' ||
      typeof pinnedAt !== 'number' ||
      !Number.isFinite(pinnedAt)
    ) {
      continue;
    }
    seen.add(id);
    pinned.push({
      id,
      accountId,
      provider,
      title: label,
      target,
      pinnedAt,
      ...(broken === true ? { broken: true as const } : {}),
    });
  }
  return pinned;
}

/**
 * The library with a new pin appended; null when refused — the title is empty, the target isn't
 * a direct `url` one (Perplexity), the library is full, or this exact conversation is already
 * pinned for that account.
 */
export function addPinned(
  pinned: readonly PinnedConversation[],
  id: string,
  accountId: string,
  provider: string,
  title: unknown,
  target: SearchTarget,
  pinnedAt: number
): PinnedConversation[] | null {
  const label = cleanTitle(title);
  if (
    !label ||
    target.kind !== 'url' ||
    pinned.length >= MAX_PINNED ||
    pinned.some((p) => p.id === id || (p.accountId === accountId && sameTarget(p.target, target)))
  ) {
    return null;
  }
  return [...pinned, { id, accountId, provider, title: label, target, pinnedAt }];
}

/** The library with that pin gone; null when it wasn't there. */
export function removePinned(
  pinned: readonly PinnedConversation[],
  id: string
): PinnedConversation[] | null {
  return pinned.some((p) => p.id === id) ? pinned.filter((p) => p.id !== id) : null;
}

/** Marks a pin broken or working again; null when it is already in that state, or isn't found. */
export function setPinnedBroken(
  pinned: readonly PinnedConversation[],
  id: string,
  broken: boolean
): PinnedConversation[] | null {
  const at = pinned.findIndex((p) => p.id === id);
  const current = pinned[at];
  if (!current || (current.broken === true) === broken) return null;
  const { broken: _dropped, ...rest } = current;
  const next = broken ? { ...rest, broken: true as const } : rest;
  return [...pinned.slice(0, at), next, ...pinned.slice(at + 1)];
}
