import { hasFlags } from './versions';

/** What the dialog of the details is called for a translation for `version`. */
export function detailsName(version: string): string {
  if (hasFlags(version)) {
    return 'Details and flag';
  }
  return 'Details';
}
