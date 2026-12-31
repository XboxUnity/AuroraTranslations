import type { TextState } from '../core/textState';
import type { EditorContext } from '../editorContext';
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

  total(section: string | null = null): { translated: number; texts: number } {
    const counted = [...this.#states.values()].filter(
      (state) => state.counted && (section === null || state.name.startsWith(`${section}.`)),
    );
    return { translated: counted.filter((state) => state.translated).length, texts: counted.length };
  }

  /** The names still to do, which the page shows with their English. */
  remaining(): string[] {
    return [...this.#states.values()].filter((state) => state.counted && !state.translated).map((state) => state.name);
  }

  /** The names that are done, which are all the others. */
  done(): string[] {
    return [...this.#states.values()].filter((state) => state.translated).map((state) => state.name);
  }

  #count(english: [string, string][], strings: [string, string][]): void {
    const marked = this.#session().model.finishedNames();
    const isMarked = new Set(marked);
    for (const state of this.#textStates(english, strings, marked, [])) {
      this.#states.set(state.name, { ...state, translated: state.translated && isMarked.has(state.name) });
    }
  }
}
