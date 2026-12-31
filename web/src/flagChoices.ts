/** Orders the flag choices, so that one that takes long to read does not replace a later one. */
export class FlagChoices {
  #count = 0;

  /** Starts a choice. The function returned says whether it is still the newest. */
  start(): () => boolean {
    this.#count += 1;
    const own = this.#count;
    return () => own === this.#count;
  }
}
