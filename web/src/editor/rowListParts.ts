/** What the row list needs from the editor. */
export interface RowListParts {
  list: HTMLElement;
  spacer: HTMLElement;
  /** The row of headings, which stays at the top of the list and covers what scrolls under it. */
  head: HTMLElement;
  /** The name of the row the keyboard is on, which is drawn even when it is out of sight. */
  active: () => string | null;
  /** Fills the element of the row at `name`, or updates what an earlier call put in it. */
  draw: (element: HTMLElement, name: string) => void;
}
