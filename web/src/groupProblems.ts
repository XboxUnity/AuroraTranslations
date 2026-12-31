import type { Problem } from './core/problem';
import type { GroupedProblems } from './groupedProblems';

/** More missing texts than this are shown as one expandable entry. */
export const MISSING_GROUP_THRESHOLD = 10;

/** A problem is about a missing text when it names one the translation does not have. */
export function groupProblems(problems: Problem[], presentNames: Set<string>): GroupedProblems {
  const errors = problems.filter((problem) => problem.severity === 'error');
  const warnings = problems.filter((problem) => problem.severity === 'warning');
  const isMissing = (problem: Problem) => problem.text !== null && !presentNames.has(problem.text);
  let missing = errors.filter(isMissing);
  if (missing.length <= MISSING_GROUP_THRESHOLD) {
    missing = [];
  }
  const grouped = new Set(missing);
  return {
    errors: errors.length,
    warnings: warnings.length,
    listed: [...errors.filter((problem) => !grouped.has(problem)), ...warnings],
    missing,
  };
}
