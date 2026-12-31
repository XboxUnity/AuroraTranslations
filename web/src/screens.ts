import type { ScreenParts } from './screenParts';

/**
 * Shows the start screen or the translating screen. Translating has one entry in the browser's
 * history, so that the back button leads to the start, and a reload returns to the translation.
 */
export class Screens {
  #parts: ScreenParts;

  constructor(parts: ScreenParts) {
    this.#parts = parts;
    window.addEventListener('popstate', () => {
      if (history.state?.view === 'translating' && parts.hasDocument()) {
        this.#show(true);
        return;
      }
      if (history.state?.view === 'translating') {
        history.replaceState(null, '');
      }
      this.#show(false);
    });
  }

  /** The kept translation a reload should return to, or `null`. */
  get remembered(): string | null {
    const state = history.state as { view?: unknown; id?: unknown } | null;
    if (state?.view !== 'translating' || typeof state.id !== 'string') {
      return null;
    }
    return state.id;
  }

  translating(): void {
    const state = { view: 'translating', id: this.#parts.openId() };
    if (history.state?.view === 'translating') {
      history.replaceState(state, '');
    } else {
      history.pushState(state, '');
    }
    this.#show(true);
  }

  /** Keeps the history entry about the translation that is open, whose id may change. */
  idChanged(): void {
    if (history.state?.view === 'translating' && this.#parts.hasDocument()) {
      history.replaceState({ view: 'translating', id: this.#parts.openId() }, '');
    }
  }

  start(): void {
    if (history.state?.view === 'translating') {
      history.back();
    } else {
      this.#show(false);
    }
  }

  #show(translating: boolean): void {
    const { start, workspace, shown } = this.#parts;
    const changed = workspace.hidden === translating;
    start.hidden = translating;
    workspace.hidden = !translating;
    if (changed) {
      if (translating) {
        workspace.focus({ preventScroll: true });
      } else {
        start.focus({ preventScroll: true });
      }
    }
    shown(translating);
  }
}
