import type { PointerKeys } from './pointerKeys';

/** The selected rows. `order` is always the names as the list shows them. */
export class Selection {
  #names = new Set<string>();
  #active: string | null = null;
  #anchor: string | null = null;

  /** The row the keyboard is on. */
  get active(): string | null {
    return this.#active;
  }

  get size(): number {
    return this.#names.size;
  }

  has(name: string): boolean {
    return this.#names.has(name);
  }

  names(): string[] {
    return [...this.#names];
  }

  only(name: string): void {
    this.#names = new Set([name]);
    this.#active = name;
    this.#anchor = name;
  }

  all(order: string[]): void {
    this.#names = new Set(order);
    // The row the keyboard is on stays, when it is one of them.
    if (this.#active === null || !this.#names.has(this.#active)) {
      this.#active = order[0] ?? null;
    }
  }

  toggle(name: string): void {
    if (!this.#names.delete(name)) {
      this.#names.add(name);
    }
    this.#active = name;
    this.#anchor = name;
  }

  /** As a click does: Shift selects from where it began, Ctrl adds or takes away. */
  choose(order: string[], name: string, keys: PointerKeys): void {
    if (keys.shift) {
      // A start that is filtered out gives way to the clicked row.
      if (this.#anchor === null || !order.includes(this.#anchor)) {
        this.#anchor = name;
      }
      const from = order.indexOf(this.#anchor);
      const to = order.indexOf(name);
      const range = order.slice(Math.min(from, to), Math.max(from, to) + 1);
      if (keys.ctrl) {
        this.#names = new Set([...this.#names, ...range]);
      } else {
        this.#names = new Set(range);
      }
      this.#active = name;
    } else if (keys.ctrl) {
      this.toggle(name);
    } else {
      this.only(name);
    }
  }

  /** As the arrow keys do: Ctrl moves without selecting. */
  move(order: string[], steps: number, keys: PointerKeys): void {
    // With no row to start from, the steps count from just above the list.
    let from = -1;
    if (this.#active !== null) {
      from = order.indexOf(this.#active);
    }
    const index = from + steps;
    const name = order[Math.max(0, Math.min(order.length - 1, index))];
    if (name === undefined) {
      return;
    }
    if (keys.shift) {
      this.choose(order, name, keys);
    } else if (keys.ctrl) {
      this.#active = name;
    } else {
      this.only(name);
    }
  }

  /** Forgets the rows that are no longer shown. */
  keep(order: string[]): void {
    const shown = new Set(order);
    this.#names = new Set([...this.#names].filter((name) => shown.has(name)));
    if (this.#active !== null && !shown.has(this.#active)) {
      this.#active = null;
      this.#anchor = null;
    }
  }
}
