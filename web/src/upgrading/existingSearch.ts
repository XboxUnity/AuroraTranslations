import type { ExistingTranslation } from './existingTranslation';

/** What looking for a translation to fill found. */
export interface ExistingSearch {
  found: ExistingTranslation | null;
  /** Why some of them could not be looked at, or '' when all were. */
  failure: string;
}
