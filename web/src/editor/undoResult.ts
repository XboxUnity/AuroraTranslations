/** What taking back a change did. */
export interface UndoResult {
  /** The names whose text or finished mark was put back. */
  restored: string[];
  /** Rows left alone because they were edited after the change. */
  kept: number;
  englishChanged: boolean;
}
