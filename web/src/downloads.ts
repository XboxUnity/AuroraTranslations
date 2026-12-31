import type { Core } from './core/core';
import { detailsJson } from './detailsJson';
import { downloadFile } from './downloadFile';
import { errorMessage } from './errorMessage';
import { fileBaseName } from './fileBaseName';
import { find } from './find';
import type { PageDocument } from './pageDocument';
import type { PageStore } from './pageStore';
import type { SourceFile } from './sourceFile';
import { sourceZip } from './sourceZip';
import { hasPacks } from './versions';

/** Connects the download buttons. */
export function setUpDownloads(
  root: ParentNode,
  core: Core,
  store: PageStore,
  report: (message: string, failed: boolean) => void,
  /** Says why no pack can be made of the translation as it is, and shows where. */
  mayExport: () => boolean,
): void {
  const download = (name: string, content: (document: PageDocument) => Uint8Array | string): boolean => {
    const document = store.document;
    if (document === null) {
      return false;
    }
    return downloadFile(name, () => content(document), report);
  };

  const packButton = find<HTMLButtonElement>(root, '#download-pack');
  const tableButton = find<HTMLButtonElement>(root, '#download-table');
  packButton.addEventListener('click', () => {
    const document = store.document;
    if (document !== null && mayExport()) {
      const extension = core.packExtension(document.source.details.version);
      download(`${baseName()}${extension}`, ({ source }) => core.buildPack(source));
    }
  });
  tableButton.addEventListener('click', () => {
    const document = store.document;
    if (document === null || !mayExport()) {
      return;
    }
    const { code, version } = document.source.details;
    let name: string;
    try {
      name = core.tableFileName(code, version);
    } catch (error) {
      console.error(error);
      const failed = true;
      report(errorMessage(error), failed);
      return;
    }
    download(name, ({ source }) => core.buildTable(source));
  });
  // Aurora 0.1 and 0.2 have no packs: a zip to unpack, or the plain text file.
  let shownFor: boolean | null = null;
  store.subscribe(() => {
    const version = store.document?.source.details.version;
    if (version === undefined || hasPacks(version) === shownFor) {
      return;
    }
    shownFor = hasPacks(version);
    tableButton.hidden = shownFor;
    const note = window.document.createElement('span');
    note.className = 'note';
    let words = 'Language pack (.xzp) ';
    note.textContent = 'Try it on your console';
    if (!shownFor) {
      words = 'Language pack (.zip) ';
      note.textContent = 'Unpack it in Aurora\u2019s folder';
    }
    packButton.replaceChildren(words, note);
  });

  const baseName = () => fileBaseName(store.folder, store.document?.source.details.code ?? '');

  const contents: Record<SourceFile, (document: PageDocument) => Uint8Array | string> = {
    'strings.xml': (document) => core.writeStrings(document.source.strings),
    'details.json': (document) => detailsJson(document.source.details),
    'flag.png': (document) => document.source.flag,
  };
  const files = Object.keys(contents) as SourceFile[];
  find(root, '#download-zip').addEventListener('click', () => {
    const made = download(`${baseName()}.zip`, ({ source }) => sourceZip(core, source));
    if (made) {
      // It holds all of them.
      for (const file of files) {
        store.markSaved(file);
      }
    }
  });
  for (const file of files) {
    find(root, `[data-save="${file}"]`).addEventListener('click', () => {
      if (download(file, contents[file])) {
        store.markSaved(file);
      }
    });
  }
}
