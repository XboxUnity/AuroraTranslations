import type { SavedSummary } from './savedSummary';

/** What can be done with a kept translation. */
export interface SavedWorkActions {
  resume: (summary: SavedSummary) => void;
  download: (summary: SavedSummary) => void;
  remove: (summary: SavedSummary) => void;
  upgrade: (summary: SavedSummary) => void;
}
