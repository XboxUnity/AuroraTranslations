/** What opening a file had to say, shown above the page until it is closed. */
export interface OpenedNotes {
  /** What was missing or repaired, in plain words. */
  notes: string[];
  /** The flag that was put in from another translation, which is not the translator's choice. */
  foundFlag?: Uint8Array;
}
