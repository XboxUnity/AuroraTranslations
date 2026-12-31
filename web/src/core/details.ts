/** `details.json`, the same as `Details` in tool/core. */
export interface Details {
  language: string;
  displayName: string;
  code: string;
  translator: string;
  credit?: string;
  version: string;
  source?: string;
  /** The texts marked as the same as the English, sorted. Left out when there are none. */
  sameAsEnglish?: string[];
}
