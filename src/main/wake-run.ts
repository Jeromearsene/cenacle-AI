// Runs the commands of wake.ts: for real, or (tests) against a fake Mac that only writes down
// what it was asked and whether the sudo rule is in place.
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { type Command, type Run, type RunResult, SUDOERS_FILE } from './wake';

// The administrator prompt waits for the user; the other commands do not wait for anything.
const PROMPT_TIMEOUT_MS = 5 * 60_000;
const COMMAND_TIMEOUT_MS = 10_000;

const isPrompt = (command: Command) => command.file.endsWith('osascript');

export function createRun(): Run {
  return (command) =>
    new Promise<RunResult>((resolve) => {
      execFile(
        command.file,
        command.args,
        { timeout: isPrompt(command) ? PROMPT_TIMEOUT_MS : COMMAND_TIMEOUT_MS },
        (error, _stdout, stderr) => {
          resolve({
            ok: !error,
            // osascript says "(-128)" when the user closes the password prompt.
            cancelled: Boolean(error) && /\(-128\)|User canceled/i.test(String(stderr)),
          });
        }
      );
    });
}

/** A command that has to be over before the app quits. */
export function runNow(command: Command): void {
  spawnSync(command.file, command.args, { timeout: 3000 });
}

/**
 * A Mac that does nothing: every command is appended to `logFile`, the sudo rule is "in place" once
 * the install script ran, and commands that need it fail without it.
 */
export function createFakeRun(logFile: string): { run: Run; runNow: (command: Command) => void } {
  let allowed = false;
  const write = (command: Command) =>
    fs.appendFileSync(logFile, `${[command.file, ...command.args].join(' ')}\n`);
  const run: Run = async (command) => {
    write(command);
    if (isPrompt(command)) {
      const script = command.args.join(' ');
      if (script.includes(`rm -f ${SUDOERS_FILE}`)) allowed = false;
      else if (script.includes(SUDOERS_FILE)) allowed = true;
      return { ok: true };
    }
    return { ok: allowed };
  };
  return { run, runNow: write };
}
