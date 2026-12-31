import type { Details } from './details';

/** A translation. Texts keep their file order. */
export interface Source {
  details: Details;
  /** Full name and text, such as `DynamicStrings.IDS_LOCALE_ID`. */
  strings: [name: string, text: string][];
  flag: Uint8Array;
}
