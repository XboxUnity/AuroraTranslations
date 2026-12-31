/** What matching needs of another translation. */
export interface OtherTexts {
  english: [name: string, text: string][];
  /** The texts that are translated there, by name. */
  translations: Map<string, string>;
}
