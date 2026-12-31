import type { PublishedTranslation } from './publishedTranslation';

/**
 * How what is published now stands to the work: nothing to say, the work's own content and so its
 * new starting point, or something newer from elsewhere.
 */
export type NewerResult =
  | { kind: 'none' }
  | { kind: 'start'; contentSha256: string }
  | { kind: 'newer'; entry: PublishedTranslation };
