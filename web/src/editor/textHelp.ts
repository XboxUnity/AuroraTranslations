import { CREDIT_TEXT } from './creditTextName';
import { findPlaceholders } from './findPlaceholders';
import type { PlaceholderHelp } from './placeholderHelp';
import type { TextHelpContent } from './textHelpContent';

const LIST_SUFFIX = '.ItemsText';
const PERCENT_SIGN = '%%';
const TEXT_CONVERSIONS = 'csCS';
const WHOLE_NUMBER_CONVERSIONS = 'diouxX';
const DECIMAL_CONVERSIONS = 'eEfFgGaA';

const CREDIT_NOTE =
  'Write who made this translation, in your language, such as "Translated by" and your name. Aurora shows it on its About screen. ' +
  'You can also leave it empty and mark it finished.';
const PERCENT_NOTE = 'This shows one % sign. Keep both.';
const LIST_NOTE =
  'This is a list with one choice per line. Translate each line, and keep the same number of lines in the same order.';
const BREAKS_NOTE = 'The line breaks are part of how it looks. Keep about the same.';
const SPACES_NOTE = 'The spaces at the start or end are needed. Keep them.';

function meaning(placeholder: string): string {
  const conversion = placeholder.slice(-1);
  if (TEXT_CONVERSIONS.includes(conversion)) {
    return 'a name or other text';
  }
  if (WHOLE_NUMBER_CONVERSIONS.includes(conversion)) {
    return 'a whole number';
  }
  if (DECIMAL_CONVERSIONS.includes(conversion)) {
    return 'a number with decimals';
  }
  return 'a value';
}

/** What to tell about the text `name`, whose English is `english`, or `null` when it has none. */
export function textHelp(name: string, english: string | null): TextHelpContent {
  const help: TextHelpContent = { placeholders: [], notes: [] };
  if (name === CREDIT_TEXT) {
    help.notes.push(CREDIT_NOTE);
  }
  if (english === null || english.trim() === '') {
    return help;
  }
  for (const placeholder of findPlaceholders(english)) {
    const known = help.placeholders.find((one) => one.placeholder === placeholder);
    if (known === undefined) {
      help.placeholders.push({ placeholder, meaning: meaning(placeholder), count: 1 });
    } else {
      known.count += 1;
    }
  }
  if (english.includes(PERCENT_SIGN)) {
    help.notes.push(PERCENT_NOTE);
  }
  if (name.endsWith(LIST_SUFFIX)) {
    help.notes.push(LIST_NOTE);
  } else if (english.includes('\n')) {
    help.notes.push(BREAKS_NOTE);
  }
  if (english.startsWith(' ') || english.endsWith(' ')) {
    help.notes.push(SPACES_NOTE);
  }
  return help;
}

/** The placeholders that `translation` has less often than the English. */
export function missingPlaceholders(placeholders: PlaceholderHelp[], translation: string): string[] {
  const found = findPlaceholders(translation);
  return placeholders
    .filter(({ placeholder, count }) => found.filter((one) => one === placeholder).length < count)
    .map(({ placeholder }) => placeholder);
}
