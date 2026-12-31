/** One translation that a file holds, as `OpenItem` in tool/core. */
export interface OpenItem {
  /** The file it is in, with its folder inside a zip file. */
  name: string;
  kind: 'pack' | 'table' | 'xml' | 'sources';
  /** The best guess of the Aurora version, or none. */
  version: string | null;
  /** Whether the file says which version it is, so that nobody needs to be asked. */
  isVersionCertain: boolean;
}
