// What the settings say about what an account sends by itself when its usage window ends. Shared
// file: it must not import anything from Node or Electron.
import type { PublicState } from './types';

/**
 * What an account writes when its window ends. Only one goes out, the first of these that exists:
 * the message the user scheduled, then the resume of a conversation the limit cut short, then the
 * greeting (the account's automatic greeting).
 */
export type SendKind = 'scheduled' | 'resume' | 'greeting';

/** The kinds, in the order they go out. */
export const SEND_ORDER: readonly SendKind[] = ['scheduled', 'resume', 'greeting'];

export interface RelaunchStatus {
  /** The automatic greeting is ticked for this account. */
  on: boolean;
  /** When the current usage window ends, if it is known (epoch milliseconds). */
  endsAt: number | null;
  /** A message is waiting for the end of the window: it goes out before the greeting. */
  scheduled: boolean;
  /** A resume is armed: it goes out before the greeting, and after a scheduled message. */
  resume: boolean;
  /** What goes out when the window ends, or null when nothing is planned. */
  next: SendKind | null;
  /** The computer is woken for it if it sleeps. */
  woken: boolean;
}

export function relaunchStatus(
  state: Pick<PublicState, 'accounts' | 'quotas' | 'sessions' | 'scheduled' | 'resumes' | 'wake'>,
  id: string
): RelaunchStatus {
  const { supported, enabled, allowed } = state.wake;
  const on = state.accounts.find((a) => a.id === id)?.autoGreeting === true;
  const scheduled = id in state.scheduled;
  const resume = state.resumes[id] === 'armed';
  return {
    on,
    // The banner of the page is exact, the deduced window only an estimate (see quota.ts).
    endsAt: state.quotas[id]?.resetsAt ?? state.sessions[id]?.resetsAt ?? null,
    scheduled,
    resume,
    next: scheduled ? 'scheduled' : resume ? 'resume' : on ? 'greeting' : null,
    woken: supported && enabled && allowed,
  };
}
