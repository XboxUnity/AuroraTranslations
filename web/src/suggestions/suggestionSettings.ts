import { errorMessage } from '../errorMessage';
import type { SuggestionOrder } from './suggestionOrder';

const ORDER_KEY = 'suggestions-first';
const PICKS_KEY = 'suggestion-sources';

/** What the translator chose about suggestions, remembered in this browser. */
export class SuggestionSettings {
  #report: (message: string) => void;
  #order: SuggestionOrder = 'same-language';
  #picks = new Map<string, string>();

  constructor(report: (message: string) => void) {
    this.#report = report;
    this.#guarded('read', () => {
      if (localStorage.getItem(ORDER_KEY) === 'other-languages') {
        this.#order = 'other-languages';
      }
      const stored: unknown = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}');
      if (typeof stored === 'object' && stored !== null) {
        for (const [open, picked] of Object.entries(stored)) {
          if (typeof picked === 'string') {
            this.#picks.set(open, picked);
          }
        }
      }
    });
  }

  get order(): SuggestionOrder {
    return this.#order;
  }

  setOrder(order: SuggestionOrder): void {
    this.#order = order;
    this.#guarded('remembered', () => localStorage.setItem(ORDER_KEY, order));
  }

  /** What was picked for the translation `open`, or `null`. */
  picked(open: string): string | null {
    return this.#picks.get(open) ?? null;
  }

  pick(open: string, key: string | null): void {
    if (key === null) {
      this.#picks.delete(open);
    } else {
      this.#picks.set(open, key);
    }
    this.#guarded('remembered', () => localStorage.setItem(PICKS_KEY, JSON.stringify(Object.fromEntries(this.#picks))));
  }

  #guarded(done: string, work: () => void): void {
    try {
      work();
    } catch (error) {
      // SecurityError: the browser blocks storage. The choices then last for this visit.
      if (!(error instanceof DOMException && error.name === 'SecurityError')) {
        console.error(error);
        this.#report(`The choice about suggestions could not be ${done}: ${errorMessage(error)}`);
      }
    }
  }
}
