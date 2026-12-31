/** What loading a newer English file would do, by text name. */
export interface EnglishPreview {
  added: string[];
  changed: string[];
  dropped: string[];
  /** The dropped texts that had a translation or were marked finished. */
  droppedTranslated: string[];
  /** Texts that had something to translate and no longer have. */
  becameHidden: string[];
}
