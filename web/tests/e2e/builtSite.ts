/** The built page, served as GitHub Pages serves it. */
export interface BuiltSite {
  url: string;
  /** The paths that were asked for and are not there. */
  missing: string[];
  close: () => Promise<void>;
}
