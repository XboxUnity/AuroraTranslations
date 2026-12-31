import type { Details } from '../core/details';
import { errorMessage } from '../errorMessage';
import type { LoadContext } from '../loadContext';
import type { PageDocument } from '../pageDocument';
import { isSameName } from '../published/continuedCredit';
import { loadPublished } from '../published/loadPublished';
import type { PublishedSite } from '../published/publishedSite';
import { keptDocument } from '../saving/keptDocument';
import type { WorkStore } from '../saving/workStore';
import type { ExistingSearch } from './existingSearch';
import type { ExistingTranslation } from './existingTranslation';

type IsSame = (other: Pick<Details, 'code' | 'translator'>) => boolean;

async function findKept(works: WorkStore, version: string, isSame: IsSame): Promise<ExistingTranslation | null> {
  for (const summary of await works.list()) {
    if (summary.version !== version) {
      continue;
    }
    const work = await works.get(summary.id);
    if (work !== null && isSame(work.source.details)) {
      return {
        document: keptDocument(work),
        kept: work.id,
        words: `You already have ${work.name} for Aurora ${version} in this browser`,
      };
    }
  }
  return null;
}

async function findPublished(
  context: LoadContext,
  site: PublishedSite,
  version: string,
  isSame: IsSame,
): Promise<ExistingTranslation | null> {
  const list = (await site.list()) ?? [];
  const entry = list.find((each) => each.version === version && isSame(each.details));
  if (entry === undefined) {
    return null;
  }
  const { language, translator } = entry.details;
  return {
    document: await loadPublished(context, entry, site.pack),
    kept: null,
    words: `${language} by ${translator} is published for Aurora ${version}`,
  };
}

/**
 * Looks for the translation of the same language and translator that there is for `version`: the
 * newest one kept in this browser, else the published one. An upgrade works without it, so what
 * cannot be looked at is only told.
 */
export async function findExisting(
  context: LoadContext,
  site: PublishedSite,
  works: WorkStore,
  old: PageDocument,
  version: string,
): Promise<ExistingSearch> {
  const { code, translator } = old.source.details;
  if (code === '' || translator === '') {
    return { found: null, failure: '' };
  }
  const isSame: IsSame = (other) => isSameName(other.code, code) && isSameName(other.translator, translator);
  let failure = '';
  try {
    const found = await findKept(works, version, isSame);
    if (found !== null) {
      return { found, failure };
    }
  } catch (error) {
    console.error(error);
    failure = `The translations kept in this browser could not be looked at (${errorMessage(error)}).`;
  }
  try {
    return { found: await findPublished(context, site, version, isSame), failure };
  } catch (error) {
    console.error(error);
    const published = `The published translations could not be looked at (${errorMessage(error)}).`;
    return { found: null, failure: `${failure} ${published}`.trim() };
  }
}
