/** A text of the old version whose English the new version no longer has. */
export interface LeftOutText {
  name: string;
  english: string;
  /** The old translation, or null when there was none. */
  text: string | null;
}
