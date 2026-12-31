import type { Texts } from './texts';

/** The names of the English texts that have something to translate. */
export type CountedNames = (english: Texts) => ReadonlySet<string>;
