import type { Problem } from './core/problem';

/** The problems as the page lists them. The counts include the grouped ones. */
export interface GroupedProblems {
  errors: number;
  warnings: number;
  /** Errors first. */
  listed: Problem[];
  /** Errors about missing texts, when there are too many to list one by one. */
  missing: Problem[];
}
