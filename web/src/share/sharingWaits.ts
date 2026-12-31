import type { Details } from '../core/details';
import type { Problem } from '../core/problem';
import type { SharingWait } from './sharingWait';

const IN_LIST = 'Fix the errors under Problems to share it.';

/** "a", "a and b" or "a, b and c". */
function joined(parts: string[]): string {
  const [last = ''] = parts.slice(-1);
  if (parts.length < 2) {
    return last;
  }
  return `${parts.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * Why a translation for a version whose list of problems shows only what its file needs cannot be
 * shared: the download list shows more. `listed` counts the errors in that list.
 */
export function sharingWaits(details: Details, folder: string, listed: number, errors: Problem[]): SharingWait {
  const [first] = errors;
  if (first === undefined) {
    return { reason: '', inDetails: false };
  }
  const missing = [
    ['the language code', details.code],
    ['the language', details.language],
    ["the language's own name", details.displayName],
    ['the translator', details.translator],
  ]
    .filter(([, value]) => value === '')
    .map(([words]) => words as string);
  // The folder name follows from the code and the translator, so it is only asked for on its own.
  if (folder === '' && details.code !== '' && details.translator !== '') {
    missing.push('the folder name');
  }
  if (missing.length > 0) {
    return { reason: `To share it, fill in ${joined(missing)} under Details.`, inDetails: true };
  }
  if (listed > 0) {
    return { reason: IN_LIST, inDetails: false };
  }
  return { reason: first.message, inDetails: false };
}
