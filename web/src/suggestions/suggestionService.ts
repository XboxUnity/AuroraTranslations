import type { LoadedTexts } from './loadedTexts';
import type { Offer } from './offer';
import type { SourceEntry } from './sourceEntry';

/** What the editor asks of the other translations. It only reads them. */
export interface SuggestionService {
  offer: () => Promise<Offer>;
  /** Throws an Error with a message for the translator. */
  texts: (entry: SourceEntry) => Promise<LoadedTexts>;
  /** A source's key, "none", or `null` to follow the setting again. */
  pick: (key: string | null) => void;
  /** Calls `listener` when the setting changes. Returns how to stop. */
  subscribe: (listener: () => void) => () => void;
}
