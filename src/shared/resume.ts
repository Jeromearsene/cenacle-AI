// "Resume": when a service stops in the middle of an answer because the usage limit was reached,
// the account can write in the same conversation when the limit is back, to let it carry on. What
// to do when the interruption is seen is decided here, apart from Electron, so it can be tested.
// Shared file: it must not import anything from Node or Electron.

/**
 * What an account does when it is interrupted by the limit. `off`: nothing. `propose`: the user is
 * offered to resume, in a strip under the header of the account. `auto`: it is armed at once.
 */
export type ResumeMode = 'off' | 'propose' | 'auto';

export const RESUME_MODES: readonly ResumeMode[] = ['off', 'propose', 'auto'];

/** What every account does unless it says otherwise: ask, since a guess can be wrong. */
export const DEFAULT_RESUME_MODE: ResumeMode = 'propose';

/** Longest message a resume can send (characters). */
export const MAX_RESUME_TEXT = 200;

export const isResumeMode = (v: unknown): v is ResumeMode =>
  typeof v === 'string' && (RESUME_MODES as readonly string[]).includes(v);

/** The mode of one account: its own choice, else the one every account follows. */
export function effectiveResumeMode(own: ResumeMode | undefined, global: ResumeMode): ResumeMode {
  return own ?? global;
}

/** A resume of an account: waiting for the limit to be lifted, in this conversation. */
export interface ArmedResume {
  url: string;
}

/**
 * Where a resume stands, for the interface: offered to the user, armed, or turned off by the user
 * (it can be turned on again until the limit is lifted).
 */
export type ResumeStage = 'proposed' | 'armed' | 'paused';

export type InterruptionOutcome =
  | { action: 'arm' }
  | { action: 'propose' }
  | {
      action: 'ignore';
      reason: 'off' | 'no-conversation' | 'already-armed' | 'already-proposed' | 'declined';
    };

/**
 * What to do when a service page shows that the limit was reached while a reply was being written.
 * A message the user scheduled goes first, so with one waiting the user is always asked (never
 * armed behind their back): they may prefer the resume instead.
 */
export function onInterruption(input: {
  mode: ResumeMode;
  /** The page shows a conversation that can be written in again (not the one that starts a new). */
  conversation: boolean;
  /** A message is scheduled for this account. */
  scheduled: boolean;
  armed: boolean;
  proposed: boolean;
  /** The user turned the resume of this interruption off: it is not offered again. */
  paused: boolean;
}): InterruptionOutcome {
  if (input.mode === 'off') return { action: 'ignore', reason: 'off' };
  if (!input.conversation) return { action: 'ignore', reason: 'no-conversation' };
  if (input.armed) return { action: 'ignore', reason: 'already-armed' };
  if (input.paused) return { action: 'ignore', reason: 'declined' };
  if (input.mode === 'auto' && !input.scheduled) return { action: 'arm' };
  if (input.proposed) return { action: 'ignore', reason: 'already-proposed' };
  return { action: 'propose' };
}
