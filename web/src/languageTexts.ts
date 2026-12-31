// The texts in which Aurora reads which language a pack is for.
export const CODE_TEXT = 'DynamicStrings.IDS_LOCALE_ID';
export const OWN_NAME_TEXT = 'DynamicStrings.IDS_LOCALE_TEXT';

/** How the code is written in its text. Real packs have it in upper case. */
export function writtenCode(code: string): string {
  return code.toUpperCase();
}
