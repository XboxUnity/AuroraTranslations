import type { Details } from './core/details';

/** Those of `names` whose text is the English, sorted and each once, as `sameAsEnglish` lists them. */
export function sameAsEnglish(
  names: string[],
  strings: [string, string][],
  english: [string, string][],
): string[] {
  const texts = new Map(strings);
  const originals = new Map(english);
  return [...new Set(names)].filter((name) => originals.has(name) && texts.get(name) === originals.get(name)).sort();
}

/** `details` with these marks, and without the list when there are none. */
export function withMarks(details: Details, marks: string[]): Details {
  const marked = { ...details, sameAsEnglish: marks };
  if (marks.length === 0) {
    const { sameAsEnglish: _none, ...without } = marked;
    return without;
  }
  return marked;
}
