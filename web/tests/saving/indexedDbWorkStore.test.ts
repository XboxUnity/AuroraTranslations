import { afterEach, describe, expect, it, vi } from 'vitest';
import { IndexedDbWorkStore } from '../../src/saving/indexedDbWorkStore';

const LIMIT_MS = 20;

interface FakeRequest {
  result?: unknown;
  error?: unknown;
  onsuccess?: () => void;
  onerror?: () => void;
  onblocked?: () => void;
  onupgradeneeded?: () => void;
}

/** A database whose transactions finish at once with an empty result. */
function fakeDatabase() {
  return {
    closed: false,
    onclose: undefined as (() => void) | undefined,
    onversionchange: undefined as (() => void) | undefined,
    close() {
      this.closed = true;
    },
    transaction() {
      const transaction: { oncomplete?: () => void; onabort?: () => void; objectStore: () => object } = {
        objectStore: () => ({ getAll: () => ({ result: [] }) }),
      };
      queueMicrotask(() => transaction.oncomplete?.());
      return transaction;
    },
  };
}

function storage(answer: (request: FakeRequest) => void) {
  const requests: FakeRequest[] = [];
  vi.stubGlobal('indexedDB', {
    open: () => {
      const request: FakeRequest = {};
      requests.push(request);
      queueMicrotask(() => answer(request));
      return request;
    },
  });
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

describe('a storage that does not answer', () => {
  it('fails after a time limit, and closes what opens too late', async () => {
    const requests = storage(() => {});
    const store = new IndexedDbWorkStore(LIMIT_MS);
    await expect(store.list()).rejects.toThrow('does not answer');
    const late = fakeDatabase();
    const [request] = requests;
    if (request !== undefined) {
      request.result = late;
      request.onsuccess?.();
    }
    expect(late.closed).toBe(true);
  });

  it('says so when an older page in another tab blocks it', async () => {
    storage((request) => request.onblocked?.());
    await expect(new IndexedDbWorkStore(LIMIT_MS).list()).rejects.toThrow('another tab');
  });

  it('opens it again after the browser closed it', async () => {
    const databases: ReturnType<typeof fakeDatabase>[] = [];
    const requests = storage((request) => {
      const database = fakeDatabase();
      databases.push(database);
      request.result = database;
      request.onsuccess?.();
    });
    const store = new IndexedDbWorkStore(LIMIT_MS);
    await store.list();
    await store.list();
    expect(requests).toHaveLength(1);
    databases[0]?.onclose?.();
    await store.list();
    expect(requests).toHaveLength(2);
  });
});
