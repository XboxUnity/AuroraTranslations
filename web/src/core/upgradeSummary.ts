/** What an upgrade did, counted in texts that have something to translate. */
export interface UpgradeSummary {
  carried: number;
  /** Left to do because their English changed. */
  changed: number;
  new: number;
  /** Left to do because their English was translated in several ways. */
  severalWays: number;
  /** Left to do because the old translation would be an error. */
  unusable: number;
  /** Texts whose English the new version no longer has, under any name. */
  dropped: number;
  translated: number;
  texts: number;
  percent: number;
}
