import type { Core } from '../core/core';
import type { PageDocument } from '../pageDocument';
import type { PageStore } from '../pageStore';
import { asPublished } from './asPublished';
import { contentSha256 } from './contentSha256';

/**
 * Keeps with the work what was shared of it, so that its publication is not taken for someone
 * else's newer version. `shared` is the translation as it was shared, `opening` when it was open.
 */
export async function keepShared(
  core: Core,
  store: PageStore,
  shared: PageDocument,
  opening: number,
): Promise<void> {
  if (shared.published === undefined) {
    return;
  }
  const content = asPublished(core, shared);
  if (content === null) {
    return;
  }
  const sharedSha256 = await contentSha256(content);
  if (sharedSha256 !== null && opening === store.openCount) {
    store.updatePublished({ sharedSha256 });
  }
}
