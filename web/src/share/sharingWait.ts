/** Why sharing is held back, if it is. */
export interface SharingWait {
  /** Empty when nothing is in the way. */
  reason: string;
  /** Whether it is put right in the details. */
  inDetails: boolean;
}
