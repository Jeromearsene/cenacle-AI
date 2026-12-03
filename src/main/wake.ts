// Wakes the Mac from sleep when a usage window ends, so that what has to be sent then (a scheduled
// message, a greeting) goes out without the user being there. macOS offers `pmset schedule wake`
// for that, which needs administrator rights.
//
// To not ask for a password at every window, the user allows once, with an administrator prompt,
// a sudo rule that covers nothing but "schedule or cancel a wake event owned by Cénacle" (see
// `sudoersRules`: the date is matched as a date, not as anything). After that the app runs
// `sudo -n pmset ...` itself.
//
// This file builds the commands and keeps the one wake event in step with what is wanted. How a
// command is run is given by the caller, so all of it can be tested without a Mac. No dependency
// on Electron.

/** The name Cénacle puts on its wake events: the rule only covers these, and so does the cancel. */
export const WAKE_OWNER = 'Cenacle';

export const SUDOERS_FILE = '/etc/sudoers.d/cenacle-wake';

/** A moment after the end of the window: the Mac is awake when the timer is checked. */
export const WAKE_AFTER_END_MS = 5_000;

/** `pmset` takes local time as MM/dd/yy HH:mm:ss. */
export function pmsetDate(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getMonth() + 1)}/${two(d.getDate())}/${two(d.getFullYear() % 100)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** A moment, rounded up to the second (what `pmset` can say). */
export const wholeSecond = (ms: number) => Math.ceil(ms / 1000) * 1000;

export interface Command {
  file: string;
  args: string[];
}

const SUDO = '/usr/bin/sudo';
const PMSET = '/usr/bin/pmset';

export const scheduleCommand = (at: number): Command => ({
  file: SUDO,
  args: ['-n', PMSET, 'schedule', 'wake', pmsetDate(at), WAKE_OWNER],
});

export const cancelCommand = (at: number): Command => ({
  file: SUDO,
  args: ['-n', PMSET, 'schedule', 'cancel', 'wake', pmsetDate(at), WAKE_OWNER],
});

/** Asks sudo whether the rule is in place, without running anything (and never a password). */
export const probeCommand = (): Command => ({
  file: SUDO,
  args: ['-n', '-l', PMSET, 'schedule', 'wake', pmsetDate(Date.now() + 86_400_000), WAKE_OWNER],
});

/** A user name that can be written in a sudoers file and a shell script without any quoting. */
export const isSafeUserName = (name: string) => /^[A-Za-z0-9._-]{1,64}$/.test(name);

// A date as sudoers matches it: ':' must be escaped there, and the digits are a pattern.
const DATE_PATTERN = '[0-9][0-9]/[0-9][0-9]/[0-9][0-9] [0-9][0-9]\\:[0-9][0-9]\\:[0-9][0-9]';

/** The sudo rule: this user, these two commands with a date and Cénacle's name, nothing else. */
export function sudoersRules(user: string): string[] {
  if (!isSafeUserName(user)) throw new Error('Unsafe user name');
  return [
    `${user} ALL=(root) NOPASSWD: ${PMSET} schedule wake ${DATE_PATTERN} ${WAKE_OWNER}`,
    `${user} ALL=(root) NOPASSWD: ${PMSET} schedule cancel wake ${DATE_PATTERN} ${WAKE_OWNER}`,
  ];
}

/**
 * The script that puts the rule in place, run as administrator. The file is checked by `visudo`
 * before it replaces anything: a broken sudoers file would lock the user out of sudo.
 */
export function installScript(user: string): string {
  const lines = sudoersRules(user)
    .map((line) => `'${line}'`)
    .join(' ');
  return [
    'set -e',
    'tmp=$(/usr/bin/mktemp)',
    `printf '%s\\n' ${lines} > "$tmp"`,
    '/usr/sbin/visudo -cf "$tmp" > /dev/null',
    '/usr/sbin/chown root:wheel "$tmp"',
    '/bin/chmod 440 "$tmp"',
    `/bin/mv "$tmp" ${SUDOERS_FILE}`,
  ].join('\n');
}

export const uninstallScript = () => `/bin/rm -f ${SUDOERS_FILE}`;

/** Runs a script as administrator: macOS shows its own password (or Touch ID) prompt. */
export function asAdministrator(script: string): Command {
  const literal = `"${script.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
  return {
    file: '/usr/bin/osascript',
    args: ['-e', `do shell script ${literal} with administrator privileges`],
  };
}

/** What running a command gave. */
export interface RunResult {
  ok: boolean;
  /** The user closed the administrator prompt. */
  cancelled?: boolean;
}

export type Run = (command: Command) => Promise<RunResult>;

export interface WakePlanner {
  /**
   * Makes `at` the one moment the Mac wakes for (null: none). Another moment already planned is
   * cancelled first. False when macOS (or the missing permission) refused it.
   */
  plan(at: number | null): Promise<boolean>;
  /** The moment the Mac is set to wake for, if any. */
  current(): number | null;
}

export function createWakePlanner(run: Run, now: () => number = Date.now): WakePlanner {
  let planned: number | null = null;
  // One command at a time, in the order they were asked for.
  let queue: Promise<unknown> = Promise.resolve();

  const apply = async (wanted: number | null): Promise<boolean> => {
    const at = wanted === null ? null : wholeSecond(wanted);
    if (at !== null && at <= now()) {
      // Nothing to wake up for: the moment is past.
      return apply(null);
    }
    if (at === planned) return true;
    if (planned !== null) {
      // A wake event that cannot be cancelled is not worse than the one we are about to add.
      await run(cancelCommand(planned)).catch(() => undefined);
      planned = null;
    }
    if (at === null) return true;
    const result = await run(scheduleCommand(at)).catch((): RunResult => ({ ok: false }));
    if (!result.ok) return false;
    planned = at;
    return true;
  };

  return {
    plan(at) {
      const next = queue.then(() => apply(at));
      queue = next.catch(() => undefined);
      return next;
    },
    current: () => planned,
  };
}

/**
 * When to wake for: just after the earliest end among the windows that have something to send
 * (`ends`), or null when there is none still to come.
 */
export function wakeTarget(ends: Iterable<number>, at: number): number | null {
  let earliest: number | null = null;
  for (const end of ends) {
    if (end > at && (earliest === null || end < earliest)) earliest = end;
  }
  return earliest === null ? null : earliest + WAKE_AFTER_END_MS;
}
