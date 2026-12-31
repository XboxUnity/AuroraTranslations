import type { LeftOutText } from './leftOutText';
import type { Source } from './source';
import type { UpgradeSuggestion } from './upgradeSuggestion';
import type { UpgradeSummary } from './upgradeSummary';

/** An upgraded translation. */
export interface Upgraded {
  source: Source;
  summary: UpgradeSummary;
  suggestions: UpgradeSuggestion[];
  leftOut: LeftOutText[];
  /** For each text that was taken over, the names it had in the old translation. */
  takenFrom: [string, string[]][];
}
