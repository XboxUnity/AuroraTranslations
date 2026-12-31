import type { Details } from '../core/details';

/** One entry of translations.json. */
export interface PublishedTranslation {
  version: string;
  folder: string;
  /** The name of the published file in the version's folder, `.xzp` or `.zip`. */
  file: string;
  details: Details;
  /** The texts there is something to translate in, and how many of them are done. */
  texts?: number;
  translated?: number;
}
