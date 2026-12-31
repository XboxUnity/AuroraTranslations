import type { PageStore } from '../pageStore';
import type { WorkKeeper } from '../saving/workKeeper';
import { matchingPublished } from './matchPublished';
import type { PublishedSite } from './publishedSite';

const NOT_COMPARED =
  'The list of published translations could not be downloaded. If this translation is already published, check ' +
  'the folder name under Details.';

/**
 * Gives opened files that are a published translation its folder and translator, so that sending
 * them in updates it. Returns how to look again, for when details were added.
 */
export function setUpPublishedMatch(
  store: PageStore,
  site: PublishedSite,
  keeper: WorkKeeper,
  report: (message: string, failed: boolean) => void,
): () => void {
  const lookUp = async () => {
    const opened = store.document;
    if (opened?.fromFiles !== true || opened.published !== undefined) {
      return;
    }
    const opening = store.openCount;
    try {
      const list = await site.list();
      const document = store.document;
      if (list === null || document === null || opening !== store.openCount) {
        return;
      }
      const entry = matchingPublished(list, document.source.details);
      if (entry !== null) {
        keeper.asFound(() => store.usePublished(entry));
      }
    } catch (error) {
      console.error(error);
      if (opening === store.openCount) {
        const failed = false;
        report(NOT_COMPARED, failed);
      }
    }
  };
  store.subscribe((replaced) => {
    if (replaced) {
      void lookUp();
    }
  });
  return () => void lookUp();
}
