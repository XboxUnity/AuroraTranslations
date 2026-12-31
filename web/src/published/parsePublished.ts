import { parseDetails } from '../parseDetails';
import type { PublishedTranslation } from './publishedTranslation';

export const LIST_PATH = 'translations.json';
const VERSION = /^\d+(\.\d+)*$/;
const FOLDER = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const FILE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*\.(xzp|zip)$/;

function entry(value: unknown): PublishedTranslation {
  const broken = new Error(`${LIST_PATH}: an entry cannot be read.`);
  if (typeof value !== 'object' || value === null) {
    throw broken;
  }
  const { version, folder, file, details, texts, translated } = value as Record<string, unknown>;
  if (typeof version !== 'string' || !VERSION.test(version) || typeof folder !== 'string' || !FOLDER.test(folder)) {
    throw broken;
  }
  if (typeof file !== 'string' || !FILE.test(file)) {
    throw broken;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(details ?? null));
  const published: PublishedTranslation = { version, folder, file, details: parseDetails(LIST_PATH, bytes) };
  if (typeof texts === 'number' && typeof translated === 'number') {
    published.texts = texts;
    published.translated = translated;
  }
  return published;
}

/** The two parts of the list file. */
function parts(content: string): { translations: unknown[]; usuallySame: Record<string, unknown>; versions: unknown } {
  const value: unknown = JSON.parse(content);
  if (typeof value === 'object' && value !== null) {
    const { translations, usuallySame, versions } = value as Record<string, unknown>;
    if (Array.isArray(translations) && typeof usuallySame === 'object' && usuallySame !== null) {
      return { translations, usuallySame: usuallySame as Record<string, unknown>, versions };
    }
  }
  throw new Error(`${LIST_PATH}: this is not a list.`);
}

/** The texts of `version` that are usually left in English. */
export function parseUsuallySame(content: string, version: string): string[] {
  const names = parts(content).usuallySame[version] ?? [];
  if (!Array.isArray(names) || !names.every((name): name is string => typeof name === 'string')) {
    throw new Error(`${LIST_PATH}: the texts usually left in English cannot be read.`);
  }
  return names;
}

/** The Aurora versions the site has English texts for. Empty for a list made before it named them. */
export function parseVersions(content: string): string[] {
  const { versions } = parts(content);
  if (versions === undefined) {
    return [];
  }
  if (!Array.isArray(versions) || !versions.every((name): name is string => typeof name === 'string' && VERSION.test(name))) {
    throw new Error(`${LIST_PATH}: the Aurora versions cannot be read.`);
  }
  return versions;
}

/** Reads the list the site is built with. An entry that cannot be read is left out. */
export function parsePublished(content: string): PublishedTranslation[] {
  return parts(content).translations.flatMap((each: unknown, index) => {
    try {
      return [entry(each)];
    } catch (error) {
      if (!(error instanceof Error)) {
        throw error;
      }
      console.error(`${LIST_PATH}: entry ${index + 1} is left out.`, error);
      return [];
    }
  });
}
