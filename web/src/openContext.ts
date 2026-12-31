import type { OpenItem } from './core/openItem';
import type { FoundFlag } from './foundFlag';
import type { LoadContext } from './loadContext';
import type { OpenAnswer } from './openAnswer';

/** What opening a translator's file needs. */
export interface OpenContext extends LoadContext {
  /** The Aurora versions that can be chosen, newest first. */
  versions: () => string[];
  /** Asks what the file does not say by itself. Null when the translator does not want it opened. */
  choose: (file: string, items: OpenItem[], versions: string[]) => Promise<OpenAnswer | null>;
  /** A flag for the language `code` in `version`, or null when there is none. */
  findFlag: (code: string, version: string) => Promise<FoundFlag | null>;
}
