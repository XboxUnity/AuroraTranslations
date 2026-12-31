import { find } from './find';
import type { Notices } from './notices';
import type { PageStore } from './pageStore';
import { isOlder } from './versions';

/**
 * Says above the page what opening a file found missing or repaired, and offers the upgrade of an
 * old one, until it is closed or another translation is opened.
 */
export function setUpOpenedNotice(
  root: ParentNode,
  store: PageStore,
  notices: Notices,
  latest: () => string,
  actions: { upgrade: () => void; details: () => void },
): void {
  const box = find(root, '#opened-notice');
  const upgrade = find<HTMLButtonElement>(root, '#opened-upgrade');
  const details = find<HTMLButtonElement>(root, '#opened-details');
  upgrade.addEventListener('click', () => actions.upgrade());
  details.addEventListener('click', () => actions.details());
  find(root, '#opened-close').addEventListener('click', () => notices.set('opened', false));
  store.subscribe((replaced) => {
    if (!replaced) {
      return;
    }
    const document = store.document;
    if (document?.opened === undefined) {
      notices.set('opened', false);
      return;
    }
    const { notes } = document.opened;
    const { version } = document.source.details;
    const newest = latest();
    const older = isOlder(version, newest);
    upgrade.hidden = !older;
    upgrade.textContent = `Upgrade to Aurora ${newest}`;
    details.hidden = notes.length === 0;
    const parts: HTMLElement[] = [];
    if (older) {
      const words = window.document.createElement('p');
      words.textContent = `${document.fileName} is for Aurora ${version}. Aurora ${newest} is the latest.`;
      parts.push(words);
    }
    if (notes.length > 0) {
      const list = window.document.createElement('ul');
      list.append(
        ...notes.map((note) => {
          const item = window.document.createElement('li');
          item.textContent = note;
          return item;
        }),
      );
      parts.push(list);
    }
    box.replaceChildren(...parts);
    notices.set('opened', parts.length > 0);
  });
}
