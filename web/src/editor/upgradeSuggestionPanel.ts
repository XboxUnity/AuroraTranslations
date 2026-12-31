import type { UpgradeSuggestion } from '../core/upgradeSuggestion';
import { directionOf } from '../textDirection';
import { showEnglish } from './textHelpPanel';

const TITLES: Record<UpgradeSuggestion['kind'], string> = {
  changed: 'The English has changed',
  severalWays: 'The same English was translated in several ways',
  notUsable: 'The old translation cannot be used as it is',
};

function paragraph(className: string, text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

/** Shows what there was for the chosen text before an upgrade, with a button to take it over. */
export class UpgradeSuggestionPanel {
  #root: HTMLElement;
  #suggestions: Map<string, UpgradeSuggestion>;
  #direction: () => 'rtl' | 'auto';
  #use: (text: string) => void;
  #shown: string | null = null;

  constructor(
    root: HTMLElement,
    suggestions: UpgradeSuggestion[],
    direction: () => 'rtl' | 'auto',
    use: (text: string) => void,
  ) {
    this.#root = root;
    this.#suggestions = new Map(suggestions.map((suggestion) => [suggestion.name, suggestion]));
    this.#direction = direction;
    this.#use = use;
  }

  /** Shows what there is for this text, or nothing for `null`. */
  show(name: string | null): void {
    let suggestion: UpgradeSuggestion | undefined;
    if (name !== null) {
      suggestion = this.#suggestions.get(name);
    }
    this.#root.hidden = suggestion === undefined;
    // Built anew only for another text, so that a button keeps the focus while it is used.
    if (suggestion === undefined || this.#shown === name) {
      return;
    }
    this.#shown = name;
    const body = document.createElement('div');
    body.className = 'editor-other-body';
    body.tabIndex = 0;
    if (suggestion.oldEnglish !== null) {
      const before = paragraph('editor-other-text', '');
      before.dir = 'ltr';
      showEnglish(before, suggestion.oldEnglish);
      body.append(paragraph('hint', 'It was:'), before);
    }
    if (suggestion.texts.length === 0) {
      body.append(paragraph('hint', 'It was not translated.'));
    } else {
      body.append(paragraph('hint', 'Your old translation:'), ...suggestion.texts.map((text) => this.#row(text)));
    }
    this.#root.replaceChildren(paragraph('editor-label', TITLES[suggestion.kind]), body);
  }

  #row(text: string): HTMLDivElement {
    const words = paragraph('editor-other-text', '');
    words.dir = directionOf(text, this.#direction());
    showEnglish(words, text);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Use it';
    button.addEventListener('click', () => this.#use(text));
    const row = document.createElement('div');
    row.className = 'editor-other-row';
    row.append(words, button);
    return row;
  }
}
