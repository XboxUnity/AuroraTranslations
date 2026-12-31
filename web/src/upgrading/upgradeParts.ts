import type { LoadContext } from '../loadContext';
import type { PageDocument } from '../pageDocument';
import type { PageStore } from '../pageStore';
import type { PublishedSite } from '../published/publishedSite';
import type { SavingParts } from '../saving/savingParts';
import type { OpenOptions } from '../openOptions';

/** What upgrading works with. */
export interface UpgradeParts {
  context: LoadContext;
  store: PageStore;
  site: PublishedSite;
  saving: SavingParts;
  open: (name: string, load: () => Promise<PageDocument>, options?: OpenOptions) => Promise<void>;
  /** Looks up the flag of a translation that has none, as opening a file does. */
  withFlag: (document: PageDocument) => Promise<PageDocument>;
  /** The newest Aurora version there is. */
  latest: () => string;
  report: (message: string, failed: boolean) => void;
}
