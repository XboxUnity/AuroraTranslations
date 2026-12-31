import type { PageDocument } from '../pageDocument';

/** A translation for the new version that an upgrade can fill, and how to say which one it is. */
export interface ExistingTranslation {
  document: PageDocument;
  /** The id of the kept translation, or null for a published one. */
  kept: string | null;
  /** Such as "You already have Swedish by Sopor for Aurora 0.7 in this browser". */
  words: string;
}
