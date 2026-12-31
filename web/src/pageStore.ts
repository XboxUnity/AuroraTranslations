import type { Details } from './core/details';
import type { Source } from './core/source';
import { suggestFolderName } from './folderName';
import { CODE_TEXT, OWN_NAME_TEXT, writtenCode } from './languageTexts';
import { sameAsEnglish, withMarks } from './marks';
import type { PageDocument } from './pageDocument';
import { continuedCredit, isSameName, isSameTranslator } from './published/continuedCredit';
import type { PublishedOrigin } from './published/publishedOrigin';
import type { PublishedTranslation } from './published/publishedTranslation';
import type { SavedParts } from './savedParts';
import type { SourceFile } from './sourceFile';

/**
 * `replaced` is true when another document was opened. `changedOutsideEditor` holds the texts the
 * page changed itself, and `markedOutsideEditor` the names it marked as finished, which the editor
 * does not know about.
 */
type Listener = (replaced: boolean, changedOutsideEditor: Source['strings'], markedOutsideEditor: string[]) => void;

/** Once the finished marks are known, the details list those on texts that are the English. */
function listingMarks(document: PageDocument): PageDocument {
  const { finished, source, english } = document;
  if (finished === undefined) {
    return document;
  }
  const details = withMarks(source.details, sameAsEnglish(finished, source.strings, english));
  return { ...document, source: { ...source, details } };
}

/** The state of the page. Everything that changes the open translation goes through here. */
export class PageStore {
  #document: PageDocument | null = null;
  #folder = '';
  #folderTyped = false;
  #unsaved = false;
  #savedFiles = new Set<SourceFile>();
  #listeners: Listener[] = [];
  #openCount = 0;

  get document(): PageDocument | null {
    return this.#document;
  }

  /**
   * How many translations have been opened. A listener may hear of a change to a new one before it
   * hears that it was opened, and can tell by this.
   */
  get openCount(): number {
    return this.#openCount;
  }

  get folder(): string {
    return this.#folder;
  }

  /** True while there are changes that have not been saved as source files. */
  get unsaved(): boolean {
    return this.#unsaved;
  }

  subscribe(listener: Listener): void {
    this.#listeners.push(listener);
  }

  open(document: PageDocument): void {
    this.#document = document;
    this.#openCount += 1;
    const suggested = this.#suggested(document.source.details);
    this.#folder = document.kept?.folder ?? suggested;
    this.#folderTyped = this.#folder !== '' && this.#folder !== suggested;
    this.#unsaved = document.kept?.unsaved ?? document.upgraded ?? false;
    this.#savedFiles.clear();
    const replaced = true;
    this.#notify(replaced);
  }

  /** Lets go of the open translation, whose kept copy the translator deletes. */
  close(): void {
    this.#document = null;
    this.#folder = '';
    this.#unsaved = false;
    this.#savedFiles.clear();
    const replaced = true;
    this.#notify(replaced);
  }

  /**
   * Takes opened files to be the published translation `entry`: they get its folder and translator,
   * and the name they showed stays. Not a change of the translator's, and a folder name that was
   * typed stays as it is. A pack holds no marks, so those of the published translation are added.
   */
  usePublished(entry: PublishedTranslation): void {
    const opened = this.#open();
    if (opened.fromFiles !== true || opened.published !== undefined) {
      return;
    }
    this.addMarks(entry.details.sameAsEnglish ?? []);
    if (this.#folderTyped) {
      return;
    }
    const document = this.#open();
    const before = document.source.details;
    const details = { ...before, translator: entry.details.translator };
    const shown = entry.details.credit;
    if (details.credit === undefined && shown !== undefined && isSameName(before.translator, shown)) {
      details.credit = shown;
    }
    const published: PublishedOrigin = { folder: entry.folder, translator: details.translator, code: details.code };
    if (details.credit !== undefined) {
      published.credit = details.credit;
    }
    this.#document = { ...document, source: { ...document.source, details }, published };
    this.#folder = entry.folder;
    const replaced = false;
    this.#notify(replaced);
  }

  /**
   * Keeps what was found out about the published translation that is being continued. It is no
   * change to the source files.
   */
  updatePublished(found: Pick<PublishedOrigin, 'contentSha256' | 'sharedSha256'>): void {
    const document = this.#open();
    if (document.published === undefined) {
      return;
    }
    const published = { ...document.published, ...found };
    if (published.contentSha256 !== undefined) {
      delete published.sha256;
    }
    this.#document = { ...document, published };
    const replaced = false;
    this.#notify(replaced);
  }

  setDetails(changes: Partial<Details>): void {
    const { source } = this.#open();
    const details = { ...source.details, ...changes };
    this.#creditContinued(source.details, details, changes);
    const texts: Source['strings'] = [];
    if (details.code !== source.details.code) {
      texts.push([CODE_TEXT, writtenCode(details.code)]);
    }
    if (details.displayName !== source.details.displayName) {
      texts.push([OWN_NAME_TEXT, details.displayName]);
    }
    if (details.credit === '') {
      delete details.credit;
    }
    if (details.source === '') {
      delete details.source;
    }
    if (!this.#folderTyped) {
      this.#folder = this.#suggested(details);
    }
    const { strings, changed } = this.#merge(texts);
    this.#change({ details, strings }, changed);
  }

