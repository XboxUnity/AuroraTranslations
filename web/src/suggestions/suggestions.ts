import { readEnglish } from '../loadDocument';
import { errorMessage } from '../errorMessage';
import type { PublishedTranslation } from '../published/publishedTranslation';
import { furtherSources, offeredSources, pickedSource, sourceKey } from './chooseSource';
import type { Identity } from './identity';
import type { LoadedTexts } from './loadedTexts';
import type { Offer } from './offer';
import type { SourceEntry } from './sourceEntry';
import type { SuggestionParts } from './suggestionParts';
import type { SuggestionService } from './suggestionService';

/** The other translations, kept in this browser and published, read as the editor asks for them. */
export class Suggestions implements SuggestionService {
  #parts: SuggestionParts;
  #listeners = new Set<() => void>();
  #published: Promise<PublishedTranslation[]> | null = null;
  #loaded = new Map<string, { savedAt: number; texts: Promise<LoadedTexts> }>();
  #usual = new Map<string, Promise<string[]>>();
  // The kept ones as listed last, to tell whether one of them changed since it was read.
  #savedAt = new Map<string, number>();

  constructor(parts: SuggestionParts) {
    this.#parts = parts;
  }

  async offer(): Promise<Offer> {
    const open = this.#open();
    if (open === null) {
      return { language: '', offered: [], further: [], shown: null, picked: null, failure: null };
    }
    const entries: SourceEntry[] = [];
    const openId = this.#parts.openId();
    let failure: string | null = null;
    try {
      for (const summary of await this.#parts.works.list()) {
        this.#savedAt.set(summary.id, summary.savedAt);
        const { id, language, translator, version } = summary;
        if (id !== openId && language !== undefined && language !== '' && translator !== undefined) {
          entries.push({ language, translator, version, kept: id, published: null });
        }
      }
    } catch (error) {
      console.error(error);
      failure = `The translations kept in this browser could not be listed: ${errorMessage(error)}`;
    }
    try {
      for (const published of await this.#list()) {
        const { language, translator } = published.details;
        entries.push({ language, translator, version: published.version, kept: null, published });
      }
    } catch (error) {
      console.error(error);
      failure = `The published translations could not be listed: ${errorMessage(error)}`;
    }
    const offered = offeredSources(open, entries, this.#parts.settings.order);
    const further = furtherSources(open, entries);
    const picked = this.#parts.settings.picked(sourceKey(open));
    return { language: open.language, offered, further, shown: pickedSource(offered, further, picked), picked, failure };
  }

  texts(entry: SourceEntry): Promise<LoadedTexts> {
    const key = entry.kept ?? sourceKey(entry);
    const savedAt = this.#savedAt.get(key) ?? 0;
    const known = this.#loaded.get(key);
    if (known !== undefined && known.savedAt === savedAt) {
      return known.texts;
    }
    const texts = this.#read(entry).catch((error: unknown) => {
      // Tried again the next time.
      this.#loaded.delete(key);
      throw error;
    });
    this.#loaded.set(key, { savedAt, texts });
    return texts;
  }

  pick(key: string | null): void {
    const open = this.#open();
    if (open !== null) {
      this.#parts.settings.pick(sourceKey(open), key);
    }
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** After the setting about the order changed. */
  changed(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }

  #open(): Identity | null {
    const details = this.#parts.store.document?.source.details;
    if (details === undefined) {
      return null;
    }
    const { language, translator, version } = details;
    return { language, translator, version };
  }

  #list(): Promise<PublishedTranslation[]> {
    this.#published ??= this.#parts.site.list().then(
      (list) => list ?? [],
      (error: unknown) => {
        this.#published = null;
        throw error;
      },
    );
    return this.#published;
  }

  #usuallySame(version: string): Promise<string[]> {
    let names = this.#usual.get(version);
    if (names === undefined) {
      names = this.#parts.site.usuallySame(version).then(
        (list) => list ?? [],
        (error: unknown) => {
          // Only decides which texts left in English count as translated there.
          console.error(error);
          this.#usual.delete(version);
          return [];
        },
      );
      this.#usual.set(version, names);
    }
    return names;
  }

  async #read(entry: SourceEntry): Promise<LoadedTexts> {
    const { context, works, site } = this.#parts;
    let english: [string, string][];
    let strings: [string, string][];
    let marked: string[];
    let code: string;
    if (entry.kept !== null) {
      const work = await works.get(entry.kept);
      if (work === null) {
        throw new Error('It is no longer kept in this browser.');
      }
      english = work.english;
      strings = work.source.strings;
      marked = work.finished ?? work.source.details.sameAsEnglish ?? [];
      code = work.source.details.code;
    } else {
      const published = entry.published as PublishedTranslation;
      const fileName = published.file;
      const pack = await site.pack(published);
      english = await readEnglish(context, fileName, published.version);
      strings = context.core.openPack(fileName, pack, english).strings;
      marked = published.details.sameAsEnglish ?? [];
      code = published.details.code;
    }
    const usual = await this.#usuallySame(entry.version);
    const texts = new Map(strings);
    const translations = new Map<string, string>();
    for (const state of context.core.textStates(english, strings, marked, usual)) {
      const text = texts.get(state.name);
      if (state.translated && text !== undefined) {
        translations.set(state.name, text);
      }
    }
    return { english, translations, code };
  }
}
