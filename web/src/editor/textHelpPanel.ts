import { find } from '../find';
import { placeholderRanges } from './findPlaceholders';
import type { PlaceholderHelp } from './placeholderHelp';
import { missingPlaceholders, textHelp } from './textHelp';

/** Writes `text` into `element` with its placeholders marked. */
export function showEnglish(element: HTMLElement, text: string): void {
  const parts: (string | HTMLElement)[] = [];
  let shown = 0;
  for (const [start, end] of placeholderRanges(text)) {
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    parts.push(text.slice(shown, start), mark);
    shown = end;
  }
  parts.push(text.slice(shown));
  element.replaceChildren(...parts);
}

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

/** Puts `text` where the cursor is, in a way that the box's own undo takes back. */
function insert(box: HTMLTextAreaElement, text: string): void {
  box.focus();
  const showInterface = false;
  // Deprecated, but nothing else keeps the undo of a text box.
  if (!document.execCommand('insertText', showInterface, text)) {
    box.setRangeText(text, box.selectionStart, box.selectionEnd, 'end');
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/** The notes beside the text being edited, and a button for each of its placeholders. */
export class TextHelpPanel {
  #root: HTMLElement;
  #box: HTMLTextAreaElement;
  #placeholders: PlaceholderHelp[] = [];
  #shown = '';

  constructor(root: HTMLElement, box: HTMLTextAreaElement) {
    this.#root = root;
    this.#box = box;
  }

  show(name: string, english: string | null): void {
    // Built anew only for another text, so that a button keeps the focus while it is used.
    const shown = JSON.stringify([name, english]);
    if (shown !== this.#shown) {
      this.#shown = shown;
      this.#build(name, english);
    }
    this.update();
  }

  /** Says which placeholders the translation is still without. */
  update(): void {
    const missing = missingPlaceholders(this.#placeholders, this.#box.value);
    for (const button of this.#root.querySelectorAll<HTMLButtonElement>('button')) {
      find(button, '.editor-placeholder-missing').hidden = !missing.includes(button.dataset.placeholder ?? '');
    }
    let words = 'All of them are in your translation.';
    if (missing.length > 0) {
      words = `Still missing: ${missing.join(', ')}`;
    }
    const status = find(this.#root, '[data-part="missing"]');
    // Only written when it changes, or it would be read out at every key.
    if (status.textContent !== words) {
      status.textContent = words;
    }
  }

  #build(name: string, english: string | null): void {
    const { placeholders, notes } = textHelp(name, english);
    this.#placeholders = placeholders;
    this.#root.hidden = placeholders.length === 0 && notes.length === 0;
    find(this.#root, '[data-part="placeholders"]').hidden = placeholders.length === 0;
    find(this.#root, '[data-part="placeholder-buttons"]').replaceChildren(
      ...placeholders.map(({ placeholder, meaning }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'quiet';
        button.dataset.placeholder = placeholder;
        const code = document.createElement('code');
        code.dir = 'ltr';
        code.textContent = placeholder;
        button.append(code, ' ', span('', meaning), ' ', span('editor-placeholder-missing', 'missing'));
        // A click would otherwise take the cursor out of the box.
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', () => insert(this.#box, placeholder));
        return button;
      }),
    );
    find(this.#root, '[data-part="notes"]').replaceChildren(
      ...notes.map((note) => {
        const item = document.createElement('li');
        item.textContent = note;
        return item;
      }),
    );
  }
}
