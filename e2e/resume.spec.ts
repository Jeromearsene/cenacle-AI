import type { Page } from '@playwright/test';
import { parseState } from '../src/main/state';
import { effectiveResumeMode, onInterruption } from '../src/shared/resume';
import { evalIn, expect, openSettings, readState, test, waitForServices } from './fixtures';

test.describe('what is done when the limit interrupts an answer', () => {
  const base = {
    mode: 'propose',
    conversation: true,
    scheduled: false,
    armed: false,
    proposed: false,
    paused: false,
  } as const;

  test('nothing when it is off, or when there is no conversation to go back to', () => {
    expect(onInterruption({ ...base, mode: 'off' })).toEqual({ action: 'ignore', reason: 'off' });
    expect(onInterruption({ ...base, conversation: false })).toEqual({
      action: 'ignore',
      reason: 'no-conversation',
    });
  });

  test('asks by default, arms at once only when set to automatic', () => {
    expect(onInterruption(base)).toEqual({ action: 'propose' });
    expect(onInterruption({ ...base, mode: 'auto' })).toEqual({ action: 'arm' });
  });

  test('never arms behind the back of a scheduled message: the user is asked', () => {
    expect(onInterruption({ ...base, mode: 'auto', scheduled: true })).toEqual({
      action: 'propose',
    });
  });

  test('does not offer again what the user turned off', () => {
    expect(onInterruption({ ...base, paused: true })).toEqual({
      action: 'ignore',
      reason: 'declined',
    });
  });

  test('does not start over for what is already armed or offered', () => {
    expect(onInterruption({ ...base, armed: true })).toEqual({
      action: 'ignore',
      reason: 'already-armed',
    });
    expect(onInterruption({ ...base, proposed: true })).toEqual({
      action: 'ignore',
      reason: 'already-proposed',
    });
  });

  test('an account follows the global choice unless it has its own', () => {
    expect(effectiveResumeMode(undefined, 'auto')).toBe('auto');
    expect(effectiveResumeMode('off', 'auto')).toBe('off');
  });
});

test.describe('the saved state', () => {
  const account = { id: 'a', provider: 'claude', name: 'Claude 1', color: '#000000' };

  test('an older state asks by default and holds no resume', () => {
    const state = parseState({ accounts: [account] });
    expect(state.resumeMode).toBe('propose');
    expect(state.resumeText).toBe('');
    expect(state.resumes).toEqual({});
  });

  test('keeps what is valid, and only for accounts that exist', () => {
    const state = parseState({
      accounts: [
        { ...account, resumeMode: 'auto' },
        { ...account, id: 'b', resumeMode: 'nope' },
      ],
      resumeMode: 'off',
      resumeText: '  Go on  ',
      resumes: {
        a: { url: 'https://claude.ai/chat/abc' },
        b: { url: 42 },
        gone: { url: 'https://claude.ai/chat/x' },
      },
    });
    expect(state.resumeMode).toBe('off');
    expect(state.resumeText).toBe('Go on');
    expect(state.resumes).toEqual({ a: { url: 'https://claude.ai/chat/abc' } });
    expect(state.accounts.map((a) => a.resumeMode)).toEqual(['auto', undefined]);
  });
});

const header = (sidebar: Page) => sidebar.locator('.cell-head').first();

const reached = (hours = 2) => {
  const d = new Date(Date.now() + hours * 3600e3);
  const at = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `(() => { document.querySelector('[data-testid="message-warning"]')?.remove();
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'message-warning');
    el.textContent = 'You are out of free messages until ${at}.';
    document.body.append(el); })()`;
};

