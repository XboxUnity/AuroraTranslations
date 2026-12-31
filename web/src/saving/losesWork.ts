import type { SavedWork } from './savedWork';

type Kept = Pick<SavedWork, 'unsaved' | 'source' | 'english' | 'finished'>;

/**
 * Whether deleting `work` loses anything: it has changes that were not exported as source files, and
 * is more than the English it started from.
 */
export function losesWork({ unsaved, source, english, finished }: Kept): boolean {
  if (!unsaved) {
    return false;
  }
  const { language, displayName, code, translator, credit = '', source: link = '' } = source.details;
  const texts = new Map(english);
  return (
    source.flag.length > 0 ||
    (finished ?? []).length > 0 ||
    [language, displayName, code, translator, credit, link].some((value) => value !== '') ||
    source.strings.some(([name, text]) => texts.get(name) !== text)
  );
}
