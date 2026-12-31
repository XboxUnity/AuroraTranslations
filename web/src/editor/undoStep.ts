import type { SessionState } from './sessionState';

/** The last change that can be taken back. */
export interface UndoStep {
  before: SessionState;
  after: SessionState;
  /** It covers several rows or a load of English, which a change to one row does not replace. */
  several: boolean;
}
