import type { FlagCandidate } from './core/flagCandidate';

/** A translation with a flag, and how to get that. */
export interface FlagSource extends FlagCandidate {
  name: string;
  flag: () => Promise<Uint8Array>;
}
