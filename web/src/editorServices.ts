import type { TextState } from './core/textState';
import type { SuggestionService } from './suggestions/suggestionService';

/** What the page does for its editor. */
export interface EditorServices {
  typedForm: (name: string, text: string, english: string) => string;
  readEnglish: (file: string, xml: Uint8Array) => [name: string, text: string][];
  publishedEnglish: (version: string) => Promise<[name: string, text: string][]>;
  textStates: (
    english: [name: string, text: string][],
    strings: [name: string, text: string][],
    marked: string[],
    usual: string[],
  ) => TextState[];
  /** Saves the changes in the browser now. */
  save: () => void;
  report: (message: string) => void;
  progress: (total: { translated: number; texts: number; left: number }) => void;
  suggestions: SuggestionService;
}
