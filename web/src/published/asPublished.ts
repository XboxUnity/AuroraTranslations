import type { Core } from '../core/core';
import type { Source } from '../core/source';
import type { PageDocument } from '../pageDocument';

/**
 * The open translation as it would be read from its pack, which is how it is compared with a
 * published one. Null when no pack can be built from it, so that it equals none.
 */
export function asPublished(core: Core, { fileName, source, english }: PageDocument): Source | null {
  try {
    return core.openPack(fileName, core.buildPack(source), english);
  } catch (error) {
    if (!(error instanceof Error)) {
      throw error;
    }
    console.warn('The open translation cannot be compared with a published one.', error);
    return null;
  }
}
