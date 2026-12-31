import { find } from '../find';
import type { LoadContext } from '../loadContext';
import type { Notices } from '../notices';
import type { PageStore } from '../pageStore';
import { loadPublished } from './loadPublished';
import { NewerDialog } from './newerDialog';
import type { NewerResult } from './newerResult';
import { newerVersion } from './newerVersion';
import type { PublishedParts } from './publishedParts';
import type { PublishedTranslation } from './publishedTranslation';

/** After this long it is taken that the check cannot be made. */
const CHECK_TIMEOUT_MS = 8000;
const CHECKING = 'Checking whether a newer version has been published...';
const NOT_CHECKED = 'Could not check whether a newer version has been published. You can go on.';

/**
 * Says when the published translation that the open one started from has changed: in a notice when
 * kept work is continued, and in a dialog when asked to. Returns the latter, which resolves true when the translator may go on.
 */
export function setUpNewerCheck(
  root: ParentNode,
  store: PageStore,
  parts: PublishedParts,
  report: (message: string, failed: boolean) => void,
  notices: Notices,
): () => Promise<boolean> {
  const { context, site, open } = parts;
  const dialog = new NewerDialog(find<HTMLDialogElement>(root, '#newer'));
  const tell = (message: string) => {
    const failed = false;
    report(message, failed);
  };

  const question = (folder: string, ownFolder: string): string => {
    if (folder.toLowerCase() === ownFolder.toLowerCase()) {
      return (
        'A newer version of this translation has been published since you started on yours. ' +
        'Sharing yours would replace its texts.'
      );
    }
    return (
      'A newer version of the translation yours is based on has been published since you started. ' +
      'Yours does not have its changes.'
    );
  };

  const openPublished = (context: LoadContext, entry: PublishedTranslation) => {
    const { language, translator } = entry.details;
    void open(`${language} by ${translator}`, () => loadPublished(context, entry, site.pack));
  };

  // What the notice offers to open.
  let offered: PublishedTranslation | null = null;
  find(root, '#newer-open').addEventListener('click', () => {
    if (offered !== null) {
      openPublished(context, offered);
    }
  });
  find(root, '#newer-close').addEventListener('click', () => notices.set('newer', false));

  /** With `ask`, the translator is asked in a dialog; otherwise a notice says it and nothing waits. */
  const check = async (ask: boolean): Promise<boolean> => {
    const document = store.document;
    if (document?.published === undefined) {
      return true;
    }
    const opening = store.openCount;
    let result: NewerResult;
    tell(CHECKING);
    try {
      result = await newerVersion(site, context.core, document, AbortSignal.timeout(CHECK_TIMEOUT_MS));
    } catch (error) {
      console.error(error);
      const same = opening === store.openCount;
      if (same) {
        tell(NOT_CHECKED);
      }
      return same;
    }
    if (opening !== store.openCount) {
      return false;
    }
    tell('');
    if (result.kind === 'start') {
      store.updatePublished({ contentSha256: result.contentSha256 });
    }
    if (result.kind !== 'newer') {
      return true;
    }
    const { entry } = result;
    if (!ask) {
      offered = entry;
      find(root, '#newer-notice').textContent = question(entry.folder, store.folder);
      notices.set('newer', true);
      return true;
    }
    const choice = await dialog.ask(question(entry.folder, store.folder));
    if (opening !== store.openCount) {
      return false;
    }
    if (choice === 'published') {
      openPublished(context, entry);
    }
    return choice === 'go-on';
  };

  store.subscribe((replaced) => {
    if (!replaced) {
      return;
    }
    offered = null;
    notices.set('newer', false);
    if (store.document?.kept !== undefined) {
      // After the message that it was opened, which this would otherwise be hidden by.
      queueMicrotask(() => {
        const ask = false;
        void check(ask);
      });
    }
  });
  return () => {
    const ask = true;
    return check(ask);
  };
}
