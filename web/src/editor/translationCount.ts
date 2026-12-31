import type { TextState } from '../core/textState';
import type { EditorContext } from '../editorContext';
import { CREDIT_TEXT } from './creditTextName';
import type { EditorRow } from './editorRow';
import type { EditorSession } from './editorSession';

/**
 * How much of the open translation is done, kept up to date a few texts at a time. Done is what the
 * translator marked finished, unless its text is empty.
 */
export class TranslationCount {
  #states = new Map<string, TextState>();
  #textStates: EditorContext['textStates'];
  #session: () => EditorSession;

  constructor(textStates: EditorContext['textStates'], session: () => EditorSession) {
    this.#textStates = textStates;
    this.#session = session;
  }

  countAll(): void {
    this.#states.clear();
    this.#count(this.#session().english, this.#session().strings());
  }

  /** Counts `names` again. True when one of them became or stopped being done. */
  count(names: string[]): boolean {
    const wanted = new Set(names);
    const before = names.map((name) => this.isTranslated(name)).join();
    this.#count(
      this.#session().english.filter(([name]) => wanted.has(name)),
      this.#session()
        .strings()
        .filter(([name]) => wanted.has(name)),
    );
    return before !== names.map((name) => this.isTranslated(name)).join();
  }

  /** True when there is something to translate in it. */
  isCounted(name: string): boolean {
    return this.#states.get(name)?.counted ?? false;
  }

  isTranslated(name: string): boolean {
    return this.#states.get(name)?.translated ?? false;
  }

  /** Whether the row is done. One with nothing to translate is when it is ticked. */
  isDone(row: EditorRow): boolean {
    if (this.isCounted(row.name)) {
      return this.isTranslated(row.name);
    }
    return row.finished;
  }

  /**
   * How much of what is to be translated is done, whatever the list shows. `left` also has the
   * credit until it is done, as the list does, though a translation is complete without it.
   */
  total(): { translated: number; texts: number; left: number } {
    const counted = [...this.#states.values()].filter((state) => state.counted);
    const translated = counted.filter((state) => state.translated).length;
    let left = counted.length - translated;
    if (this.#states.has(CREDIT_TEXT) && !this.isDone(this.#session().model.row(CREDIT_TEXT))) {
      left += 1;
    }
    return { translated, texts: counted.length, left };
  }

  #count(english: [string, string][], strings: [string, string][]): void {
    const marked = this.#session().model.finishedNames();
    const isMarked = new Set(marked);
    for (const state of this.#textStates(english, strings, marked, [])) {
      this.#states.set(state.name, { ...state, translated: state.translated && isMarked.has(state.name) });
    }
  }
}
