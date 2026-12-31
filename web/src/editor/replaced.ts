/** What find and replace did last. */
export interface Replaced {
  from: string;
  to: string;
  /** The changed texts by name, as they were before. */
  before: Map<string, string>;
}
