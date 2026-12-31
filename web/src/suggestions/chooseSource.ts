import { latestFirst } from '../versions';
import type { Identity } from './identity';
import type { SourceEntry } from './sourceEntry';
import type { SuggestionOrder } from './suggestionOrder';

export const NO_SOURCE = 'none';

/** Translators and languages are written a little differently here and there. */
function plain(words: string): string {
  return words.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function sourceKey({ language, translator, version }: Identity): string {
  return `${plain(language)}|${plain(translator)}|${version}`;
}

/** The other versions, the older ones from the nearest, then the newer ones from the nearest. */
function versionsByNearness(open: string, others: string[]): string[] {
  const all = latestFirst([...new Set([open, ...others])]);
  const at = all.indexOf(open);
  return [...all.slice(at + 1), ...all.slice(0, at).reverse()];
}

const sameLanguage = (one: Identity, other: Identity) => plain(one.language) === plain(other.language);
const sameTranslator = (one: Identity, other: Identity) => plain(one.translator) === plain(other.translator);
const byName = (first: SourceEntry, second: SourceEntry) =>
  first.language.localeCompare(second.language) || first.translator.localeCompare(second.translator);

/** Each translation once: the one kept in this browser rather than the published one. */
function withoutDoubles(entries: SourceEntry[]): SourceEntry[] {
  const unique = new Map<string, SourceEntry>();
  for (const entry of entries) {
    const key = sourceKey(entry);
    const known = unique.get(key);
    if (known === undefined || (known.kept === null && entry.kept !== null)) {
      unique.set(key, entry);
    }
  }
  return [...unique.values()];
}

/** The translations to take texts of `open` from, the one chosen by itself first. */
export function offeredSources(open: Identity, entries: SourceEntry[], order: SuggestionOrder): SourceEntry[] {
  const all = withoutDoubles(entries);
  const versions = versionsByNearness(
    open.version,
    all.map((entry) => entry.version),
  );
  const byVersion = (first: SourceEntry, second: SourceEntry) =>
    versions.indexOf(first.version) - versions.indexOf(second.version);

  const elsewhere = all
    .filter((entry) => sameLanguage(entry, open) && entry.version !== open.version)
    .sort(
      (first, second) =>
        byVersion(first, second) ||
        Number(sameTranslator(second, open)) - Number(sameTranslator(first, open)) ||
        byName(first, second),
    );
  // Of other languages only those the translator works on: there are too many published ones.
  const own = all.filter((entry) => !sameLanguage(entry, open) && entry.kept !== null);
  const here = own.filter((entry) => entry.version === open.version).sort(byName);
  const there = own
    .filter((entry) => entry.version !== open.version)
    .sort((first, second) => byVersion(first, second) || byName(first, second));
  if (order === 'other-languages') {
    return [...here, ...elsewhere, ...there];
  }
  return [...elsewhere, ...here, ...there];
}

/** The same language by somebody else in this version, which is only used when it is picked. */
export function furtherSources(open: Identity, entries: SourceEntry[]): SourceEntry[] {
  return withoutDoubles(entries)
    .filter(
      (entry) => sameLanguage(entry, open) && !sameTranslator(entry, open) && entry.version === open.version,
    )
    .sort(byName);
}

/** Whether it is the language that is being translated to. */
export function isSameLanguage(open: string, entry: SourceEntry): boolean {
  return plain(open) === plain(entry.language);
}

/** The source to show, given what the translator picked, or `null` for none. */
export function pickedSource(
  offered: SourceEntry[],
  further: SourceEntry[],
  picked: string | null,
): SourceEntry | null {
  if (picked === NO_SOURCE) {
    return null;
  }
  return [...offered, ...further].find((entry) => sourceKey(entry) === picked) ?? offered[0] ?? null;
}
