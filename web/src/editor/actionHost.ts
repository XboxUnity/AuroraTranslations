import type { EditorSession } from './editorSession';

/** What an action on several texts needs from the editor. */
export interface ActionHost {
  /** Where its question is put. */
  element: HTMLElement;
  session: () => EditorSession;
  /** True once the editor has been closed, after which a late answer does nothing. */
  gone: () => boolean;
  report: (message: string) => void;
  /** Shows and passes on the rows that were changed. */
  changed: (names: string[]) => void;
  /** The names in the list, in its order. */
  listed: () => string[];
  /** Works out anew which rows the list shows. */
  listAnew: () => void;
}
