import { errorMessage } from '../errorMessage';
import { showEnglish } from '../editor/textHelpPanel';
import { directionOf, textDirection } from '../textDirection';
import { isSameLanguage, NO_SOURCE, sourceKey } from './chooseSource';
import { matchTexts } from './matchTexts';
import type { Offer } from './offer';
import type { SourceEntry } from './sourceEntry';
import type { SuggestionService } from './suggestionService';

const AUTOMATIC = '';

function described({ language, translator, version }: SourceEntry): string {
  return `${language} by ${translator}, ${version}`;
}

function paragraph(className: string, text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

function button(text: string, pressed: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.addEventListener('click', pressed);
  return element;
}

function group(name: string, entries: SourceEntry[]): HTMLOptGroupElement {
  const element = document.createElement('optgroup');
  element.label = name;
  element.append(...entries.map((entry) => new Option(described(entry), sourceKey(entry))));
  return element;
}

/** Shows what another translation has for the chosen text, with a button to take it over. */
export class OtherTranslationPanel {
  #root: HTMLElement;
  #service: SuggestionService;
  #use: (text: string) => void;
  #title: HTMLElement;
  #choice: HTMLSelectElement;
  #body: HTMLElement;
  #text: { name: string; english: string } | null = null;
  // Counts the showings, so that a slow one does not replace a later one.
  #showing = 0;
  #stop: () => void;

  constructor(root: HTMLElement, service: SuggestionService, use: (text: string) => void) {
    this.#root = root;
    this.#service = service;
    this.#use = use;
    this.#title = document.createElement('span');
    this.#title.className = 'editor-label';
    this.#choice = document.createElement('select');
    this.#choice.setAttribute('aria-label', 'Which other translation');
    this.#choice.addEventListener('change', () => {
      let picked: string | null = this.#choice.value;
      if (picked === AUTOMATIC) {
        picked = null;
      }
      this.#service.pick(picked);
      this.#draw();
    });
    const head = document.createElement('div');
    head.className = 'editor-other-head';
    head.append(this.#title, this.#choice);
    this.#body = document.createElement('div');
    this.#body.className = 'editor-other-body';
    this.#body.tabIndex = 0;
    root.replaceChildren(head, this.#body);
    this.#stop = service.subscribe(() => this.#draw());
  }

  /** Shows what there is for this text, or nothing for `null`. */
  show(text: { name: string; english: string } | null): void {
    if (text?.name === this.#text?.name && text?.english === this.#text?.english) {
      return;
    }
    this.#text = text;
    // What is there belongs to the text shown before.
    this.#body.replaceChildren();
    this.#draw();
  }

  destroy(): void {
    this.#stop();
    this.#showing += 1;
  }

  #draw(): void {
    this.#showing += 1;
    if (this.#text === null) {
      this.#root.hidden = true;
      return;
    }
    void this.#fill(this.#showing, this.#text).catch((error: unknown) => {
      console.error(error);
      this.#root.hidden = false;
      this.#fail(errorMessage(error));
    });
  }

  async #fill(showing: number, { name, english }: { name: string; english: string }): Promise<void> {
    const offer = await this.#service.offer();
    if (showing !== this.#showing) {
      return;
    }
    const { offered, further, shown, failure } = offer;
    this.#root.hidden = offered.length === 0 && further.length === 0 && failure === null;
    this.#choose(offer);
    this.#title.textContent = 'Other translation';
    if (shown === null) {
      this.#body.replaceChildren();
      if (failure !== null) {
        this.#fail(failure);
      }
      return;
    }
    this.#title.textContent = `In ${shown.language}`;
    const texts = await this.#service.texts(shown);
    if (showing !== this.#showing) {
      return;
    }
    const match = matchTexts(texts)(name, english);
    if (match.kind === 'absent') {
      this.#body.replaceChildren(paragraph('hint', `Not in Aurora ${shown.version}`));
    } else if (match.kind === 'untranslated') {
      this.#body.replaceChildren(paragraph('hint', 'Not translated there yet'));
    } else {
      const direction = textDirection(texts.code);
      this.#body.replaceChildren(
        ...match.texts.map((text) => {
          const words = paragraph('editor-other-text', '');
          words.lang = texts.code;
          words.dir = directionOf(text, direction);
          showEnglish(words, text);
          const row = document.createElement('div');
          row.className = 'editor-other-row';
          row.append(
            words,
            button('Use it', () => this.#use(text)),
          );
          return row;
        }),
      );
    }
    if (failure !== null) {
      this.#body.append(paragraph('error', failure));
    }
  }

  #choose({ language, offered, further, picked }: Offer): void {
    let automatic = 'none';
    const first = offered[0];
    if (first !== undefined) {
      automatic = described(first);
    }
    const options = [
      new Option(`Automatic (${automatic})`, AUTOMATIC),
      new Option('None', NO_SOURCE),
    ];
    const all = [...offered, ...further];
    const same = all.filter((entry) => isSameLanguage(language, entry));
    const others = all.filter((entry) => !same.includes(entry));
    others.sort((first, second) => described(first).localeCompare(described(second)));
    const groups = [group(language, same), group('Your other languages', others)].filter((each) => each.childElementCount > 0);
    this.#choice.replaceChildren(...options, ...groups);
    this.#choice.value = picked ?? AUTOMATIC;
    // One that was picked and is gone is as no choice.
    if (this.#choice.selectedIndex === -1) {
      this.#choice.value = AUTOMATIC;
    }
  }

  #fail(message: string): void {
    this.#body.replaceChildren(
      paragraph('error', message),
      button('Try again', () => this.#draw()),
    );
  }
}
