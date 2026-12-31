import type { Problem } from './core/problem';

/** Where the check's result goes besides the list of problems. */
export interface ProblemTarget {
  showProblems: (problems: Problem[]) => void;
  goTo: (name: string) => void;
  /** Shows where a problem that is not about a text is put right. */
  openGeneral: (problem: Problem) => void;
  /** Says why something cannot be done, and shows the problems. */
  explain: (reason: string) => void;
  /** Says why something cannot be done, and shows the details. */
  askDetails: (reason: string) => void;
}
