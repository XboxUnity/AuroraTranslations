const WORK_PREFIX = 'aurora-work:';
const OPEN_PREFIX = 'aurora-open:';
/** How long a claim waits, since a tab that is closing lets go of its lock a moment later. */
const CLAIM_WAIT_MS = 5000;

interface Held {
  release: () => void;
  released: Promise<unknown>;
}

/** Web Locks, which tell the tabs of one browser what the others have open. */
export class WorkLocks {
  #works = new Map<string, Held>();
  #open: Held | null = null;
  // Claims whose translation is still being opened, with how many are under way for each.
  #opening = new Map<string, number>();
  // One request at a time for each name, or a second one would find it taken by this tab. Names have
  // queues of their own, so that a claim that waits holds up no other.
  #last = new Map<string, Promise<unknown>>();

  /** False where the browser has no locks, and no tab can know about another. */
  get supported(): boolean {
    return 'locks' in navigator;
  }

  /**
   * Resolves false when another tab holds this kept translation and goes on holding it. A claim that
   * succeeds is not released before `settle` says that the opening it was made for is over.
   */
  claim(id: string): Promise<boolean> {
    return this.#inTurn(WORK_PREFIX + id, async () => {
      const claimed = await this.#claim(id);
      if (claimed) {
        this.#opening.set(id, (this.#opening.get(id) ?? 0) + 1);
      }
      return claimed;
    });
  }

  settle(id: string): void {
    const left = (this.#opening.get(id) ?? 0) - 1;
    if (left > 0) {
      this.#opening.set(id, left);
    } else {
      this.#opening.delete(id);
    }
  }

  async #claim(id: string): Promise<boolean> {
    if (!this.supported || this.#works.has(id)) {
      return true;
    }
    let held: Held | null;
    try {
      held = await this.#hold(WORK_PREFIX + id, { signal: AbortSignal.timeout(CLAIM_WAIT_MS) });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        return false;
      }
      throw error;
    }
    if (held === null) {
      return false;
    }
    this.#works.set(id, held);
    return true;
  }

  releaseAllExcept(id: string | null): void {
    for (const [other, held] of this.#works) {
      if (other !== id && !this.#opening.has(other)) {
        held.release();
        this.#works.delete(other);
      }
    }
  }

  /**
   * Says that this tab has the translation `key` open, in place of what it had before. Resolves true
   * when another tab has it open too. `null` stands for a translation that cannot be told apart yet.
   */
  announce(key: string | null): Promise<boolean> {
    return this.#inTurn(OPEN_PREFIX, () => this.#announce(key));
  }

  async #announce(key: string | null): Promise<boolean> {
    if (!this.supported) {
      return false;
    }
    const previous = this.#open;
    this.#open = null;
    previous?.release();
    await previous?.released;
    if (key === null) {
      return false;
    }
    const name = OPEN_PREFIX + key;
    const elsewhere = ((await navigator.locks.query()).held ?? []).some((lock) => lock.name === name);
    this.#open = await this.#hold(name, { mode: 'shared' });
    return elsewhere;
  }

  #inTurn<T>(queue: string, task: () => Promise<T>): Promise<T> {
    const result = (this.#last.get(queue) ?? Promise.resolve()).then(task);
    // A failure is the caller's to report, and must not stop the requests after it.
    this.#last.set(queue, Promise.allSettled([result]));
    return result;
  }

  #hold(name: string, options: LockOptions): Promise<Held | null> {
    return new Promise((resolve, reject) => {
      const released: Promise<unknown> = navigator.locks.request(name, options, (lock) => {
        if (lock === null) {
          resolve(null);
          return undefined;
        }
        return new Promise<void>((release) => {
          // Waits a turn so that `released` exists.
          queueMicrotask(() => resolve({ release, released }));
        });
      });
      released.catch(reject);
    });
  }
}
