import type { PublishedTranslation } from '../published/publishedTranslation';
import type { Identity } from './identity';

/** A translation that texts can be taken from: one kept in this browser, or a published one. */
export interface SourceEntry extends Identity {
  /** The id it is kept under, or `null`. */
  kept: string | null;
  published: PublishedTranslation | null;
}
