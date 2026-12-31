/** What a message offers to do about what it says. */
export interface MessageAction {
  label: string;
  run: () => void;
}
