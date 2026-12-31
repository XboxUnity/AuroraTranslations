import type { LoadContext } from '../loadContext';
import type { PageStore } from '../pageStore';
import type { PublishedSite } from '../published/publishedSite';
import type { WorkStore } from '../saving/workStore';
import type { SuggestionSettings } from './suggestionSettings';

/** What finding and reading other translations needs from the page. */
export interface SuggestionParts {
  store: PageStore;
  works: WorkStore;
  /** The id the open translation is kept under, or `null`. */
  openId: () => string | null;
  context: LoadContext;
  site: PublishedSite;
  settings: SuggestionSettings;
}
