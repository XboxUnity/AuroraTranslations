import { find } from '../find';
import type { PageStore } from '../pageStore';
import { isSameTranslator } from './continuedCredit';

/** Says next to the details what continuing a published translation means for the names. */
export function setUpPublishedNote(root: ParentNode, store: PageStore): void {
  const note = find(root, '#published-note');
  store.subscribe(() => {
    const document = store.document;
    const origin = document?.published;
    note.hidden = origin === undefined;
    if (document === null || origin === undefined) {
      return;
    }
    let words =
      `This translation was published by ${origin.translator}. If that is you, leave Translator as it is. ` +
      `If not, write your own name in Translator, and ${origin.translator} stays credited.`;
    if (!isSameTranslator(document.source.details.translator, origin)) {
      words =
        `Based on the translation by ${origin.translator}. ${origin.translator} stays credited in the name ` +
        'shown in Aurora, after yours.';
    }
    if (note.textContent !== words) {
      note.textContent = words;
    }
  });
}
