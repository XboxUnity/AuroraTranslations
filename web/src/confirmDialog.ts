import { find } from './find';
import { onAnswered } from './onAnswered';

/** Asks in the page whether unsaved work may be replaced. */
export class ConfirmDialog {
  #dialog: HTMLDialogElement;
  #answer: ((discard: boolean) => void) | null = null;

  constructor(dialog: HTMLDialogElement) {
    this.#dialog = dialog;
    onAnswered(dialog, (value) => this.#settle(value === 'discard'));
  }

  /**
   * Resolves true when the translator agrees to what `discardLabel` says. A newer question answers
   * the older one with false.
   */
  ask(question: string, discardLabel: string): Promise<boolean> {
    const discard = false;
    this.#settle(discard);
    find(this.#dialog, '#confirm-question').textContent = question;
    find(this.#dialog, 'button[value="discard"]').textContent = discardLabel;
    if (!this.#dialog.open) {
      this.#dialog.returnValue = '';
      this.#dialog.showModal();
    }
    return new Promise((resolve) => {
      this.#answer = resolve;
    });
  }

  #settle(discard: boolean): void {
    this.#answer?.(discard);
    this.#answer = null;
  }
}
