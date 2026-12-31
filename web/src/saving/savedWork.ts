import type { Source } from '../core/source';
import type { UpgradeSuggestion } from '../core/upgradeSuggestion';
import type { PublishedOrigin } from '../published/publishedOrigin';
import type { SavedSummary } from './savedSummary';

/** One translation as it is kept in the browser. */
export interface SavedWork extends SavedSummary {
  fileName: string;
  english: [name: string, text: string][];
  source: Source;
  finished: string[] | null;
  folder: string;
  published?: PublishedOrigin;
  /** What an upgrade offers for the texts it left to do. Missing for other work. */
  suggestions?: UpgradeSuggestion[];
  /** Whether it had changes that were not saved as source files. */
  unsaved: boolean;
}
