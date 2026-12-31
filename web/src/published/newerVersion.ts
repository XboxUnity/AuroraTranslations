import type { Core } from '../core/core';
import type { PageDocument } from '../pageDocument';
import { asPublished } from './asPublished';
import { contentSha256 } from './contentSha256';
import type { NewerResult } from './newerResult';
import type { PublishedSite } from './publishedSite';

/**
 * Compares the published translation that the work started from with what it said then, what the
 * work says now and what was last shared. Throws when it cannot be checked.
 */
export async function newerVersion(
  site: PublishedSite,
  core: Core,
  document: PageDocument,
  signal: AbortSignal | null,
): Promise<NewerResult> {
  const none: NewerResult = { kind: 'none' };
  const { published, source, english } = document;
  // Work from the translator's own files did not start from a published pack.
  if (published === undefined || (published.contentSha256 === undefined && published.sha256 === undefined)) {
    return none;
  }
  const { version } = source.details;
  const { folder } = published;
  const list = await site.list(signal);
  const entry = list?.find((each) => each.version === version && each.folder === folder);
  if (entry === undefined) {
    throw new Error(`${version}/${folder} is not in the list of published translations.`);
  }
  const bytes = await site.download(entry, signal);
  const current = await contentSha256(core.openPack(entry.file, bytes, english));
  if (current === null || current === published.contentSha256) {
    return none;
  }
  const start: NewerResult = { kind: 'start', contentSha256: current };
  // Without a hash of the content, what it started from is not known.
  if (published.contentSha256 === undefined || current === published.sharedSha256) {
    return start;
  }
  const own = asPublished(core, document);
  if (own !== null && current === (await contentSha256(own))) {
    return start;
  }
  return { kind: 'newer', entry };
}
