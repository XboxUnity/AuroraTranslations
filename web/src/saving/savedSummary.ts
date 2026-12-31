/** What the list of kept translations shows about one of them. */
export interface SavedSummary {
  id: string;
  name: string;
  version: string;
  /** Milliseconds since 1970. 0 for the open translation when the browser does not hold it. */
  savedAt: number;
  /** The fields below are missing for work kept by an earlier page. */
  language?: string;
  translator?: string;
  flag?: Uint8Array;
  /** The texts there is something to translate in, and how many of them are done. */
  texts?: number;
  done?: number;
  /** How many are left to do, with the credit, which `texts` does not count. */
  left?: number;
}
