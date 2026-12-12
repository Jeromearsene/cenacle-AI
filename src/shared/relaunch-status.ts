// What the settings say about the automatic relaunch of one account. Shared file: it must not
// import anything from Node or Electron.
import type { PublicState } from './types';

export interface RelaunchStatus {
  /** The relaunch is ticked for this account. */
  on: boolean;
  /** When the current usage window ends, if it is known (epoch milliseconds). */
  endsAt: number | null;
  /** A message is waiting for the end of the window: it goes out before the relaunch. */
  scheduled: boolean;
  /** The computer is woken for it if it sleeps. */
  woken: boolean;
}

export function relaunchStatus(
  state: Pick<PublicState, 'accounts' | 'quotas' | 'sessions' | 'scheduled' | 'wake'>,
  id: string
): RelaunchStatus {
  const { supported, enabled, allowed } = state.wake;
  return {
    on: state.accounts.find((a) => a.id === id)?.autoGreeting === true,
    // The banner of the page is exact, the deduced window only an estimate (see quota.ts).
    endsAt: state.quotas[id]?.resetsAt ?? state.sessions[id]?.resetsAt ?? null,
    scheduled: id in state.scheduled,
    woken: supported && enabled && allowed,
  };
}
