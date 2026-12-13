// How the sidebar lists accounts: filtered by service and/or grouped by service.
// Pure functions, so they can be tested without launching the app.
// Shared file: it must not import anything from Node or Electron.
import type { Account, AccountView, ProviderInfo } from './types';

/** Ordering the accounts only takes the ids of the services. */
type Services = readonly { id: string }[];

/** A service that has at least one account, with how many. */
export interface ProviderCount extends ProviderInfo {
  count: number;
}

/** The services that have accounts, in the order of the service list, with their account count. */
export function providersInUse(accounts: Account[], providers: ProviderInfo[]): ProviderCount[] {
  return providers
    .map((p) => ({ ...p, count: accounts.filter((a) => a.provider === p.id).length }))
    .filter((p) => p.count > 0);
}

/**
 * The filter that really applies: one that no account uses any more, or that is set while only one
 * service is left, applies to nothing (null). The filter is kept between launches, so it can
 * outlive the accounts it was set for.
 */
export function activeFilter(accounts: Account[], filter: string | null): string | null {
  if (filter === null) return null;
  const services = new Set(accounts.map((a) => a.provider));
  return services.size > 1 && services.has(filter) ? filter : null;
}

/**
 * The services in the order their groups are listed: the ones the user arranged (`groups`) first,
 * then the others in the order of the service list.
 */
function groupOrder(providers: Services, groups: readonly string[] = []): string[] {
  const known = providers.map((p) => p.id);
  return [...new Set([...groups.filter((id) => known.includes(id)), ...known])];
}

/**
 * The accounts in the order the sidebar shows them when nothing is filtered out: the one the
 * shortcut numbers (⌘1…⌘9 / Ctrl+1…9) follow. A filter only hides rows, so it does not change
 * them.
 */
export function displayOrder(
  accounts: Account[],
  providers: Services,
  view: AccountView
): Account[] {
  return visibleAccounts(accounts, providers, { ...view, filter: null });
}

/**
 * The order of the groups once the group of `id` is moved just before (or just after) the one of
 * `targetId`. Null when the groups that have accounts would stay as they are.
 */
export function moveGroup(
  accounts: Account[],
  providers: Services,
  view: AccountView,
  id: string,
  targetId: string,
  after: boolean
): string[] | null {
  const order = groupOrder(providers, view.groups);
  if (id === targetId || !order.includes(id) || !order.includes(targetId)) return null;
  const rest = order.filter((p) => p !== id);
  const at = rest.indexOf(targetId) + (after ? 1 : 0);
  const next = [...rest.slice(0, at), id, ...rest.slice(at)];
  const used = (list: string[]) =>
    list.filter((p) => accounts.some((a) => a.provider === p)).join();
  return used(next) === used(order) ? null : next;
}

/**
 * The accounts to list in the sidebar. Grouping keeps the order of the accounts inside a group,
 * and puts accounts of an unknown service last.
 */
export function visibleAccounts(
  accounts: Account[],
  providers: Services,
  view: AccountView
): Account[] {
  const filter = activeFilter(accounts, view.filter);
  const filtered = filter === null ? accounts : accounts.filter((a) => a.provider === filter);
  if (view.sort === 'manual') return filtered;
  const order = groupOrder(providers, view.groups);
  const rank = (a: Account): number => {
    const i = order.indexOf(a.provider);
    return i === -1 ? order.length : i;
  };
  // Array.prototype.sort is stable: accounts of one service keep their order.
  return [...filtered].sort((a, b) => rank(a) - rank(b));
}
