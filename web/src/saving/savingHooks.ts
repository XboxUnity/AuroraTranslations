import type { PageDocument } from '../pageDocument';
import type { KeeperState } from './keeperState';
import type { SavedSummary } from './savedSummary';
import type { SavedWork } from './savedWork';

/** What keeping the work asks of the page. */
export interface SavingHooks {
  /** What the list shows about the work, beyond its name. */
  summarize: (work: SavedWork) => Partial<SavedSummary>;
  /** Called when the translation chosen in the list is already the open one. */
  showOpen: () => void;
  /** Downloads the source files of the open translation. */
  downloadOpen: () => void;
  /** Downloads the source files of one that is kept. */
  download: (work: SavedWork) => void;
  /** The newest Aurora version there is, which kept translations can be upgraded to. */
  latest: () => string;
  /** Upgrades the kept translation that `load` gets. */
  upgrade: (name: string, load: () => Promise<PageDocument>) => void;
  /** Called with every change of how the work is kept. */
  changed: (state: KeeperState) => void;
  /** Called before the open translation is closed because another tab opens it. */
  leaving: () => void;
  /** Called with the kept translations whenever they are listed, newest first. */
  listed: (summaries: SavedSummary[]) => void;
}
