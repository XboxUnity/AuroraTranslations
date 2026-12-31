/** The source files that a zip file holds. */
export interface SourceZipFiles {
  strings: Uint8Array;
  details: Uint8Array | null;
  flag: Uint8Array | null;
}
