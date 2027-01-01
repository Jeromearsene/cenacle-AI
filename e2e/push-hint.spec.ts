import {
  addAccount,
  evalIn,
  expect,
  openSettings,
  publicState,
  savedState,
  test,
  waitForServices,
} from './fixtures';

// What a conversation page does when a reply starts: a streaming reply shows up.
const REPLY_STARTS = `(() => {
  const reply = document.createElement('div');
  reply.setAttribute('data-testid', 'assistant-message');
  reply.setAttribute('data-is-streaming', 'true');
  document.body.appendChild(reply);
})()`;

test.describe('the strip that offers to set up the own notifications of an account', () => {
  test('comes up when a message is sent, leads to the settings, and is sent away for good', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app, sidebar } = await launch();
    const [id] = await waitForServices(app, service.url, 1);
    const strip = sidebar.getByTestId('push-hint-strip');

    // Nothing is offered before the account is used.
    await expect(strip).toHaveCount(0);
    await evalIn(app, id as number, REPLY_STARTS);
    await expect(strip).toBeVisible();
    await expect(strip).toContainText('not set up for this account');

    // "How to set up": the settings, on the Notifications page, for this account.
    await sidebar.getByTestId('push-hint-setup').click();
    const status = sidebar.getByTestId('push-status');
    await expect(status).toHaveAttribute('data-state', 'off');
    await expect(status).toContainText('Not set up');
    await sidebar.keyboard.press('Escape');
    await expect(strip).toBeVisible();

    // "Do not ask again": gone, and kept.
    await sidebar.getByTestId('push-hint-dismiss').click();
    await expect(strip).toHaveCount(0);
    await expect.poll(() => savedState(userDataDir).accounts[0]?.pushHintDismissed).toBe(true);

    // A message sent after that does not bring it back.
    await evalIn(
      app,
      id as number,
      `document.querySelectorAll('[data-testid="assistant-message"]').forEach((e) => e.remove()); ${REPLY_STARTS}`
    );
    await sidebar.waitForTimeout(800);
    await expect(strip).toHaveCount(0);
  });

  test('"Open the account" shows an account that is not in the grid', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    await waitForServices(app, service.url, 1);
    await addAccount(sidebar, 'Claude');
    await waitForServices(app, service.url, 2);
    const [first, second] = (await publicState(sidebar)).accounts.map((a) => a.id) as [
      string,
      string,
    ];
    await sidebar.evaluate(async (id) => {
      const { multi } = window as unknown as {
        multi: {
          setLayout(mode: string): Promise<void>;
          removeFromGrid(id: string): Promise<void>;
        };
      };
      await multi.setLayout('grid');
      await multi.removeFromGrid(id);
    }, second);
    await expect.poll(async () => (await publicState(sidebar)).activeId).toBe(first);

    const panel = await openSettings(sidebar, 'notifications');
    await panel.getByRole('radio', { name: 'Claude 2' }).click();
    await panel.getByTestId('push-open').click();

    await expect(panel).toHaveCount(0);
    await expect.poll(async () => (await publicState(sidebar)).activeId).toBe(second);
    expect((await publicState(sidebar)).layout).toBe('single');
  });

  test('is not offered again to an account that asked not to be', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const first = await launch();
    const [id] = await waitForServices(first.app, service.url, 1);
    await evalIn(first.app, id as number, REPLY_STARTS);
    await first.sidebar.getByTestId('push-hint-dismiss').click();
    await expect.poll(() => savedState(userDataDir).accounts[0]?.pushHintDismissed).toBe(true);
    await first.app.close();

    const again = await launch();
    const [next] = await waitForServices(again.app, service.url, 1);
    await evalIn(again.app, next as number, REPLY_STARTS);
    await again.sidebar.waitForTimeout(800);
    await expect(again.sidebar.getByTestId('push-hint-strip')).toHaveCount(0);
  });
});
