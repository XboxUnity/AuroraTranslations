import { syncChildren } from '../syncChildren';
import type { RowListParts } from './rowListParts';

/** Rows drawn above and below the visible ones. */
const OVERSCAN = 5;
/** Used while the list has no height to measure. */
const FALLBACK_HEIGHT = 400;
const LINE_HEIGHT = 1.45;
const ROW_PADDING = 22;
/** Narrow screens show English above the translation. */
const NARROW_SCREEN = '(max-width: 700px)';
const NARROW_LINES = 2;

/** An id that stays with its text. Encoded, since an id must not hold spaces. */
function rowId(name: string): string {
  return `editor-row-${encodeURIComponent(name)}`;
}

/** A list of which only the visible rows are in the page. All rows are equally high. */
export class RowList {
  #parts: RowListParts;
  #order: string[] = [];
  #rowHeight = 0;
  #frame: number | null = null;
  #narrow = matchMedia(NARROW_SCREEN);
  #textSize = 0;
  #resized = () => this.setTextSize(this.#textSize);
  // The list is first filled while its screen is hidden, and its height follows what is around it.
  #heights = new ResizeObserver(() => this.draw());

  constructor(parts: RowListParts) {
    this.#parts = parts;
    parts.list.addEventListener('scroll', () => {
      this.#frame ??= requestAnimationFrame(() => {
        this.#frame = null;
        this.draw();
      });
    });
    this.#narrow.addEventListener('change', this.#resized);
    this.#heights.observe(parts.list);
  }

  /** How many whole rows fit, for Page Up and Page Down. */
  get page(): number {
    const { list, head } = this.#parts;
    return Math.max(1, Math.floor((list.clientHeight - head.offsetHeight) / this.#rowHeight) - 1);
  }

  setTextSize(size: number): void {
    let lines = 1;
    if (this.#narrow.matches) {
      lines = NARROW_LINES;
    }
    this.#textSize = size;
    this.#rowHeight = Math.round(size * LINE_HEIGHT * lines) + ROW_PADDING;
    this.#parts.list.style.fontSize = `${size}px`;
    this.#parts.list.style.setProperty('--row-height', `${this.#rowHeight}px`);
    this.setOrder(this.#order);
  }

  setOrder(order: string[]): void {
    this.#order = order;
    this.#parts.spacer.style.height = `${order.length * this.#rowHeight}px`;
    // The headings are a row too.
    this.#parts.list.setAttribute('aria-rowcount', String(order.length + 1));
    this.draw();
  }

  /**
   * Redraws the visible rows, and the active one wherever it is. A row that is already there is
   * updated in place, so that a redraw does not lose a click on it.
   */
  draw(): void {
    const { list, spacer, active } = this.#parts;
    const height = list.clientHeight || FALLBACK_HEIGHT;
    const first = Math.max(0, Math.floor(list.scrollTop / this.#rowHeight) - OVERSCAN);
    const end = Math.min(this.#order.length, Math.ceil((list.scrollTop + height) / this.#rowHeight) + OVERSCAN);
    const indexes: number[] = [];
    for (let index = first; index < end; index += 1) {
      indexes.push(index);
    }
    const name = active();
    let activeIndex = -1;
    if (name !== null) {
      activeIndex = this.#order.indexOf(name);
    }
    if (activeIndex >= 0 && activeIndex < first) {
      indexes.unshift(activeIndex);
    } else if (activeIndex >= end) {
      indexes.push(activeIndex);
    }
    const drawn = new Map([...spacer.querySelectorAll<HTMLElement>('.editor-row')].map((row) => [row.id, row]));
    syncChildren(
      spacer,
      indexes.map((index) => this.#row(index, drawn)),
    );
    if (name !== null && activeIndex >= 0) {
      list.setAttribute('aria-activedescendant', rowId(name));
    } else {
      list.removeAttribute('aria-activedescendant');
    }
  }

  /** Scrolls as little as needed to show the row below the headings. */
  reveal(name: string): void {
    const index = this.#order.indexOf(name);
    if (index < 0) {
      return;
    }
    const { list, head } = this.#parts;
    const top = index * this.#rowHeight;
    const bottom = head.offsetHeight + top + this.#rowHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
    this.draw();
  }

  #row(index: number, drawn: Map<string, HTMLElement>): HTMLElement {
    const name = this.#order[index] ?? '';
    let element = drawn.get(rowId(name));
    if (element === undefined) {
      element = document.createElement('div');
      element.className = 'editor-row';
      element.id = rowId(name);
      element.dataset.name = name;
      element.setAttribute('role', 'row');
    }
    element.setAttribute('aria-rowindex', String(index + 2));
    element.style.top = `${index * this.#rowHeight}px`;
    element.style.height = `${this.#rowHeight}px`;
    this.#parts.draw(element, name);
    return element;
  }

  destroy(): void {
    this.#narrow.removeEventListener('change', this.#resized);
    this.#heights.disconnect();
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
    }
  }
}
