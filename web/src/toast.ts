import { find } from './find';

/** A message stays long enough to be read: this long, and longer for each character. */
const SHOWN_MS = 4000;
const SHOWN_PER_CHARACTER_MS = 50;
/** Ends the message about something that is still going on, which stays until it is done. */
const GOING_ON = '...';

/**
 * The messages of the page, which lie over it so that they move nothing. They go by themselves,
 * except the ones about a failure, which stay until they are closed or another message comes.
 */
export class Toast {
  #box: HTMLElement;
  #text: HTMLElement;
  #close: HTMLButtonElement;
  #timer: number | undefined;

  constructor(root: ParentNode) {
    this.#box = find(root, '#toast');
    this.#text = find(root, '#status');
    this.#close = find<HTMLButtonElement>(root, '#toast-close');
    this.#close.addEventListener('click', () => this.#hide());
    // It does not go while it is pointed at.
    this.#box.addEventListener('pointerenter', () => window.clearTimeout(this.#timer));
    this.#box.addEventListener('pointerleave', () => this.#wait());
    this.#hide();
  }

  show(message: string, failed: boolean): void {
    this.#text.textContent = message;
    this.#box.classList.toggle('error', failed);
    this.#close.hidden = message === '';
    this.#wait();
  }

  #hide(): void {
    const failed = false;
    this.show('', failed);
  }

  #wait(): void {
    window.clearTimeout(this.#timer);
    const message = this.#text.textContent ?? '';
    if (message === '' || message.endsWith(GOING_ON) || this.#box.classList.contains('error')) {
      return;
    }
    this.#timer = window.setTimeout(() => this.#hide(), SHOWN_MS + message.length * SHOWN_PER_CHARACTER_MS);
  }
}
