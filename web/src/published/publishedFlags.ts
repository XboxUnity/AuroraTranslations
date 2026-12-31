import type { LoadContext } from '../loadContext';
import { readEnglish } from '../loadDocument';
import type { PublishedPacks } from './publishedPacks';
import type { PublishedTranslation } from './publishedTranslation';

const MISSING = 'flags/missingflag.png';
/** Flags this far outside what is visible are fetched ahead. */
const AHEAD = '100px';

/** The flags of the list. Each is in its pack, which is only fetched when its row comes into view. */
export function publishedFlags(context: LoadContext, packs: PublishedPacks) {
  const waiting = new Map<Element, PublishedTranslation>();
  const known = new Map<string, string>();
  const english = new Map<string, ReturnType<typeof readEnglish>>();

  const englishOf = (file: string, version: string) => {
    let texts = english.get(version);
    if (texts === undefined) {
      texts = readEnglish(context, file, version).catch((error: unknown) => {
        english.delete(version);
        throw error;
      });
      english.set(version, texts);
    }
    return texts;
  };

  const fill = async (image: HTMLImageElement, entry: PublishedTranslation) => {
    const { file } = entry;
    const key = `${entry.version}/${entry.folder}`;
    try {
      const bytes = await packs(entry);
      const { flag } = context.core.openPack(file, bytes, await englishOf(file, entry.version));
      // Opened without one, so its place stays empty.
      if (flag.length === 0) {
        return;
      }
      const url = URL.createObjectURL(new Blob([flag as BlobPart], { type: 'image/png' }));
      known.set(key, url);
      image.src = url;
    } catch (error) {
      // The list is still of use without the picture, which says that it is missing.
      console.error(error);
      image.src = MISSING;
      image.alt = `The flag of ${entry.details.language} could not be loaded`;
    }
  };

  const observer = new IntersectionObserver(
    (seen) => {
      for (const { target, isIntersecting } of seen) {
        const entry = waiting.get(target);
        if (isIntersecting && entry !== undefined) {
          waiting.delete(target);
          observer.unobserve(target);
          void fill(target as HTMLImageElement, entry);
        }
      }
    },
    { rootMargin: AHEAD },
  );

  return {
    picture(entry: PublishedTranslation): HTMLImageElement {
      const image = document.createElement('img');
      image.className = 'published-flag';
      // The language is named beside it.
      image.alt = '';
      const url = known.get(`${entry.version}/${entry.folder}`);
      if (url === undefined) {
        waiting.set(image, entry);
        observer.observe(image);
      } else {
        image.src = url;
      }
      return image;
    },
    clear(): void {
      observer.disconnect();
      waiting.clear();
    },
  };
}
