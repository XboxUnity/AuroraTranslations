import type { Core } from './core/core';
import type { FinishedCount } from './finishedCount';
import type { PageDocument } from './pageDocument';
import { percentTranslated } from './percentTranslated';

/**
 * How many texts of a translation are marked finished, as the translating screen counts it once it is
 * open. Without marks of its own, a text that differs from the English is finished.
 */
export function countFinished(core: Core, { english, source, finished }: PageDocument): FinishedCount {
  const marked = finished ?? source.details.sameAsEnglish ?? [];
  const isMarked = new Set(marked);
  const states = core.textStates(english, source.strings, marked, []).filter((state) => state.counted);
  const done = states.filter((state) => state.translated && (finished === undefined || isMarked.has(state.name)));
  return { finished: done.length, texts: states.length };
}

/** The same as a percentage. */
export function percentDone(core: Core, document: PageDocument): number {
  const { finished, texts } = countFinished(core, document);
  return percentTranslated(finished, texts);
}
