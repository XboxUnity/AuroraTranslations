import type { OpenOptions } from '../openOptions';
import type { PageDocument } from '../pageDocument';
import type { WorkKeeper } from './workKeeper';
import type { WorkStore } from './workStore';

/** What the rest of the page uses of saving. */
export interface SavingParts {
  keeper: WorkKeeper;
  /** Where the kept translations are read from. */
  works: WorkStore;
  /** Gives saving the page's way of opening a translation, which continuing uses. */
  connect: (
    open: (name: string, load: () => Promise<PageDocument>, options?: OpenOptions) => Promise<void>,
  ) => void;
  /** Claims and opens a kept translation, as `change` makes it. */
  openKept: (
    id: string,
    name: string,
    change: (document: PageDocument) => PageDocument,
    options?: OpenOptions,
  ) => Promise<void>;
  saveNow: () => Promise<void>;
  /** Lists the kept translations again. */
  refresh: () => Promise<void>;
  /** Continues the kept translation `id`, when there still is one and it is still wanted. */
  resumeKept: (id: string, stillWanted: () => boolean) => Promise<void>;
  /** Continues a translation that was listed. */
  resume: (id: string) => void;
}
