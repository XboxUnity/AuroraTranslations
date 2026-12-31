import type { LoadContext } from '../loadContext';
import type { PageDocument } from '../pageDocument';
import type { PublishedSite } from './publishedSite';

export interface PublishedParts {
  context: LoadContext;
  site: PublishedSite;
  /** Opens a translation the way every other one is opened. */
  open: (name: string, load: () => Promise<PageDocument>) => Promise<void>;
  /** Upgrades the translation that `load` gets to the newest version. */
  upgrade: (name: string, load: () => Promise<PageDocument>) => void;
}
