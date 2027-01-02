// Which accounts have lost their message box (see landmark-check.ts), what the interface warns
// about, and the short report the user can copy. Kept in memory: a restart looks again. No
// dependency on Electron.

import type { LandmarkAlert } from '../shared/types';

interface Lost {
  provider: string;
  site: string;
  since: number;
}

export interface LandmarkAlerts {
  /** The box of an account is gone. False if that was known already. */
  lose(id: string, lost: Lost): boolean;
  /** The box is there again, or the page is closed. False if it was not lost. */
  remove(id: string): boolean;
  /**
   * Hides the warning for every account of the same service: one change on a site is one thing
   * to ignore. It comes back once no account of the service is lost and one is lost anew.
   */
  dismiss(id: string): boolean;
  /** A warning is to be shown on the cell of this account. */
  warns(id: string): boolean;
  /** Every lost account, by id, ignored or not. */
  all(): Record<string, LandmarkAlert>;
}

export function createLandmarkAlerts(): LandmarkAlerts {
  const lost = new Map<string, Lost>();
  const dismissed = new Set<string>();

  return {
    lose(id, entry) {
      if (lost.has(id)) return false;
      lost.set(id, entry);
      return true;
    },
    remove(id) {
      const entry = lost.get(id);
      if (!entry) return false;
      lost.delete(id);
      if (![...lost.values()].some((other) => other.provider === entry.provider)) {
        dismissed.delete(entry.provider);
      }
      return true;
    },
    dismiss(id) {
      const entry = lost.get(id);
      if (!entry || dismissed.has(entry.provider)) return false;
      dismissed.add(entry.provider);
      return true;
    },
    warns(id) {
      const entry = lost.get(id);
      return entry !== undefined && !dismissed.has(entry.provider);
    },
    all() {
      return Object.fromEntries(
        [...lost].map(([id, { provider, site, since }]) => [
          id,
          { site, since, dismissed: dismissed.has(provider) },
        ])
      );
    },
  };
}

/**
 * The diagnostic of the lost boxes, to be pasted in a message: the version, the system, what is
 * missing on which site and since when. No account name, address or content.
 */
export function landmarkReport({
  app,
  system,
  alerts,
}: {
  app: string;
  system: string;
  alerts: Record<string, LandmarkAlert>;
}): string {
  // One line a site: how many accounts it has is nobody's business.
  const sites = new Map<string, number>();
  for (const { site, since } of Object.values(alerts)) {
    sites.set(site, Math.min(since, sites.get(site) ?? since));
  }
  return [
    app,
    `System: ${system}`,
    ...[...sites].map(
      ([site, since]) => `${site}: message box not found since ${new Date(since).toISOString()}`
    ),
  ].join('\n');
}
