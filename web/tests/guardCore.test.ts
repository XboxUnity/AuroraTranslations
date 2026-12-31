import { afterEach, expect, test, vi } from 'vitest';
import type { Source } from '../src/core/source';
import { guardCore } from '../src/core/guardCore';
import { PAGE_ERROR } from '../src/pageError';
import { fakeCore } from './fakeCore';

const noRestart = () => {};
const tooDeepInFirefox = Object.assign(new Error('too much recursion'), { name: 'InternalError' });

afterEach(() => {
  vi.restoreAllMocks();
});

test("the core's own errors are passed on as they are", () => {
  const core = guardCore(fakeCore, noRestart);
  expect(() => core.packDetails('broken.xzp', new Uint8Array())).toThrow('broken.xzp: this is not a language pack');
});

test.each([new WebAssembly.RuntimeError('unreachable'), new RangeError('Maximum call stack size exceeded'), tooDeepInFirefox])(
  'a crash in the WebAssembly (%s) is worded for the translator and logged',
  (crash) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = {
      ...fakeCore,
      writeStrings: () => {
        throw crash;
      },
    };
    const core = guardCore(failing, noRestart);
    expect(() => core.writeStrings([])).toThrow(PAGE_ERROR);
    expect(logged).toHaveBeenCalledWith(expect.any(String), crash);
  },
);

test('says so when no fresh instance can be loaded after a crash', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('out of memory');
  const failing = {
    ...fakeCore,
    check: () => {
      throw new WebAssembly.RuntimeError('unreachable');
    },
  };
  const core = guardCore(failing, () => {
    throw failure;
  });
  expect(() => core.check({} as Source, [], 'a')).toThrow(PAGE_ERROR);
  expect(() => core.writeStrings([])).toThrow('could not be restarted');
  expect(logged).toHaveBeenCalledWith(expect.any(String), failure);
});
