/** A check that takes longer than this would make typing stutter. */
const BUDGET_MS = 16;
/** How long nothing may change before a slow check runs. */
const PAUSE_MS = 300;

/** Runs the check at every change while it is quick, and after a pause in them when it is slow. */
export class CheckPacer {
  #run: () => void;
  #now: () => number;
  #lastTook = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(run: () => void, now: () => number = () => performance.now()) {
    this.#run = run;
    this.#now = now;
  }

  /** `mayWait` is false for what has to be checked at once, such as a newly opened translation. */
  request(mayWait: boolean): void {
    this.#cancel();
    if (mayWait && this.#lastTook > BUDGET_MS) {
      this.#timer = setTimeout(() => this.#check(), PAUSE_MS);
      return;
    }
    this.#check();
  }

  /** Runs a check that is still waiting. */
  flush(): void {
    if (this.#timer !== null) {
      this.#cancel();
      this.#check();
    }
  }

  #cancel(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #check(): void {
    this.#timer = null;
    const started = this.#now();
    this.#run();
    this.#lastTook = this.#now() - started;
  }
}
