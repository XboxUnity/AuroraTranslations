import type { PageDocument } from '../pageDocument';
import type { SavedWork } from './savedWork';

/** A kept translation as the page opens it. */
export function keptDocument(work: SavedWork): PageDocument {
  const { id, fileName, english, source, folder, unsaved } = work;
  const document: PageDocument = { fileName, english, source, kept: { id, folder, unsaved } };
  if (work.published !== undefined) {
    document.published = work.published;
  }
  if (work.finished !== null) {
    document.finished = work.finished;
  }
  if (work.suggestions !== undefined) {
    document.suggestions = work.suggestions;
  }
  return document;
}
