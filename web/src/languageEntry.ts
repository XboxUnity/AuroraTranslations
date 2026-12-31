export interface LanguageEntry {
  code: string;
  /** In English, as the lists on the page and on the console show it. */
  name: string;
  /** Aurora 0.1 and 0.2 only load the languages that the console itself has. */
  onConsole?: true;
  /** The code is for those two versions alone. */
  oldVersionsOnly?: true;
}
