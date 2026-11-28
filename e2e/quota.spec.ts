import { formatRemaining, parseBanner, quotaTone, remainingRatio } from '../src/shared/quota';
import { evalIn, expect, test, waitForServices } from './fixtures';

// Reading the banner: a pure function, no app needed.
test.describe('usage banner parsing', () => {
  const now = new Date(2026, 10, 26, 2, 18).getTime();
  const hoursOf = (ms: number) => new Date(ms).getHours();

  test('limit reached, in French and in English', () => {
    const fr = parseBanner('Vous n’avez plus de messages gratuits jusqu’à 06:00.', now);
    expect(fr?.level).toBe('reached');
    expect(hoursOf(fr?.resetsAt ?? 0)).toBe(6);
    const en = parseBanner('You are out of free messages until 6:00 PM', now);
    expect(en?.level).toBe('reached');
    expect(hoursOf(en?.resetsAt ?? 0)).toBe(18);
  });

  test('more than 90 % used is a warning', () => {
    const info = parseBanner(
      'Vous avez utilisé plus de 90 % de votre limite de 5 heures · Réinitialisation à 06:00',
      now
    );
    expect(info?.level).toBe('warning');
  });

  test('a reset time already past today means tomorrow', () => {
    const info = parseBanner('reset at 02:00', now);
    expect(info && info.resetsAt - now).toBe(23 * 3600e3 + 42 * 60e3);
  });

  test('a banner without a time is ignored', () => {
    expect(parseBanner('Claude can make mistakes', now)).toBeNull();
  });

  test('hourglass ratio, tone and remaining time', () => {
    const info = parseBanner('until 06:00', now);
    if (!info) throw new Error('banner not parsed');
    expect(remainingRatio(info, now)).toBeCloseTo((3 * 60 + 42) / 300, 3);
    expect(remainingRatio(info, info.resetsAt)).toBe(0);
    expect(quotaTone(info, now)).toBe('full');
    expect(quotaTone(info, info.resetsAt - 5 * 60e3)).toBe('ok');
    expect(formatRemaining(3 * 3600e3 + 40 * 60e3)).toBe('3 h 40');
    expect(formatRemaining(45 * 60e3)).toBe('45 min');
  });
});

// A banner shown by the (fake) service page appears in the interface.
const clockIn = (hours: number): string => {
  const d = new Date(Date.now() + hours * 3600e3);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const showBanner = (text: string) =>
  `(() => { document.querySelector('[data-testid="message-warning"]')?.remove();
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'message-warning');
    el.textContent = ${JSON.stringify(text)};
    document.body.append(el); })()`;

test('limit reached: pill, countdown and hourglass bar in the sidebar', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await expect(sidebar.locator('.quota-pill')).toHaveCount(0);

  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Full');
  await expect(sidebar.locator('.account .quota-bar')).toBeVisible();
  // the time of the reset, and the time left in a pill of its own
  await expect(sidebar.locator('.account .quota-at')).toContainText('back at');
  await expect(sidebar.locator('.account .quota-left')).toHaveText(/^in \d/);
  const now = Number(await sidebar.locator('.account .quota-bar').getAttribute('aria-valuenow'));
  expect(now).toBeGreaterThan(30);
  expect(now).toBeLessThan(50);
});

test('limit reached: the reset line and the bar start under the logo', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-bar')).toBeVisible();
  const logo = (await sidebar.locator('.account .provider-logo').boundingBox()) as { x: number };
  const at = (await sidebar.locator('.account .quota-at').boundingBox()) as { x: number };
  const bar = (await sidebar.locator('.account .quota-bar').boundingBox()) as { x: number };
  expect(at.x).toBeCloseTo(logo.x, 0);
  expect(bar.x).toBeCloseTo(logo.x, 0);
});

test('more than 90 % used: warning pill', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showBanner(`You have used over 90% of your 5-hour limit · Resets at ${clockIn(3)}`)
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('90%+');
});

test('the limit stays when the banner disappears, and the column header shows it', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(app, id as number, showBanner(`You are out of free messages until ${clockIn(2)}.`));
  await expect(sidebar.locator('.account .quota-pill')).toBeVisible();
  await evalIn(
    app,
    id as number,
    `document.querySelector('[data-testid="message-warning"]')?.remove()`
  );
  await sidebar.waitForTimeout(1000);
  await expect(sidebar.locator('.account .quota-pill')).toBeVisible();

  await sidebar.getByRole('radio', { name: 'Grid' }).click();
  await expect(sidebar.locator('.cell-head .quota-pill')).toContainText('back');
});

test('the French interface says "Plein"', async ({ launch, service }) => {
  const { app, sidebar } = await launch({ lang: 'fr' });
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showBanner(`Vous n’avez plus de messages jusqu’à ${clockIn(1)}.`)
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Plein');
});

// The real banner has no marker we can count on: it is recognized by what it says.
const showMarkup = (html: string) =>
  `(() => { const el = document.createElement('div'); el.innerHTML = ${JSON.stringify(html)};
    document.body.append(el); })()`;

test('a banner without any marker is recognized, even with a link inside the sentence', async ({
  launch,
  service,
}) => {
  const { app, sidebar } = await launch({ lang: 'fr' });
  const [id] = await waitForServices(app, service.url, 1);
  await evalIn(
    app,
    id as number,
    showMarkup(
      `<div><p>Vous n’avez plus de <u>messages</u> gratuits jusqu’à ${clockIn(1)}.</p><button>Mettre à niveau</button></div>`
    )
  );
  await expect(sidebar.locator('.account .quota-pill')).toHaveText('Plein');
});

test('a time in a conversation is not mistaken for a banner', async ({ launch, service }) => {
  const { app, sidebar } = await launch();
  const [id] = await waitForServices(app, service.url, 1);
  const long = `The rate limit of this API is described in the documentation. ${'Lorem ipsum dolor sit amet. '.repeat(10)} The window resets at ${clockIn(2)}.`;
  await evalIn(
    app,
    id as number,
    showMarkup(`<p>See you tomorrow, I am free until ${clockIn(2)}.</p><p>${long}</p>`)
  );
  await sidebar.waitForTimeout(1200);
  await expect(sidebar.locator('.quota-pill')).toHaveCount(0);
});
