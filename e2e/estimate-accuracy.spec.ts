import { formatMoment } from '../src/main/diagnostics-log';
import { checkEstimate, createWindowGaps } from '../src/main/estimate-accuracy';
import { WINDOW_MS } from '../src/shared/quota';
import { expect, test } from './fixtures';

const MIN = 60_000;
// A window opened at 14:00 on a December afternoon, so it is estimated to end at 19:00.
const openedAt = new Date(2026, 11, 13, 14, 0, 0).getTime();
const estimated = { startedAt: openedAt, resetsAt: openedAt + WINDOW_MS };

test.describe('estimate checked against the banner', () => {
  test('a window that really ends earlier gives a negative error, with the moments written out', () => {
    const read = { level: 'reached' as const, resetsAt: estimated.resetsAt - 20 * MIN };
    expect(checkEstimate(estimated, read)).toEqual({
      openedAt: formatMoment(openedAt),
      estimatedEndsAt: formatMoment(estimated.resetsAt),
      readEndsAt: formatMoment(read.resetsAt),
      errorMin: -20,
      errorFlooredMin: -20,
      level: 'reached',
    });
  });

  test('a window that really ends later gives a positive error', () => {
    const read = { level: 'warning' as const, resetsAt: estimated.resetsAt + 45 * MIN };
    expect(checkEstimate(estimated, read)).toMatchObject({ errorMin: 45, level: 'warning' });
  });

  test('the error is in whole minutes: the banner only gives a time of day', () => {
    const exact = { level: 'reached' as const, resetsAt: estimated.resetsAt };
    expect(checkEstimate(estimated, exact).errorMin).toBe(0);
    // The banner rounds to the minute: 29 s early is no error, 31 s early is one minute.
    expect(checkEstimate(estimated, { ...exact, resetsAt: exact.resetsAt - 29_000 }).errorMin).toBe(
      0
    );
    expect(checkEstimate(estimated, { ...exact, resetsAt: exact.resetsAt - 31_000 }).errorMin).toBe(
      -1
    );
  });

  test('also tells the error if the estimate were rounded down to 10 minutes', () => {
    // Opened at 16:21:21, estimated to end at 21:21:21; the page then showed 21:20.
    const opened = new Date(2026, 11, 14, 16, 21, 21).getTime();
    const estimate = { startedAt: opened, resetsAt: opened + WINDOW_MS };
    const read = {
      level: 'reached' as const,
      resetsAt: new Date(2026, 11, 14, 21, 20, 0).getTime(),
    };
    expect(checkEstimate(estimate, read)).toMatchObject({ errorMin: -1, errorFlooredMin: 0 });
    // A window that ends at 21:25 is not a multiple of 10 minutes: the rounded estimate is 5 off.
    const other = { ...read, resetsAt: new Date(2026, 11, 14, 21, 25, 0).getTime() };
    expect(checkEstimate(estimate, other)).toMatchObject({ errorMin: 4, errorFlooredMin: 5 });
  });

  test('only plain values, nothing from a conversation', () => {
    const details = checkEstimate(estimated, { level: 'reached', resetsAt: estimated.resetsAt });
    for (const value of Object.values(details)) {
      expect(['string', 'number']).toContain(typeof value);
    }
  });
});

test.describe('idle time after a window ended', () => {
  test('is the minutes between the end and the first message', () => {
    const gaps = createWindowGaps();
    gaps.ended('a', openedAt);
    expect(gaps.opened('a', openedAt + 90 * MIN)).toBe(90);
  });

  test('is told once per end: later messages say nothing', () => {
    const gaps = createWindowGaps();
    gaps.ended('a', openedAt);
    expect(gaps.opened('a', openedAt + 5 * MIN)).toBe(5);
    expect(gaps.opened('a', openedAt + 10 * MIN)).toBeNull();
  });

  test('is unknown when the end was never told, and each account has its own', () => {
    const gaps = createWindowGaps();
    expect(gaps.opened('a', openedAt)).toBeNull();
    gaps.ended('a', openedAt);
    expect(gaps.opened('b', openedAt + MIN)).toBeNull();
    expect(gaps.opened('a', openedAt + MIN)).toBe(1);
  });

  test('a clock that stepped back says nothing, and a forgotten account is unknown', () => {
    const gaps = createWindowGaps();
    gaps.ended('a', openedAt);
    expect(gaps.opened('a', openedAt - MIN)).toBeNull();
    gaps.ended('a', openedAt);
    gaps.forget('a');
    expect(gaps.opened('a', openedAt + MIN)).toBeNull();
  });

  test('a newer end replaces the previous one', () => {
    const gaps = createWindowGaps();
    gaps.ended('a', openedAt);
    gaps.ended('a', openedAt + 60 * MIN);
    expect(gaps.opened('a', openedAt + 75 * MIN)).toBe(15);
  });
});
