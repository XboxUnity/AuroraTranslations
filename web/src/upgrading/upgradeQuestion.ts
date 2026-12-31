import type { LeftOutText } from '../core/leftOutText';
import type { UpgradeExplanation } from './upgradeExplanation';

/** What the upgrade dialog shows. */
export interface UpgradeQuestion {
  title: string;
  intro: string;
  /** What the translator should know before upgrading, or ''. */
  warning: string;
  /** What making a separate copy does. */
  copy: UpgradeExplanation;
  /** What the new version no longer has, however the upgrade is made. */
  leftOut: LeftOutText[];
  whyLeftOut: string;
  /** Set when there is a translation to fill in. */
  existing: { words: string; explanation: UpgradeExplanation } | null;
}
