/** What the row list needs from the editor. */
export interface RowListParts {
  list: HTMLElement;
  /** The part of the list that scrolls, below the headings. */
  rows: HTMLElement;
  spacer: HTMLElement;
  /** The name of the row the keyboard is on, which is drawn even when it is out of sight. */
  active: () => string | null;
  /** Fills the element of the row at `name`, or updates what an earlier call put in it. */
  draw: (element: HTMLElement, name: string) => void;
}
