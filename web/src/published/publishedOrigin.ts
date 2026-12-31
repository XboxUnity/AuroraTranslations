/** What the published translation that is being continued said. */
export interface PublishedOrigin {
  folder: string;
  translator: string;
  code: string;
  /** The name Aurora showed, when it was not the translator's. */
  credit?: string;
  /** The content of the published pack that the work started from, see `contentSha256`. */
  contentSha256?: string;
  /** The content of what was last shared from this browser. */
  sharedSha256?: string;
  /** Of a pack's bytes, in work kept before contents were compared. It says nothing any more. */
  sha256?: string;
}
