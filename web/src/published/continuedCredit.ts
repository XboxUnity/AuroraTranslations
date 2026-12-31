import type { PublishedOrigin } from './publishedOrigin';

/** What stands between the names of a credit. */
const NAME_SEPARATOR = ',';

/** The same name, however its letters are cased. */
export function isSameName(one: string, other: string): boolean {
  return one.trim().toLowerCase() === other.trim().toLowerCase();
}

/** The same person, however the name's letters are cased. */
export function isSameTranslator(translator: string, origin: PublishedOrigin): boolean {
  return isSameName(translator, origin.translator);
}

/**
 * The name for Aurora to show. Someone else who continues a translation is named first, and those
 * it is based on stay after them, each named once.
 */
export function continuedCredit(translator: string, origin: PublishedOrigin): string | undefined {
  if (isSameTranslator(translator, origin)) {
    return origin.credit;
  }
  const original = origin.credit ?? origin.translator;
  const name = translator.trim();
  if (name === '') {
    return original;
  }
  const others = original
    .split(NAME_SEPARATOR)
    .map((other) => other.trim())
    .filter((other) => !isSameName(other, name));
  return [name, ...others].join(`${NAME_SEPARATOR} `);
}