  /** Marks as finished those of `names` whose text is the English. Takes no mark away. */
  addMarks(names: string[]): void {
    const document = this.#open();
    const marks = sameAsEnglish(names, document.source.strings, document.english);
    if (marks.length === 0) {
      return;
    }
    const { finished, source } = document;
    if (finished === undefined) {
      const listed = sameAsEnglish([...(source.details.sameAsEnglish ?? []), ...marks], source.strings, document.english);
      this.#document = { ...document, source: { ...source, details: withMarks(source.details, listed) } };
    } else {
      this.#document = listingMarks({ ...document, finished: [...new Set([...finished, ...marks])] });
    }
    const replaced = false;
    this.#notify(replaced, [], marks);
  }

  /** Puts a saved details.json and flag.png into the open translation. */
  addSaved({ details, flag }: SavedParts): void {
    if (details !== null) {
      const { sameAsEnglish: marks = [], ...entered } = details;
      // An optional detail that the file leaves out is removed.
      this.setDetails({ ...entered, credit: details.credit ?? '', source: details.source ?? '' });
      this.addMarks(marks);
    }
    if (flag !== null) {
      this.setFlag(flag);
    }
  }

  /** Takes over the texts the editor changed. Other texts stay as they are. */
  applyEditorTexts(changes: Source['strings']): void {
    const { strings, changed } = this.#merge(changes);
    if (changed.length > 0) {
      this.#change({ strings });
    }
  }

  /**
   * Keeps the editor's finished marks. Those on texts that are the English are also in the details,
   * so a change to them is a change to the source files.
   */
  setFinished(names: string[]): void {
    const document = this.#open();
    const before = document.finished;
    const marked = listingMarks({ ...document, finished: names });
    this.#document = marked;
    // The first report after opening only says what the marks already are.
    if (before === undefined) {
      return;
    }
    const listed = (details: Details) => JSON.stringify(details.sameAsEnglish ?? []);
    if (listed(marked.source.details) !== listed(document.source.details)) {
      this.#unsaved = true;
      this.#savedFiles.clear();
    }
    if ([...before].sort().join('\n') !== [...names].sort().join('\n')) {
      const replaced = false;
      this.#notify(replaced);
    }
  }

  /** Puts in another English and another set of texts, as loading a newer English file does. */
  replaceTexts(english: Source['strings'], strings: Source['strings']): void {
    this.#document = { ...this.#open(), english };
    this.#change({ strings });
  }

  setFlag(flag: Uint8Array): void {
    this.#change({ flag });
  }

  /** The folder name is not part of the source files, so it does not count as a change to them. */
  setFolder(folder: string): void {
    this.#folder = folder;
    // An emptied name follows the details again.
    this.#folderTyped = folder !== '';
    const replaced = false;
    this.#notify(replaced);
  }

  /** For when the translator leaves the folder name empty. While it is typed in, it stays empty. */
  restoreFolderIfEmpty(): void {
    const details = this.#open().source.details;
    if (this.#folder === '') {
      this.#folder = this.#suggested(details);
      const replaced = false;
      this.#notify(replaced);
    }
  }

  markSaved(file: SourceFile): void {
    const { source } = this.#open();
    this.#savedFiles.add(file);
    const flagSaved = source.flag.length === 0 || this.#savedFiles.has('flag.png');
    if (this.#savedFiles.has('strings.xml') && this.#savedFiles.has('details.json') && flagSaved) {
      this.#unsaved = false;
    }
    const replaced = false;
    this.#notify(replaced);
  }

  /** A translator who updates their own published translation keeps its folder. */
  #suggested(details: Details): string {
    const origin = this.#document?.published;
    if (origin !== undefined && details.code === origin.code && isSameTranslator(details.translator, origin)) {
      return origin.folder;
    }
    return suggestFolderName(details.code, details.translator);
  }

  /** Keeps the name shown in Aurora with the translator's, unless it was typed by hand. */
  #creditContinued(before: Details, details: Details, changes: Partial<Details>): void {
    const origin = this.#document?.published;
    if (origin === undefined || changes.translator === undefined || changes.credit !== undefined) {
      return;
    }
    if (before.credit !== continuedCredit(before.translator, origin)) {
      return;
    }
    const credit = continuedCredit(details.translator, origin);
    if (credit === undefined) {
      delete details.credit;
    } else {
      details.credit = credit;
    }
  }

  #open(): PageDocument {
    if (this.#document === null) {
      throw new Error('No translation is open.');
    }
    return this.#document;
  }

  /** The open texts with `changes` in them, and those of the changes that made a difference. */
  #merge(changes: Source['strings']): { strings: Source['strings']; changed: Source['strings'] } {
    const texts = new Map(this.#open().source.strings);
    const changed = changes.filter(([name, text]) => texts.get(name) !== text);
    for (const [name, text] of changed) {
      texts.set(name, text);
    }
    return { strings: [...texts], changed };
  }

  #change(changes: Partial<Source>, changedOutsideEditor: Source['strings'] = []): void {
    const document = this.#open();
    this.#document = listingMarks({ ...document, source: { ...document.source, ...changes } });
    this.#unsaved = true;
    this.#savedFiles.clear();
    const replaced = false;
    this.#notify(replaced, changedOutsideEditor);
  }

  #notify(replaced: boolean, changedOutsideEditor: Source['strings'] = [], markedOutsideEditor: string[] = []): void {
    for (const listener of this.#listeners) {
      listener(replaced, changedOutsideEditor, markedOutsideEditor);
    }
  }
}
