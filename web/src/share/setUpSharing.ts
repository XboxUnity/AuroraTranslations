import type { Core } from '../core/core';
import { errorMessage } from '../errorMessage';
import { find } from '../find';
import type { PageDocument } from '../pageDocument';
import type { PageStore } from '../pageStore';
import { saveFile } from '../saveFile';
import { issueUrl } from './issueUrl';

/** More than this does not fit in a GitHub issue. */
const MAX_PASTED = 65_000;

/**
 * Connects the share button and its dialog. Nothing is sent from here: the translator submits on GitHub.
 * `mayShare` is asked first, and can stop it. `handedOut` hears of the translation whose text the
 * translator got, and when it was open.
 */
export function setUpSharing(
  root: ParentNode,
  core: Core,
  store: PageStore,
  mayShare: () => Promise<boolean>,
  handedOut: (shared: PageDocument, opening: number) => Promise<void>,
): void {
  const open = find<HTMLButtonElement>(root, '#share-button');
  const dialog = find<HTMLDialogElement>(root, '#share');
  const paste = find(root, '#share-paste');
  const attach = find(root, '#share-attach');
  const message = find(root, '#share-message');
  const manual = find(root, '#share-manual');
  const area = find<HTMLTextAreaElement>(root, '#share-text');
  const go = find<HTMLButtonElement>(root, '#share-go');
  const file = find<HTMLButtonElement>(root, '#share-file');
  const link = find<HTMLAnchorElement>(root, '#share-link');
  let text = '';
  let fileName = '';
  let shared: { document: PageDocument; opening: number } | null = null;
  const given = () => {
    if (shared !== null) {
      void handedOut(shared.document, shared.opening);
    }
  };

  const say = (words: string, failed: boolean) => {
    message.textContent = words;
    message.classList.toggle('error', failed);
  };

  const long = () => text.length > MAX_PASTED;

  // A second click while the first one is still being answered does nothing.
  let asking = false;
  open.addEventListener('click', async () => {
    if (asking) {
      return;
    }
    asking = true;
    let may: boolean;
    try {
      may = await mayShare();
    } finally {
      asking = false;
    }
    if (!may) {
      return;
    }
    const document = store.document;
    if (document === null) {
      return;
    }
    text = '';
    fileName = `${store.folder}.txt`;
    shared = { document, opening: store.openCount };
    let failure = '';
    try {
      text = core.shareText(document.source, document.english, store.folder);
    } catch (error) {
      console.error(error);
      failure = `The translation cannot be shared: ${errorMessage(error)}`;
    }
    say(failure, failure !== '');
    link.href = issueUrl(document.source.details.language, document.source.details.version);
    link.hidden = true;
    manual.hidden = true;
    file.hidden = true;
    area.value = '';
    paste.hidden = long();
    attach.hidden = !long();
    go.disabled = text === '';
    go.textContent = 'Copy and open GitHub';
    if (long()) {
      go.textContent = 'Save the file and open GitHub';
    }
    dialog.showModal();
  });

  go.addEventListener('click', async () => {
    if (long()) {
      saveFile(fileName, text);
      given();
      const failed = false;
      say(`${fileName} is in your downloads. Add it on the GitHub page.`, failed);
      link.hidden = false;
      link.click();
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      console.error(error);
      const failed = true;
      say('Your browser did not allow copying. Copy all the text below yourself, or save it as a file.', failed);
      area.value = text;
      manual.hidden = false;
      file.hidden = false;
      link.hidden = false;
      area.select();
      return;
    }
    given();
    const failed = false;
    say('Copied. Paste it into the large field on the GitHub page, then submit.', failed);
    // Shown as well, for a browser that did not open the page by itself.
    link.hidden = false;
    link.click();
  });

  file.addEventListener('click', () => {
    saveFile(fileName, text);
    given();
  });
  // For a translator who copies the shown text themselves.
  area.addEventListener('copy', given);
}
