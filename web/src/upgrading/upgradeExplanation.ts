/** What an upgrade will do, in plain words. */
export interface UpgradeExplanation {
  /** What happens with the old translations that still fit. */
  used: string;
  whyUsed: string;
  /** How much the translator still has to do, and why, one line for each reason. */
  left: string;
  whyLeft: string[];
  result: string;
}
