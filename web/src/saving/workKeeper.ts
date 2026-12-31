import type { PageDocument } from '../pageDocument';
import type { PageStore } from '../pageStore';
import type { KeeperState } from './keeperState';
import type { SavedWork } from './savedWork';
import { storageFailure } from './storageFailure';
import type { WorkLocks } from './workLocks';
import type { WorkStore } from './workStore';

/** Well within the second in which a change is to be kept. */
const DELAY_MS = 500;

export function workName(document: PageDocument): string {
  const { language, displayName, code, translator } = document.source.details;
  const name = language || displayName || code || document.fileName;
  if (translator === '') {
    return name;
  }
  return `${name} by ${translator}`;
}

/** What tells that two tabs have the same translation open, even when each opened it from a file. */
function sameKey(document: PageDocument): string | null {
  const { version, code, translator } = document.source.details;
  if (code === '' && translator === '') {
    return null;
  }
  return JSON.stringify([version, code.toLowerCase(), translator]);
}

/** Keeps the open translation in the browser, shortly after every change. */
export class WorkKeeper {
  #store: PageStore;
  #works: WorkStore;
  #locks: WorkLocks;
  #changed: (state: KeeperState) => void;
  #id: string | null = null;
  #seen: { document: PageDocument; folder: string; unsaved: boolean } | null = null;
  #pending: SavedWork | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #writing = 0;
  #written: Promise<void> = Promise.resolve();
  // Which opening the id belongs to, and the id to write it under once it has been claimed.
  #openCount = 0;
  #ready: Promise<string> = Promise.resolve('');
  #state: KeeperState = { keptAt: null, failure: null, alsoElsewhere: false };
  // While true, what changes was found out about the translation, and is not the translator's work.
  #finding = false;
  #summarize: (work: SavedWork) => Partial<SavedWork>;

  constructor(
    store: PageStore,
    works: WorkStore,
    locks: WorkLocks,
    changed: (state: KeeperState) => void,
    summarize: (work: SavedWork) => Partial<SavedWork> = () => ({}),
  ) {
    this.#summarize = summarize;
    this.#store = store;
    this.#works = works;
    this.#locks = locks;
    this.#changed = changed;
  }

  /** The id of the open translation. */
  get id(): string | null {
    return this.#id;
  }

  get failed(): boolean {
    return this.#state.failure !== null;
  }

  /** True when leaving now would lose work: it is neither in the browser nor saved as files. */
  get atRisk(): boolean {
    return this.#pending !== null || this.#writing > 0 || (this.failed && this.#store.unsaved);
  }

  /**
   * Runs `apply`, which adds what was found out about the open translation. It is only written when
   * there is work of the translator's to write it with.
   */
  asFound(apply: () => void): void {
    this.#finding = true;
    try {
      apply();
    } finally {
      this.#finding = false;
    }
  }

