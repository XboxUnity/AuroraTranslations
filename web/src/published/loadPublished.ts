import { readEnglish } from '../loadDocument';
import type { LoadContext } from '../loadContext';
import type { PageDocument } from '../pageDocument';
import type { PublishedOrigin } from './publishedOrigin';
import type { PublishedPacks } from './publishedPacks';
import type { PublishedTranslation } from './publishedTranslation';
import { contentSha256 } from './contentSha256';

/** Opens a published translation. Its details come from the list, which has more than a pack does. */
export async function loadPublished(
  context: LoadContext,
  entry: PublishedTranslation,
  packs: PublishedPacks,
): Promise<PageDocument> {
  const { folder, file: fileName, version, details } = entry;
  const bytes = await packs(entry);
  const english = await readEnglish(context, fileName, version);
  const pack = context.core.openPack(fileName, bytes, english);
  const { strings, flag } = pack;
  const published: PublishedOrigin = { folder, translator: details.translator, code: details.code };
  if (details.credit !== undefined) {
    published.credit = details.credit;
  }
  const hash = await contentSha256(pack);
  if (hash !== null) {
    published.contentSha256 = hash;
  }
  return { fileName, english, source: { details: { ...details }, strings, flag }, published };
}
