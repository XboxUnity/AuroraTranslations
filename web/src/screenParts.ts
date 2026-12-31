/** What showing the screens works with. */
export interface ScreenParts {
  start: HTMLElement;
  workspace: HTMLElement;
  /** The id under which the open translation is kept. */
  openId: () => string | null;
  hasDocument: () => boolean;
  /** Called after a screen is shown. */
  shown: (translating: boolean) => void;
}
