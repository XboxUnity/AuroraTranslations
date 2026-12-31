/** Which rows the editor shows, and in what order. */
export interface EditorView {
  /** `null` shows every section. */
  section: string | null;
  search: string;
  /** Only these, or `null` for all. The filters To do, Finished and Problems list them. */
  only: Set<string> | null;
  /** Also shows the rows with nothing to translate, unless they are empty. */
  showHidden: boolean;
  /** Also shows the rows that are empty in both languages. */
  showEmpty: boolean;
  /** `file` is the order of the English file. */
  sortBy: 'file' | 'name' | 'english' | 'text';
  descending: boolean;
}
