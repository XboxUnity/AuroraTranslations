import { find } from '../find';
import { onAnswered } from '../onAnswered';
import type { NewerChoice } from './newerChoice';

/** Asks what to do about a newer published version. */
export class NewerDialog {
  #dialog: HTMLDialogElement;
  #answer: ((choice: NewerChoice) => void) | null = null;

  constructor(dialog: HTMLDialogElement) {
    this.#dialog = dialog;
    onAnswered(dialog, (value) => this.#settle(value));
  }

  /** Resolves 'closed' when it is closed without a choice, or a newer question takes its place. */
  ask(question: string): Promise<NewerChoice> {
    this.#settle('');
    find(this.#dialog, '#newer-question').textContent = question;
    if (!this.#dialog.open) {
      // Closing with Escape leaves it as it was.
      this.#dialog.returnValue = '';
      this.#dialog.showModal();
    }
    return new Promise((resolve) => {
      this.#answer = resolve;
    });
  }

  #settle(value: string): void {
    let choice: NewerChoice = 'closed';
    if (value === 'go-on' || value === 'published') {
      choice = value;
    }
    this.#answer?.(choice);
    this.#answer = null;
  }
}
