import type { Problem } from './core/problem';
import type { EditorHandle } from './editorHandle';
import type { EditorMount } from './editorMount';
import type { EditorServices } from './editorServices';
import type { PageStore } from './pageStore';
import { textDirection } from './textDirection';

/** Keeps one editor mounted for the open translation and passes changes both ways. */
export class EditorSlot {
  #mounted: EditorHandle | null = null;
  // Counts the mounts, so that calls from an earlier editor can be told apart.
  #mountCount = 0;
  // The check may run before the editor for a newly opened translation is mounted.
  #problems: Problem[] = [];

  constructor(element: HTMLElement, store: PageStore, mount: EditorMount, services: EditorServices) {
    store.subscribe((replaced, changedOutside, markedOutside) => {
      const document = store.document;
      if (replaced && document === null) {
        this.#mounted?.destroy();
        this.#mounted = null;
        this.#mountCount += 1;
        this.#problems = [];
      } else if (replaced && document !== null) {
        this.#mounted?.destroy();
        this.#mountCount += 1;
        const own = this.#mountCount;
        this.#mounted = mount(element, {
          source: document.source,
          english: document.english,
          finished: document.finished ?? null,
          upgradeSuggestions: document.suggestions ?? [],
          showToDo: document.upgraded === true,
          typedForm: services.typedForm,
          changeTexts: (changes) => {
            if (own === this.#mountCount) {
              store.applyEditorTexts(changes);
            }
          },
          changeFinished: (names) => {
            if (own === this.#mountCount) {
              store.setFinished(names);
            }
          },
          replaceTexts: (english, strings) => {
            if (own === this.#mountCount) {
              store.replaceTexts(english, strings);
            }
          },
          readEnglish: services.readEnglish,
          publishedEnglish: () => services.publishedEnglish(document.source.details.version),
          textStates: services.textStates,
          save: services.save,
          report: services.report,
          progress: services.progress,
          suggestions: services.suggestions,
        });
        this.#mounted.setLanguage(document.source.details.language);
        this.#mounted.showProblems(this.#problems);
      } else if (changedOutside.length > 0) {
        this.#mounted?.textsChanged(changedOutside);
      } else if (markedOutside.length > 0) {
        this.#mounted?.marksAdded(markedOutside);
      }
      if (document !== null) {
        this.#mounted?.setDirection(textDirection(document.source.details.code));
        this.#mounted?.setLanguage(document.source.details.language);
      }
    });
  }

  showProblems(problems: Problem[]): void {
    this.#problems = problems;
    this.#mounted?.showProblems(problems);
  }

  goTo(name: string): void {
    this.#mounted?.goTo(name);
  }

  /** The mounted editor, for what the page's menus ask of it. */
  get editor(): EditorHandle | null {
    return this.#mounted;
  }
}
