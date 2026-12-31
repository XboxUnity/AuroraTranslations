import type { PublishedTranslation } from './publishedTranslation';

/** What names one published file. */
export type PublishedFile = Pick<PublishedTranslation, 'version' | 'file'>;
