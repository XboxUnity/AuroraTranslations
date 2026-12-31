import type { Problem } from './core/problem';
import type { Source } from './core/source';

/** What the page does with a mounted editor. */
export interface EditorHandle {
  /** Texts changed outside the editor, by full name. A name the editor does not have is a new text. */
  textsChanged: (changes: Source['strings']) => void;
  /** Texts that are the English were marked as finished outside the editor. */
  marksAdded: (names: string[]) => void;
  /** The result of the latest check. */
  showProblems: (problems: Problem[]) => void;
  /** Shows and selects the text with this name. */
  goTo: (name: string) => void;
  /** The direction the translation's texts are written in. */
  setDirection: (direction: 'rtl' | 'auto') => void;
  /** The language's name in English, or empty when it has none yet. */
  setLanguage: (language: string) => void;
  /** Lets the translator choose a file with newer English texts. */
  englishFromFile: () => void;
  /** Loads the latest published English. */
  englishFromPublished: () => void;
  readonly showsOtherValues: boolean;
  readonly showsEmptyTexts: boolean;
  /** Also shows the values with nothing to translate, or hides them again. */
  toggleOtherValues: () => void;
  /** Also shows the texts that are empty in both languages, or hides them again. */
  toggleEmptyTexts: () => void;
  /** Shows the list in the size it has at first. */
  resetTextSize: () => void;
  destroy: () => void;
}
