import type { Source } from './source';

/** A translation read from a file, with what was missing or repaired in it, in plain words. */
export interface Opened {
  source: Source;
  notes: string[];
}
