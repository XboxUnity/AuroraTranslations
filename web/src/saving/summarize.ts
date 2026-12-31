import type { Core } from '../core/core';
import { CREDIT_TEXT } from '../editor/creditTextName';
import type { SavedSummary } from './savedSummary';
import type { SavedWork } from './savedWork';

/**
 * What the list of kept translations shows about `work`: whose it is, its flag and how much is left to
 * mark finished. A count that fails leaves the work kept without it.
 */
export function summarize(core: Core, work: SavedWork): Partial<SavedSummary> {
  const { language, translator, sameAsEnglish } = work.source.details;
  const summary: Partial<SavedSummary> = { language, translator, flag: work.source.flag };
  try {
    const marked = work.finished ?? sameAsEnglish ?? [];
    const states = core.textStates(work.english, work.source.strings, marked, []);
    const counted = states.filter((state) => state.counted);
    const isMarked = new Set(marked);
    // Without marks of its own, a text that differs from the English is finished.
    const isDone = (name: string) => work.finished === null || isMarked.has(name);
    summary.texts = counted.length;
    const done = counted.filter((state) => state.translated && isDone(state.name)).length;
    summary.done = done;
    summary.left = counted.length - done;
    const credit = states.find((state) => state.name === CREDIT_TEXT);
    if (credit !== undefined && !isMarked.has(CREDIT_TEXT) && (credit.same || work.finished !== null)) {
      summary.left += 1;
    }
  } catch (error) {
    console.error(error);
  }
  return summary;
}
