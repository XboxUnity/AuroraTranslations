import { errorMessage } from './errorMessage';
import type { Details } from './core/details';
import type { FoundFlag } from './foundFlag';
import { detailsForLanguage } from './languageChoice';
import type { LanguageEntry } from './languageEntry';
import { CODE_TEXT, OWN_NAME_TEXT, writtenCode } from './languageTexts';
import type { LoadContext } from './loadContext';
import type { OpenAnswer } from './openAnswer';
import type { OpenContext } from './openContext';
import type { OpenedFile } from './openedFile';
import type { OpenedNotes } from './openedNotes';
import { OpeningCancelled } from './openingCancelled';
import type { PageDocument } from './pageDocument';
import { parseDetails } from './parseDetails';
import type { SavedParts } from './savedParts';
import { usualCode } from './usualCode';
import { detailsName } from './detailsName';
import { hasPacks } from './versions';

const VERSION_NUMBER = /^\d+(\.\d+)*$/;

export async function readEnglish(context: LoadContext, file: string, version: string): Promise<[string, string][]> {
  if (!VERSION_NUMBER.test(version)) {
    throw new Error(`${file}: "${version}" is not an Aurora version.`);
  }
  let xml: Uint8Array;
  try {
    xml = await context.fetchEnglish(version);
  } catch (error) {
    throw new Error(`${file}: ${errorMessage(error)}`, { cause: error });
  }
  return context.core.readStrings(`${version}/EN-US.xml`, xml);
}

/** Reads the translation a file holds, asking about what it does not say by itself. */
async function read(context: OpenContext, fileName: string, bytes: Uint8Array): Promise<PageDocument> {
  const items = context.core.listOpen(fileName, bytes);
  const [first] = items;
  if (first === undefined) {
    throw new Error(`${fileName}: there is no translation in this file that can be opened.`);
  }
  let chosen: OpenAnswer;
  if (items.length === 1 && first.version !== null && first.isVersionCertain) {
    chosen = { index: 0, version: first.version };
  } else {
    const answer = await context.choose(fileName, items, context.versions());
    if (answer === null) {
      throw new OpeningCancelled(fileName);
    }
    chosen = answer;
  }
  const { index, version } = chosen;
  const english = await readEnglish(context, fileName, version);
  const { source, notes } = context.core.openFile(fileName, bytes, index, version, english);
  // A code that was read from the texts is written there in upper case.
  if (items[index]?.kind === 'xml') {
    source.details = { ...source.details, code: usualCode(source.details.code) };
  }
  return { fileName, english, source, fromFiles: true, opened: { notes } };
}

/** Puts in a flag that is missing, and says what is left to fill in. */
export async function complete(context: Pick<OpenContext, 'core' | 'findFlag'>, document: PageDocument): Promise<PageDocument> {
  const { source } = document;
  const { code, translator, version } = source.details;
  const notes = [...(document.opened?.notes ?? [])];
  const opened: OpenedNotes = { notes };
  let { flag } = source;
  // Aurora 0.1 and 0.2 show no flag.
  if (hasPacks(version) && !context.core.isUsableFlag(flag)) {
    flag = new Uint8Array();
    let missing = 'No flag was found for it, so choose one under Details and flag.';
    let found: FoundFlag | null = null;
    if (code !== '') {
      try {
        found = await context.findFlag(code, version);
        if (found !== null && !context.core.isUsableFlag(found.flag)) {
          console.warn(`The flag of ${found.name} cannot be used.`);
          found = null;
        }
      } catch (error) {
        console.error(error);
        missing = `No flag could be looked up (${errorMessage(error)}), so choose one under Details and flag.`;
      }
    }
    if (found === null) {
      notes.push(missing);
    } else {
      flag = found.flag;
      opened.foundFlag = flag;
      notes.push(`It had no flag, so the flag of ${found.name} is used. You can change it under Details and flag.`);
    }
  }
  const empty = [];
  if (code === '') {
    empty.push('the language');
  }
  if (translator === '' && hasPacks(version)) {
    empty.push('the translator');
  }
  if (empty.length > 0) {
    notes.push(`Still to fill in under ${detailsName(version)}: ${empty.join(' and ')}.`);
  }
  return { ...document, source: { ...source, flag }, opened };
}

/** Opens a dropped or chosen file with a translation in it, of any kind. */
export async function loadFile(context: OpenContext, fileName: string, bytes: Uint8Array): Promise<PageDocument> {
  return complete(context, await read(context, fileName, bytes));
}

/** Reads a saved details.json and flag.png for texts of the given version. */
export async function loadParts(
  context: LoadContext,
  version: string,
  detailsFile: OpenedFile | null,
  flagFile: OpenedFile | null,
): Promise<SavedParts> {
  const parts: SavedParts = { details: null, flag: null };
  if (detailsFile !== null) {
    parts.details = parseDetails(detailsFile.name, detailsFile.bytes);
    if (parts.details.version !== version) {
      throw new Error(
        `${detailsFile.name}: it is for Aurora ${parts.details.version}, but the texts are for Aurora ${version}.`,
      );
    }
  }
  if (flagFile !== null) {
    parts.flag = await context.readFlag(flagFile.name, flagFile.bytes);
  }
  return parts;
}

/** Opens saved source files. Without details.json and flag.png, those are left to fill in. */
export async function loadSource(
  context: OpenContext,
  stringsFile: OpenedFile,
  detailsFile: OpenedFile | null,
  flagFile: OpenedFile | null,
): Promise<PageDocument> {
  const document = await read(context, stringsFile.name, stringsFile.bytes);
  const parts = await loadParts(context, document.source.details.version, detailsFile, flagFile);
  const details = parts.details ?? document.source.details;
  const flag = parts.flag ?? document.source.flag;
  return complete(context, { ...document, source: { ...document.source, details, flag } });
}

/** The English texts to translate to `language`, with what the choice of it already says filled in. */
export async function newTranslation(
  context: LoadContext,
  version: string,
  language: LanguageEntry,
): Promise<PageDocument> {
  const fileName = `New translation for ${version}`;
  const english = await readEnglish(context, fileName, version);
  const empty: Details = { language: '', displayName: '', code: '', translator: '', version };
  const details = { ...empty, ...detailsForLanguage(empty, language) };
  const filled = new Map([[CODE_TEXT, writtenCode(details.code)]]);
  if (details.displayName !== '') {
    filled.set(OWN_NAME_TEXT, details.displayName);
  }
  const strings = english.map(([name, text]): [string, string] => [name, filled.get(name) ?? text]);
  // Nothing is finished until the translator says so.
  const finished: string[] = [];
  return { fileName, english, source: { details, strings, flag: new Uint8Array() }, finished };
}
