import type { Details } from '../core/details';
import { isSameName } from './continuedCredit';
import type { PublishedTranslation } from './publishedTranslation';

/** The names a translator goes by: the one in the lists and, when it differs, the one Aurora shows. */
function names(details: Details): string[] {
  return [details.translator, details.credit ?? ''].filter((name) => name.trim() !== '');
}

/**
 * The published translation of the same version, language code and translator. Null when there is
 * none, and when there is more than one, so that none is guessed.
 */
export function matchingPublished(list: PublishedTranslation[], details: Details): PublishedTranslation | null {
  const own = names(details);
  const found = list.filter(
    (entry) =>
      entry.version === details.version &&
      isSameName(entry.details.code, details.code) &&
      names(entry.details).some((name) => own.some((other) => isSameName(name, other))),
  );
  const [only, second] = found;
  if (only === undefined || second !== undefined) {
    return null;
  }
  return only;
}
