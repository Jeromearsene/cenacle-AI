import fs from 'node:fs';
import path from 'node:path';
import { createUnread } from '../src/main/unread';
import { addAccount, evalIn, expect, test, waitForServices } from './fixtures';

test.describe('unread accounts (no app launched)', () => {
  function setup() {
    const changes: string[][] = [];
    return { unread: createUnread((ids) => changes.push(ids)), changes };
  }

  test('a notification nobody is looking at marks the account and calls the user back', () => {
    const { unread, changes } = setup();
    expect(unread.notify('a', false)).toBe(true);
    expect(unread.ids()).toEqual(['a']);
    expect(changes).toEqual([['a']]);
  });

  test('a notification on the page being looked at changes nothing', () => {
    const { unread, changes } = setup();
    expect(unread.notify('a', true)).toBe(false);
    expect(unread.ids()).toEqual([]);
    expect(changes).toEqual([]);
  });

  test('a second notification calls the user back again but does not repeat the change', () => {
    const { unread, changes } = setup();
    unread.notify('a', false);
    expect(unread.notify('a', false)).toBe(true);
    expect(changes).toEqual([['a']]);
  });

  test('keeps the order of arrival and clears one account at a time', () => {
    const { unread, changes } = setup();
    unread.notify('b', false);
    unread.notify('a', false);
    unread.clear('b');
    expect(unread.ids()).toEqual(['a']);
    expect(changes).toEqual([['b'], ['b', 'a'], ['a']]);
  });

  test('clearing or forgetting an account that is not marked changes nothing', () => {
    const { unread, changes } = setup();
    unread.clear('a');
    unread.forget('a');
    expect(changes).toEqual([]);
  });

  test('forgetting a deleted account removes it', () => {
    const { unread, changes } = setup();
    unread.notify('a', false);
    unread.forget('a');
    expect(unread.ids()).toEqual([]);
    expect(changes).toEqual([['a'], []]);
  });
});

test.describe('unread dot in the interface', () => {
  test('a notification from a hidden account shows a dot until it is opened', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT'); // now active: the Claude account is hidden
    const [claudeView] = await waitForServices(app, new URL(service.url).origin, 2);
    const rows = sidebar.locator('#accounts .account');
    const claudeRow = rows.first();
    // The test page raises a notification as soon as it loads. Whether that already marked the
    // account depends on the window having focus yet (it may not on a CI machine), so open the
    // account, which clears it, and go back to the other one: Claude is hidden again, unmarked.
    await claudeRow.click();
    await rows.nth(1).click();
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(0);

    await evalIn(app, claudeView as number, "new Notification('Reply ready')");
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(1);
    await expect(sidebar.locator('#accounts .account .unread-dot')).toHaveCount(1);

    await claudeRow.click();
    await expect(sidebar.locator('.account.active .name')).toHaveText('Claude 1');
    await expect(sidebar.locator('.unread-dot')).toHaveCount(0);
  });

  test('a notification created from a service worker registration also counts', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    const [claudeView] = await waitForServices(app, new URL(service.url).origin, 2);

    // The page itself reports it, as the wrapped `showNotification` does.
    await evalIn(
      app,
      claudeView as number,
      "window.dispatchEvent(new CustomEvent('cenacle:notification-shown'))"
    );
    const claudeRow = sidebar.locator('#accounts .account').first();
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(1);
  });

  test('a reply that ends in a hidden account marks it, and is journaled', async ({
    launch,
    service,
    userDataDir,
  }) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT'); // now active: the Claude account is hidden
    const [claudeView] = await waitForServices(app, new URL(service.url).origin, 2);
    const rows = sidebar.locator('#accounts .account');
    const claudeRow = rows.first();
    await claudeRow.click();
    await rows.nth(1).click();
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(0);

    // A reply is written, then it is over (the page is marked as Claude's is).
    await evalIn(
      app,
      claudeView as number,
      `(() => {
        const reply = document.createElement('div');
        reply.setAttribute('data-testid', 'assistant-message');
        reply.setAttribute('data-turn-key', 'turn-reply-end');
        reply.setAttribute('data-is-streaming', 'true');
        document.body.appendChild(reply);
        setTimeout(() => reply.setAttribute('data-is-streaming', 'false'), 600);
        return true;
      })()`
    );
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(1);

    await expect
      .poll(() => {
        try {
          const file = JSON.parse(
            fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8')
          );
          return (file.entries ?? file).filter(
            (e: { event: string }) => e.event === 'reply-finished'
          ).length;
        } catch {
          return 0;
        }
      })
      .toBeGreaterThan(0);
  });

  test('a reply that is left (its element goes away) tells nothing', async ({
    launch,
    service,
  }) => {
    const { app, sidebar } = await launch();
    await addAccount(sidebar, 'ChatGPT');
    const [claudeView] = await waitForServices(app, new URL(service.url).origin, 2);
    const rows = sidebar.locator('#accounts .account');
    const claudeRow = rows.first();
    await claudeRow.click();
    await rows.nth(1).click();
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(0);

    await evalIn(
      app,
      claudeView as number,
      `(() => {
        const reply = document.createElement('div');
        reply.setAttribute('data-testid', 'assistant-message');
        reply.setAttribute('data-turn-key', 'turn-left');
        reply.setAttribute('data-is-streaming', 'true');
        document.body.appendChild(reply);
        setTimeout(() => reply.remove(), 600);
        return true;
      })()`
    );
    // Longer than the time a reply must stay over to be told.
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await expect(claudeRow.locator('.unread-dot')).toHaveCount(0);
  });
});
