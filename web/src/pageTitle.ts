import type { PageStore } from './pageStore';
import { workName } from './saving/workKeeper';

/** The title of the tab, which names the translation while it is on the screen. */
export class PageTitle {
  #store: PageStore;
  #plain = document.title;
  #translating = false;

  constructor(store: PageStore) {
    this.#store = store;
    store.subscribe(() => this.#show());
  }

  shown(translating: boolean): void {
    this.#translating = translating;
    this.#show();
  }

  #show(): void {
    const open = this.#store.document;
    if (open === null || !this.#translating) {
      document.title = this.#plain;
      return;
    }
    document.title = `${workName(open)}, ${open.source.details.version}`;
  }
}
