import type { Texts } from './texts';

/** Everything an editor session needs to be as it was. */
export interface SessionState {
  english: Texts;
  /** Every row of the editor, also those the translation does not hold. */
  texts: Texts;
  finished: string[];
  /** The names the translation holds. */
  present: Set<string>;
  /** Added by loading a newer English file. */
  newNames: Set<string>;
}
