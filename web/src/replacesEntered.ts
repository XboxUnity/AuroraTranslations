import type { Source } from './core/source';
import type { SavedParts } from './savedParts';

const ENTERED_DETAILS = ['language', 'displayName', 'code', 'translator', 'credit', 'source'] as const;

function sameBytes(first: Uint8Array, second: Uint8Array): boolean {
  return first.length === second.length && first.every((byte, index) => byte === second[index]);
}

/** Whether adding the saved parts would change something the translation already has. */
export function replacesEntered(source: Source, parts: SavedParts): boolean {
  const { details, flag } = parts;
  const detailReplaced =
    details !== null &&
    ENTERED_DETAILS.some((key) => (source.details[key] ?? '') !== '' && source.details[key] !== details[key]);
  const flagReplaced = flag !== null && source.flag.length > 0 && !sameBytes(source.flag, flag);
  return detailReplaced || flagReplaced;
}
