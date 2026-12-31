import { find } from '../find';
import type { ActionHost } from './actionHost';
import { countedTexts } from './dialogParts';
import type { EditorRow } from './editorRow';
import type { EditorView } from './editorView';
import { fromTextBox, toTextBox } from './lineBreaks';
import type { Replaced } from './replaced';
import { replacedPieces } from './replacedPieces';
import type { ReplacePiece } from './replacePiece';

/**
 * Find and replace in the translations, as a bar under the list. While something is looked for, the
 * list holds only the texts that would change. After replacing, it holds those that were changed.
 */
export class ReplaceBar {
  #host: ActionHost;
  #bar: HTMLElement;
  #find: HTMLTextAreaElement;
  #replacement: HTMLTextAreaElement;
  #whole: HTMLInputElement;
  #button: HTMLButtonElement;
  #matches: HTMLElement;
  #opener: HTMLButtonElement;
  #closed: () => void;
  /** The texts the boxes were filled with, whose line breaks an untouched box keeps. */
  #from = '';
  #to = '';
  /** What was replaced last, while the list shows it. */
  #replaced: Replaced | null = null;

  constructor(root: HTMLElement, host: ActionHost, closed: () => void) {
    this.#host = host;
    this.#closed = closed;
    this.#bar = find(root, '[data-part="replace-bar"]');
    this.#find = find<HTMLTextAreaElement>(root, '[data-part="find"]');
    this.#replacement = find<HTMLTextAreaElement>(root, '[data-part="replacement"]');
    this.#whole = find<HTMLInputElement>(root, '[data-part="whole"]');
    this.#button = find<HTMLButtonElement>(root, '[data-action="replace-now"]');
    this.#matches = find(root, '[data-part="matches"]');
    this.#opener = find<HTMLButtonElement>(root, '[data-action="replace"]');
    for (const input of [this.#find, this.#replacement, this.#whole]) {
      input.addEventListener('input', () => {
        this.searchOn();
        host.listAnew();
      });
    }
    this.#button.addEventListener('click', () => this.#replace());
    find(root, '[data-action="replace-close"]').addEventListener('click', () => this.#close());
    this.#bar.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.#close();
      }
    });
  }

  /** Opens it. Given the translation before and after an edit, it offers that edit for whole texts. */
  open(from?: string, to?: string): void {
    if (from !== undefined && to !== undefined) {
      this.#from = from;
      this.#to = to;
      this.#find.value = toTextBox(from);
      this.#replacement.value = toTextBox(to);
      this.#whole.checked = true;
    }
    this.#replaced = null;
    this.#bar.hidden = false;
    this.#host.listAnew();
    this.#find.focus();
  }

  /** Closes it without a change to the list. */
  hide(): void {
    this.#replaced = null;
    this.#bar.hidden = true;
  }

  /** Lists what is looked for again, instead of what was replaced. */
  searchOn(): void {
    this.#replaced = null;
  }

  /** The rows to choose from: every one that was replaced, whatever the filters are. */
  view(view: EditorView): EditorView {
    if (this.#replaced === null) {
      return view;
    }
    return { ...view, section: null, search: '', only: new Set(this.#replaced.before.keys()) };
  }

  /** Those of `names` that belong in the list. */
  found(names: string[]): string[] {
    const { from } = this.#wanted();
    if (this.#bar.hidden || this.#replaced !== null || from === '') {
      return names;
    }
    const matches = this.#matching(from);
    return names.filter((name) => matches.has(name));
  }

  /** The text of a row with what is found or was replaced in it, or `null` to show it as it is. */
  pieces({ name, text }: EditorRow): ReplacePiece[] | null {
    if (this.#replaced !== null) {
      const { from, to, before } = this.#replaced;
      const old = before.get(name);
      // One that was edited afterwards shows what it is now.
      if (old === undefined || old.split(from).join(to) !== text) {
        return null;
      }
      return replacedPieces(old, from, to);
    }
    const { from, to } = this.#wanted();
    if (this.#bar.hidden || from === '' || !text.includes(from) || (this.#whole.checked && text !== from)) {
      return null;
    }
    if (to === '' || to === from) {
      return replacedPieces(text, from, null);
    }
    return replacedPieces(text, from, to);
  }

  /** Says how many texts would change or were changed, which other changes to the texts alter too. */
  update(): void {
    if (this.#bar.hidden) {
      return;
    }
    const { from, to } = this.#wanted();
    const count = this.#names(from).length;
    let texts = 'texts';
    if (count === 1) {
      texts = 'text';
    }
    this.#button.textContent = `Replace in ${count} ${texts}`;
    this.#button.disabled = count === 0 || from === to;
    let words = 'The list shows only the texts that will change.';
    if (this.#replaced !== null) {
      const changed = this.#replaced.before.size;
      words = `${countedTexts(changed, 'was', 'were')} changed. The list shows what was replaced until you close this.`;
    } else if (from !== '') {
      words = `${countedTexts(count, 'matches', 'match')}. ${words}`;
    }
    if (this.#matches.textContent !== words) {
      this.#matches.textContent = words;
    }
  }

  #wanted(): { from: string; to: string } {
    return {
      from: fromTextBox(this.#find.value, this.#from),
      to: fromTextBox(this.#replacement.value, this.#to),
    };
  }

  #matching(from: string): Set<string> {
    const { model } = this.#host.session();
    if (this.#whole.checked) {
      return new Set(model.textMatches(from));
    }
    return new Set(model.partMatches(from));
  }

  /** The listed texts that replacing changes. */
  #names(from: string): string[] {
    if (from === '' || this.#replaced !== null) {
      return [];
    }
    const matches = this.#matching(from);
    return this.#host.listed().filter((name) => matches.has(name));
  }

  #replace(): void {
    const { from, to } = this.#wanted();
    const names = this.#names(from);
    const session = this.#host.session();
    const before = new Map(names.map((name) => [name, session.model.row(name).text]));
    session.bulk(names, () => session.model.replaceIn(names, from, to));
    this.#replaced = { from, to, before };
    this.#host.changed(names);
    this.#host.listAnew();
    this.#host.report(`${countedTexts(names.length, 'was', 'were')} changed.`);
  }

  #close(): void {
    this.hide();
    this.#closed();
    this.#opener.focus();
  }
}
