import { errorMessage } from './errorMessage';
import { setUpFileDrop } from './fileDrop';
import type { FileSelection } from './fileSelection';
import { find } from './find';
import { offerLanguages } from './languageChoice';
import { languageWithCode, loadsConsoleLanguagesOnly } from './languageList';
import { loadFile, loadParts, loadSource, newTranslation } from './loadDocument';
import { OpenElsewhereError } from './openElsewhereError';
import type { OpenedFile } from './openedFile';
import type { OpenOptions } from './openOptions';
import { OpeningCancelled } from './openingCancelled';
import type { OpeningParts } from './openingParts';
import type { PageDocument } from './pageDocument';
import { replacesEntered } from './replacesEntered';
import { sortFiles } from './sortFiles';

async function read(file: File): Promise<OpenedFile> {
  try {
    return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  } catch (error) {
    throw new Error(`${file.name}: the file cannot be read (${errorMessage(error)}).`, { cause: error });
  }
}

async function readIfChosen(file: File | null): Promise<OpenedFile | null> {
  if (file === null) {
    return null;
  }
  return read(file);
}

/**
 * Connects the ways of opening a translation: choosing files, dropping them and starting anew.
 * Returns how a translation from elsewhere is opened the same way.
 */
export function setUpOpening(
  root: ParentNode,
  parts: OpeningParts,
): (name: string, load: () => Promise<PageDocument>, options?: OpenOptions) => Promise<void> {
  const { context, store, confirmDialog, flagChoices, keeper, openedCount } = parts;
  const progress = (message: string) => {
    const failed = false;
    parts.report(message, failed);
  };
  const failure = (error: unknown) => {
    console.error(error);
    const failed = true;
    if (error instanceof OpenElsewhereError) {
      parts.report(error.message, failed, error.action);
      return;
    }
    parts.report(errorMessage(error), failed);
  };

  // Requests are numbered so that a slow one never replaces what was asked for after it. Only a
  // file that could be read counts: a broken one neither cancels a load nor an open question.
  let requestCount = 0;
  let latestRead = 0;
  // Reading happens before the question, so a broken file never asks to throw work away.
  const openDocument = async (name: string, load: () => Promise<PageDocument>, options: OpenOptions = {}) => {
    requestCount += 1;
    const request = requestCount;
    parts.asked();
    progress(`Opening ${name}...`);
    try {
      const document = await load();
      if (request < latestRead) {
        return;
      }
      latestRead = request;
      // The translation being left is written first, which tells whether the browser keeps it.
      await keeper.flush();
      if (request !== latestRead) {
        return;
      }
      // What is kept in the browser is not lost when an upgrade of it takes its place.
      if (store.unsaved && !(options.keepsOld === true && !keeper.failed)) {
        let question = `You have changes that are not saved. Opening "${document.fileName}" loses them.`;
        let agree = 'Open and lose the changes';
        if (!keeper.failed) {
          question =
            `Your changes are not saved as files. Opening "${document.fileName}" closes this translation. ` +
            'A copy stays in this browser, where you can continue it.';
          agree = 'Open it';
        }
        const discard = await confirmDialog.ask(question, agree);
        if (request !== latestRead) {
          return;
        }
        if (!discard) {
          progress(`${document.fileName} was not opened. Your work is kept.`);
          return;
        }
      }
      store.open(document);
      // The screen shows what was opened.
      progress('');
    } catch (error) {
      if (error instanceof OpeningCancelled) {
        progress(error.message);
      } else {
        failure(error);
      }
    } finally {
      // A kept translation that was claimed and then not opened is free again.
      keeper.releaseOthers();
    }
  };

  const addToOpen = async (name: string, detailsFile: File | null, flagFile: File | null) => {
    const target = openedCount();
    let stillNewestFlag = () => true;
    if (flagFile !== null) {
      stillNewestFlag = flagChoices.start();
    }
    progress(`Opening ${name}...`);
    const notAdded = `${name} was not added. Your work is kept.`;
    try {
      const open = store.document;
      if (open === null) {
        throw new Error(`${name}: choose your strings.xml together with it, or open a translation first.`);
      }
      const saved = await loadParts(
        context,
        open.source.details.version,
        await readIfChosen(detailsFile),
        await readIfChosen(flagFile),
      );
      // The translation may have changed while the files were read.
      const current = store.document;
      if (current === null || target !== openedCount()) {
        progress(notAdded);
        return;
      }
      if (!stillNewestFlag()) {
        saved.flag = null;
      }
      // A flag that was looked up is not one that was entered.
      let entered = current.source;
      if (current.opened?.foundFlag === entered.flag) {
        entered = { ...entered, flag: new Uint8Array() };
      }
      if (replacesEntered(entered, saved)) {
        const replace = await confirmDialog.ask(
          `"${name}" replaces what you have entered for this translation.`,
          'Replace them',
        );
        if (!replace || target !== openedCount()) {
          progress(notAdded);
          return;
        }
      }
      store.addSaved(saved);
      parts.partsAdded();
      progress(`Added ${name}.`);
    } catch (error) {
      failure(error);
    }
  };

  const openFiles = (files: File[]) => {
    let selection: FileSelection<File>;
    try {
      selection = sortFiles(files);
    } catch (error) {
      failure(error);
      return;
    }
    const name = files.map((file) => file.name).join(', ');
    switch (selection.kind) {
      case 'file': {
        const { file } = selection;
        void openDocument(name, async () => {
          const { name: fileName, bytes } = await read(file);
          return loadFile(context, fileName, bytes);
        });
        break;
      }
      case 'source': {
        const { strings, details, flag } = selection;
        void openDocument(name, async () =>
          loadSource(context, await read(strings), await readIfChosen(details), await readIfChosen(flag)),
        );
        break;
      }
      case 'parts':
        void addToOpen(name, selection.details, selection.flag);
        break;
    }
  };

  const input = find<HTMLInputElement>(root, '#open-input');
  find(root, '#open-button').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    if (files.length > 0) {
      openFiles(files);
    }
    // So that choosing the same file again is noticed.
    input.value = '';
  });
  setUpFileDrop(openFiles);
  const newVersion = find<HTMLSelectElement>(root, '#new-version');
  const newLanguage = find<HTMLSelectElement>(root, '#new-language');
  const newDialog = find<HTMLDialogElement>(root, '#new-translation');
  const offer = () => {
    offerLanguages(newLanguage, newVersion.value);
    find(root, '#new-language-note').hidden = !loadsConsoleLanguagesOnly(newVersion.value);
  };
  newVersion.addEventListener('change', offer);
  find(root, '#start-new').addEventListener('click', () => {
    newDialog.returnValue = '';
    newLanguage.value = '';
    offer();
    newDialog.showModal();
  });
  newDialog.addEventListener('close', () => {
    const language = languageWithCode(newLanguage.value);
    if (newDialog.returnValue === 'start' && language !== undefined) {
      const version = newVersion.value;
      void openDocument(`a new translation for ${version}`, () => newTranslation(context, version, language));
    }
  });
  return openDocument;
}
