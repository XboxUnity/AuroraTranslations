import type { FlagSource } from './flagSource';
import type { FoundFlag } from './foundFlag';
import { readEnglish } from './loadDocument';
import type { LoadContext } from './loadContext';
import type { PublishedSite } from './published/publishedSite';
import type { WorkStore } from './saving/workStore';
import { hasPacks } from './versions';


/**
 * Looks for the flag of a language among the published translations and those kept in this browser.
 * Throws when the published ones cannot be asked and no kept one has it.
 */
export function flagFinder(context: LoadContext, site: PublishedSite, works: WorkStore) {
  const published = async (): Promise<FlagSource[]> => {
    const list = (await site.list()) ?? [];
    return list
      .filter((entry) => hasPacks(entry.version))
      .map((entry) => ({
        code: entry.details.code,
        version: entry.version,
        name: `${entry.details.language} by ${entry.details.translator}, Aurora ${entry.version}`,
        flag: async () => {
          const bytes = await site.pack(entry);
          const english = await readEnglish(context, entry.file, entry.version);
          return context.core.openPack(entry.file, bytes, english).flag;
        },
      }));
  };

  const kept = async (): Promise<FlagSource[]> => {
    const candidates: FlagSource[] = [];
    for (const summary of await works.list()) {
      if (summary.flag === undefined || summary.flag.length === 0) {
        continue;
      }
      const work = await works.get(summary.id);
      if (work !== null) {
        const { code, version } = work.source.details;
        const flag = work.source.flag;
        candidates.push({ code, version, name: `your ${work.name}, Aurora ${version}`, flag: async () => flag });
      }
    }
    return candidates;
  };

  return async (code: string, version: string): Promise<FoundFlag | null> => {
    const candidates: FlagSource[] = [];
    let failure: unknown;
    let failed = false;
    for (const source of [published, kept]) {
      try {
        candidates.push(...(await source()));
      } catch (error) {
        console.error(error);
        failure = error;
        failed = true;
      }
    }
    const index = context.core.pickFlag(code, version, candidates);
    let chosen: FlagSource | undefined;
    if (index !== undefined) {
      chosen = candidates[index];
    }
    if (chosen === undefined) {
      if (failed) {
        throw failure;
      }
      return null;
    }
    return { flag: await chosen.flag(), name: chosen.name };
  };
}