// A reply is being written, then the limit is reached: what the page shows when it is cut.
async function interrupt(
  app: Parameters<typeof evalIn>[0],
  page: number,
  { reply = true, hours = 2 } = {}
): Promise<void> {
  if (reply) {
    await evalIn(
      app,
      page,
      `(() => { const el = document.createElement('div');
        el.setAttribute('data-testid', 'assistant-message');
        el.setAttribute('data-is-streaming', 'true');
        el.id = 'cut'; document.body.append(el); })()`
    );
    // The page looks at itself 400 ms after a change (see src/preload/service.ts).
    await new Promise((resolve) => setTimeout(resolve, 900));
    await evalIn(app, page, `document.getElementById('cut')?.remove()`);
  }
  await evalIn(app, page, reached(hours));
}

test.describe('the resume of a conversation', () => {
  test('a cut reply is offered a resume, in a strip under the header, that can be refused', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);

    const strip = sidebar.getByTestId('resume-strip');
    await expect(strip).toContainText('Cut off by the usage limit');
    await expect(header(sidebar).getByTestId('resume-badge')).toHaveCount(0);
    await strip.getByRole('button', { name: 'No thanks' }).click();
    await expect(strip).toHaveCount(0);
    await expect(sidebar.getByTestId('resume-badge')).toHaveCount(0);
    // Refused is not forgotten: the header keeps a button to change one's mind.
    await header(sidebar).getByTestId('resume-toggle').click();
    await expect(header(sidebar).getByTestId('resume-badge')).toBeVisible();
    await expect(sidebar.getByTestId('resume-toggle')).toHaveCount(0);
  });

  test('accepted, it is shown as a mark, can be cancelled, and is kept for the next launch', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);

    await sidebar.getByTestId('resume-strip').getByRole('button', { name: 'Resume' }).click();
    await expect(sidebar.getByTestId('resume-strip')).toHaveCount(0);
    const badge = header(sidebar).getByTestId('resume-badge');
    await expect(badge).toContainText('Resume');
    await app.close();

    const saved = readState(userDataDir);
    const [id] = saved.accounts.map((a) => a.id);
    expect(saved.resumes[id as string]).toEqual({
      url: new URL('/chat/abc', service.url).toString(),
    });
  });

  test('a resume is a toggle: turned off it can be turned on again', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);
    await sidebar.getByTestId('resume-strip').getByRole('button', { name: 'Resume' }).click();
    await header(sidebar).getByTestId('resume-badge').click();
    await expect(sidebar.getByTestId('resume-badge')).toHaveCount(0);
    const toggle = header(sidebar).getByTestId('resume-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(header(sidebar).getByTestId('resume-badge')).toBeVisible();
    await expect(header(sidebar).getByTestId('resume-badge')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('a resume turned off is not offered again by the same limit', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);
    await sidebar.getByTestId('resume-strip').getByRole('button', { name: 'No thanks' }).click();
    // The banner changes (its time moves on): the user already said no for this limit.
    await interrupt(app, page as number, { reply: false, hours: 3 });
    await expect(sidebar.getByTestId('resume-toggle')).toBeVisible();
    await expect(sidebar.getByTestId('resume-strip')).toHaveCount(0);
  });

  test('a limit banner without a reply being written offers nothing', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number, { reply: false });
    await expect(sidebar.locator('.account .quota-pill')).toBeVisible();
    await expect(sidebar.getByTestId('resume-strip')).toHaveCount(0);
  });

  test('nothing is offered on the page that starts a new conversation', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await interrupt(app, page as number);
    await expect(sidebar.locator('.account .quota-pill')).toBeVisible();
    await expect(sidebar.getByTestId('resume-strip')).toHaveCount(0);
  });

  test('set to automatic, it is planned at once, without a strip', async ({ launch, service }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    const panel = await openSettings(sidebar, 'automation');
    await panel
      .getByRole('radiogroup', { name: 'By default' })
      .getByRole('radio', { name: 'Automatic' })
      .click();
    await sidebar.keyboard.press('Escape');

    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);
    await expect(header(sidebar).getByTestId('resume-badge')).toBeVisible();
    await expect(sidebar.getByTestId('resume-strip')).toHaveCount(0);
  });

  test('with a message scheduled, the user is asked and can take the resume instead', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await header(sidebar).getByRole('button', { name: 'Schedule a message' }).click();
    const dialog = sidebar.getByRole('dialog');
    await dialog.getByRole('textbox').fill('My message');
    await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
    await expect(header(sidebar).getByTestId('scheduled-badge')).toBeVisible();
    await interrupt(app, page as number);

    const strip = sidebar.getByTestId('resume-strip');
    await expect(strip).toContainText('scheduled message');
    await strip.getByRole('button', { name: 'Resume instead' }).click();
    await expect(header(sidebar).getByTestId('resume-badge')).toBeVisible();
    await expect(header(sidebar).getByTestId('scheduled-badge')).toHaveCount(0);
  });

  test('the sidebar holds one mark, the next to go out: the offered resume, then the planned one', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);
    const row = sidebar.locator('[data-account-id]').first();

    // Offered: a dashed mark in the header, a dot on the icon in the sidebar.
    await expect(header(sidebar).getByTestId('resume-proposed')).toBeVisible();
    await expect(row.getByTestId('resume-proposed-mark')).toBeVisible();
    await sidebar.getByTestId('resume-strip').getByRole('button', { name: 'Resume' }).click();
    await expect(header(sidebar).getByTestId('resume-proposed')).toHaveCount(0);

    // Planned: the mark of the resume says where it goes, and the greeting mark gives way to it.
    await expect(row.getByTestId('resume-mark')).toHaveAccessibleName(
      /conversation that was cut off/
    );
    await expect(row.getByTestId('resume-proposed-mark')).toHaveCount(0);
    await expect(row.getByTestId('relaunch-mark')).toHaveCount(0);
  });

  test('with a scheduled message the header holds one mark, and the resume is a switch in its menu', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    const [page] = await waitForServices(app, service.url, 1);
    await evalIn(app, page as number, `history.pushState({}, '', '/chat/abc')`);
    await interrupt(app, page as number);
    await sidebar.getByTestId('resume-strip').getByRole('button', { name: 'Resume' }).click();
    await header(sidebar).getByRole('button', { name: 'Schedule a message' }).click();
    const dialog = sidebar.getByRole('dialog');
    await dialog.getByRole('textbox').fill('My message');
    await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();

    await expect(header(sidebar).getByTestId('scheduled-badge')).toBeVisible();
    await expect(header(sidebar).getByTestId('resume-badge')).toHaveCount(0);
    await header(sidebar).getByTestId('scheduled-badge').click();
    const toggle = sidebar.getByTestId('scheduled-menu-resume');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(toggle).toContainText('In the conversation that was cut off');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
  });
});

test.describe('the settings of the resume', () => {
  test('the default and the text are kept for the next launch', async ({ launch, userDataDir }) => {
    const first = await launch();
    const panel = await openSettings(first.sidebar, 'automation');
    await panel
      .getByRole('radiogroup', { name: 'By default' })
      .getByRole('radio', { name: 'Never' })
      .click();
    const text = panel.getByTestId('resume-text');
    await expect(text).toHaveAttribute('placeholder', 'Continue');
    await text.fill('Go on please');
    await text.press('Enter');
    await expect(panel.getByTestId('resume-help')).toContainText('Nothing is offered');
    await first.app.close();

    const saved = readState(userDataDir);
    expect(saved.resumeMode).toBe('off');
    expect(saved.resumeText).toBe('Go on please');
  });

  test('the choices of an account hold on one line, in French too', async ({ launch }) => {
    const { sidebar } = await launch({ lang: 'fr' });
    await sidebar.locator('#settings-button').click();
    await sidebar.locator('#settings-tab-automation').click();
    const choices = sidebar.locator('[data-effective]').first().getByRole('radio');
    await expect(choices).toHaveCount(4);
    const tops = await choices.evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().top)
    );
    expect(new Set(tops).size).toBe(1);
  });
});
