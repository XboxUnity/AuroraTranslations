/** One text as the editor shows it. */
export interface EditorRow {
  name: string;
  /** The part of the name before the first dot. */
  section: string;
  /** `null` when the English file has no text with this name. */
  english: string | null;
  text: string;
  finished: boolean;
  /** The English is empty, or has only numbers, signs and placeholders. Such a text is not counted. */
  nothingToTranslate: boolean;
  /** Added by loading a newer English file. */
  isNew: boolean;
}
