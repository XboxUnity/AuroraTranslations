import { find } from './find';
import type { Notices } from './notices';
import type { PageStore } from './pageStore';

/** A closed notice comes back after this long, while changes are not saved as files. */
const BACK_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Says that the changes are only in this browser: for every opened translation, until it is closed or
 * the source files are saved.
 */
export function setUpUnsavedNotice(root: ParentNode, store: PageStore, notices: Notices): void {
  let closedAt: number | null = null;
  let unsaved = false;
  const show = () => notices.set('unsaved', store.document !== null && closedAt === null);
  const close = () => {
    closedAt = Date.now();
    show();
  };
  find(root, '#unsaved-close').addEventListener('click', close);
  find(root, '#unsaved-save').addEventListener('click', () => find(root, '#download-zip').click());
  store.subscribe((replaced) => {
    const saved = !replaced && unsaved && !store.unsaved;
    unsaved = store.unsaved;
    if (replaced) {
      closedAt = null;
    } else if (saved) {
      closedAt = Date.now();
    } else if (unsaved && closedAt !== null && Date.now() - closedAt > BACK_AFTER_MS) {
      closedAt = null;
    }
    show();
  });
}
