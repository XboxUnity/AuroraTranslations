import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PAGE_ERROR } from '../src/pageError';
import { startPage } from '../src/startPage';
import { fakeCore } from './fakeCore';

const loaded = () => Promise.resolve(fakeCore);
let root: HTMLElement;

beforeEach(() => {
  root = { textContent: '' } as HTMLElement;
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('says that it loads, then builds the page', async () => {
  const build = vi.fn();
  const started = startPage(root, loaded, build);
  expect(root.textContent).toBe('Loading Aurora Translations...');
  await started;
  expect(build).toHaveBeenCalledWith(root, fakeCore);
});

test('says to check the connection when the core cannot be loaded', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('offline');
  await startPage(root, () => Promise.reject(failure), vi.fn());
  expect(root.textContent).toContain('Check the connection');
  expect(logged).toHaveBeenCalledWith(failure);
});

test('an error while building the page is not blamed on the connection', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('no such element');
  await startPage(root, loaded, () => {
    throw failure;
  });
  expect(root.textContent).toBe(PAGE_ERROR);
  expect(logged).toHaveBeenCalledWith(failure);
});
