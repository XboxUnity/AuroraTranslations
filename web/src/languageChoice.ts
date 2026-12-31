import type { Details } from './core/details';
import type { LanguageEntry } from './languageEntry';
import { languagesFor, languageWithCode } from './languageList';
import { ownLanguageName } from './ownLanguageName';
import type { PageStore } from './pageStore';

function option(value: string, words: string): HTMLOptionElement {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = words;
  return element;
}

/** The choices for Aurora `version`, after one that asks to choose. */
function choices(version: string): HTMLOptionElement[] {
  return [askToChoose(), ...languagesFor(version).map(({ code, name }) => option(code, `${name} (${code})`))];
}

function askToChoose(): HTMLOptionElement {
  const first = option('', 'Choose a language');
  first.disabled = true;
  return first;
}

/** Offers the languages of Aurora `version`, and keeps the chosen one when it is among them. */
export function offerLanguages(select: HTMLSelectElement, version: string): void {
  const before = select.value;
  select.replaceChildren(...choices(version));
  select.value = '';
  if (languagesFor(version).some((entry) => entry.code === before)) {
    select.value = before;
  }
}

/** Only what is empty or came with the language chosen before is filled in, never what was typed. */
export function detailsForLanguage(details: Details, chosen: LanguageEntry): Partial<Details> {
  const changes: Partial<Details> = { code: chosen.code };
  const before = languageWithCode(details.code);
  if (details.language === '' || details.language === before?.name) {
    changes.language = chosen.name;
  }
  if (details.displayName === '' || (before !== undefined && details.displayName === ownLanguageName(before.code))) {
    changes.displayName = ownLanguageName(chosen.code);
  }
  return changes;
}

/** The choice of the language, which gives its code and fills in its names. */
export function setUpLanguageChoice(select: HTMLSelectElement, store: PageStore): void {
  let shownFor = '';
  select.addEventListener('change', () => {
    const details = store.document?.source.details;
    const chosen = languageWithCode(select.value);
    if (details !== undefined && chosen !== undefined) {
      store.setDetails(detailsForLanguage(details, chosen));
    }
  });
  store.subscribe(() => {
    const details = store.document?.source.details;
    if (details === undefined) {
      return;
    }
    const languages = languagesFor(details.version);
    const listed = languages.find((entry) => entry.code === languageWithCode(details.code)?.code);
    // A code that is not offered stays as it is until another one is chosen.
    let first = askToChoose();
    if (listed === undefined && details.code !== '') {
      first = option(details.code, details.code);
    }
    const wanted = JSON.stringify([details.version, first.value]);
    if (wanted !== shownFor) {
      shownFor = wanted;
      select.replaceChildren(first, ...choices(details.version).slice(1));
    }
    select.value = listed?.code ?? details.code;
  });
}
