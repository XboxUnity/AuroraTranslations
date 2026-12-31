import type { Source } from './core/source';
import type { UpgradeSuggestion } from './core/upgradeSuggestion';
import type { OpenedNotes } from './openedNotes';
import type { PublishedOrigin } from './published/publishedOrigin';

/** An open translation with the English texts for its version. */
export interface PageDocument {
  fileName: string;
  source: Source;
  english: [name: string, text: string][];
  /** The names marked as finished. Left out until the editor has worked them out. */
  finished?: string[];
  /** Set when it was opened from the translator's files. */
  fromFiles?: boolean;
  /** Set when it was opened from a file, until it is opened again. */
  opened?: OpenedNotes;
  /** Set when an upgrade just made it, which is kept without waiting for a change. */
  upgraded?: boolean;
  /** What an upgrade offers for the texts it left to do. */
  suggestions?: UpgradeSuggestion[];
  /** Set when it continues a published translation. */
  published?: PublishedOrigin;
  /** Set when it is continued from what the browser kept. */
  kept?: { id: string; folder: string; unsaved: boolean };
}
