import { createBurst } from '../src/main/burst';
import { expect, test } from './fixtures';

// A timer of the test's own: what is due is run by `tick`.
function clock() {
  let now = 0;
  let next = 0;
  const due = new Map<number, { at: number; run: () => void }>();
  return {
    setTimer: (run: () => void, ms: number) => {
      next += 1;
      due.set(next, { at: now + ms, run });
      return next;
    },
    clearTimer: (timer: unknown) => void due.delete(timer as number),
    tick(ms: number) {
      now += ms;
      for (const [key, timer] of [...due]) {
        if (timer.at <= now) {
          due.delete(key);
          timer.run();
        }
      }
    },
  };
}

test.describe('a rush of notifications', () => {
  test('the first ones are shown, the others are counted and told once the rush is over', () => {
    const time = clock();
    const held: number[] = [];
    const burst = createBurst({ max: 3, quietMs: 3000, onHeld: (n) => held.push(n), ...time });
    const shown = Array.from({ length: 7 }, () => burst.allow());
    expect(shown).toEqual([true, true, true, false, false, false, false]);
    time.tick(2000);
    expect(held).toEqual([]);
    time.tick(1500);
    expect(held).toEqual([4]);
  });

  test('a message in the middle of the rush keeps it going', () => {
    const time = clock();
    const held: number[] = [];
    const burst = createBurst({ max: 1, quietMs: 3000, onHeld: (n) => held.push(n), ...time });
    expect(burst.allow()).toBe(true);
    expect(burst.allow()).toBe(false);
    time.tick(2500);
    expect(burst.allow()).toBe(false);
    time.tick(2500);
    expect(held).toEqual([]);
    time.tick(1000);
    expect(held).toEqual([2]);
  });

  test('after the rush, the next notification is shown again and nothing is told for few', () => {
    const time = clock();
    const held: number[] = [];
    const burst = createBurst({ max: 3, quietMs: 3000, onHeld: (n) => held.push(n), ...time });
    expect([burst.allow(), burst.allow()]).toEqual([true, true]);
    time.tick(4000);
    expect(held).toEqual([]);
    expect(Array.from({ length: 3 }, () => burst.allow())).toEqual([true, true, true]);
    expect(burst.allow()).toBe(false);
    time.tick(4000);
    expect(held).toEqual([1]);
  });

  test('stopping drops what was waiting', () => {
    const time = clock();
    const held: number[] = [];
    const burst = createBurst({ max: 0, quietMs: 3000, onHeld: (n) => held.push(n), ...time });
    burst.allow();
    burst.stop();
    time.tick(5000);
    expect(held).toEqual([]);
  });
});