  /** Starts following the page. Called once, after the editor follows it, so that its marks are seen. */
  watch(): void {
    this.#store.subscribe((replaced) => this.#follow(replaced));
    window.addEventListener('pagehide', () => void this.flush());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void this.flush();
      }
    });
  }

  /** Writes what is waiting, and resolves when it has been tried. */
  flush(): Promise<void> {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    const work = this.#pending;
    if (work !== null) {
      this.#pending = null;
      this.#writing += 1;
      const ready = this.#ready;
      this.#written = this.#written.then(() => this.#write(work, ready));
    }
    return this.#written;
  }

  /** Writes what is waiting now, and says what that came to. */
  async saveNow(): Promise<'saved' | 'kept' | 'nothing' | 'failed'> {
    const waiting = this.#pending !== null || this.#writing > 0;
    await this.flush();
    if (this.failed) {
      return 'failed';
    }
    if (waiting) {
      return 'saved';
    }
    if (this.#state.keptAt !== null || (this.#id !== null && this.#store.document?.kept?.id === this.#id)) {
      return 'kept';
    }
    return 'nothing';
  }

  /**
   * Lets go of the open translation without writing what is waiting, for when the translator deletes
   * it. Resolves when nothing more of it will be written.
   */
  async forget(): Promise<void> {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#pending = null;
    const id = this.#id;
    await this.#written;
    await this.#ready;
    if (this.#id !== id) {
      // Another translation was opened in the meantime, which stays.
      return;
    }
    this.#id = null;
    this.#seen = null;
    this.releaseOthers();
    await this.#locks.announce(null);
    this.#update({ keptAt: null, alsoElsewhere: false });
  }

  /** Says that opening the claimed translation `id` is over, however it ended. */
  settle(id: string): void {
    this.#locks.settle(id);
    this.releaseOthers();
  }

  /** Lets go of kept translations that are claimed but not the open one. */
  releaseOthers(): void {
    this.#locks.releaseAllExcept(this.#id);
  }

  /** Reports a failure of the storage met elsewhere, so that it is shown the same way. */
  reportFailure(error: unknown): void {
    console.error(error);
    this.#update({ failure: storageFailure(error) });
  }

  #follow(replaced: boolean): void {
    const open = this.#store.document;
    // A change to a translation whose opening has not been told yet belongs to no id so far. The
    // opening follows, and holds that change.
    if (open === null || (!replaced && this.#store.openCount !== this.#openCount)) {
      return;
    }
    const now = { document: open, folder: this.#store.folder, unsaved: this.#store.unsaved };
    if (replaced) {
      this.#start(open);
      // What an upgrade made is the translator's work before anything is changed.
      if (open.upgraded === true) {
        this.#queue(open);
      }
    } else if (
      this.#seen !== null &&
      !(this.#finding && !this.#hasWork(open)) &&
      (this.#seen.document !== now.document || this.#seen.folder !== now.folder || this.#seen.unsaved !== now.unsaved)
    ) {
      this.#queue(open);
    }
    this.#seen = now;
  }

  /** True when something of this translation is, or is about to be, kept in the browser. */
  #hasWork(open: PageDocument): boolean {
    return (
      this.#store.unsaved ||
      this.#pending !== null ||
      this.#writing > 0 ||
      this.#state.keptAt !== null ||
      open.kept !== undefined
    );
  }

  #start(open: PageDocument): void {
    // What waits belongs to the translation that is being left.
    const written = this.flush();
    const id = open.kept?.id ?? crypto.randomUUID();
    this.#id = id;
    const opening = this.#store.openCount;
    this.#openCount = opening;
    this.#update({ keptAt: null, alsoElsewhere: false });
    this.#ready = written
      .then(() => this.#take(open, id, opening))
      .catch((error: unknown) => {
        this.reportFailure(error);
        return id;
      });
  }

  /** Claims the id of an opened translation, or another one when a different tab holds it. */
  async #take(open: PageDocument, id: string, opening: number): Promise<string> {
    this.releaseOthers();
    let own = id;
    const taken = !(await this.#locks.claim(id));
    if (taken) {
      // Kept apart, so that the other tab's work is not written over.
      own = crypto.randomUUID();
      await this.#locks.claim(own);
    }
    this.#locks.settle(own);
    if (opening !== this.#openCount) {
      return own;
    }
    this.#id = own;
    const elsewhere = await this.#locks.announce(sameKey(open));
    if (opening === this.#openCount) {
      this.#update({ alsoElsewhere: taken || elsewhere });
    }
    return own;
  }

  #queue(open: PageDocument): void {
    const id = this.#id;
    if (id === null) {
      return;
    }
    this.#pending = {
      id,
      name: workName(open),
      version: open.source.details.version,
      savedAt: Date.now(),
      fileName: open.fileName,
      english: open.english,
      source: open.source,
      finished: open.finished ?? null,
      folder: this.#store.folder,
      unsaved: this.#store.unsaved,
    };
    if (open.published !== undefined) {
      this.#pending.published = open.published;
    }
    if (open.suggestions !== undefined) {
      this.#pending.suggestions = open.suggestions;
    }
    // Not started again by later changes, so that steady typing is still written.
    this.#timer ??= setTimeout(() => {
      this.#timer = null;
      void this.flush();
    }, DELAY_MS);
  }

  async #write(queued: SavedWork, ready: Promise<string>): Promise<void> {
    try {
      const work = { ...queued, ...this.#summarize(queued), id: await ready };
      await this.#works.put(work);
      this.#writing -= 1;
      if (work.id === this.#id) {
        this.#update({ keptAt: work.savedAt, failure: null });
      } else {
        this.#update({ failure: null });
      }
    } catch (error) {
      this.#writing -= 1;
      this.reportFailure(error);
    }
  }

  #update(changes: Partial<KeeperState>): void {
    this.#state = { ...this.#state, ...changes };
    this.#changed(this.#state);
  }
}
