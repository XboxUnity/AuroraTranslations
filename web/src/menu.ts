/** A button that opens a panel of choices under it, which stays open while a dialog is over it. */
export class Menu {
  #button: HTMLButtonElement;
  #panel: HTMLElement;
  #opened: () => void;

  constructor(button: HTMLButtonElement, panel: HTMLElement, opened: () => void = () => {}) {
    this.#button = button;
    this.#panel = panel;
    this.#opened = opened;
    this.close();
    button.addEventListener('click', () => {
      if (panel.hidden) {
        this.#open();
      } else {
        this.close();
      }
    });
    const outside = (event: Event) => {
      const target = event.target as Element;
      if (!panel.hidden && !panel.contains(target) && !button.contains(target) && target.closest('dialog') === null) {
        this.close();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    for (const part of [button, panel]) {
      part.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !panel.hidden) {
          event.preventDefault();
          this.close();
          button.focus();
        }
      });
    }
    // A choice that does its work at once closes the menu and gives the focus back to its button.
    panel.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[data-close]') !== null) {
        const hadFocus = panel.contains(document.activeElement);
        this.close();
        if (hadFocus) {
          button.focus();
        }
      }
    });
  }

  close(): void {
    this.#panel.hidden = true;
    this.#button.setAttribute('aria-expanded', 'false');
  }

  #open(): void {
    this.#opened();
    this.#panel.hidden = false;
    this.#button.setAttribute('aria-expanded', 'true');
  }
}
