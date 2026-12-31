import { LIST_PATH, parsePublished, parseUsuallySame, parseVersions } from './parsePublished';
import type { PublishedFile } from './publishedFile';
import type { PublishedPacks } from './publishedPacks';
import type { PublishedTranslation } from './publishedTranslation';

const NOT_FOUND = 404;

/** Gets a file from next to the page, asking the server whether the browser's copy is still current. */
function fetchCurrent(path: string, signal: AbortSignal | null): Promise<Response> {
  return fetch(new URL(path, document.baseURI), { cache: 'no-cache', signal });
}

/** Where a published file is, next to the page. */
function packPath({ version, file }: PublishedFile): string {
  return `${version}/${file}`;
}

/** The full address of a published file, for a link to it. */
export function packAddress(entry: PublishedFile): string {
  return new URL(packPath(entry), document.baseURI).href;
}

/** What is published next to the page: the list and the packs. */
export class PublishedSite {
  /** The packs fetched since the list was last loaded. */
  #got = new Map<string, Promise<Uint8Array>>();
  #versions: string[] = [];

  /** The Aurora versions that the list loaded last names. */
  get versions(): string[] {
    return this.#versions;
  }

  /** Null when the site has no list, which is normal for the page run from its source. */
  async list(signal: AbortSignal | null = null): Promise<PublishedTranslation[] | null> {
    const content = await this.#listFile(signal);
    let list: PublishedTranslation[] | null = null;
    if (content !== null) {
      list = parsePublished(content);
      this.#versions = parseVersions(content);
    }
    // A pack fetched before may not be the one this list is about.
    this.#got.clear();
    return list;
  }

  /** The texts of `version` usually left in English. Null when the site has no list. */
  async usuallySame(version: string): Promise<string[] | null> {
    const content = await this.#listFile(null);
    if (content === null) {
      return null;
    }
    return parseUsuallySame(content, version);
  }

  async #listFile(signal: AbortSignal | null): Promise<string | null> {
    const response = await fetchCurrent(LIST_PATH, signal);
    if (response.status === NOT_FOUND) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`${LIST_PATH}: the server answered ${response.status}.`);
    }
    const content = await response.text();
    // A development server answers with the page itself for a file it does not have.
    if (content.trimStart().startsWith('<')) {
      return null;
    }
    return content;
  }

  /** A published pack, fetched once for each time the list is loaded. */
  readonly pack: PublishedPacks = (entry) => {
    const path = packPath(entry);
    let pack = this.#got.get(path);
    if (pack === undefined) {
      pack = this.download(entry).catch((error: unknown) => {
        // Tried again the next time.
        if (this.#got.get(path) === pack) {
          this.#got.delete(path);
        }
        throw error;
      });
      this.#got.set(path, pack);
    }
    return pack;
  };

  /** The pack that is published now. */
  async download(entry: PublishedFile, signal: AbortSignal | null = null): Promise<Uint8Array> {
    const path = packPath(entry);
    const response = await fetchCurrent(path, signal);
    if (!response.ok) {
      throw new Error(`${path} could not be downloaded (the server answered ${response.status}).`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }
}
