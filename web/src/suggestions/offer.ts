import type { SourceEntry } from './sourceEntry';

/** What can be offered for the open translation. */
export interface Offer {
  /** The language that is being translated to. */
  language: string;
  /** One of these is shown by itself, the first. */
  offered: SourceEntry[];
  /** These are only shown when they are picked. */
  further: SourceEntry[];
  /** The one to show, or `null` for none. */
  shown: SourceEntry | null;
  /** What the translator picked: a key, "none", or `null` to follow the setting. */
  picked: string | null;
  /** Why the published ones are not among them, or `null`. */
  failure: string | null;
}
