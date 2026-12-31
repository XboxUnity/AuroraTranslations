import type { SavedSummary } from './savedSummary';
import type { SavedWork } from './savedWork';

/** Where translations are kept between visits. */
export interface WorkStore {
  /** Newest first. */
  list: () => Promise<SavedSummary[]>;
  /** `null` when there is none with this id. */
  get: (id: string) => Promise<SavedWork | null>;
  put: (work: SavedWork) => Promise<void>;
  remove: (id: string) => Promise<void>;
}
