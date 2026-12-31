import type { Problem } from '../core/problem';
import type { ReplacePiece } from './replacePiece';

/** What one row of the list shows. */
export interface RowContent {
  name: string;
  english: string;
  translation: string;
  /** The translation with what is found or replaced in it, or `null`. */
  pieces: ReplacePiece[] | null;
  direction: 'rtl' | 'ltr' | 'auto';
  finished: boolean;
  isNew: boolean;
  problems: Problem[];
  /** The text size set for it, when that differs from the English one, or `null`. */
  size: string | null;
}
