/** Arabic, Farsi, Hebrew (also under its old code) and Urdu, with or without a region. */
const RIGHT_TO_LEFT = /^(ar|fa|he|iw|ur)([-_]|$)/i;

/** A letter of a script that is written right to left, among those of the languages above. */
const RIGHT_TO_LEFT_LETTER = /(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** The direction of a translation's texts, given its language code. */
export function textDirection(code: string): 'rtl' | 'auto' {
  if (RIGHT_TO_LEFT.test(code.trim())) {
    return 'rtl';
  }
  return 'auto';
}

/**
 * The direction of one text. In a right-to-left translation, a text without such a letter, such as
 * English that is left as it was, would be reordered if it were written right to left.
 */
export function directionOf(text: string, translation: 'rtl' | 'auto'): 'rtl' | 'ltr' | 'auto' {
  if (translation === 'auto') {
    return 'auto';
  }
  if (text === '' || RIGHT_TO_LEFT_LETTER.test(text)) {
    return 'rtl';
  }
  return 'ltr';
}
