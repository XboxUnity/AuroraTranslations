import type { SavedSummary } from './savedSummary';
import type { SavedWork } from './savedWork';
import type { WorkStore } from './workStore';

const DATABASE = 'aurora-translations';
const DATABASE_VERSION = 1;
// The summaries are apart, so that listing them does not read every text of every translation.
const SUMMARIES = 'summaries';
const WORKS = 'works';
/** A write takes milliseconds, so after this long the storage is taken to be stuck. */
const TIMEOUT_MS = 8000;
const NO_ANSWER = "the browser's storage does not answer";
const BLOCKED = 'an older version of this page is open in another tab; close that tab';

function failure(error: DOMException | null): Error | DOMException {
  return error ?? new Error('The browser gave no reason.');
}

export class IndexedDbWorkStore implements WorkStore {
  #database: Promise<IDBDatabase> | null = null;
  #timeout: number;

  constructor(timeout: number = TIMEOUT_MS) {
    this.#timeout = timeout;
  }

  async list(): Promise<SavedSummary[]> {
    const summaries = await this.#run<SavedSummary[]>([SUMMARIES], 'readonly', (transaction) =>
      transaction.objectStore(SUMMARIES).getAll(),
    );
    return summaries.sort((a, b) => b.savedAt - a.savedAt);
  }

  async get(id: string): Promise<SavedWork | null> {
    const work = await this.#run<SavedWork | undefined>([WORKS], 'readonly', (transaction) =>
      transaction.objectStore(WORKS).get(id),
    );
    return work ?? null;
  }

  async put(work: SavedWork): Promise<void> {
    const { id, name, version, savedAt, language, translator, flag, texts, done, left } = work;
    await this.#run([SUMMARIES, WORKS], 'readwrite', (transaction) => {
      transaction.objectStore(SUMMARIES).put({
        id,
        name,
        version,
        savedAt,
        language,
        translator,
        flag,
        texts,
        done,
        left,
      });
      return transaction.objectStore(WORKS).put(work);
    });
  }

  async remove(id: string): Promise<void> {
    await this.#run([SUMMARIES, WORKS], 'readwrite', (transaction) => {
      transaction.objectStore(SUMMARIES).delete(id);
      return transaction.objectStore(WORKS).delete(id);
    });
  }

  #open(): Promise<IDBDatabase> {
    this.#database ??= this.#connect().catch((error: unknown) => {
      // Tried again the next time.
      this.#database = null;
      throw error;
    });
    return this.#database;
  }

  #connect(): Promise<IDBDatabase> {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, DATABASE_VERSION);
      let givenUp = false;
      const giveUp = (error: Error | DOMException) => {
        givenUp = true;
        clearTimeout(timer);
        reject(error);
      };
      const timer = setTimeout(() => giveUp(new Error(NO_ANSWER)), this.#timeout);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(SUMMARIES, { keyPath: 'id' });
        request.result.createObjectStore(WORKS, { keyPath: 'id' });
      };
      request.onblocked = () => giveUp(new Error(BLOCKED));
      request.onerror = () => giveUp(failure(request.error));
      request.onsuccess = () => {
        const database = request.result;
        // An answer that comes after all is not used, and must not hold the database open.
        if (givenUp) {
          database.close();
          return;
        }
        clearTimeout(timer);
        // The browser may close it, for example when the site's data is cleared.
        database.onclose = () => {
          this.#database = null;
        };
        database.onversionchange = () => {
          database.close();
          this.#database = null;
        };
        resolve(database);
      };
    });
  }

  /** Resolves with the result of the request once the whole transaction is on disk. */
  async #run<T>(
    stores: string[],
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => IDBRequest,
  ): Promise<T> {
    const database = await this.#open();
    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(stores, mode);
      const request = work(transaction);
      const timer = setTimeout(() => reject(new Error(NO_ANSWER)), this.#timeout);
      transaction.oncomplete = () => {
        clearTimeout(timer);
        resolve(request.result as T);
      };
      // A failed request, such as one that finds the storage full, ends here too.
      transaction.onabort = () => {
        clearTimeout(timer);
        reject(failure(transaction.error ?? request.error));
      };
    });
  }
}
