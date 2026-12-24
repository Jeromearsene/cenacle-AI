import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  asAdministrator,
  type Command,
  cancelCommand,
  createWakePlanner,
  installScript,
  isSafeUserName,
  pmsetDate,
  type RunResult,
  scheduleCommand,
  sudoersRules,
  WAKE_AFTER_END_MS,
  wakeTarget,
  wholeSecond,
} from '../src/main/wake';
import { openSession } from '../src/shared/quota';
import { editState, expect, openSettings, readState, showAutomationTab, test } from './fixtures';

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 2, h, m, s).getTime();

test.describe('commands', () => {
  test('pmset takes local time as MM/dd/yy HH:mm:ss', () => {
    expect(pmsetDate(at(14, 5, 9))).toBe('12/02/26 14:05:09');
    expect(pmsetDate(new Date(2027, 0, 3, 0, 0, 0).getTime())).toBe('01/03/27 00:00:00');
  });

  test('a wake is scheduled and cancelled under the name of Cénacle, through sudo without a prompt', () => {
    expect(scheduleCommand(at(14, 5, 9))).toEqual({
      file: '/usr/bin/sudo',
      args: ['-n', '/usr/bin/pmset', 'schedule', 'wake', '12/02/26 14:05:09', 'Cenacle'],
    });
    expect(cancelCommand(at(14, 5, 9)).args).toEqual([
      '-n',
      '/usr/bin/pmset',
      'schedule',
      'cancel',
      'wake',
      '12/02/26 14:05:09',
      'Cenacle',
    ]);
  });

  test('a moment is rounded up to the second', () => {
    expect(wholeSecond(1000)).toBe(1000);
    expect(wholeSecond(1001)).toBe(2000);
  });

  test('only a user name that needs no quoting can be written in the rule', () => {
    expect(isSafeUserName('jerome')).toBe(true);
    expect(isSafeUserName('jean-luc.o_2')).toBe(true);
    for (const name of ['', 'a b', 'a;b', "a'b", 'a"b', '$(id)', 'a\nb', 'x'.repeat(65)]) {
      expect(isSafeUserName(name)).toBe(false);
      expect(() => sudoersRules(name)).toThrow();
      expect(() => installScript(name)).toThrow();
    }
  });

  test('the rule covers a dated wake of Cénacle and its cancel, nothing else', () => {
    const rules = sudoersRules('jerome');
    expect(rules).toHaveLength(2);
    for (const rule of rules) {
      expect(rule.startsWith('jerome ALL=(root) NOPASSWD: /usr/bin/pmset schedule ')).toBe(true);
      expect(rule.endsWith(' Cenacle')).toBe(true);
      expect(rule).not.toContain('*');
    }
  });

  test('the install script checks the rule before putting it in place', () => {
    const script = installScript('jerome');
    const check = script.indexOf('visudo -cf');
    const move = script.indexOf('/bin/mv');
    expect(check).toBeGreaterThan(0);
    expect(move).toBeGreaterThan(check);
    expect(script).toContain('set -e');
    expect(script).toContain('/etc/sudoers.d/cenacle-wake');
  });

  // What AppleScript makes of a string literal, to see that the script reaches the shell as written.
  const unliteral = (literal: string) =>
    literal.slice(1, -1).replace(/\\(.)/g, (_m, c: string) => (c === 'n' ? '\n' : c));

  test('a script run as administrator reaches the shell as it was written', () => {
    const script = installScript('jerome');
    const command = asAdministrator(script);
    expect(command.file).toBe('/usr/bin/osascript');
    const source = command.args[1] as string;
    const match = source.match(/^do shell script (".*") with administrator privileges$/s);
    expect(match).not.toBeNull();
    expect(unliteral(match?.[1] as string)).toBe(script);
    // A quote or a backslash cannot end the literal early.
    const tricky = 'echo "a\\b"\necho \'c\'';
    const trickySource = asAdministrator(tricky).args[1] as string;
    const trickyMatch = trickySource.match(
      /^do shell script (".*") with administrator privileges$/s
    );
    expect(unliteral(trickyMatch?.[1] as string)).toBe(tricky);
  });

  // visudo exists on Linux and macOS: the rule is checked by the real parser where it can be.
  test('the rule is valid sudoers syntax', async () => {
    test.skip(!fs.existsSync('/usr/sbin/visudo'), 'visudo is not available here');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-rules-'));
    const file = path.join(dir, 'rules');
    fs.writeFileSync(file, `${sudoersRules('jerome').join('\n')}\n`);
    try {
      expect(() =>
        execFileSync('/usr/sbin/visudo', ['-cf', file], { stdio: 'pipe' })
      ).not.toThrow();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

test.describe('the wake that is planned', () => {
  function fakeMac(answers: (command: Command) => RunResult = () => ({ ok: true })) {
    const commands: string[] = [];
    let time = at(10, 0);
    const planner = createWakePlanner(
      async (command) => {
        commands.push(command.args.filter((a) => /^\d\d\//.test(a) || a === 'cancel').join(' '));
        return answers(command);
      },
      () => time
    );
    return {
      planner,
      commands,
      setTime: (t: number) => {
        time = t;
      },
    };
  }

  test('a moment to come is scheduled, rounded to the second', async () => {
    const { planner, commands } = fakeMac();
    expect(await planner.plan(at(15, 0) + 400)).toBe(true);
    expect(commands).toEqual(['12/02/26 15:00:01']);
    expect(planner.current()).toBe(at(15, 0, 1));
  });

  test('the same moment again does nothing', async () => {
    const { planner, commands } = fakeMac();
    await planner.plan(at(15, 0));
    await planner.plan(at(15, 0));
    await planner.plan(at(15, 0) - 300);
    expect(commands).toHaveLength(1);
  });

  test('another moment replaces the first: it is cancelled, then the new one is scheduled', async () => {
    const { planner, commands } = fakeMac();
    await planner.plan(at(15, 0));
    await planner.plan(at(14, 0));
    expect(commands).toEqual([
      '12/02/26 15:00:00',
      'cancel 12/02/26 15:00:00',
      '12/02/26 14:00:00',
    ]);
    expect(planner.current()).toBe(at(14, 0));
  });

  test('nothing wanted cancels what was planned', async () => {
    const { planner, commands } = fakeMac();
    await planner.plan(at(15, 0));
    await planner.plan(null);
    expect(commands).toEqual(['12/02/26 15:00:00', 'cancel 12/02/26 15:00:00']);
    expect(planner.current()).toBeNull();
    await planner.plan(null);
    expect(commands).toHaveLength(2);
  });

  test('a moment that is already past is not scheduled', async () => {
    const { planner, commands } = fakeMac();
    expect(await planner.plan(at(9, 0))).toBe(true);
    expect(commands).toEqual([]);
    expect(planner.current()).toBeNull();
  });

  test('a refused wake says so, and nothing is believed to be planned', async () => {
    const { planner } = fakeMac(() => ({ ok: false }));
    expect(await planner.plan(at(15, 0))).toBe(false);
    expect(planner.current()).toBeNull();
  });

  test('a command that fails to run counts as refused', async () => {
    const planner = createWakePlanner(
      async () => {
        throw new Error('no such file');
      },
      () => at(10, 0)
    );
    expect(await planner.plan(at(15, 0))).toBe(false);
  });

  test('a cancel that fails does not stop the new wake from being scheduled', async () => {
    const { planner, commands } = fakeMac((c) => ({ ok: !c.args.includes('cancel') }));
    await planner.plan(at(15, 0));
    expect(await planner.plan(at(14, 0))).toBe(true);
    expect(planner.current()).toBe(at(14, 0));
    expect(commands.at(-1)).toBe('12/02/26 14:00:00');
  });

  test('requests that come together are carried out one after the other, in order', async () => {
    const { planner, commands } = fakeMac();
    await Promise.all([planner.plan(at(15, 0)), planner.plan(at(14, 0)), planner.plan(null)]);
    expect(commands).toEqual([
      '12/02/26 15:00:00',
      'cancel 12/02/26 15:00:00',
      '12/02/26 14:00:00',
      'cancel 12/02/26 14:00:00',
    ]);
    expect(planner.current()).toBeNull();
  });
});

test.describe('when to wake', () => {
  test('just after the earliest end still to come', () => {
    expect(wakeTarget([at(16, 0), at(14, 0), at(15, 0)], at(10, 0))).toBe(
      at(14, 0) + WAKE_AFTER_END_MS
    );
  });

  test('ends that are past do not count', () => {
    expect(wakeTarget([at(9, 0), at(15, 0)], at(10, 0))).toBe(at(15, 0) + WAKE_AFTER_END_MS);
    expect(wakeTarget([at(9, 0)], at(10, 0))).toBeNull();
    expect(wakeTarget([], at(10, 0))).toBeNull();
  });
});

// A Mac that does nothing but write down what it is asked (see wake-run.ts).
test.describe('in the app', () => {
  const readLog = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

  test('the setting is not there on a computer that is not a Mac', async ({ launch }) => {
    test.skip(process.platform === 'darwin', 'a Mac has it');
    const { sidebar } = await launch();
    const panel = await openSettings(sidebar, 'automation');
    await expect(panel.getByRole('tab', { name: 'Wake the Mac' })).toHaveCount(0);
    await showAutomationTab(panel, 'greeting');
    await panel.getByRole('button', { name: 'How it works, and good to know' }).click();
    await expect(panel.getByRole('button', { name: 'See “Wake the Mac”' })).toHaveCount(0);
  });

  test('turning it on asks for the permission once, then plans the wake for the earliest window', async ({
    launch,
    userDataDir,
  }) => {
    const log = path.join(userDataDir, 'wake.log');
    const first = await launch();
    await first.app.close();

    // An account that greets, with a window that opened an hour ago (it ends in four hours).
    const startedAt = Date.now() - 3600e3;
    editState(userDataDir, (saved) => {
      const [account] = saved.accounts;
      account.autoGreeting = true;
      saved.usage = { [account.id]: { windowStartedAt: startedAt } };
    });

    const { app, sidebar } = await launch({ env: { CENACLE_TEST_WAKE_LOG: log } });
    const panel = await openSettings(sidebar, 'automation');
    const wake = panel.getByTestId('wake-mac');
    await showAutomationTab(panel, 'wake');
    await expect(wake).toHaveAttribute('aria-checked', 'false');
    await showAutomationTab(panel, 'greeting');
    await panel.getByRole('button', { name: 'How it works, and good to know' }).click();
    // the note on a sleeping computer leads to this setting
    await panel.getByRole('button', { name: 'See “Wake the Mac”' }).click();
    await expect(wake).toBeFocused();
    await expect(wake).toBeInViewport();
    // Nothing is asked of the Mac before the user turns it on.
    expect(readLog(log)).not.toContain('osascript');
    expect(readLog(log)).not.toContain('sudo -n /usr/bin/pmset schedule wake');

    await wake.click();
    await expect(wake).toHaveAttribute('aria-checked', 'true');
    const expected = pmsetDate(wholeSecond(openSession(startedAt).resetsAt + WAKE_AFTER_END_MS));
    await expect.poll(() => readLog(log)).toContain(`schedule wake ${expected} Cenacle`);

    const lines = readLog(log).trim().split('\n');
    expect(lines.filter((l) => l.startsWith('/usr/bin/osascript'))).toHaveLength(1);
    const install = lines.find((l) => l.startsWith('/usr/bin/osascript')) as string;
    expect(install).toContain('visudo');
    expect(install).toContain('administrator privileges');

    // Turned off: the wake is cancelled, and the permission stays for next time.
    await wake.click();
    await expect(wake).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => readLog(log)).toContain(`schedule cancel wake ${expected} Cenacle`);
    await app.close();
    expect(readState(userDataDir).wakeMac).toBe(false);
  });

  test('no wake is planned for an account with nothing to send', async ({
    launch,
    userDataDir,
  }) => {
    const log = path.join(userDataDir, 'wake.log');
    const first = await launch();
    await first.app.close();
    editState(userDataDir, (saved) => {
      const [account] = saved.accounts;
      saved.usage = { [account.id]: { windowStartedAt: Date.now() - 3600e3 } };
    });

    const { app, sidebar } = await launch({ env: { CENACLE_TEST_WAKE_LOG: log } });
    const panel = await openSettings(sidebar, 'automation');
    await showAutomationTab(panel, 'wake');
    await panel.getByTestId('wake-mac').click();
    await expect(panel.getByTestId('wake-mac')).toHaveAttribute('aria-checked', 'true');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(readLog(log)).not.toContain('sudo -n /usr/bin/pmset schedule wake');
    await app.close();
  });

  test('the wake is cancelled when the app quits', async ({ launch, userDataDir }) => {
    const log = path.join(userDataDir, 'wake.log');
    const first = await launch();
    await first.app.close();
    const startedAt = Date.now() - 3600e3;
    editState(userDataDir, (saved) => {
      const [account] = saved.accounts;
      account.autoGreeting = true;
      saved.usage = { [account.id]: { windowStartedAt: startedAt } };
    });
    const expected = pmsetDate(wholeSecond(openSession(startedAt).resetsAt + WAKE_AFTER_END_MS));

    const { app, sidebar } = await launch({ env: { CENACLE_TEST_WAKE_LOG: log } });
    const panel = await openSettings(sidebar, 'automation');
    await showAutomationTab(panel, 'wake');
    await panel.getByTestId('wake-mac').click();
    await expect
      .poll(() => readLog(log))
      .toContain(`sudo -n /usr/bin/pmset schedule wake ${expected}`);
    expect(readLog(log)).not.toContain('sudo -n /usr/bin/pmset schedule cancel');
    await app.close();
    expect(readLog(log)).toContain(
      `sudo -n /usr/bin/pmset schedule cancel wake ${expected} Cenacle`
    );
  });

  test('the permission can be taken away: the wake is cancelled first, then the rule removed', async ({
    launch,
    userDataDir,
  }) => {
    const log = path.join(userDataDir, 'wake.log');
    const first = await launch();
    await first.app.close();
    const startedAt = Date.now() - 3600e3;
    editState(userDataDir, (saved) => {
      const [account] = saved.accounts;
      account.autoGreeting = true;
      saved.usage = { [account.id]: { windowStartedAt: startedAt } };
    });
    const expected = pmsetDate(wholeSecond(openSession(startedAt).resetsAt + WAKE_AFTER_END_MS));

    const { app, sidebar } = await launch({ env: { CENACLE_TEST_WAKE_LOG: log } });
    const panel = await openSettings(sidebar, 'automation');
    await showAutomationTab(panel, 'wake');
    await panel.getByTestId('wake-mac').click();
    await expect.poll(() => readLog(log)).toContain(`schedule wake ${expected} Cenacle`);

    await panel.getByRole('button', { name: 'Remove the permission' }).click();
    await expect(panel.getByTestId('wake-mac')).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => readLog(log)).toContain(`schedule cancel wake ${expected} Cenacle`);
    expect(readLog(log)).toContain('rm -f /etc/sudoers.d/cenacle-wake');
    await app.close();
  });
});
