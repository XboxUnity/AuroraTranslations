import type { UpgradeSummary } from '../core/upgradeSummary';
import type { FinishedCount } from '../finishedCount';
import { percentTranslated } from '../percentTranslated';
import type { UpgradeExplanation } from './upgradeExplanation';

function counted(count: number, one: string, several: string): string {
  if (count === 1) {
    return `1 ${one}`;
  }
  return `${count.toLocaleString('en-US')} ${several}`;
}

/** How many old texts the new version no longer has. */
export function leftOutLine(count: number): string {
  return counted(count, 'old text is not needed any more', 'old texts are not needed any more');
}

/**
 * Says what an upgrade to `version` does. `filling` is true when it fills an existing translation,
 * and `after` is how much of the result is finished.
 */
export function explainUpgrade(
  summary: UpgradeSummary,
  filling: boolean,
  after: FinishedCount,
  version: string,
): UpgradeExplanation {
  let used = counted(summary.carried, 'old translation is used', 'old translations are used');
  let result = `The new translation starts ${percentTranslated(after.finished, after.texts)}% finished.`;
  if (filling) {
    used = counted(summary.carried, 'text you had not finished is filled in', 'texts you had not finished are filled in');
    result = `Your translation for ${version} is then ${percentTranslated(after.finished, after.texts)}% finished.`;
  }
  let whyUsed = `The English of these texts is the same in Aurora ${version}, so the old translation still fits.`;
  if (summary.carried === 0) {
    whyUsed = '';
  }

  const toDo = after.texts - after.finished;
  let left = counted(toDo, 'text is left for you to translate', 'texts are left for you to translate');
  if (toDo === 0) {
    left = 'Nothing is left to translate';
  }
  const before = toDo - summary.changed - summary.new - summary.severalWays - summary.unusable;
  const reasons: [number, string, string][] = [
    [summary.new, `is new in Aurora ${version}.`, `are new in Aurora ${version}.`],
    [
      summary.changed,
      'has other English now. You see the old English and the old translation beside it.',
      'have other English now. You see the old English and the old translation beside them.',
    ],
    [
      summary.severalWays,
      'was translated in different ways in different places. You see them all and pick the one that fits.',
      'were translated in different ways in different places. You see them all and pick the one that fits.',
    ],
    [
      summary.unusable,
      `has an old translation that does not work in Aurora ${version}. You see it, so you can correct it.`,
      `have an old translation that does not work in Aurora ${version}. You see it, so you can correct it.`,
    ],
    [before, 'was not finished in the old one either.', 'were not finished in the old one either.'],
  ];
  const whyLeft = reasons.filter(([count]) => count > 0).map(([count, one, several]) => counted(count, one, several));
  return { used, whyUsed, left, whyLeft, result };
}
