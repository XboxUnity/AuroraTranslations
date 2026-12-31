import type { PublishedTranslation } from './publishedTranslation';

/** Gets a published pack. */
export type PublishedPacks = (entry: PublishedTranslation) => Promise<Uint8Array>;
