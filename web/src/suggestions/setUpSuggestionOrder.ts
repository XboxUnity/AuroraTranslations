import type { SuggestionOrder } from './suggestionOrder';
import type { SuggestionSettings } from './suggestionSettings';

/** Connects the two buttons that say where suggestions come from first. */
export function setUpSuggestionOrder(root: ParentNode, settings: SuggestionSettings, changed: () => void): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-suggestions-first]')];
  const show = () => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.suggestionsFirst === settings.order));
    }
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      settings.setOrder(button.dataset.suggestionsFirst as SuggestionOrder);
      show();
      changed();
    });
  }
  show();
}
