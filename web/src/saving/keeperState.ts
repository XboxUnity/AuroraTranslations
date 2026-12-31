/** How keeping the open translation is going. */
export interface KeeperState {
  /** When it was last written, or `null` when it has not been. */
  keptAt: number | null;
  /** Why the browser does not keep the work, in words for the translator, or `null`. */
  failure: string | null;
  /** Another tab has the same translation open. */
  alsoElsewhere: boolean;
}
