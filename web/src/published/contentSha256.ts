import type { Source } from '../core/source';
import { sha256Hex } from './sha256Hex';

/**
 * A SHA-256 of what a translation says: its texts, details and flag, always in the same order. Two
 * packs that say the same have the same one, however they were built. Null where the browser does
 * not offer SHA-256.
 */
export function contentSha256({ strings, details, flag }: Source): Promise<string | null> {
  const texts = [...strings].sort(([one], [other]) => {
    if (one < other) {
      return -1;
    }
    if (one > other) {
      return 1;
    }
    return 0;
  });
  const { language, displayName, code, translator, credit = '', version, source = '' } = details;
  const content = [texts, [language, displayName, code, translator, credit, version, source], [...flag]];
  return sha256Hex(new TextEncoder().encode(JSON.stringify(content)));
}
