import type { Page } from '@playwright/test';
import type { Detail } from '../src/main/diagnostics-log';
import { createLandmarkCheck, landmarkScript } from '../src/main/landmark-check';
import { PROVIDERS } from '../src/main/providers';
import { evalIn, expect, test, waitForServices } from './fixtures';

const ORIGIN = 'https://claude.ai';
const shape = PROVIDERS.claude?.autoSend as NonNullable<(typeof PROVIDERS)[string]['autoSend']>;
const FAST = { appear: 40, read: 20, poll: 5 };

/** A page that is wherever the test puts it, and answers what the test says. */
function fakePage() {
  const page = {
    address: `${ORIGIN}/new`,
    answer: 'missing' as unknown,
    looks: 0,
    url: () => page.address,
    run: async (_script: string) => {
      page.looks++;
      return page.answer;
    },
  };
  return page;
}

function setup() {
  const recorded: { event: string; detail: Detail }[] = [];
  const check = createLandmarkCheck({
    record: (event, _id, detail) => recorded.push({ event, detail }),
    timeouts: FAST,
  });
  const page = fakePage();
  /** Goes to a path and waits for the look to conclude. */
  const open = async (path: string, loaded = true) => {
    page.address = `${ORIGIN}${path}`;
    check.navigated('a', page, ORIGIN, shape, loaded);
    await new Promise((resolve) => setTimeout(resolve, FAST.appear * 3));
  };
  return { check, page, recorded, open };
}

const told = (recorded: { event: string; detail: Detail }[]) =>
  recorded.map(({ event, detail }) => [event, detail.miss ?? null, detail.lost ?? null]);

test.describe('landmark check (logic)', () => {
  test('two pages without the box: told as missing, then lost, then no more', async () => {
    const { recorded, open } = setup();
    await open('/new');
    await open('/chat/one');
    await open('/chat/two');
    expect(told(recorded)).toEqual([
      ['landmark-missing', 1, false],
      ['landmark-missing', 2, true],
    ]);
  });

  test('one odd conversation, shown again, is not taken as a lost box', async () => {
    const { recorded, open } = setup();
    await open('/chat/deleted');
    await open('/chat/deleted');
    expect(told(recorded)).toEqual([['landmark-missing', 1, false]]);
  });

  test('the box found again is told, and the count starts over', async () => {
    const { page, recorded, open } = setup();
    await open('/chat/one');
    page.answer = 'found';
    await open('/chat/two');
    await open('/chat/three');
    page.answer = 'missing';
    await open('/chat/four');
    expect(told(recorded)).toEqual([
      ['landmark-missing', 1, false],
      ['landmark-found', null, null],
      ['landmark-missing', 1, false],
    ]);
  });

  test('pages where no box is expected are not looked at', async () => {
    const { page, recorded, open } = setup();
    await open('/login');
    await open('/settings/profile');
    await open('/chat/one/extra');
    expect(page.looks).toBe(0);
    expect(recorded).toEqual([]);
  });

  test('a page that cannot tell says nothing', async () => {
    const { page, recorded, open } = setup();
    page.answer = 'unknown';
    await open('/new');
    page.run = () => new Promise(() => {});
    await open('/chat/one');
    expect(recorded).toEqual([]);
  });

  test('leaving the page, or closing it, drops the look in progress', async () => {
    const { check, page, recorded, open } = setup();
    check.navigated('a', page, ORIGIN, shape, true);
    await open('/settings', false);
    page.address = `${ORIGIN}/new`;
    check.navigated('a', page, ORIGIN, shape, true);
    check.forget('a');
    await new Promise((resolve) => setTimeout(resolve, FAST.appear * 3));
    expect(recorded).toEqual([]);
  });

  test('the script reads only whether the box is there', () => {
    const script = landmarkScript(shape.composer, ORIGIN);
    expect(script).not.toMatch(/textContent|innerText|\.value|focus\(/);
  });
});

const landmarkLines = (sidebar: Page) =>
  sidebar.evaluate(async () => {
    const { multi } = window as unknown as {
      multi: { getDiagnostics(): Promise<{ event: string; detail: string }[]> };
    };
    return (await multi.getDiagnostics())
      .filter((line) => line.event.startsWith('landmark-'))
      .map((line) => `${line.event} ${line.detail}`);
  });

test.describe('landmark check (app)', () => {
  test('a page without the message box shows up in the journal', async ({ launch, service }) => {
    service.mode = 'no-composer';
    const { app, sidebar } = await launch({ env: { CENACLE_TEST_LANDMARK_MS: '300' } });
    const [id] = await waitForServices(app, service.url, 1);
    await evalIn(app, id as number, "location.href = '/new'");
    await expect.poll(() => landmarkLines(sidebar)).toHaveLength(1);
    // The page changes its address by itself, as the real one does.
    await evalIn(app, id as number, "history.pushState({}, '', '/chat/abc')");
    await expect.poll(() => landmarkLines(sidebar)).toHaveLength(2);
    expect((await landmarkLines(sidebar))[1]).toContain('lost');
  });

  test('a page with its message box leaves no line', async ({ launch, service }) => {
    const { app, sidebar } = await launch({ env: { CENACLE_TEST_LANDMARK_MS: '300' } });
    const [id] = await waitForServices(app, service.url, 1);
    await evalIn(app, id as number, "location.href = '/new'");
    await expect.poll(() => evalIn(app, id as number, 'location.pathname')).toBe('/new');
    await sidebar.waitForTimeout(1000);
    expect(await landmarkLines(sidebar)).toEqual([]);
  });
});
