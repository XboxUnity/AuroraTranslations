import type { Source } from './core/source';
import type { TextState } from './core/textState';
import type { UpgradeSuggestion } from './core/upgradeSuggestion';
import type { SuggestionService } from './suggestions/suggestionService';

/** What the editor view works on. It is mounted again for every opened translation. */
export interface EditorContext {
  /** As it was when mounted. Later changes to the texts arrive through `textsChanged`. */
  source: Source;
  english: [name: string, text: string][];
  /**
   * Call with the texts the editor changed, and only those, by full name. The page owns the texts.
   * Calls made after the editor is destroyed are ignored.
   */
  changeTexts: (changes: Source['strings']) => void;
  /** What an upgrade offers for the texts it left to do. */
  upgradeSuggestions: UpgradeSuggestion[];
  /** Set right after an upgrade, when the texts still to do are what there is to see. */
  showToDo: boolean;
  /** As `typedForm` of the core: the text with its placeholders as the English has them. */
  typedForm: (name: string, text: string, english: string) => string;
  /** The finished marks kept from earlier work, or `null` to work them out from the texts. */
  finished: string[] | null;
  /** Call with all finished names after mounting and whenever they change. */
  changeFinished: (names: string[]) => void;
  /**
   * Replaces the English and all texts, for loading a newer English file and undoing that. Texts
   * that are left out are removed from the translation.
   */
  replaceTexts: (english: [name: string, text: string][], strings: Source['strings']) => void;
  /** Reads an English file the translator chose. Throws an Error naming the file. */
  readEnglish: (file: string, xml: Uint8Array) => [name: string, text: string][];
  /** The published English for this translation's version. Throws an Error with why there is none. */
  publishedEnglish: () => Promise<[name: string, text: string][]>;
  /** As `textStates` of the core. */
  textStates: (
    english: [name: string, text: string][],
    strings: Source['strings'],
    marked: string[],
    usual: string[],
  ) => TextState[];
  /** Saves the changes in the browser now, without waiting. */
  save: () => void;
  /** Says something in the status line of the page. */
  report: (message: string) => void;
  /** The other translations that texts can be taken from. */
  suggestions: SuggestionService;
  /** How much is done and how much is left to do, after every change of it. */
  progress: (total: { translated: number; texts: number; left: number }) => void;
}
