import { find } from './find';
import type { PageStore } from './pageStore';

const EDITABLE_DETAILS = ['language', 'displayName', 'translator', 'credit', 'source'] as const;

function input(form: HTMLFormElement, name: string): HTMLInputElement {
  return find<HTMLInputElement>(form, `input[name="${name}"]`);
}

/** Connects the details form to the page state. The language code has a choice of its own. */
export function setUpDetailsForm(form: HTMLFormElement, store: PageStore): void {
  form.addEventListener('submit', (event) => event.preventDefault());
  for (const key of EDITABLE_DETAILS) {
    const field = input(form, key);
    field.addEventListener('input', () => store.setDetails({ [key]: field.value }));
  }
  const folder = input(form, 'folder');
  folder.addEventListener('input', () => store.setFolder(folder.value));
  folder.addEventListener('blur', () => store.restoreFolderIfEmpty());

  store.subscribe((replaced) => {
    const details = store.document?.source.details;
    if (details !== undefined) {
      for (const key of [...EDITABLE_DETAILS, 'version'] as const) {
        const field = input(form, key);
        const value = details[key] ?? '';
        // Writing back what was just typed would move the cursor.
        if (replaced || field.value !== value) {
          field.value = value;
        }
      }
      input(form, 'credit').placeholder = details.translator;
    }
    if (folder.value !== store.folder) {
      folder.value = store.folder;
    }
  });
}
