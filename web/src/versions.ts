/** Aurora reads a language pack from this version on. Before it, the download is a zip to unpack. */
const FIRST_PACK_VERSION = '0.3';
/** Aurora runs utility scripts, such as the Language Pack Downloader, from this version on. */
const FIRST_SCRIPT_VERSION = '0.6';

const numbers = new Intl.Collator('en', { numeric: true });

/**
 * The versions there were English texts for when the page was built. Used when the site's list,
 * which names them, cannot be read.
 */
export const BUILT_VERSIONS: string[] = latestFirst(__AURORA_VERSIONS__);

/** The newest version first, comparing number by number. */
export function latestFirst(versions: string[]): string[] {
  return [...versions].sort((first, second) => numbers.compare(second, first));
}

/** Whether `version` comes before `latest`. */
export function isOlder(version: string, latest: string): boolean {
  return numbers.compare(version, latest) < 0;
}

/** The newest of the versions that the page was built with and of `others`. */
export function latestVersion(others: string[]): string {
  const [latest = ''] = latestFirst([...BUILT_VERSIONS, ...others]);
  return latest;
}

/** What the version text of a translation for `version` says. Aurora 0.1 spells its own `0.01`. */
export function versionText(version: string): string {
  if (version === '0.1') {
    return '0.01';
  }
  return version;
}

export function hasPacks(version: string): boolean {
  return numbers.compare(version, FIRST_PACK_VERSION) >= 0;
}

/** A flag is part of a language pack, so a version without packs shows none. */
export function hasFlags(version: string): boolean {
  return hasPacks(version);
}

export function hasDownloader(version: string): boolean {
  return numbers.compare(version, FIRST_SCRIPT_VERSION) >= 0;
}
