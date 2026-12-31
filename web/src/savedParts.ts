import type { Details } from './core/details';

/** What was read from a saved `details.json` and `flag.png`. */
export interface SavedParts {
  details: Details | null;
  flag: Uint8Array | null;
}
