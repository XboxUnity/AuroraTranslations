import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckPacer } from '../src/checkPacer';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A check that takes as many milliseconds as `cost` says when it runs. */
function setUp(cost: number) {
  let now = 0;
  let runs = 0;
  const pacer = new CheckPacer(
    () => {
      runs += 1;
      now += cost;
    },
    () => now,
  );
  return { pacer, runs: () => runs };
}

const mayWait = true;

describe('CheckPacer', () => {
  it('runs a quick check at every change', () => {
    const { pacer, runs } = setUp(5);
    pacer.request(mayWait);
    pacer.request(mayWait);
    expect(runs()).toBe(2);
  });

  it('waits for a pause in the changes when the check is slow', () => {
    const { pacer, runs } = setUp(30);
    pacer.request(mayWait);
    pacer.request(mayWait);
    vi.advanceTimersByTime(200);
    pacer.request(mayWait);
    vi.advanceTimersByTime(200);
    expect(runs()).toBe(1);
    vi.advanceTimersByTime(200);
    expect(runs()).toBe(2);
  });

  it('runs what waits when asked to, once', () => {
    const { pacer, runs } = setUp(30);
    pacer.request(mayWait);
    pacer.request(mayWait);
    pacer.flush();
    pacer.flush();
    vi.runAllTimers();
    expect(runs()).toBe(2);
  });

  it('runs at once when told not to wait', () => {
    const { pacer, runs } = setUp(30);
    const now = false;
    pacer.request(mayWait);
    pacer.request(mayWait);
    pacer.request(now);
    vi.runAllTimers();
    expect(runs()).toBe(2);
  });
});
