import type { LeftOutText } from '../core/leftOutText';
import type { UpgradeSummary } from '../core/upgradeSummary';
import type { PageDocument } from '../pageDocument';

export interface UpgradeResult {
  document: PageDocument;
  summary: UpgradeSummary;
  leftOut: LeftOutText[];
}
